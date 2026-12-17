import type { Frame } from '../view/snapshot.ts'
import type { Materials } from '../render/material.ts'
import { projection } from '../view/projection.ts'
import { panorama } from '../sphere/panorama.ts'
import { add, mul, forward, type V2 } from '../core/math.ts'

export interface Stats {
  cpu:number; gpu?:number; p95:number; steps:number; dropped:number
  draws:number; textureBytes:number; scale:number
}

export function profiler(gl:WebGL2RenderingContext) {
  const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const times:number[]=[]
  let start=0, gpu:number|undefined, query:WebGLQuery|null=null, recording=false
  return {
    begin() {
      start=performance.now()
      if (!timer) return
      if (query && gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) gpu=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6
        gl.deleteQuery(query);query=null
      }
      if (!query) {
        query=gl.createQuery()
        if (query) {gl.beginQuery(timer.TIME_ELAPSED_EXT,query);recording=true}
      }
    },
    end() {
      if (recording) {gl.endQuery(timer.TIME_ELAPSED_EXT);recording=false}
      const cpu=performance.now()-start
      if (times.length>=240) times.shift()
      times.push(cpu)
      const sorted=times.slice().sort((a,b)=>a-b)
      return {cpu,gpu,p95:sorted[Math.ceil(.95*times.length)-1]}
    },
    dispose(){if (query) gl.deleteQuery(query)},
  }
}

export function drawDebug(ctx:CanvasRenderingContext2D,mode:number,f:Frame,stats:Stats,materials:Materials) {
  const {width:w,height:h}=ctx.canvas
  ctx.save()
  ctx.strokeStyle='#60ffe3';ctx.fillStyle='#fff';ctx.font='16px monospace'
  const text=(line:string,y=24)=>{
    ctx.fillStyle='#000c';ctx.fillRect(6,y-17,ctx.measureText(line).width+14,22)
    ctx.fillStyle='#fff';ctx.fillText(line,12,y)
  }
  if (mode===1) {
    text('CPU '+stats.cpu.toFixed(2)+' ms  p95 '+stats.p95.toFixed(2)+' ms  GPU '+(stats.gpu?.toFixed(2)??'—')+' ms')
    text('Steps '+stats.steps+'  dropped '+stats.dropped+'  draws '+stats.draws+'  scale '+stats.scale+
      '  textures ~'+(stats.textureBytes/1048576).toFixed(2)+' MiB',48)
  }
  if (mode===2) {
    const points=f.level.boundary
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
    const x=Math.min(...xs),y=Math.min(...ys)
    const s=.85*Math.min(w/(Math.max(...xs)-x),h/(Math.max(...ys)-y))
    ctx.fillStyle='#000a';ctx.fillRect(0,0,w,h)
    ctx.translate(w*.05-s*x,h*.95+s*y);ctx.scale(s,-s);ctx.lineWidth=2/s
    const line=(a:V2,b:V2)=>{ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()}
    for (const wall of f.walls) if (wall.z0<1.78) line(wall.a,wall.b)
    const p:V2=[f.camera.eye[0],f.camera.eye[1]]
    ctx.strokeStyle='#ffa844'
    for (const sign of [-1,0,1]) line(p,add(p,mul(forward(f.camera.yaw+sign*f.camera.fovX/2),2)))
    for (const pos of [p,...f.targets.map(a=>a.context.xy)]) {
      ctx.beginPath();ctx.arc(...pos,.28,0,2*Math.PI);ctx.stroke()
    }
  }
  if (mode===5) {
    const p=projection(f.camera)
    f.targets.forEach(({meshes,context:a},i)=>{
      text(a.id+'  β '+a.beta.toFixed(3)+'  γ '+a.gamma.toFixed(3)+'  phase '+a.phase.toFixed(2),24+i*24)
      for (const m of meshes) for (let k=0;k<m.indices.length;k+=3) {
        ctx.beginPath()
        for (let j=k;j<k+3;j++) {
          const q=p.project(m.points[m.indices[j]])
          if (q) ctx.lineTo(q[0]*w/f.camera.width,q[1]*h/f.camera.height)
        }
        ctx.closePath();ctx.stroke()
      }
    })
  }
  if (mode===6) {
    const hit=f.shot.hit
    text('Frame '+f.frame+'  tick '+f.tick+'  '+(hit?hit.id+' '+(hit.zone??'')+' '+hit.distance.toFixed(3)+' m':'—'))
  }
  if (mode===9) {
    const pano=panorama(f,materials)
    const layer=document.createElement('canvas')
    layer.width=pano.width;layer.height=pano.height
    const data=new ImageData(layer.width,layer.height)
    data.data.set(pano.color)
    pano.outline.forEach((v,i)=>{
      if (v&1) data.data.set([0,255,255,255],4*i)
      else if (v&2) data.data[4*i]=255
    })
    layer.getContext('2d')!.putImageData(data,0,0)
    const size=Math.min(w,2*h)
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h)
    ctx.drawImage(layer,(w-size)/2,(h-size/2)/2,size,size/2)
  }
  ctx.restore()
}
