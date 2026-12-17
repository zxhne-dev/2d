import { add, sub, dot, cross, length, clamp, mul, lerp, type V2 } from '../core/math.ts'

export const MOVE = 1, SIGHT = 2, SHOT = 4, USE = 8, LIGHT = 16, ALL = 31
export interface Segment { a: V2; b: V2 }
export interface Wall extends Segment {
  id: string; material: string; z0: number; z1: number; flags: number
  u0?: number; scale?: V2
}
export interface Door extends Segment {
  id: string; top: number; slide: 'toB'; duration: number; material: string
  p: number; opening: boolean
}
export interface Cover { id: string; min: V2; max: V2; top: number; material: string }
export interface Light { id: string; xy: V2; z: number; radius: number; color?: readonly [number,number,number]; intensity?: number }
interface Plane { z: number; material: string }
export interface Level {
  schemaVersion: 1; unit: 'm'; id: string; closed: true
  floor: Plane; ceiling: Plane; wallMaterial: string; boundary: V2[]
  walls: Wall[]; doors: Door[]; covers: Cover[]; lights: Light[]
  player: { xy: V2; eye: number; yawDeg: number }
  actors: { id: number; xy: V2; yawDeg: number; rig: string; patrol?: V2[] }[]
}

export function closest({a,b}: Segment, p: V2) {
  const d = sub(b,a)
  return add(a,mul(d,clamp(dot(sub(p,a),d)/(dot(d,d)||1))))
}

export function panel(door: Door, p = door.p): Wall | null {
  if (p >= 1) return null
  return { id: door.id, a: lerp(door.a,door.b,p), b: door.b, z0: 0, z1: door.top,
    material: door.material, flags: ALL, scale: [length(sub(door.b,door.a)),door.top] }
}

export function wallsAt(level: Level, doors = level.doors): Wall[] {
  const result = level.walls.slice()
  for (const door of doors) {
    const wall = panel(door)
    if (wall) result.push(wall)
  }
  return result
}

export function inside(p: V2, polygon: readonly V2[]) {
  let yes = false
  for (let i=0, j=polygon.length-1; i<polygon.length; j=i++) {
    const a=polygon[j], b=polygon[i]
    if ((a[1]>p[1]) !== (b[1]>p[1]) &&
        p[0] < a[0]+(p[1]-a[1])*(b[0]-a[0])/(b[1]-a[1])) yes = !yes
  }
  return yes
}

function intersects(s: Segment, t: Segment) {
  const side = ({a,b}: Segment, p: V2) => cross(sub(b,a),sub(p,a))
  return side(s,t.a)*side(s,t.b) < 0 && side(t,s.a)*side(t,s.b) < 0 ||
    [s.a,s.b].some(p=>length(sub(p,closest(t,p)))<1e-8) ||
    [t.a,t.b].some(p=>length(sub(p,closest(s,p)))<1e-8)
}

