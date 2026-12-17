import { panoramaRay, projection } from '../view/projection.ts'
import type { Frame } from '../view/snapshot.ts'
import { castRay } from '../world/queries.ts'
import { dot3, type V3 } from '../core/math.ts'
import { sample, type Materials } from '../render/material.ts'

/** On-demand CPU reference. Sample pixel centres so the seam is never duplicated. */
export function panorama(frame:Frame,materials:Materials,width=1024,selected=frame.shot.hit?.id) {
  if (!Number.isInteger(width) || width<2 || width%2) throw new RangeError('Expected even panorama width')
  const height=width/2, pixels=width*height
  const color=new Uint8ClampedArray(pixels*4), distance=new Float32Array(pixels)
  const ids=[''], object=new Uint32Array(pixels), outline=new Uint8Array(pixels)
  const c=frame.camera,p=projection(c)
  const sx=2*p.f/c.width, sy=2*p.f/c.height
  function border(d:V3) {
    const z=dot3(d,p.F)
    if (z<=0) return false
    const x=Math.abs(dot3(d,p.R))*sx/z,y=Math.abs(dot3(d,p.U))*sy/z
    return Math.abs(Math.max(x,y)-1)<6/width || Math.max(x,y)<9/width
  }
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const i=y*width+x, dir=panoramaRay((x+.5)/width,(y+.5)/height)
    const hit=castRay(frame,c.eye,dir)
    distance[i]=hit?.distance??Infinity
    color[4*i+3]=255
    if (border(dir)) outline[i]=1
    if (!hit) continue
    let index=ids.indexOf(hit.id)
    if (index<0) index=ids.push(hit.id)-1
    object[i]=index
    if (hit.id===selected) outline[i]|=2
    const m=materials.get(hit.material)
    if (m) for (let k=0;k<3;k++) color[4*i+k]=255*sample(m.albedo,hit.uv,k,m.repeat)*(m.tint?.[k]??1)
  }
  return {width,height,color,distance,object,ids,outline}
}
