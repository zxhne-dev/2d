import { add, sub, dot, cross, length, mul, right, forward, unit, lerp, mix, clamp,
  tau, xy, along, type V2, type V3 } from '../core/math.ts'
import type { Target } from '../world/queries.ts'
import { motion, validateClips, type Clips, type Transform } from './clips.ts'

export interface ActorPose {
  id: number; xy: V2; yaw: number; bottom: number; distanceWalked: number
  state: string; stateTime: number; gait: number; time: number
  feet: readonly (V2|null)[]
}
export interface Bone { parent: number; pivot: V2 }
export interface Vertex { point: V2; uv: V2; weights?: readonly [number,number][] }
export interface Part {
  zone: string; material: string; vertices: Vertex[]; indices: number[]
  opacity?: number
}
export interface Leg { upper: number; lower: number; ankle: V2; foot: 0|1; bend: 1|-1 }
export interface View { parts: Part[]; bones: Bone[]; clips?: Clips; legs?: Leg[] }
export interface PoseContext extends ActorPose {
  beta: number; gamma: number; phase: number; contacts: (V2|null)[]
}
export interface Rig {
  views: View[]
  anchor?: V2
  pixelsPerMetre?: number
  stride?: number
  // Local additive rotation and translation, in illustration pixels.
  animate?: (pose: PoseContext, view: number, bone: number) => Transform
}
export interface Mesh {
  zone: string; material: string; next: string; blend: number; opacity: number
  points: V3[]; uv: V2[]; uvNext: V2[]; indices: number[]
}
export interface Pose extends Target { meshes: Mesh[]; context: PoseContext }

export function sampleViews(beta: number,count: number) {
  if (!Number.isInteger(count) || count<1) throw new RangeError('Empty view set')
  const k=((beta%tau+tau)%tau)*count/tau
  const i=Math.floor(k)%count
  return {i,j:(i+1)%count,weight:k-Math.floor(k)}
}

export function twoBone(root: V2, target: V2, a: number, b: number, bend=1) {
  if (!(a>0 && b>0)) throw new RangeError('Invalid bone lengths')
  const v=sub(target,root), d=length(v)
  const axis: V2=d?unit(v):[1,0]
  const reach=clamp(d,Math.abs(a-b),a+b)
  const x=reach ? (a*a-b*b+reach*reach)/(2*reach) : 0
  const y=Math.sqrt(Math.max(0,a*a-x*x))*(bend<0?-1:1)
  return {joint:add(root,add(mul(axis,x),mul(right(axis),y))),end:add(root,mul(axis,reach))}
}

export function validateRig(rig: Rig) {
  const fail=(field:string)=>{throw new Error('Invalid rig: '+field)}
  if (!rig.views.length || !((rig.pixelsPerMetre??1000)>0) || !((rig.stride??1.4)>0)) fail('scale or views')
  const zones=new Set(rig.views[0].parts.map(p=>p.zone))
  if (!zones.size) fail('parts')
  rig.views.forEach((v,i)=>{
    const next=rig.views[(i+1)%rig.views.length]
    if (v.clips) validateClips(v.clips,v.bones.length)
    for (const leg of v.legs??[]) {
      const hip=v.bones[leg.upper], knee=v.bones[leg.lower]
      if (!hip || !knee || knee.parent!==leg.upper || !length(sub(hip.pivot,knee.pivot)) ||
          !length(sub(knee.pivot,leg.ankle))) fail('leg '+leg.foot)
    }
    v.bones.forEach((b,k)=>{
      if (!Number.isInteger(b.parent)||b.parent>=k||b.parent< -1||!b.pivot.every(Number.isFinite)) fail('bone '+k)
    })
    if (v.parts.length!==zones.size || new Set(v.parts.map(p=>p.zone)).size!==zones.size) fail('zones')
    for (const part of v.parts) {
      const other=next.parts.find(p=>p.zone===part.zone)
      if (!part.material || !part.zone || !zones.has(part.zone) || !other ||
          part.vertices.length!==other.vertices.length || !part.indices.length ||
          part.indices.length%3 || part.indices.join()!==other.indices.join() ||
          part.indices.some(n=>!Number.isInteger(n)||!part.vertices[n]) ||
          !(Math.abs((part.opacity??1)-.5)<=.5)) throw new Error('Invalid topology '+part.zone)
      for (const p of part.vertices) {
        if (![...p.point,...p.uv].every(Number.isFinite) || p.weights &&
          (p.weights.some(([k,w])=>!v.bones[k] || !(w>=0)) ||
           Math.abs(p.weights.reduce((s,[,w])=>s+w,0)-1)>1e-5)) fail(part.zone)
      }
      for (let k=0;k<part.indices.length;k+=3) {
        const [a,b,c]=part.indices.slice(k,k+3)
        let sign=0
        for (let n=0;n<=20;n++) {
          const at=(index:number)=>lerp(part.vertices[index].point,other.vertices[index].point,n/20)
          const area=cross(sub(at(b),at(a)),sub(at(c),at(a)))
          if (Math.abs(area)<1e-9 || area*sign<0) fail('fold '+part.zone+' view '+i)
          sign=area
        }
      }
    }
  })
}

