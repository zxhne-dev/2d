import { lerp, mix, deltaAngle, rad, type V3 } from '../core/math.ts'
import { samplePose, type Rig, type Pose } from '../animation/rig.ts'
import { wallsAt, SHOT } from '../world/level.ts'
import { castRay, type Scene } from '../world/queries.ts'
import { eyeOf, type World, type Weapon, type Command } from '../sim/step.ts'
import { projection, type Camera } from './projection.ts'
import { coverageOf, type Materials } from '../render/material.ts'

export interface Assets {
  materials: Materials
  rigs: ReadonlyMap<string,Rig>
  /** Optional rig IDs for intermediate, distant and pre-baked views. */
  lod?: ReadonlyMap<string,readonly [string,string,string]>
}
export function detailLevel(height:number,previous?:number) {
  const thresholds=[450,180,70]
  if (previous===undefined) return thresholds.filter(x=>height<x).length
  let level=previous
  while (level<3 && height<thresholds[level]*.9) level++
  while (level>0 && height>thresholds[level-1]*1.1) level--
  return level
}
export interface Frame extends Scene {
  camera: Camera; targets: Pose[]; frame: number; tick: number
  light: boolean; weapon: Weapon; aim: number; shot: NonNullable<Command['shot']>
}
export interface Viewport { width: number; height: number; fovX?: number; near?: number; far?: number }

export function snapshot(prev: World, current: World, t: number, frame: number,
                         viewport: Viewport, assets: Assets, detail?: Map<number,number>): Frame {
  const blend=(a:number,b:number)=>mix(a,b,t)
  const angle=(a:number,b:number)=>a+t*deltaAngle(a,b)
  const p=prev.player, q=current.player
  const aim=blend(p.aim,q.aim)
  const e=eyeOf(p), f=eyeOf(q)
  const eye:V3=[blend(e[0],f[0]),blend(e[1],f[1]),blend(e[2],f[2])]
  const camera: Camera={eye,yaw:angle(p.yaw,q.yaw),pitch:blend(p.pitch,q.pitch),
    width:viewport.width,height:viewport.height,near:viewport.near??.05,far:viewport.far??64,
    fovX:(viewport.fovX??rad(90))*(1-.2*aim)}
  const coverage=coverageOf(assets.materials)
  const view=projection(camera)
  const targets=current.actors.map((a,i)=>{
    const b=prev.actors[i], position=lerp(b.xy,a.xy,t)
    const low=view.project([...position,a.bottom]), high=view.project([...position,a.bottom+a.height])
    const pixels=low && high?Math.hypot(high[0]-low[0],high[1]-low[1]):Infinity
    const index=detailLevel(pixels,detail?.get(a.id))
    detail?.set(a.id,index)
    const key=assets.lod?.get(a.rigId)?.[index-1]??a.rigId
    const rig=assets.rigs.get(key)??assets.rigs.get(a.rigId)
    if (!rig) throw new Error('Missing rig '+a.rigId)
    return samplePose({...a,xy:position,yaw:angle(b.yaw,a.yaw),
      time:blend(b.time,a.time),distanceWalked:blend(b.distanceWalked,a.distanceWalked),
      gait:blend(b.gait,a.gait),stateTime:b.state===a.state?blend(b.stateTime,a.stateTime):a.stateTime},eye,rig,coverage)
  })
  const doors=current.doors.map((d,i)=>({...d,p:blend(prev.doors[i].p,d.p)}))
  const scene={level:current.level,walls:wallsAt(current.level,doors),targets,coverage}
  const direction=view.F
  const hit=castRay(scene,eye,direction,SHOT,camera.near,camera.far)
  return {...scene,camera,frame,tick:current.tick,light:q.light,aim,weapon:{...current.weapon},
    shot:{frame,origin:eye,direction,hit}}
}
