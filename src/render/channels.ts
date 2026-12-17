import { clamp, type V2 } from '../core/math.ts'
import type { Pixels } from './material.ts'

export interface Channels {
  height?: Pixels
  roughness?: Pixels
  metallic?: Pixels
  ao?: Pixels
  emission?: Pixels
}

/** Read the red channel of linear masks exported at a shared resolution. */
export function packChannels(maps:Channels,sizeMetres:V2,heightMm:number,repeat=false) {
  const sources=Object.values(maps).filter((p):p is Pixels=>!!p)
  const first=sources[0]
  if (!first || sizeMetres.some(v=>!Number.isFinite(v)||v<=0) || !Number.isFinite(heightMm))
    throw new Error('Invalid dimensions for channel packing')
  const {width,height}=first
  if (sources.some(p=>p.width!==width || p.height!==height || p.data.length!==4*width*height))
    throw new Error('Mismatched material masks')
  const normal:Pixels={width,height,data:new Uint8Array(4*width*height)}
  const packed:Pixels={width,height,data:new Uint8Array(4*width*height)}
  function at(x:number,y:number) {
    const ix=repeat?(x+width)%width:clamp(x,0,width-1)
    const iy=repeat?(y+height)%height:clamp(y,0,height-1)
    return (maps.height?.data[(iy*width+ix)*4]??0)*heightMm/255000
  }
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const i=4*(y*width+x)
    const nx=(at(x-1,y)-at(x+1,y))*width/(2*sizeMetres[0])
    const ny=(at(x,y-1)-at(x,y+1))*height/(2*sizeMetres[1])
    const n=Math.hypot(nx,ny,1)
    normal.data.set([nx,ny,1].map(v=>Math.round((1+v/n)*127.5)),i)
    normal.data[i+3]=255
    packed.data[i]=maps.ao?.data[i]??255
    packed.data[i+1]=maps.roughness?.data[i]??200
    packed.data[i+2]=maps.metallic?.data[i]??0
    packed.data[i+3]=maps.emission?.data[i]??0
  }
  return {normal,packed}
}
