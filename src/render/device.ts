import { projection } from '../view/projection.ts'
import { LIGHT } from '../world/level.ts'
import type { Frame } from '../view/snapshot.ts'
import { surfaces, type Surface } from './geometry.ts'
import { validateMaterials, type Materials, type Pixels } from './material.ts'
import { vertex, fragment, screenVertex, screenFragment } from './shaders.ts'

type GL = WebGL2RenderingContext

function program(gl:GL,vs:string,fs:string) {
  const p=gl.createProgram()!
  try {
    for (const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]] as const) {
      const shader=gl.createShader(type)!
      gl.shaderSource(shader,source)
      gl.compileShader(shader)
      gl.attachShader(p,shader)
      gl.deleteShader(shader)
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader)??'Shader')
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)??'Link')
    return p
  } catch (e) {gl.deleteProgram(p);throw e}
}

function texture(gl:GL,p:Pixels,srgb:boolean,repeat:boolean) {
  const t=gl.createTexture()!, target=gl.TEXTURE_2D
  gl.bindTexture(target,t)
  gl.texImage2D(target,0,srgb?gl.SRGB8_ALPHA8:gl.RGBA8,p.width,p.height,0,gl.RGBA,gl.UNSIGNED_BYTE,p.data)
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE)
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE)
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.generateMipmap(target)
  return t
}

interface Batch { a:string; b:string; pass:number; start:number; count:number }
const pixel=(...values:number[]):Pixels=>({width:1,height:1,data:new Uint8Array(values)})
const flat=pixel(128,128,255,255), defaults=pixel(255,200,0,0)

