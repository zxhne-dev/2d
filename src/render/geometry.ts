import { sub, cross, unit, right, type V2, type V3 } from '../core/math.ts'
import type { Frame } from '../view/snapshot.ts'
import { wallUV } from '../world/queries.ts'
import type { Mesh } from '../animation/rig.ts'

export interface Surface extends Mesh {
  id: string; normal: V3; tangent: V3; actor: boolean
}

// Ear clipping preserves concave room boundaries and corridor openings.
export function triangulate(points: V2[]) {
  const ring=points.map((_,i)=>i), out:number[]=[]
  const area=points.reduce((s,p,i)=>s+cross(p,points[(i+1)%points.length]),0)
  if (area<0) ring.reverse()
  const side=(a:number,b:number,c:number)=>cross(sub(points[b],points[a]),sub(points[c],points[a]))
  while (ring.length>2) {
    const index=ring.findIndex((b,i)=>{
      const a=ring[(i+ring.length-1)%ring.length], c=ring[(i+1)%ring.length]
      if (Math.abs(side(a,b,c))<1e-12) return true
      if (side(a,b,c)<0 || ring.some(p=>p!==a && p!==b && p!==c &&
          side(a,b,p)>=0 && side(b,c,p)>=0 && side(c,a,p)>=0)) return false
      out.push(a,b,c)
      return true
    })
    if (index<0) throw new Error('Cannot triangulate boundary')
    ring.splice(index,1)
  }
  return out
}

export function surfaces(frame:Frame): Surface[] {
  const result:Surface[]=[]
  const quad=[0,1,2,0,2,3]
  function surface(id:string,material:string,points:V3[],uv:V2[],normal:V3,tangent:V3,indices=quad) {
    result.push({id,material,next:material,points,uv,uvNext:uv,normal,tangent,indices,
      zone:'',actor:false,opacity:1,blend:0})
  }
  const {level}=frame, ring=level.boundary, indices=triangulate(ring)
  for (const id of ['floor','ceiling'] as const) {
    const plane=level[id]
    surface(id,plane.material,ring.map(p=>[...p,plane.z]),ring,[0,0,id==='floor'?1:-1],[1,0,0],indices)
  }
  for (const c of level.covers) {
    const uv:V2[]=[c.min,[c.max[0],c.min[1]],c.max,[c.min[0],c.max[1]]]
    surface(c.id,c.material,uv.map(p=>[...p,c.top]),uv,[0,0,1],[1,0,0])
  }
  for (const w of frame.walls) {
    const {a,b,z0,z1}=w, t=unit(sub(b,a))
    surface(w.id,w.material,[[...a,z0],[...b,z0],[...b,z1],[...a,z1]],
      [wallUV(w,0,z0),wallUV(w,1,z0),wallUV(w,1,z1),wallUV(w,0,z1)],[...right(t),0],[...t,0])
  }
  for (const pose of frame.targets) {
    const eye=frame.camera.eye
    const n=unit(sub(pose.context.xy,[eye[0],eye[1]]))
    // Painter's order in the local, depth-free actor pass.
    for (let k=0;k<pose.meshes.length;k++) result.push({...pose.meshes[k],actor:true,
      id:pose.id,normal:[-n[0],-n[1],0],tangent:[...right(n),0]})
  }
  return result
}
