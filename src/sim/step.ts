import { add, sub, length, dot, unit, right, forward, mul, rad, clamp, deltaAngle, tau,
  type V2, type V3 } from '../core/math.ts'
import { wallsAt, MOVE, USE, SIGHT, type Door, type Level } from '../world/level.ts'
import { castRay, intersectSegment, type Hit, type Scene } from '../world/queries.ts'
import { advanceDoor, sweep, overlaps, type Body } from '../world/sweep.ts'
import { basis } from '../view/projection.ts'
import type { ActorPose } from '../animation/rig.ts'

export const DT=1/120
export interface Command {
  tick: number; move: V2; look: V2
  crouch?: boolean; sprint?: boolean; aim?: boolean; usePressed?: boolean
  reloadPressed?: boolean; lightPressed?: boolean; firePressed?: boolean
  shot?: {frame:number; origin:V3; direction:V3; hit:Hit|null}
}
export interface Agent extends Body, ActorPose {
  health: number; rigId: string; patrol: V2[]; waypoint: number
  lastSeen: V2|null; visible: boolean; speed: number; stride: number
}
export interface Player extends Body {
  yaw: number; pitch: number; eye: number; velocity: V2; distance: number
  bob: number; aim: number; light: boolean
}
export interface Weapon {
  ammo: number; reserve: number; capacity: number
  mode: 'ready'|'return'|'reload'; time: number; recoil: number
}
export interface World {
  level: Level; doors: Door[]; player: Player; actors: Agent[]; tick: number
  weapon: Weapon; freezeAI: boolean; lastShot?: Command['shot']
}
export interface SoundEvent {
  type: 'step'|'door'|'fire'|'empty'|'reload'|'insert'|'hit'
  position: V3; tick: number; material?: string
}

export function createWorld(level: Level, strides: Record<string,number>={}): World {
  const p=level.player
  return {level,doors:structuredClone(level.doors),tick:0,freezeAI:false,
    player:{xy:p.xy,yaw:rad(p.yawDeg),pitch:0,eye:p.eye,height:1.78,radius:.28,
      velocity:[0,0],distance:0,bob:0,aim:0,light:false},
    weapon:{ammo:12,capacity:12,reserve:48,mode:'ready',time:0,recoil:0},
    actors:level.actors.map(a=>({xy:a.xy,id:a.id,yaw:rad(a.yawDeg),bottom:0,height:1.8,radius:.28,
      health:100,rigId:a.rig,state:'idle',stateTime:0,time:0,distanceWalked:0,gait:0,
      feet:[null,null],stride:strides[a.rig]??1.4,patrol:a.patrol??[],waypoint:0,
      lastSeen:null,visible:false,speed:0}))}
}

export function eyeOf(p: Player): V3 {
  const phase=tau*p.distance/1.4
  const side=mul(right(forward(p.yaw)),.012*p.bob*Math.sin(phase))
  return [...add(p.xy,side),Math.min(p.height-.04,p.eye+.018*p.bob*Math.sin(2*phase))]
}

function useDoor(w:World,scene:Scene) {
  const p=w.player, o=eyeOf(p), dir=basis(p.yaw,p.pitch).F
  let best=Math.min(2,castRay(scene,o,dir,USE)?.t??Infinity)
  let door:Door|undefined
  for (const d of w.doors) {
    const r=intersectSegment([o[0],o[1]],[dir[0],dir[1]],d)
    if (!r || r.t>best+1e-8 || o[2]+dir[2]*r.t>d.top || o[2]+dir[2]*r.t<0) continue
    best=r.t; door=d
  }
  if (door) door.opening=!door.opening
  return door
}

function approach(x:number,goal:number,amount:number) {
  return x+clamp(goal-x,-amount,amount)
}

function movePlayer(w:World,c:Command,scene:Scene,bodies:Body[]) {
  const p=w.player
  p.yaw+=c.look[0]
  p.pitch=clamp(p.pitch+c.look[1],-rad(55),rad(55))
  if (c.lightPressed) p.light=!p.light
  p.aim=approach(p.aim,Number(!!c.aim),DT*6)
  const low=c.crouch || scene.walls.some(s=>(s.flags&MOVE) && s.z0<1.78 && overlaps(p,s))
  p.height=low?1.16:1.78
  p.eye=approach(p.eye,low?1.02:w.level.player.eye,DT*3.5)
  const f=forward(p.yaw), speed=low?1.1:c.sprint?4.8:2
  const wish=add(mul(f,c.move[1]),mul(right(f),c.move[0]))
  const diff=sub(mul(wish,speed/Math.max(1,length(wish))),p.velocity)
  const accel=length(wish)?14:20
  p.velocity=add(p.velocity,mul(unit(diff),Math.min(accel*DT,length(diff))))
  const next=sweep(p,mul(p.velocity,DT),scene.walls,bodies)
  const travelled=length(sub(next,p.xy))
  p.velocity=mul(sub(next,p.xy),1/DT)
  p.xy=next
  p.bob=approach(p.bob,clamp(travelled/(2*DT)),DT*10)
  p.distance+=travelled
  return Math.floor(p.distance/.7)>Math.floor((p.distance-travelled)/.7)
}

