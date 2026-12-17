import type { SoundEvent } from '../sim/step.ts'
import type { Frame } from '../view/snapshot.ts'
import { basis } from '../view/projection.ts'
import { castRay } from '../world/queries.ts'
import { SIGHT } from '../world/level.ts'
import { along, type V3 } from '../core/math.ts'

export type Bus='ambient'|'action'|'interface'
export interface Clip { buffers: AudioBuffer[]; bus?: Bus; volume?: number; loop?: boolean }
export type SoundBank=ReadonlyMap<string,Clip>
type Voice={source:AudioBufferSourceNode;filter:BiquadFilterNode;gain:GainNode;panner:PannerNode;
  position:V3;volume:number;bus:Bus;blocked?:boolean}

function position(node:AudioListener|PannerNode,[x,y,z]:V3) {
  node.positionX.value=x; node.positionY.value=z; node.positionZ.value=-y
}

export function createAudio(bank:SoundBank,limit=24) {
  let ctx:AudioContext|undefined, master:GainNode|undefined
  const voices=new Set<Voice>()
  const volumes:Record<Bus,number>={ambient:1,action:1,interface:1}
  function release(v:Voice) {
    if (!voices.delete(v)) return
    v.source.onended=null
    v.source.stop()
    for (const n of [v.source,v.filter,v.gain,v.panner]) n.disconnect()
  }
  async function resume() {
    try {
      if (!ctx) {
        ctx=new AudioContext()
        master=ctx.createGain()
        master.connect(ctx.destination)
      }
      master!.gain.value=1
      await ctx.resume()
      return true
    } catch {return false}
  }
  function play(event:SoundEvent) {
    if (!ctx || !master || ctx.state!=='running' || limit<1) return
    const clip=bank.get(event.type+'/'+event.material)??bank.get(event.type)
    if (!clip?.buffers.length) return
    if (voices.size>=limit) release(voices.values().next().value!)
    const source=ctx.createBufferSource(), gain=ctx.createGain()
    const panner=ctx.createPanner(), filter=ctx.createBiquadFilter()
    const seed=(Math.imul(event.tick+1,1664525)+1013904223)>>>0
    source.buffer=clip.buffers[seed%clip.buffers.length]
    source.loop=!!clip.loop
    filter.type='lowpass';filter.frequency.value=20000
    const bus=clip.bus??'action',volume=clip.volume??1
    gain.gain.value=volume*volumes[bus]
    position(panner,event.position)
    source.connect(filter).connect(gain)
    if (bus==='interface') gain.connect(master)
    else gain.connect(panner).connect(master)
    const voice={source,gain,panner,filter,position:event.position,bus,volume}
    source.onended=()=>release(voice)
    voices.add(voice)
    source.start()
  }
  function update(frame:Frame) {
    if (!ctx || ctx.state!=='running') return
    const {eye,yaw,pitch}=frame.camera, {F,U}=basis(yaw,pitch)
    const l=ctx.listener
    position(l,eye)
    l.forwardX.value=F[0];l.forwardY.value=F[2];l.forwardZ.value=-F[1]
    l.upX.value=U[0];l.upY.value=U[2];l.upZ.value=-U[1]
    for (const v of voices) {
      const blocked=v.bus!=='interface' && !!castRay(frame,eye,along(v.position,eye,-1),SIGHT,.001,.999)
      if (blocked===v.blocked) continue
      v.blocked=blocked
      v.filter.frequency.setTargetAtTime(blocked?900:20000,ctx.currentTime,.05)
      v.gain.gain.setTargetAtTime(v.volume*volumes[v.bus]*(blocked?.35:1),ctx.currentTime,.05)
    }
  }
  function pause() {
    if (master) master.gain.value=0
    for (const voice of voices) release(voice)
  }
  return {resume,play,update,pause,
    volume(bus:Bus,value:number) {
      if (!Number.isFinite(value)||value<0) throw new RangeError('Volume')
      volumes[bus]=value
      for (const v of voices) if (v.bus===bus) v.blocked=undefined
    },
    dispose(){pause();void ctx?.close();ctx=undefined;master=undefined}}
}
