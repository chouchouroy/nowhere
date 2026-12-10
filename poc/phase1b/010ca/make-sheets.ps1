Add-Type -AssemblyName System.Drawing
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..\..\web\.cache\010ca")
$images = Join-Path $root "images"
$sheets = Join-Path $root "sheets"
New-Item -ItemType Directory -Force -Path $sheets | Out-Null
$items = Get-Content (Join-Path $PSScriptRoot "sources.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$cols = 4
$rowsPer = 3
$pageSize = $cols * $rowsPer
$cellW = 300
$cellH = 210
for ($page = 0; $page -lt [Math]::Ceiling($items.Count / $pageSize); $page++) {
  $bmp = New-Object System.Drawing.Bitmap ($cols * $cellW), ($rowsPer * $cellH)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::FromArgb(244, 239, 230))
  $font = New-Object System.Drawing.Font "Segoe UI", 9
  $brush = [System.Drawing.Brushes]::Black
  for ($i = 0; $i -lt $pageSize; $i++) {
    $index = $page * $pageSize + $i
    if ($index -ge $items.Count) { break }
    $item = $items[$index]
    $path = Join-Path $images $item.file
    $x = ($i % $cols) * $cellW
    $y = [Math]::Floor($i / $cols) * $cellH
    if (Test-Path $path) {
      $img = [System.Drawing.Image]::FromFile($path)
      $g.DrawImage($img, $x + 8, $y + 8, 284, 170)
      $img.Dispose()
    }
    $g.DrawString("$index $($item.id)", $font, $brush, $x + 8, $y + 182)
  }
  $g.Dispose()
  $bmp.Save((Join-Path $sheets ("sheet-{0:d2}.png" -f $page)), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}
Write-Output "sheets $($items.Count)"
