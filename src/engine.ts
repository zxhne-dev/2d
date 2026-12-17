import { Clock } from './core/clock.ts'
import { loadLevel } from './world/level.ts'
import { validateRig } from './animation/rig.ts'
import { createWorld, DT, step, type Command } from './sim/step.ts'
import { copyWorld } from './sim/replay.ts'
import { snapshot, type Assets, type Frame } from './view/snapshot.ts'
import { createWeaponView, type WeaponRig } from './view/weapon.ts'
import { createDevice } from './render/device.ts'
import { createAudio, type SoundBank } from './platform/audio.ts'
import { createInput, type Controls } from './platform/input.ts'
import { drawDebug, profiler, type Stats } from './debug/overlay.ts'

export interface EngineOptions extends Controls {
  /** Size the canvas with CSS. The drawing buffer tracks physical pixels. */
  canvas: HTMLCanvasElement
  /** Optional transparent canvas layered over the WebGL canvas by the host. */
  overlay?: HTMLCanvasElement
  level: unknown
  assets: Assets
  weapon?: WeaponRig
  sounds?: SoundBank
  scale?: number
  fovX?: number
  onCommand?: (command:Command)=>void
  onPause?: (error?:unknown)=>void
  onHud?: (ctx:CanvasRenderingContext2D,frame:Frame,stats:Stats)=>void
}