// Compile schema v1 into immutable geometry and initial door states.
export function loadLevel(data: unknown, source = 'level'): Level {
  const l = structuredClone(data) as Level
  const ids = new Set<string>()
  const check = (ok: unknown, field: string) => {
    if (!ok) throw new Error(source + ' — invalid or duplicate ' + field)
  }
  const num = Number.isFinite
  const name = (x: unknown) => typeof x === 'string' && x.trim().length > 0
  const point = (p: V2) => Array.isArray(p) && p.length===2 && p.every(num)
  function register(id: string) {
    check(name(id) && !ids.has(id), String(id))
    ids.add(id)
  }
  check(l?.schemaVersion===1 && l.unit==='m' && l.closed===true && name(l.id),'header')
  check(l.floor?.z===0 && name(l.floor.material) && num(l.ceiling?.z) &&
    l.ceiling.z>=1.8 && name(l.ceiling.material) && name(l.wallMaterial),'planes')
  check([l.boundary,l.doors,l.covers,l.actors,l.lights,l.walls??[]].every(Array.isArray),'collections')
  const h=l.ceiling.z, boundary=l.boundary
  check(boundary.length>=3 && boundary.every(point),'boundary')
  register('floor'); register('ceiling')
  const extras=l.walls??[]
  l.walls=[]
  function append(w: Wall) {
    check(point(w?.a) && point(w.b) && length(sub(w.b,w.a))>1e-6 &&
      num(w.z0) && num(w.z1) && w.z0>=0 && w.z1<=h && w.z1>w.z0 &&
      name(w.material) && Number.isInteger(w.flags) && w.flags>=0 && w.flags<=ALL &&
      num(w.u0??0) && (!w.scale || point(w.scale) && w.scale.every(v=>v>0)), 'wall '+w?.id)
    register(w.id)
    l.walls.push(w)
  }
  function ring(points: V2[], id: string, z1: number, material: string) {
    points.forEach((a,i)=>append({a,b:points[(i+1)%points.length],id:id+'/'+i,z0:0,z1,material,flags:ALL}))
  }
  ring(boundary,'boundary',h,l.wallMaterial)
  l.walls.forEach((w,i)=>{
    const next=l.walls[(i+1)%boundary.length]
    const a=sub(w.b,w.a), b=sub(next.b,next.a)
    check(Math.abs(cross(a,b))>1e-10 || dot(a,b)>0,w.id)
    for (let j=i+2;j<boundary.length;j++)
      if (i!==0 || j!==boundary.length-1) check(!intersects(w,l.walls[j]),w.id)
  })
  for (const w of extras) append(w)
  for (const d of l.doors) {
    register(d?.id)
    check(point(d.a) && point(d.b) && length(sub(d.a,d.b))>1e-5 && d.slide==='toB' &&
      num(d.duration) && d.duration>0 && name(d.material) && num(d.top) && d.top>0 && d.top<=h,d.id)
    check(inside(lerp(d.a,d.b,.5),boundary),d.id+' outside boundary')
    d.p=0; d.opening=false
    if (d.top<h) append({id:d.id+'/lintel',a:d.a,b:d.b,z0:d.top,z1:h,material:l.wallMaterial,flags:ALL})
  }
  for (const c of l.covers) {
    register(c?.id)
    check(point(c.min) && point(c.max) && c.min.every((v,i)=>v<c.max[i]) && num(c.top) &&
      c.top>0 && c.top<h && name(c.material),c.id)
    const corners:V2[]=[c.min,[c.max[0],c.min[1]],c.max,[c.min[0],c.max[1]]]
    check(corners.every(p=>inside(p,boundary) || l.walls.slice(0,boundary.length)
      .some(w=>length(sub(closest(w,p),p))<1e-8)),c.id+' outside boundary')
    ring(corners,c.id,c.top,c.material)
  }
  for (const s of l.lights) {
    register(s?.id)
    check(point(s.xy) && num(s.z) && num(s.radius) && s.radius>0 && num(s.intensity??1) &&
      (s.intensity??1)>=0 && (!s.color || Array.isArray(s.color) && s.color.length===3 &&
        s.color.every(v=>num(v)&&v>=0)),s.id)
  }
  const occupied: V2[]=[]
  function spawn(p: V2, yaw: number, id: string) {
    register(id)
    check(point(p) && inside(p,boundary) && num(yaw) && occupied.every(q=>length(sub(q,p))>=.56) &&
      !l.covers.some(c=>p.every((v,i)=>v>=c.min[i] && v<=c.max[i])) &&
      wallsAt(l).every(w=>!(w.flags&MOVE) || w.z0>=1.8 || length(sub(p,closest(w,p)))>=.28),id+' spawn')
    occupied.push(p)
  }
  check(num(l.player?.eye) && l.player.eye>0 && l.player.eye<1.78,'player eye')
  spawn(l.player.xy,l.player.yawDeg,'player')
  for (const a of l.actors) {
    check(Number.isSafeInteger(a?.id) && name(a.rig) && (a.patrol===undefined ||
      Array.isArray(a.patrol) && a.patrol.every(p=>point(p)&&inside(p,boundary))), 'actor '+a?.id)
    spawn(a.xy,a.yawDeg,'actor/'+a.id)
  }
  return l
}
