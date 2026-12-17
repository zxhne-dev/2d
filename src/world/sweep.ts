import { add, sub, dot, mul, length, unit, right, clamp, type V2 } from '../core/math.ts'
import { closest, MOVE, panel, type Door, type Segment, type Wall } from './level.ts'

export interface Body { xy: V2; radius: number; height: number }
const skin = .0005
export const overlaps = (body: Body, s: Segment, radius=0) =>
  length(sub(body.xy,closest(s,body.xy))) < body.radius + radius

export function advanceDoor(d: Door, bodies: Body[], dt: number) {
  const p = clamp(d.p + (d.opening ? dt : -dt) / d.duration)
  const w = panel(d,p)
  if (p<d.p && w && bodies.some(b=>overlaps(b,w,skin))) d.opening=true
  else d.p = Math.abs(p-Number(d.opening))<1e-10 ? Number(d.opening) : p
}

export function sweep(body: Body, delta: V2, walls: Wall[], others: Body[] = []): V2 {
  let pos = body.xy, velocity = delta
  const obstacles: [Segment,number][] = []
  for (const w of walls)
    if ((w.flags&MOVE) && w.z0<body.height && w.z1>0) obstacles.push([w,body.radius])
  for (const b of others)
    if (b!==body) obstacles.push([{a:b.xy,b:b.xy},body.radius+b.radius])

  for (let pass=0; pass<4; pass++) {
    let corrected=false
    for (const [s,r] of obstacles) {
      const offset=sub(pos,closest(s,pos)), dist=length(offset)
      if (dist>=r) continue
      const normal=dist ? unit(offset) : length(sub(s.a,s.b)) ? right(unit(sub(s.b,s.a))) : [1,0] as V2
      pos=add(pos,mul(normal,r-dist+skin))
      corrected=true
    }
    if (!corrected) break
  }
  for (let pass=0; pass<4 && length(velocity)>1e-10; pass++) {
    let first=1, normal: V2=[0,0]
    const accept=(t:number,n:V2)=>{
      if (t>=-1e-9 && t<=first && dot(velocity,n)<-1e-12) {
        first=Math.max(0,t); normal=n
      }
    }
    const end=add(pos,velocity)
    for (const [{a,b},radius] of obstacles) {
      if ([0,1].some(i=>Math.max(pos[i],end[i])+radius<Math.min(a[i],b[i]) ||
          Math.min(pos[i],end[i])-radius>Math.max(a[i],b[i]))) continue
      const edge=sub(b,a), span=length(edge), tangent=unit(edge)
      if (span>0) {
        for (const n of [right(tangent),mul(right(tangent),-1)]) {
          const speed=dot(velocity,n)
          if (speed>=0) continue
          const t=(radius-dot(sub(pos,a),n))/speed
          const u=dot(sub(add(pos,mul(velocity,t)),a),tangent)
          if (u>=0 && u<=span) accept(t,n)
        }
      }
      for (const p of [a,b]) {
        const q=sub(pos,p), A=dot(velocity,velocity), B=dot(q,velocity)
        const disc=B*B-A*(dot(q,q)-radius*radius)
        if (B>=0 || disc<0) continue
        const t=(-B-Math.sqrt(disc))/A
        accept(t,unit(add(q,mul(velocity,t))))
      }
    }
    if (!length(normal)) return end
    pos=add(pos,mul(velocity,Math.max(0,first-skin/length(velocity))))
    const rest=mul(velocity,1-first)
    velocity=sub(rest,mul(normal,dot(rest,normal)))
  }
  return pos
}