/** Creates a paused FPS runtime. Call start from a user gesture and dispose on unload. */
export function createEngine(options:EngineOptions) {
  const {canvas,overlay,assets}=options, level=loadLevel(options.level)
  const hud=overlay?.getContext('2d')
  if (overlay && !hud) throw new Error('Overlay needs a separate 2D canvas')
  const requireMaterial=(key:string)=>{
    if (!assets.materials.has(key)) throw new Error('Missing material '+key)
  }
  for (const item of [level.floor,level.ceiling,...level.walls,...level.doors,...level.covers])
    requireMaterial(item.material)
  for (const a of level.actors) if (!assets.rigs.has(a.rig)) throw new Error('Missing rig '+a.rig)
  for (const rig of assets.rigs.values()) {
    validateRig(rig)
    for (const view of rig.views) for (const part of view.parts) requireMaterial(part.material)
  }
  const strides=Object.fromEntries(Array.from(assets.rigs,([id,r])=>[id,r.stride??1.4]))
  const world=createWorld(level,strides)
  const detail=new Map<number,number>()
  let previous=copyWorld(world), saved=copyWorld(world)
  const clock=new Clock(DT), audio=createAudio(options.sounds??new Map())
  const weapon=options.weapon && createWeaponView(options.weapon)
  const events=new AbortController(), listen={signal:events.signal}
  let device=createDevice(canvas,assets.materials), meter=profiler(canvas.getContext('webgl2')!)
  let running=false, lost=false, disposed=false, frozen=false, mode=0, serial=0, raf=0
  let frame:Frame, pending=false, generation=0, panoramaPaused=false
  const pinned=new Map<HTMLCanvasElement,Set<'width'|'height'>>()
  function resize(surface:HTMLCanvasElement,width:number,height:number) {
    if (surface.width===width && surface.height===height) return
    const before={width:surface.clientWidth,height:surface.clientHeight}
    if (surface.width!==width) surface.width=width
    if (surface.height!==height) surface.height=height
    // An intrinsically sized canvas would otherwise grow by DPR at every resize.
    for (const axis of ['width','height'] as const) {
      const current=axis==='width'?surface.clientWidth:surface.clientHeight
      if (before[axis] && current!==before[axis] && !surface.style[axis]) {
        surface.style[axis]=before[axis]+'px'
        if (!pinned.has(surface)) pinned.set(surface,new Set())
        pinned.get(surface)!.add(axis)
      }
    }
  }
  function simulate(deadline:number) {
    previous=copyWorld(world)
    const command=input.read(world.tick,deadline)
    const sounds=step(world,command)
    weapon?.step(command.look,DT)
    for (const e of sounds) audio.play(e)
    options.onCommand?.(command)
  }
  function draw(alpha=1,steps=0) {
    if (disposed || lost) return
    const scale=options.scale??1, dpr=window.devicePixelRatio||1
    if (!(scale>0 && scale<=2)) throw new RangeError('Render scale outside (0, 2]')
    const width=Math.max(1,Math.round(canvas.clientWidth*dpr))
    const height=Math.max(1,Math.round(canvas.clientHeight*dpr))
    resize(canvas,width,height)
    if (overlay) resize(overlay,width,height)
    const viewport={width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale)),fovX:options.fovX}
    meter.begin()
    let metrics, timing
    try {
      frame=snapshot(previous,world,alpha,++serial,viewport,assets,detail)
      metrics=device.render(frame,mode)
    } finally {timing=meter.end()}
    audio.update(frame)
    if (hud) {
      hud.clearRect(0,0,width,height)
      const stats={...metrics,...timing,steps,dropped:clock.dropped,scale}
      if (!mode) weapon?.draw(hud,frame)
      hud.save()
      options.onHud?.(hud,frame,stats)
      hud.restore()
      if (mode) drawDebug(hud,mode,frame,stats,assets.materials)
    }
  }
  function pause(error?:unknown) {
    const report=running||pending||error!==undefined
    generation++
    running=false;pending=false
    cancelAnimationFrame(raf)
    input.clear();clock.reset();audio.pause()
    if (document.pointerLockElement===canvas) document.exitPointerLock()
    if (report) options.onPause?.(error)
  }
  function loop(now:number) {
    if (!running || disposed) return
    try {
      if (!frozen) {
        const {steps,alpha}=clock.advance(now,simulate)
        draw(alpha,steps)
      }
      if (running) raf=requestAnimationFrame(loop)
    } catch (e) {pause(e)}
  }
  function freeze(value:boolean) {
    if (frozen===value) return
    if (value) {saved=copyWorld(world);audio.pause()}
    else {if (running) void audio.resume();if (mode===9) mode=0;panoramaPaused=false}
    frozen=value
    previous=copyWorld(world)
    clock.reset();input.clear();draw()
  }
  function debug(code:string) {
    if (code==='F7') {freeze(!frozen);return}
    if (code==='Period' || code==='Comma') {
      if (!frozen) return
      if (code==='Period') simulate(Infinity)
      else {Object.assign(world,copyWorld(saved));world.lastShot=saved.lastShot;weapon?.reset();input.clear()}
      previous=copyWorld(world);draw();return
    }
    const key=Number(code.slice(1))
    if (key===8) mode=mode===8?10:mode===10?11:mode===11?12:mode===12?0:8
    else mode=key===mode?0:key
    if (mode===9 && !frozen) {panoramaPaused=true;freeze(true)}
    else if (mode!==9 && panoramaPaused) freeze(false)
    else draw()
  }
  const input=createInput(canvas,options,()=>frame?.shot,()=>running,debug)
  async function start() {
    if (disposed || lost || running || pending) return false
    pending=true
    const token=++generation
    try {
      void audio.resume()
      await canvas.requestPointerLock()
      // Older browsers return void and notify acquisition via pointerlockchange.
      if (document.pointerLockElement!==canvas && pending) await new Promise<void>((resolve,reject)=>{
        const done=()=>{
          document.removeEventListener('pointerlockchange',done)
          document.removeEventListener('pointerlockerror',done)
          events.signal.removeEventListener('abort',done)
          if (document.pointerLockElement===canvas) resolve()
          else reject(new Error('Pointer lock denied'))
        }
        document.addEventListener('pointerlockchange',done)
        document.addEventListener('pointerlockerror',done)
        events.signal.addEventListener('abort',done)
      })
      if (token!==generation || document.pointerLockElement!==canvas) {
        if (!running && !pending && document.pointerLockElement===canvas) document.exitPointerLock()
        return false
      }
      input.clear();clock.reset();previous=copyWorld(world)
      pending=false;running=true
      raf=requestAnimationFrame(loop)
      return true
    } catch (e) {if (generation===token) pause(e);return false}
  }
  function dispose() {
    if (disposed) return
    disposed=true;events.abort();input.dispose();pause()
    observer.disconnect()
    for (const [surface,axes] of pinned) for (const axis of axes) surface.style[axis]=''
    if (!lost) {meter.dispose();device.dispose()}
    audio.dispose()
    hud?.clearRect(0,0,hud.canvas.width,hud.canvas.height)
  }
  const observer=new ResizeObserver(()=>{if (!running || frozen) draw()})
  observer.observe(canvas)
  window.addEventListener('blur',()=>pause(),listen)
  document.addEventListener('visibilitychange',()=>{if (document.hidden) pause()},listen)
  document.addEventListener('pointerlockchange',()=>{
    if (running && document.pointerLockElement!==canvas) pause()
  },listen)
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();lost=true;pause()
  },listen)
  canvas.addEventListener('webglcontextrestored',()=>{
    try {
      // Context loss already invalidated every previous GL handle.
      device=createDevice(canvas,assets.materials)
      meter=profiler(canvas.getContext('webgl2')!)
      lost=false;draw()
    } catch(e) {pause(e)}
  },listen)
  try {draw()} catch (e) {dispose();throw e}
  return {world,start,pause,dispose,freeze,draw,audio,debug,
    get frame(){return frame},get running(){return running},get frozen(){return frozen}}
}