function transition(a:Agent,state:string) {
  if (a.state!==state) {a.state=state; a.stateTime=0}
}

function updateAgent(w:World,a:Agent,scene:Scene,bodies:Body[]) {
  a.stateTime+=DT; a.time+=DT
  if (a.health<=0) return false
  const p=w.player
  if ((w.tick+Math.abs(a.id))%12===0) {
    const v=sub(p.xy,a.xy)
    a.visible=length(v)<18 && dot(unit(v),forward(a.yaw))>.5 &&
      [p.eye,p.height*.6].some(z=>!castRay(scene,[...a.xy,1.6],[...v,z-1.6],SIGHT,1e-5,1))
    if (a.visible) a.lastSeen=p.xy
  }
  const goal=a.lastSeen??a.patrol[a.waypoint]
  const v:V2=goal?sub(goal,a.xy):[0,0], distance=length(v)
  const turn=distance>1e-5?deltaAngle(a.yaw,Math.atan2(...v)):0
  a.yaw+=clamp(turn,-DT*3,DT*3)
  const gap=distance-(a.visible?1.6:.05)
  if (gap<.05 && !a.visible) {
    if (a.lastSeen) a.lastSeen=null
    else if (a.patrol.length) a.waypoint=(a.waypoint+1)%a.patrol.length
  }
  a.speed=approach(a.speed,Math.abs(turn)<.5?clamp(gap*3,0,1.55):0,DT*5)
  for (const d of w.doors) {
    const r=intersectSegment(a.xy,v,d)
    if (r && r.t<=1 && r.t*distance<1.2) d.opening=true
  }
  const next=sweep(a,mul(forward(a.yaw),a.speed*DT),scene.walls,bodies)
  const travelled=length(sub(next,a.xy)), old=a.distanceWalked
  a.xy=next; a.distanceWalked+=travelled
  a.gait=approach(a.gait,clamp(travelled/(DT*1.3)),DT/.16)
  if (a.state!=='hit' || a.stateTime>.22) transition(a,a.gait>.02?'walk':Math.abs(turn)>.1?'turn':'idle')
  const phase=a.distanceWalked/a.stride
  a.feet=[0,1].map(k=>{
    if (a.gait<.01 || (phase+k*.5)%1>=.5) return null
    const f=forward(a.yaw)
    return a.feet[k]??add(a.xy,add(mul(f,a.stride*.25),mul(right(f),k?.11:-.11)))
  })
  return Math.floor(phase*2)>Math.floor(old/a.stride*2)
}

function combat(w:World,c:Command,emit:(type:SoundEvent['type'],position:V3)=>void) {
  const gun=w.weapon, eye=eyeOf(w.player)
  gun.time+=DT
  gun.recoil*=Math.exp(-DT*16)
  const enter=(mode:Weapon['mode'])=>{gun.mode=mode;gun.time=0}
  if (gun.mode==='return' && gun.time>=.18) enter('ready')
  if (gun.mode==='reload') {
    // The magazine transfer is permanent once the insert marker is crossed.
    if (gun.time>=.9 && gun.time-DT<.9) {
      const n=Math.min(gun.capacity-gun.ammo,gun.reserve)
      gun.reserve-=n; gun.ammo+=n; emit('insert',eye)
    }
    if (gun.time>=1.35 || c.firePressed && gun.ammo>0) enter('ready')
  }
  if (gun.mode!=='ready') return
  if (c.reloadPressed && gun.reserve>0 && gun.ammo<gun.capacity) {
    enter('reload'); emit('reload',eye)
  } else if (c.firePressed) {
    if (!gun.ammo) {emit('empty',eye);return}
    if (!c.shot) throw new Error('Fire requires a displayed snapshot')
    gun.ammo--; gun.recoil=1; enter('return'); emit('fire',eye)
    w.lastShot=c.shot
    const hit=c.shot.hit, target=w.actors.find(a=>'actor/'+a.id===hit?.id)
    if (target && hit && target.health>0) {
      target.health=Math.max(0,target.health-(hit.zone==='head'?100:35))
      transition(target,target.health?'hit':'fall')
      target.stateTime=0
      if (!target.health) target.feet=[null,null]
      emit('hit',hit.point)
    }
  }
}

export function step(w: World,c: Command): SoundEvent[] {
  if (c.tick!==w.tick) throw new Error('Unexpected command tick '+c.tick)
  const events:SoundEvent[]=[]
  const emit=(type:SoundEvent['type'],position:V3)=>{
    events.push({type,position,tick:w.tick,material:type==='step'?w.level.floor.material:undefined})
  }
  const bodies=[w.player,...w.actors.filter(a=>a.health>0)]
  for (const d of w.doors) advanceDoor(d,bodies,DT)
  const scene={level:w.level,walls:wallsAt(w.level,w.doors)}
  if (movePlayer(w,c,scene,bodies)) emit('step',[...w.player.xy,0])
  if (c.usePressed) {
    const d=useDoor(w,scene)
    if (d) emit('door',[...d.a,1])
  }
  if (!w.freezeAI) for (const a of w.actors)
    if (updateAgent(w,a,scene,bodies)) emit('step',[...a.xy,0])
  combat(w,c,emit)
  w.tick++
  return events
}
