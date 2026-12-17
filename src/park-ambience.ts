// Local synthesis keeps the park audible independently of playlist playback.
export function parkAmbience() {
  let context:AudioContext|undefined, timer:number|undefined, enabled=false
  function bird(){
    if(!context || context.state!=='running' || !enabled) return
    const now=context.currentTime, pitch=1800+Math.random()*950
    for(let i=0;i<3;i++){
      const osc=context.createOscillator(),gain=context.createGain(),t=now+i*.21
      osc.frequency.setValueAtTime(pitch*.82,t);osc.frequency.exponentialRampToValueAtTime(pitch*1.25,t+.065)
      osc.frequency.exponentialRampToValueAtTime(pitch,t+.14)
      gain.gain.setValueAtTime(.00001,t);gain.gain.exponentialRampToValueAtTime(.012,t+.028)
      gain.gain.exponentialRampToValueAtTime(.00001,t+.16)
      osc.connect(gain).connect(context.destination);osc.start(t);osc.stop(t+.18)
    }
  }
  function start(){
    if(!enabled || document.hidden) return
    if(!context){
      context=new AudioContext()
      const buffer=context.createBuffer(1,context.sampleRate*5,context.sampleRate), values=buffer.getChannelData(0)
      let drift=0
      for(let i=0;i<values.length;i++) values[i]=drift=.974*drift+.026*(Math.random()*2-1)
      const wind=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain()
      filter.frequency.value=1300;gain.gain.value=.23;wind.buffer=buffer;wind.loop=true
      wind.connect(filter).connect(gain).connect(context.destination);wind.start()
      const gust=context.createOscillator(),depth=context.createGain()
      gust.frequency.value=.12;depth.gain.value=.075;gust.connect(depth).connect(gain.gain);gust.start()
    }
    if(context.state!=='running') void context.resume().catch(()=>{})
    if(timer===undefined) timer=window.setInterval(()=>{if(Math.random()>.28) bird()},3400)
  }
  function stop(){clearInterval(timer);timer=undefined;if(context) void context.suspend().catch(()=>{})}
  window.addEventListener('pointerdown',start);window.addEventListener('keydown',start)
  document.addEventListener('visibilitychange',()=>{if(document.hidden) stop();else start()})
  return (value:boolean)=>{enabled=value;if(value) start();else stop()}
}
