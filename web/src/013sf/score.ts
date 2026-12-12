import { sound } from "./sound";

export class EpisodeScore {
  private context:AudioContext|null=null;
  private master:GainNode|null=null;
  private buffers=new Map<string,Promise<AudioBuffer>>();
  private voices=new Set<AudioScheduledSourceNode>();
  private bed:AudioBufferSourceNode|null=null;
  private bedName="";
  private generation=0;
  private disposed=false;

  async enable() {
    if(this.disposed) return false;
    try {
      const context=this.context ??= new AudioContext();
      if(!this.master) {
        this.master=context.createGain();
        this.master.gain.value=.52;
        this.master.connect(context.destination);
      }
      await context.resume();
      return context.state==="running";
    } catch { return false; }
  }

  stop() {
    this.generation++;
    for (const voice of this.voices) {
      try { voice.stop(); } catch { /* Voice may already have ended. */ }
    }
    this.voices.clear();
    this.bed=null;
    this.bedName="";
  }

  dispose() {
    this.disposed=true;
    this.stop();
    if(this.context && this.context.state!=="closed") void this.context.close().catch(()=>{});
    this.buffers.clear();
  }

  private connect(source:AudioScheduledSourceNode,level:GainNode) {
    const master=this.master;
    if(!master) return;
    source.connect(level).connect(master);
    source.onended=()=>{this.voices.delete(source);source.disconnect();level.disconnect();};
    this.voices.add(source);
  }

  private async sample(name:string,volume:number,loop:boolean) {
    const context=this.context;
    const generation=this.generation;
    if(!context || context.state!=="running" || !sound[name]) return null;
    let loaded=this.buffers.get(name);
    if(!loaded) {
      loaded=fetch(sound[name]).then(response=>{
        if(!response.ok) throw new Error("audio unavailable");
        return response.arrayBuffer();
      }).then(bytes=>context.decodeAudioData(bytes));
      this.buffers.set(name,loaded);
    }
    try {
      const buffer=await loaded;
      if(generation!==this.generation || context.state!=="running" || (loop && name!==this.bedName)) return null;
      const player=context.createBufferSource();
      const gain=context.createGain();
      gain.gain.setValueAtTime(0,context.currentTime);
      gain.gain.linearRampToValueAtTime(volume,context.currentTime+.035);
      player.buffer=buffer;
      player.loop=loop;
      this.connect(player,gain);
      player.start();
      return player;
    } catch {
      this.buffers.delete(name);
      return null;
    }
  }

  ambience(name:string) {
    if(name===this.bedName) return;
    try { this.bed?.stop(); } catch { /* Previous loop ended. */ }
    this.bed=null;
    this.bedName=name;
    if(name) void this.sample(name,.25,true).then(source=>{if(name===this.bedName) this.bed=source;});
  }

  effect(name:string) {
    if(sound[name]) { void this.sample(name,.78,false); return; }
    const notes:Record<string,[number,number,number][]> = {
      timer:[[0,880,.08],[.35,880,.08],[.58,960,.07],[.72,1080,.08]],
      alarm:[[0,664,.24],[.28,747,.24]],
      clock:[[0,174,.06],[.7,174,.06],[1.4,174,.06]],
      printer:[[0,86,.75],[.12,124,.62]],
      message:[[0,262,.08],[.12,330,.13]],
      toy:[[0,1318,.09],[.06,1046,.11]],
      honk:[[0,164,.13],[.07,131,.18]],
      kitchen:[[0,71,.32],[.18,93,.3]],
      laugh:[[0,360,.11],[.15,415,.14],[.29,386,.12]],
    };
    this.tones(notes[name] ?? [],name==="printer"?"triangle":"sine",.14);
  }

  motif(kind:string) {
    const transpose=kind==="child" || kind==="toy" ? 2 : 1;
    const type=kind==="wait"||kind==="name"||kind==="child"?"sine":"triangle";
    const interval=kind==="wait"?.65:.44;
    const melody=[392,329.63,440,392].map((pitch,index):[number,number,number]=>[index*interval,pitch*transpose,kind==="toy"?.27:.62]);
    this.tones(melody,type,.17);
  }

  private tones(notes:[number,number,number][],wave:OscillatorType,volume:number) {
    const context=this.context;
    if(!context || context.state!=="running") return;
    for (const [offset,hz,length] of notes) {
      const when=context.currentTime+offset;
      const waveNode=context.createOscillator();
      const level=context.createGain();
      waveNode.type=wave;
      waveNode.frequency.value=hz;
      level.gain.setValueAtTime(.0001,when);
      level.gain.exponentialRampToValueAtTime(volume,when+.025);
      level.gain.exponentialRampToValueAtTime(.0001,when+length);
      this.connect(waveNode,level);
      waveNode.start(when);
      waveNode.stop(when+length+.01);
    }
  }
}
