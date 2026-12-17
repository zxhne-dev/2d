import { along, dot3, forward, right, tau, type V3 } from '../core/math.ts'

export interface Camera {
  eye: V3
  yaw: number
  pitch: number
  fovX: number
  width: number
  height: number
  near: number
  far: number
}

export function basis(yaw: number, pitch: number) {
  const h = forward(yaw)
  const c = Math.cos(pitch), s = Math.sin(pitch)
  const R: V3 = [...right(h), 0]
  const F: V3 = [h[0]*c, h[1]*c, s]
  const U: V3 = [-h[0]*s, -h[1]*s, c]
  return { R, F, U }
}

export function projection(camera: Camera) {
  const { width, height, near, far, fovX, eye, yaw, pitch } = camera
  if (!(width > 0 && height > 0 && far > near && near > 0 && fovX > 0 && fovX < Math.PI)
      || ![...eye, width, height, near, far, yaw, pitch].every(Number.isFinite))
    throw new RangeError('Invalid camera')
  const { R, F, U } = basis(yaw, pitch)
  const f = width / (2 * Math.tan(fovX / 2))
  const A = (far + near) / (far - near), B = 2 * near * far / (far - near)
  return {
    R, F, U, f, A, B,
    depth: (d: number) => (1 + A - B / d) / 2,
    linear: (depth: number) => B / (1 + A - 2 * depth),
    project(point: V3): V3 | null {
      const v = along(point, eye, -1), d = dot3(v, F)
      if (d < near || d > far) return null
      return [width/2 + f*dot3(v,R)/d, height/2 - f*dot3(v,U)/d, d]
    },
    // The parameter of this ray is forward depth, not radial distance.
    ray(x: number, y: number) {
      return along(along(F, R, (x-width/2)/f), U, (height/2-y)/f)
    },
  }
}

export function spherical(eye: V3, point: V3) {
  const [x,y,z] = along(point, eye, -1)
  const radius = Math.hypot(x,y,z)
  if (!radius) return null
  return { radius, azimuth: Math.atan2(x,y), elevation: Math.atan2(z,Math.hypot(x,y)),
    direction: [x/radius,y/radius,z/radius] as V3 }
}

export function panoramaRay(u: number, v: number): V3 {
  return basis(tau*(u-.5), Math.PI*(.5-v)).F
}
