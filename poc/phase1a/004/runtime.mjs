import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {config} from "./protocol.mjs";
const execute=promisify(execFile);

export function ollama(port=11434) {
  if (!Number.isInteger(port) || port<1 || port>65535) throw new Error("Invalid loopback port");
  const base="http://127.0.0.1:"+port;
  async function api(route,body) {
    const response=await fetch(base+route,{method:body?"POST":"GET",redirect:"error",
      headers:{"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,
      signal:AbortSignal.timeout(600000)});
    if (!response.ok) throw new Error("Ollama "+response.status+" "+await response.text());
    return response.json();
  }
  return {api,async generate(prompt,schema,budget) {
    const request={model:config.model,stream:false,think:false,format:schema,keep_alive:"10m",
      messages:[{role:"user",content:prompt}],options:{num_ctx:config.context,temperature:config.temperature,
        seed:config.seed,num_predict:budget}};
    const started=new Date();
    const before=await api("/api/ps");
    const raw=await api("/api/chat",request);
    const seconds=(Date.now()-started.getTime())/1000;
    const after=await api("/api/ps");
    let processes=null;
    try {
      const result=await execute("powershell.exe",["-NoProfile","-Command",
        "Get-Process -Name llama-server,ollama,ollama_llama_server -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,WorkingSet64,PeakWorkingSet64 | ConvertTo-Json -Compress; exit 0"],
        {windowsHide:true,timeout:10000});
      processes=JSON.parse(result.stdout.trim()||"[]");
    } catch { /* Telemetry is optional; null denotes unavailable. */ }
    return {started:started.toISOString(),seconds,request,raw,before,after,processes};
  }};
}