export function createDevice(canvas:HTMLCanvasElement,materials:Materials) {
  validateMaterials(materials)
  const context=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:false})
  if (!context) throw new Error('WebGL2 unavailable')
  const gl:GL=context
  const scene=program(gl,vertex,fragment), output=program(gl,screenVertex,screenFragment)
  const buffer=gl.createBuffer(), vao=gl.createVertexArray()
  const fbo=gl.createFramebuffer(), depth=gl.createRenderbuffer(), color=gl.createTexture()
  const actorFbo=gl.createFramebuffer(), actorColor=gl.createTexture()
  const maps=new Map<string,WebGLTexture[]>()
  const locations=new Map<string,WebGLUniformLocation|null>()
  const loc=(name:string)=>{
    if (!locations.has(name)) locations.set(name,gl.getUniformLocation(scene,name))
    return locations.get(name)!
  }
  const raw=gl.getUniformLocation(output,'raw')
  let width=0,height=0,bytes=0,disposed=false
  function dispose() {
    if (disposed) return
    disposed=true
    gl.useProgram(null)
    for (const list of maps.values()) for (const t of list) gl.deleteTexture(t)
    gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteFramebuffer(fbo)
    gl.deleteTexture(color);gl.deleteRenderbuffer(depth)
    gl.deleteFramebuffer(actorFbo);gl.deleteTexture(actorColor)
    gl.deleteProgram(scene);gl.deleteProgram(output)
  }
  try {
    gl.useProgram(scene)
    gl.uniform1i(loc('actorBuffer'),6)
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    let offset=0
    for (const [i,n] of [3,4,3,3,3].entries()) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,n,gl.FLOAT,false,64,offset)
      offset+=n*4
    }
    const max=gl.getParameter(gl.MAX_TEXTURE_SIZE)
    for (const [id,m] of materials) {
      const list:WebGLTexture[]=[]
      maps.set(id,list)
      for (const p of [m.albedo,m.normal??flat,m.packed??defaults]) {
        if (p.width>max || p.height>max) throw new Error('Texture too large '+id)
        list.push(texture(gl,p,list.length===0,!!m.repeat))
        bytes+=p.data.byteLength*4/3
      }
    }
    for (const [i,key] of ['albedoA','normalA','packedA','albedoB','normalB','packedB'].entries())
      gl.uniform1i(loc(key),i)
    if (gl.getError()!==gl.NO_ERROR) throw new Error('Texture upload failed')
  } catch(e) {dispose();throw e}

  function resize(w:number,h:number) {
    if (w===width && h===height) return
    gl.bindTexture(gl.TEXTURE_2D,color)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0)
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth)
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete framebuffer')
    gl.bindFramebuffer(gl.FRAMEBUFFER,actorFbo)
    gl.bindTexture(gl.TEXTURE_2D,actorColor)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,actorColor,0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete actor buffer')
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
    width=w; height=h
  }

  function bind(key:string,slot:number) {
    const m=materials.get(key), list=maps.get(key)
    if (!m || !list) throw new Error('Missing material '+key)
    for (const [i,t] of list.entries()) {
      gl.activeTexture(gl.TEXTURE0+3*slot+i);gl.bindTexture(gl.TEXTURE_2D,t)
    }
    gl.uniform3fv(loc(slot?'tintB':'tintA'),m.tint??[1,1,1])
    gl.uniform1i(loc(slot?'opaqueB':'opaqueA'),Number(!m.mode || m.mode==='opaque'))
  }

  function render(frame:Frame,debug=0) {
    if (disposed || gl.isContextLost()) throw new Error('WebGL2 device unavailable')
    const camera=frame.camera, p=projection(camera), {lights}=frame.level
    const blockers=frame.walls.filter(w=>w.flags&LIGHT)
    const feet=frame.targets.flatMap(p=>p.context.feet.filter(f=>f!==null))
    if (lights.length>8 || lights.length && blockers.length>48 || feet.length>16)
      throw new RangeError('Lighting limits: 8 lights, 48 blockers, 16 contacts')
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
    resize(camera.width,camera.height)
    gl.viewport(0,0,width,height)
    gl.disable(gl.DITHER);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true);gl.depthFunc(gl.LESS)
    gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.useProgram(scene)
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.uniform3fv(loc('eye'),camera.eye)
    for (const name of ['R','F','U'] as const) gl.uniform3fv(loc(name),p[name])
    gl.uniform4f(loc('projection'),2*p.f/width,2*p.f/height,p.A,p.B)
    gl.uniform1f(loc('farClip'),camera.far)
    gl.uniform1i(loc('debugMode'),debug)
    gl.uniform1i(loc('flash'),Number(frame.light))
    gl.uniform1i(loc('lightCount'),lights.length)
    gl.uniform1i(loc('footCount'),feet.length)
    if (feet.length) gl.uniform2fv(loc('feet[0]'),feet.flat())
    if (lights.length) {
      gl.uniform4fv(loc('lights[0]'),lights.flatMap(l=>[...l.xy,l.z,l.radius]))
      gl.uniform4fv(loc('colors[0]'),lights.flatMap(l=>[...l.color??[1,1,1],l.intensity??8]))
      gl.uniform1i(loc('wallCount'),blockers.length)
      if (blockers.length) {
        gl.uniform4fv(loc('walls[0]'),blockers.flatMap(w=>[...w.a,...w.b]))
        gl.uniform2fv(loc('heights[0]'),blockers.flatMap(w=>[w.z0,w.z1]))
      }
    }
    const ids=[''], data:number[]=[], batches:Batch[]=[]
    const transparent:{s:Surface;distance:number;pass:number}[]=[]
    function submit(s:Surface,pass:number) {
      let id=ids.indexOf(s.id)
      if (id<0) id=ids.push(s.id)-1
      let batch=batches[batches.length-1]
      if (!batch || batch.a!==s.material || batch.b!==s.next || batch.pass!==pass) {
        batch={a:s.material,b:s.next,start:data.length/16,count:0,pass}
        batches.push(batch)
      }
      for (const k of s.indices) data.push(...s.points[k],...s.uv[k],...s.uvNext[k],...s.normal,
        ...s.tangent,s.blend,s.opacity,id)
      batch.count+=s.indices.length
    }
    const actors=new Map<string,Surface[]>()
    for (const s of surfaces(frame)) {
      if (s.actor) {
        if (!actors.has(s.id)) actors.set(s.id,[])
        actors.get(s.id)!.push(s)
        continue
      }
      const mode=materials.get(s.material)?.mode??'opaque'
      if (mode!=='blend' || debug===13) submit(s,0)
      if ((mode!=='opaque' || s.opacity<1 || materials.get(s.next)?.mode==='cutout') && debug!==13) {
        const distance=s.points.reduce((sum,v)=>sum+Math.hypot(v[0]-camera.eye[0],v[1]-camera.eye[1],v[2]-camera.eye[2]),0)/s.points.length
        transparent.push({s,distance,pass:mode==='blend'?2:1})
      }
    }
    for (const layers of actors.values()) {
      for (const s of layers) submit(s,3)
      // Reuse the projected geometry to recover perspective depth on the composite.
      for (const s of layers) submit(s,4)
    }
    transparent.sort((a,b)=>b.distance-a.distance).forEach(({s,pass})=>submit(s,pass))
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STREAM_DRAW)
    let previous=-1
    for (const batch of batches) {
      if (batch.pass===3 && previous!==3) {
        gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,null)
        gl.bindFramebuffer(gl.FRAMEBUFFER,actorFbo)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.disable(gl.DEPTH_TEST)
      } else if (batch.pass===4 && previous!==4) {
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
        gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,actorColor)
        gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND)
      }
      if (batch.pass>0 && batch.pass<4) {
        gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
      }
      previous=batch.pass
      gl.uniform1i(loc('pass'),batch.pass)
      bind(batch.a,0);bind(batch.b,1)
      gl.drawArrays(gl.TRIANGLES,batch.start,batch.count)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height)
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(true)
    gl.useProgram(output);gl.bindVertexArray(null)
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,color)
    gl.uniform1i(raw,Number(debug!==0))
    gl.drawArrays(gl.TRIANGLES,0,3)
    return {ids,draws:batches.length+1,textureBytes:Math.ceil(bytes)}
  }
  return {render,dispose}
}
