export type V2 = readonly [number, number]
export type V3 = readonly [number, number, number]
export const tau = 2 * Math.PI
export const rad = (degrees: number) => degrees * Math.PI / 180
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const deltaAngle = (a: number, b: number) => Math.atan2(Math.sin(b-a), Math.cos(b-a))
export const add = (a: V2, b: V2): V2 => [a[0]+b[0], a[1]+b[1]]
export const sub = (a: V2, b: V2): V2 => [a[0]-b[0], a[1]-b[1]]
export const mul = (a: V2, k: number): V2 => [a[0]*k, a[1]*k]
export const lerp = (a: V2, b: V2, t: number): V2 => add(a, mul(sub(b,a), t))
export const dot = (a: V2, b: V2) => a[0]*b[0]+a[1]*b[1]
export const cross = (a: V2, b: V2) => a[0]*b[1]-a[1]*b[0]
export const length = (v: V2) => Math.hypot(...v)
export const unit = (v: V2): V2 => mul(v, 1/(length(v) || 1))
export const right = (v: V2): V2 => [v[1], -v[0]]
export const forward = (yaw: number): V2 => [Math.sin(yaw), Math.cos(yaw)]
export const dot3 = (a: V3, b: V3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const along = (p: V3, d: V3, t: number): V3 => [p[0]+d[0]*t,p[1]+d[1]*t,p[2]+d[2]*t]
export const xy = (p: V3): V2 => [p[0], p[1]]
