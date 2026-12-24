import * as T from '../vendor/three.module.min.js'

// Tracking shots focus on the bird. At the waterside only the nearest
// reeds go soft. Bypass the aperture pass for distant aerial compositions.
export class Lens {
 constructor(){
  const target=this.target=new T.WebGLRenderTarget(1,1,{samples:4,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  this.scene=new T.Scene()
  this.cam=new T.OrthographicCamera(-1,1,1,-1,0,1)
  this.u={colorMap:{value:target.texture},zMap:{value:target.depthTexture},stepUV:{value:new T.Vector2()},focus:{value:1}}
  const shader=new T.ShaderMaterial({uniforms:this.u,depthTest:false,depthWrite:false,vertexShader:`
   varying vec2 coord;
   void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
  `,fragmentShader:`
   varying vec2 coord;
   uniform sampler2D colorMap,zMap;
   uniform vec2 stepUV;
   uniform float focus;
   float defocus(vec2 p){
    float z=texture2D(zMap,p).r;
    if(focus<0.)return smoothstep(.055,.242,(1.-z)/.08);
    return smoothstep(.115,1.,abs(1.-focus*(1.-z)/.08));
   }
   void main(){
    float blur=defocus(coord);
    vec3 base=texture2D(colorMap,coord).rgb;
    vec3 c=base;
    float sum=1.;
    if(blur>.025){
     vec2 v=vec2(1.,0.);
     for(int i=1;i<=12;i++){
      v=mat2(-.73737,.67549,-.67549,-.73737)*v;
      vec2 uv=coord+v*stepUV*(sqrt(float(i)/12.)*blur);
      float weight=focus<0.?1.:.06+.94*defocus(uv);
      vec3 s=texture2D(colorMap,uv).rgb;
      weight*=1.+.45*smoothstep(.72,1.,s.g);
      c+=s*weight;sum+=weight;
     }
    }
    gl_FragColor=vec4(c/sum,1.);
   }`})
  this.scene.add(new T.Mesh(new T.PlaneGeometry(2,2),shader))
 }
 draw(r,scene,camera,focus){
  const w=r.domElement.width,h=r.domElement.height
  const t=this.target
  t.setSize(w,h)
  const aperture=focus<0?.0032*T.MathUtils.smoothstep(5.6-camera.position.y,0,2):.0029
  this.u.stepUV.value.set(aperture*h/w,aperture)
  this.u.focus.value=focus
  r.setRenderTarget(t);r.render(scene,camera);r.setRenderTarget(null)
  r.render(this.scene,this.cam)
 }
}
