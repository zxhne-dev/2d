import { clamp, mix, type V2, type V3 } from '../core/math.ts'

// Top-left origin, straight RGBA8. Colour maps use sRGB, data maps are linear.
export interface Pixels { width: number; height: number; data: Uint8Array }
export interface Material {
  albedo: Pixels
  normal?: Pixels
  // Ambient occlusion, roughness, metallic and emission strength.
  packed?: Pixels
  tint?: V3
  repeat?: boolean
  mode?: 'opaque'|'cutout'|'blend'
}
export type Materials = ReadonlyMap<string, Material>

export function validateMaterials(materials: Materials) {
  for (const [id,m] of materials) {
    for (const image of [m.albedo,m.normal??m.albedo,m.packed??m.albedo]) {
      if (!id || !image || !Number.isInteger(image.width) || !Number.isInteger(image.height) ||
          image.width<1 || image.height<1 || !(image.data instanceof Uint8Array) ||
          image.data.length!==image.width*image.height*4) throw new Error('Invalid texture '+id)
    }
  }
}

export function sample(image: Pixels, [u,v]: V2, channel: number, repeat=false) {
  const {width:w,height:h,data}=image
  const x=u*w-.5, y=v*h-.5, i=Math.floor(x), j=Math.floor(y)
  const index=(n:number,size:number)=>repeat?((n%size)+size)%size:clamp(n,0,size-1)
  const at=(a:number,b:number)=>data[(index(b,h)*w+index(a,w))*4+channel]/255
  return mix(mix(at(i,j),at(i+1,j),x-i),mix(at(i,j+1),at(i+1,j+1),x-i),y-j)
}

export function coverageOf(materials: Materials) {
  return (id:string,uv:V2)=>{
    const m=materials.get(id)
    if (!m) throw new Error('Unknown material '+id)
    return !m.mode || m.mode==='opaque'?1:sample(m.albedo,uv,3,m.repeat)
  }
}

export async function decodeImage(source: Blob): Promise<Pixels> {
  const bitmap=await createImageBitmap(source)
  try {
    const {width,height}=bitmap
    const canvas=new OffscreenCanvas(width,height)
    const context=canvas.getContext('2d')
    if (!context) throw new Error('Missing 2D context')
    context.drawImage(bitmap,0,0)
    return {width,height,data:new Uint8Array(context.getImageData(0,0,width,height).data)}
  } finally { bitmap.close() }
}
