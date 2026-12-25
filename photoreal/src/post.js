import * as T from '../../vendor/three.module.min.js'
import {Pass,target} from './atmosphere.js'

const agx=T.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;','const float toneMappingExposure=1.;')

// The camera: aperture, glare inside the lens, metering, film response, grain.
export class Post {
 constructor(renderer){
  this.r=renderer
  this.scene=target(1,1,{samples:4,depthBuffer:true,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  this.focused=target(1,1)
  this.chain=[...Array(7)].map(()=>[target(1,1),target(1,1)])
  this.meters=[target(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter}),target(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter})]
  this.dof=new Pass(`
   varying vec2 uv0;
   uniform sampler2D map,zMap;uniform vec2 stepUV;uniform float focus;
   float defocus(vec2 p){
    float z=texture2D(zMap,p).r;
    if(focus<0.)return smoothstep(.055,.242,(1.-z)/.08);
    return smoothstep(.06,1.,abs(1.-focus*(1.-z)/.08));
   }
   void main(){
    float blur=defocus(uv0);
    vec4 base=texture2D(map,uv0);
    vec3 c=base.rgb;float sum=1.;
    if(blur>.02){
     float j=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
     for(int i=1;i<=28;i++){
      float a=j+2.3999632*float(i);
      vec2 uv=uv0+vec2(cos(a),sin(a))*stepUV*(sqrt(float(i)/28.)*blur);
      float w=focus<0.?1.:.05+.95*defocus(uv);
      c+=texture2D(map,uv).rgb*w;sum+=w;
     }
    }
    gl_FragColor=vec4(c/sum,1.);
   }`,{map:{value:null},zMap:{value:this.scene.depthTexture},stepUV:{value:new T.Vector2()},focus:{value:1}})
  this.down=new Pass(`
   varying vec2 uv0;uniform sampler2D map;uniform vec2 texel;uniform float first;
   vec3 s(float x,float y){return min(texture2D(map,uv0+vec2(x,y)*texel).rgb,vec3(4000.));}
   vec3 box(vec3 a,vec3 b,vec3 c,vec3 d){
    if(first<.5)return (a+b+c+d)*.25;
    vec4 w=1./(1.+vec4(max(a.r,a.g),max(b.r,b.g),max(c.r,c.g),max(d.r,d.g))*.02);
    return (a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1.));
   }
   void main(){
    vec3 a=s(-2.,2.),b=s(0.,2.),c=s(2.,2.),d=s(-2.,0.),e=s(0.,0.),f=s(2.,0.),g=s(-2.,-2.),h=s(0.,-2.),i=s(2.,-2.);
    vec3 j=s(-1.,1.),k=s(1.,1.),l=s(-1.,-1.),m=s(1.,-1.);
    vec3 v=box(j,k,l,m)*.5+(box(a,b,d,e)+box(b,c,e,f)+box(d,e,g,h)+box(e,f,h,i))*.125;
    gl_FragColor=vec4(max(v,vec3(0.)),1.);
   }`,{map:{value:null},texel:{value:new T.Vector2()},first:{value:0}})
  this.up=new Pass(`
   varying vec2 uv0;uniform sampler2D map,fine;uniform vec2 texel;uniform float spread;
   void main(){
    vec3 c=vec3(0.);
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)
     c+=texture2D(map,uv0+vec2(x,y)*texel).rgb*float((2-abs(x))*(2-abs(y)))/16.;
    gl_FragColor=vec4(mix(texture2D(fine,uv0).rgb,c,spread),1.);
   }`,{map:{value:null},fine:{value:null},texel:{value:new T.Vector2()},spread:{value:.6}})
  // Centre-weighted average of the logarithm, drifting like a camera's iris.
  this.meter=new Pass(`
   uniform sampler2D map,before;uniform float blend;
   void main(){
    float sum=0.,all=0.;
    for(int x=0;x<16;x++)for(int y=0;y<9;y++){
     vec2 p=(vec2(x,y)+.5)/vec2(16.,9.);
     float w=1.-.75*smoothstep(.1,.75,length(p-.5));
     sum+=w*log2(clamp(dot(texture2D(map,p).rgb,vec3(.2126,.7152,.0722)),1e-5,8.));all+=w;
    }
    gl_FragColor=vec4(mix(texture2D(before,vec2(.5)).r,sum/all,blend));
   }`,{map:{value:null},before:{value:null},blend:{value:1}})
  this.film=new Pass(agx+`
   varying vec2 uv0;
   uniform sampler2D map,glare,meterMap;uniform float seed,aspect,key,night;
   float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   void main(){
    vec2 v=uv0-.5;
    vec3 c=texture2D(map,uv0).rgb;
    c=mix(c,texture2D(glare,uv0).rgb,.075);
    float ev=texture2D(meterMap,vec2(.5)).r;
    // Hold back part of the correction, so that dusk still reads as dusk.
    c*=exp2(key-ev*.86);
    float r=dot(v*vec2(aspect,1.),v*vec2(aspect,1.));
    c*=1./sq2(1.+r*.23);
    // Rod vision: a trace less colour once the light has gone.
    float grey=dot(c,vec3(.2126,.7152,.0722));
    c=mix(c,vec3(grey)*vec3(.93,.99,1.1),night*.16);
    c=AgXToneMapping(c);
    // Print contrast and saturation in the log-like display encoding.
    c=pow(c,vec3(1./2.2));
    float l=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(l),c,1.16);
    c=mix(c,c*c*(3.-2.*c),.34);
    float g=hash(gl_FragCoord.xy+seed*vec2(37.,17.))+hash(gl_FragCoord.xy+seed*vec2(11.,53.)+71.)-1.;
    c+=g*(.017*(1.-.55*l));
    gl_FragColor=vec4(clamp(c,0.,1.),1.);
   }`.replace('void main(){','float sq2(float x){return x*x;}\n   void main(){'),
   {map:{value:null},glare:{value:null},meterMap:{value:null},seed:{value:0},aspect:{value:1},key:{value:-2.2},night:{value:0}})
 }
 resize(w,h){
  if(this.scene.width===w&&this.scene.height===h)return
  this.scene.setSize(w,h);this.focused.setSize(w,h)
  this.chain.forEach((pair,i)=>pair.forEach(t=>t.setSize(Math.max(2,w>>(i+1)),Math.max(2,h>>(i+1)))))
  this.cut=true
 }
 finish(camera,focus,dt,night,settle){
  const {r,scene,chain}=this,w=scene.width,h=scene.height
  let image=scene.texture
  if(focus){
   const u=this.dof.uniforms
   const aperture=focus<0?.0034*T.MathUtils.smoothstep(5.6-camera.position.y,0,2):.0036
   u.map.value=image;u.focus.value=focus;u.stepUV.value.set(aperture*h/w,aperture)
   this.dof.render(r,this.focused)
   image=this.focused.texture
  }
  let from=image,fw=w,fh=h
  chain.forEach(([t],i)=>{
   const u=this.down.uniforms
   u.map.value=from;u.texel.value.set(1/fw,1/fh);u.first.value=i===0?1:0
   this.down.render(r,t)
   from=t.texture;fw=t.width;fh=t.height
  })
  for(let i=chain.length-2;i>=0;i--){
   const u=this.up.uniforms,[fine,out]=chain[i]
   u.map.value=from;u.fine.value=fine.texture;u.texel.value.set(1/fw,1/fh)
   this.up.render(r,out)
   from=out.texture;fw=out.width;fh=out.height
  }
  const m=this.meter.uniforms
  m.map.value=chain[2][0].texture;m.before.value=this.meters[0].texture
  m.blend.value=settle||this.cut?1:1-Math.exp(-dt*1.5)
  this.meter.render(r,this.meters[1]);this.meters.reverse();this.cut=false
  const f=this.film.uniforms
  f.map.value=image;f.glare.value=from;f.meterMap.value=this.meters[0].texture
  f.seed.value=(f.seed.value+1)%97;f.aspect.value=w/h;f.night.value=night
  this.film.render(r,null)
 }
}
