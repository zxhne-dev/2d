import type { Command } from '../sim/step.ts'

export interface Controls { sensitivity?: number; invertY?: boolean }
type Action={at:number;code:string;down:boolean;dx?:number;dy?:number;shot?:Command['shot']}
const keys=new Set(['KeyW','KeyS','KeyA','KeyD','KeyE','ShiftLeft','ShiftRight','ControlLeft','ControlRight','KeyF','KeyR'])

export function createInput(canvas: HTMLCanvasElement, settings: Controls,
    displayed:()=>Command['shot'], active:()=>boolean, debug:(key:string)=>void) {
  const events=new AbortController(), options={signal:events.signal}
  const held=new Set<string>(), queue:Action[]=[]
  function key(e:KeyboardEvent) {
    if (!active()) return
    if (/^F[1-9]$/.test(e.code) || e.code==='Period' || e.code==='Comma') {
      e.preventDefault()
      if (e.type==='keydown' && !e.repeat) debug(e.code)
      return
    }
    if (!keys.has(e.code)) return
    e.preventDefault()
    if (!e.repeat) queue.push({at:e.timeStamp,code:e.code,down:e.type==='keydown'})
  }
  window.addEventListener('keydown',key,options)
  window.addEventListener('keyup',key,options)
  document.addEventListener('mousemove',e=>{
    if (active()) queue.push({at:e.timeStamp,code:'move',down:false,dx:e.movementX,dy:e.movementY})
  },options)
  function mouse(e:MouseEvent) {
    if (!active() || e.button!==0 && e.button!==2) return
    const down=e.type==='mousedown'
    queue.push({at:e.timeStamp,code:e.button?'aim':'fire',down,
      shot:!e.button && down?displayed():undefined})
  }
  document.addEventListener('mousedown',mouse,options)
  document.addEventListener('mouseup',mouse,options)
  canvas.addEventListener('contextmenu',e=>e.preventDefault(),options)
  const clear=()=>{held.clear();queue.length=0}
  function read(tick:number, deadline:number):Command {
    let dx=0,dy=0
    const edges=new Set<string>()
    let shot:Command['shot']
    while (queue.length && queue[0].at<=deadline) {
      const e=queue.shift()!
      if (e.code==='move') { dx+=e.dx!;dy+=e.dy!;continue }
      if (!e.down) held.delete(e.code)
      else if (!held.has(e.code)) {
        held.add(e.code);edges.add(e.code)
        if (e.shot) shot??=e.shot
      }
    }
    const s=settings.sensitivity??.002
    return {tick,shot,firePressed:!!shot,aim:held.has('aim'),reloadPressed:edges.has('KeyR'),
      usePressed:edges.has('KeyE'),lightPressed:edges.has('KeyF'),
      sprint:held.has('ShiftLeft')||held.has('ShiftRight'),
      crouch:held.has('ControlLeft')||held.has('ControlRight'),
      move:[+held.has('KeyD')-+held.has('KeyA'),+held.has('KeyW')-+held.has('KeyS')],
      look:[dx*s,dy*s*(settings.invertY?1:-1)]}
  }
  return {clear,read,dispose(){clear();events.abort()}}
}
