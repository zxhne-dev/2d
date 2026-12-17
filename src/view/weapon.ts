import { clamp, lerp, mul, add, sub, type V2 } from '../core/math.ts'
import type { Frame } from './snapshot.ts'
import { castRay } from '../world/queries.ts'
import { USE } from '../world/level.ts'

/** Author coordinates are pixels relative to the upper left of a bottom-centred sheet. */
export interface WeaponLayer {
  image: CanvasImageSource
  origin: V2
  depth: number
  pose?: (frame:Frame)=>{offset:V2;angle:number;opacity:number}
}
export interface WeaponRig {
  size: V2
  sight: V2
  layers: WeaponLayer[]
}

export function createWeaponView(rig:WeaponRig) {
  let sway:V2=[0,0], velocity:V2=[0,0]
  return {
    step(look:V2,dt:number) {
      // Exact critically damped spring with an angular impulse.
      const k=18, decay=Math.exp(-k*dt)
      velocity=sub(velocity,mul(look,900))
      const q=add(velocity,mul(sway,k))
      sway=mul(add(sway,mul(q,dt)),decay)
      velocity=mul(sub(velocity,mul(q,k*dt)),decay)
    },
    reset(){sway=[0,0];velocity=[0,0]},
    draw(ctx:CanvasRenderingContext2D,frame:Frame) {
      const {width,height}=ctx.canvas, scale=height/rig.size[1]
      const centre:V2=[width/2,height/2]
      const rest:V2=[(width-rig.size[0]*scale)/2,0]
      const origin=lerp(rest,sub(centre,mul(rig.sight,scale)),frame.aim)
      const obstruction=castRay(frame,frame.camera.eye,frame.shot.direction,USE,0,.8)
      const lower=clamp(1-(obstruction?.distance??.8)/.8)*.25*rig.size[1]
      for (const layer of rig.layers) {
        const pose=layer.pose?.(frame)
        const offset=add(pose?.offset??[0,0],mul(sway,layer.depth*(1-frame.aim)))
        ctx.save()
        ctx.translate(...origin);ctx.scale(scale,scale)
        ctx.translate(offset[0],offset[1]+lower+frame.weapon.recoil*12)
        ctx.rotate((pose?.angle??0)-frame.weapon.recoil*.018)
        ctx.globalAlpha=clamp(pose?.opacity??1)
        ctx.drawImage(layer.image,...layer.origin)
        ctx.restore()
      }
    },
  }
}
