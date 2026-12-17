import { add, clamp, deltaAngle, lerp, mul, type V2 } from '../core/math.ts'

export interface Transform { offset: V2; angle: number }
export interface Keyframe extends Transform { at: number }
export interface Clip {
  duration: number
  loop?: boolean
  tracks: Record<number,Keyframe[]>
}
export type Clips=Record<string,Clip>
export interface Motion {
  time:number; state:string; stateTime:number; phase:number; gait:number
}

export function validateClips(clips:Clips,boneCount:number) {
  for (const [id,clip] of Object.entries(clips)) {
    if (!(Number.isFinite(clip.duration) && clip.duration>0)) throw new Error('Clip duration '+id)
    for (const [bone,keys] of Object.entries(clip.tracks)) {
      if (!(Number.isInteger(+bone) && +bone>=0 && +bone<boneCount) || !keys.length ||
          keys.some((k,i)=>![k.at,k.angle,...k.offset].every(Number.isFinite) || k.at<0 ||
          k.at>clip.duration || i>0 && keys[i-1].at>=k.at)) throw new Error('Clip track '+id+'/'+bone)
    }
  }
}

function track(clip: Clip|undefined, bone:number, time:number): Transform {
  const keys=clip?.tracks[bone]
  if (!clip || !keys?.length) return {angle:0,offset:[0,0]}
  const t=clip.loop?time%clip.duration:clamp(time,0,clip.duration)
  const next=keys.findIndex(k=>k.at>t)
  const first=keys[0],last=keys[keys.length-1]
  if (next===0 && !clip.loop) return first
  if (next<0 && !clip.loop) return last
  const a=next<=0?last:keys[next-1], b=next<0?first:keys[next]
  const start=a.at-(next===0?clip.duration:0), end=b.at+(next<0?clip.duration:0)
  const w=end>start?(t-start)/(end-start):0
  return {offset:lerp(a.offset,b.offset,w),angle:a.angle+w*deltaAngle(a.angle,b.angle)}
}

/** Idle and walk are absolute offsets from bind pose. Hit and turn are additive. */
export function motion(clips:Clips,pose:Motion,bone:number):Transform {
  const idle=track(clips.idle,bone,pose.time)
  const walk=track(clips.walk,bone,pose.phase*(clips.walk?.duration??1))
  const gait=clips.walk?pose.gait:0
  const offset=lerp(idle.offset,walk.offset,gait)
  const angle=idle.angle+deltaAngle(idle.angle,walk.angle)*gait
  if (pose.state==='idle' || pose.state==='walk' || !clips[pose.state]) return {offset,angle}
  const action=track(clips[pose.state],bone,pose.stateTime)
  if (pose.state==='fall') {
    const w=clamp(pose.stateTime/.12)
    return {offset:lerp(offset,action.offset,w),angle:angle+deltaAngle(angle,action.angle)*w}
  }
  const weight=pose.state==='hit'?clamp((.22-pose.stateTime)/.06):1
  return {offset:add(offset,mul(action.offset,weight)),angle:angle+action.angle*weight}
}
