import { along, sub, cross, dot, length, xy, type V2, type V3 } from '../core/math.ts'
import { inside, SHOT, type Level, type Segment, type Wall } from './level.ts'

export interface Hit {
  id: string
  t: number
  distance: number
  point: V3
  uv: V2
  material: string
  zone?: string
}
export interface Scene {
  level: Level
  walls: Wall[]
  targets?: Target[]
  coverage?: (material: string, uv: V2) => number
}
export interface Target {
  id: string
  intersect(origin: V3, direction: V3, min: number, max: number): Hit | null
}

export function intersectSegment(origin: V2, direction: V2, {a,b}: Segment, min=0) {
  const edge=sub(b,a), den=cross(direction,edge)
  const diff=sub(a,origin)
  if (Math.abs(den)<1e-12) {
    const norm=dot(direction,direction)
    if (norm<1e-24 || Math.abs(cross(diff,direction))>1e-12*Math.sqrt(norm)) return null
    const start=dot(diff,direction)/norm, end=dot(sub(b,origin),direction)/norm
    const t=Math.max(min,Math.min(start,end))
    return start!==end && t<=Math.max(start,end)?{t,u:(t-start)/(end-start)}:null
  }
  const t=cross(diff,edge)/den, u=cross(diff,direction)/den
  return t>=min && u>=-1e-9 && u<=1+1e-9 ? {t,u} : null
}

export function wallUV(w: Wall, u: number, z: number): V2 {
  const [sx,sy]=w.scale??[1,1]
  return [(w.u0??0)+u*length(sub(w.b,w.a))/sx,(w.z1-z)/sy]
}

// t multiplies the supplied direction. Only distance is always in metres.
export function castRay(scene: Scene, origin: V3, direction: V3, mask=SHOT,
                        min=1e-6, max=Infinity): Hit | null {
  const {level, walls, coverage}=scene
  const speed=Math.hypot(...direction), o=xy(origin), d=xy(direction)
  let hit: Hit|null=null
  function save(id: string, material: string, t: number, point: V3, uv: V2) {
    if (coverage && coverage(material,uv)<.5) return
    hit={id,material,t,point,uv,distance:speed*t}
    max=t
  }
  for (const w of walls) {
    if (!(w.flags&mask)) continue
    const r=intersectSegment(o,d,w,min)
    if (!r || r.t<min || r.t>=max) continue
    const point=along(origin,direction,r.t), z=point[2]
    if (z>=w.z0 && z<=w.z1) save(w.id,w.material,r.t,point,wallUV(w,r.u,z))
  }
  if (Math.abs(direction[2])>1e-12) {
    const id=direction[2]>0?'ceiling':'floor', plane=level[id]
    const t=(plane.z-origin[2])/direction[2]
    if (t>=min && t<max) {
      const p=along(origin,direction,t)
      if (inside(xy(p),level.boundary)) save(id,plane.material,t,p,xy(p))
    }
    for (const c of level.covers) {
      const t=(c.top-origin[2])/direction[2]
      if (t<min || t>=max) continue
      const p=along(origin,direction,t)
      if (c.min.every((v,i)=>v<=p[i] && p[i]<=c.max[i])) save(c.id,c.material,t,p,xy(p))
    }
  }
  if (mask&SHOT) for (const target of scene.targets??[]) {
    const candidate=target.intersect(origin,direction,min,max)
    if (candidate && candidate.t<max-1e-8) {
      hit=candidate
      max=candidate.t
    }
  }
  return hit
}
