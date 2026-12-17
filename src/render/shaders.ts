export const vertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec4 coords;
layout(location=2) in vec3 normal;
layout(location=3) in vec3 tangent;
layout(location=4) in vec3 params;
uniform vec3 eye, R, F, U;
uniform vec4 projection;
out vec3 P;
out vec4 uv;
flat out vec3 N, T, properties;
void main(){
  vec3 q=point-eye;
  float d=dot(q,F);
  gl_Position=vec4(dot(q,R)*projection.x,dot(q,U)*projection.y,
                   projection.z*d-projection.w,d);
  P=point; uv=coords; N=normal; T=tangent; properties=params;
}`

export const fragment = `#version 300 es
precision highp float;
in vec3 P;
in vec4 uv;
flat in vec3 N,T,properties;
uniform vec3 eye,F,tintA,tintB;
uniform sampler2D albedoA,albedoB,normalA,normalB,packedA,packedB;
uniform sampler2D actorBuffer;
uniform bool opaqueA,opaqueB,flash;
uniform int debugMode,pass,lightCount,wallCount,footCount;
uniform vec4 lights[8],colors[8],walls[48];
uniform vec2 heights[48],feet[16];
uniform float farClip;
out vec4 result;

float wedge(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
bool shadow(vec3 delta){
  for(int i=0;i<48;i++){
    if(i>=wallCount) break;
    vec2 edge=walls[i].zw-walls[i].xy, q=walls[i].xy-P.xy;
    float den=wedge(delta.xy,edge);
    if(abs(den)<0.000001) continue;
    float t=wedge(q,edge)/den, u=wedge(q,delta.xy)/den;
    float z=P.z+t*delta.z;
    if(t>0.0001 && t<0.9999 && u>=0.0 && u<=1.0 && z>=heights[i].x && z<=heights[i].y) return true;
  }
  return false;
}
vec3 direct(vec3 delta,float radius,vec3 power,vec3 n,vec3 v,vec3 base,vec2 rm){
  float r2=dot(delta,delta);
  vec3 l=delta*inversesqrt(max(r2,0.000001));
  float diffuse=max(dot(n,l),0.0);
  vec3 h=(l+v)*inversesqrt(max(dot(l+v,l+v),0.000001));
  float spec=pow(max(dot(n,h),0.0),mix(140.0,4.0,rm.x))*(1.0-rm.x);
  float fade=max(0.0,1.0-r2/(radius*radius));
  return power*fade*fade/max(r2,0.04)*step(0.00001,diffuse)*
    (base*diffuse*(1.0-rm.y)+mix(vec3(0.04),base,rm.y)*spec);
}
vec4 diagnostic(){
  uint depth=uint(clamp(dot(P-eye,F)/farClip,0.0,1.0)*16777215.0);
  return vec4(float(depth>>16u),float((depth>>8u)&255u),float(depth&255u),properties.z)/255.0;
}
void main(){
  if(pass==4){
    vec4 actor=texelFetch(actorBuffer,ivec2(gl_FragCoord.xy),0);
    if(actor.a<0.5) discard;
    result=debugMode==13?diagnostic():vec4(actor.rgb/actor.a,1.0);
    return;
  }
  float w=properties.x;
  vec4 a=texture(albedoA,uv.xy), b=texture(albedoB,uv.zw);
  if(opaqueA) a.a=1.0;
  else a.a=textureLod(albedoA,uv.xy,0.0).a;
  if(opaqueB) b.a=1.0;
  else b.a=textureLod(albedoB,uv.zw,0.0).a;
  float mask=mix(a.a,b.a,w), alpha=mask*properties.y;
  if(alpha<=0.0 || (pass==0 && alpha<0.5) || (pass==1 && alpha>=0.5)) discard;
  if(pass==0) alpha=1.0;
  vec3 base=mix(a.rgb*a.a*tintA,b.rgb*b.a*tintB,w)/max(mask,0.00001);
  vec4 data=mix(texture(packedA,uv.xy),texture(packedB,uv.zw),w);
  vec3 ts=mix(texture(normalA,uv.xy).xyz,texture(normalB,uv.zw).xyz,w)*2.0-1.0;
  vec3 v=normalize(eye-P);
  vec3 bitangent=abs(N.z)>0.5?vec3(0,1,0):vec3(0,0,-1);
  vec3 n=normalize(T*ts.x+bitangent*ts.y+(dot(N,v)<0.0?-N:N)*max(ts.z,0.001));
  vec3 color=base*(0.16*data.r+data.a);
  for(int i=0;i<8;i++){
    if(i>=lightCount) break;
    vec3 d=lights[i].xyz-P;
    if(dot(d,d)<lights[i].w*lights[i].w && !shadow(d))
      color+=direct(d,lights[i].w,colors[i].rgb*colors[i].a,n,v,base,data.gb);
  }
  if(flash) color+=direct(eye-P,18.0,vec3(24.0)*smoothstep(0.927184,0.978148,dot(-v,F)),n,v,base,data.gb);
  if(N.z>0.5) for(int i=0;i<16;i++){
    if(i>=footCount) break;
    vec2 q=P.xy-feet[i];
    color*=1.0-0.45*exp(-dot(q,q)*65.0);
  }
  if(debugMode==3) color=vec3(dot(P-eye,F)/farClip);
  if(debugMode==4) color=vec3(fract(uv.xy),0.0);
  if(debugMode==6) color=fract(properties.z*vec3(0.617,0.331,0.123));
  if(debugMode==8) color=base;
  if(debugMode==10) color=n*0.5+0.5;
  if(debugMode==11) color=vec3(data.r);
  if(debugMode==12) color=base*data.a;
  if(debugMode==13 && pass!=3){
    result=diagnostic();
    return;
  }
  result=vec4(color*alpha,alpha);
}`

export const screenVertex=`#version 300 es
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.0-1.0,0,1);
}`

export const screenFragment=`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D scene;
uniform bool raw;
out vec4 result;
void main(){
  vec4 c=texture(scene,uv);
  result=raw?c:vec4(mix(c.rgb*12.92,1.055*pow(c.rgb,vec3(1.0/2.4))-0.055,
                         step(vec3(0.0031308),c.rgb)),1.0);
}`
