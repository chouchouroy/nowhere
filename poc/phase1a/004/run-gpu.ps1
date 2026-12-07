param([string]$RunName = 'initial', [int]$Port = 11547)
$ErrorActionPreference = 'Stop'
if ($RunName -notmatch '^[a-z0-9_-]+$') { throw 'Invalid run name' }
$runDir = Join-Path $PSScriptRoot "runs/$RunName"
if (-not (Test-Path -LiteralPath "$runDir/manifest.json")) { throw 'Freeze settings first' }
$exe = Join-Path $env:LOCALAPPDATA 'Programs/Ollama/ollama.exe'
if (-not (Test-Path -LiteralPath $exe)) { $exe = (Get-Command ollama.exe).Source }
$probe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$Port)
$probe.Start()
$probe.Stop()
$settings = @{ OLLAMA_HOST = "127.0.0.1:$Port"; OLLAMA_IGPU_ENABLE = '1'; OLLAMA_MAX_LOADED_MODELS = '1'; OLLAMA_NUM_PARALLEL = '1' }
$original = @{}
foreach ($k in $settings.Keys) {
  $original[$k] = [Environment]::GetEnvironmentVariable($k,'Process')
  [Environment]::SetEnvironmentVariable($k,$settings[$k],'Process')
}
$token = [Guid]::NewGuid().ToString('N')
$server = $null
try {
  $server = Start-Process -FilePath $exe -ArgumentList serve -WindowStyle Hidden -PassThru -RedirectStandardError "$env:TEMP/nowhere-$token.err" -RedirectStandardOutput "$env:TEMP/nowhere-$token.out"
  $ready = $false
  for ($i=0; $i -lt 45; $i++) {
    if ($server.HasExited) { throw 'Isolated Ollama exited' }
    try { $null = Invoke-RestMethod "http://127.0.0.1:$Port/api/version" -TimeoutSec 2; $ready=$true; break } catch { Start-Sleep -Seconds 1 }
  }
  if (-not $ready) { throw 'Isolated Ollama was not ready' }
  $info = [ordered]@{runtime=(Invoke-RestMethod "http://127.0.0.1:$Port/api/version"); pid=$server.Id; settings=$settings;
    adapters=@(Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion);
    initialModels=(Invoke-RestMethod "http://127.0.0.1:$Port/api/ps").models }
  $info | ConvertTo-Json -Depth 8 | Set-Content -Encoding utf8 "$runDir/runtime-$token.json"
  & node "$PSScriptRoot/run.mjs" run $RunName $Port
  if ($LASTEXITCODE -ne 0) { throw "Runner exited $LASTEXITCODE" }
} finally {
  if ($server -and -not $server.HasExited) { $server.Kill($true); $server.WaitForExit() }
  foreach ($k in $settings.Keys) { [Environment]::SetEnvironmentVariable($k,$original[$k],'Process') }
}