function skin(rig: Rig, context: PoseContext, view: number) {
  const transforms: ((point: V2)=>V2)[]=[]
  const {bones,clips,legs}=rig.views[view]
  const locked=new Map<number,(p:V2)=>V2>()
  function align(from:V2,to:V2,start:V2,end:V2) {
    const a=unit(sub(to,from)), b=unit(sub(end,start))
    const c=dot(a,b), s=cross(a,b)
    return (p:V2)=>{
      const [x,y]=sub(p,from)
      return add(start,[x*c-y*s,x*s+y*c])
    }
  }
  bones.forEach(({parent,pivot},k)=>{
    const fixed=locked.get(k)
    if (fixed) {transforms.push(fixed);return}
    const t=rig.animate?.(context,view,k)??(clips?motion(clips,context,k):{angle:0,offset:[0,0] as V2})
    const s=Math.sin(t.angle), c=Math.cos(t.angle), origin=add(pivot,t.offset)
    transforms.push(point=>{
      const [x,y]=sub(point,pivot)
      const p=add(origin,[x*c-y*s,x*s+y*c])
      return parent<0?p:transforms[parent](p)
    })
    for (const leg of legs??[]) {
      const target=context.contacts[leg.foot]
      if (leg.upper!==k || !target) continue
      const root=transforms[k](pivot), knee=bones[leg.lower].pivot
      const {joint,end}=twoBone(root,target,length(sub(knee,pivot)),length(sub(leg.ankle,knee)),leg.bend)
      transforms[k]=align(pivot,knee,root,joint)
      locked.set(leg.lower,align(knee,leg.ankle,joint,end))
    }
  })
  return (v:Vertex):V2=>v.weights?.reduce<V2>((p,[k,w])=>add(p,mul(transforms[k](v.point),w)),[0,0])??v.point
}

export function samplePose(actor: ActorPose, eye: V3, rig: Rig,
                           coverage: (material:string,uv:V2)=>number): Pose {
  const v=sub(xy(eye),actor.xy), f=forward(actor.yaw)
  const normal: V2=length(v)?unit(v):f, tangent=right(mul(normal,-1))
  const beta=Math.atan2(dot(v,right(f)),dot(v,f))
  const scale=rig.pixelsPerMetre??1000, anchor=rig.anchor??[800,2000]
  const context: PoseContext={...actor,beta:(beta+tau)%tau,
    gamma:Math.atan2(eye[2]-actor.bottom-1.3,length(v)),
    phase:actor.distanceWalked/(rig.stride??1.4)%1,
    contacts:actor.feet.map(p=>p ? [anchor[0]+scale*dot(sub(p,actor.xy),tangent),anchor[1]] : null)}
  const {i,j,weight}=sampleViews(beta,rig.views.length)
  const a=rig.views[i], b=rig.views[j], left=skin(rig,context,i), rightView=skin(rig,context,j)
  const id='actor/'+actor.id
  const meshes: Mesh[]=(weight<.5?a:b).parts.map(({zone})=>{
    const p=a.parts.find(part=>part.zone===zone)!, q=b.parts.find(part=>part.zone===zone)!
    const points=p.vertices.map((vertex,k):V3=>{
      const [x,y]=sub(lerp(left(vertex),rightView(q.vertices[k]),weight),anchor)
      return [...add(actor.xy,mul(tangent,x/scale)),actor.bottom-y/scale]
    })
    return {zone,points,material:p.material,next:q.material,blend:weight,
      opacity:mix(p.opacity??1,q.opacity??1,weight),indices:p.indices,
      uv:p.vertices.map(v=>v.uv),uvNext:q.vertices.map(v=>v.uv)}
  })
  const local=(p:V3):V2=>[dot(sub(xy(p),actor.xy),tangent),p[2]]
  const polygons=meshes.map(m=>m.points.map(local))
  return {id,meshes,context,intersect(origin,direction,min,max) {
    const den=dot(xy(direction),normal)
    if (Math.abs(den)<1e-10) return null
    const t=dot(sub(actor.xy,xy(origin)),normal)/den
    if (t<min || t>=max) return null
    const point=along(origin,direction,t), p=local(point)
    let accumulated=0
    for (let n=meshes.length-1;n>=0;n--) {
      const m=meshes[n], vertices=polygons[n]
      for (let k=0;k<m.indices.length;k+=3) {
        const ia=m.indices[k], ib=m.indices[k+1], ic=m.indices[k+2]
        const a=vertices[ia], b=sub(vertices[ib],a), c=sub(vertices[ic],a), r=sub(p,a)
        const area=cross(b,c)
        if (Math.abs(area)<1e-12) continue
        const u=cross(r,c)/area, w=cross(b,r)/area
        if (u< -1e-8 || w< -1e-8 || u+w>1+1e-8) continue
        const interpolate=(arr:V2[])=>add(mul(arr[ia],1-u-w),add(mul(arr[ib],u),mul(arr[ic],w)))
        const uv=interpolate(m.uv), uv2=interpolate(m.uvNext)
        const alpha=mix(coverage(m.material,uv),coverage(m.next,uv2),m.blend)*m.opacity
        accumulated+=(1-accumulated)*alpha
        if (accumulated>=.5)
          return {id,point,t,uv,distance:t*Math.hypot(...direction),zone:m.zone,material:m.material}
        break // A shared triangle edge must only contribute once per layer.
      }
    }
    return null
  }}
}
