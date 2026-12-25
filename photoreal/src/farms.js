import * as T from '../../vendor/three.module.min.js'

// Survey the terrain around each farmstead before laying out its yard.
function survey(height,x,z) {
  let best=Infinity, point=[x,z]
  for(let i=-54;i<=54;i+=6) for(let j=-54;j<=54;j+=6){
    const y=height(x+i,z+j)
    let score=Math.hypot(i,j)*.035+Math.max(0,5-y)*3
    for(const a of [-15,0,15]) for(const b of [-12,0,12]){
      const h=height(x+i+a,z+j+b)
      score+=Math.abs(y-h)*.16+Math.max(0,2-h)*5
    }
    if(score<best){point=[x+i,z+j];best=score}
  }
  return point
}

const vertex = `
attribute vec3 surface, detail;
varying vec3 P,C,D,N;
void main(){
 P=position;D=detail;N=normal;
 C=pow(surface,vec3(2.2))*.7;C=mix(C,vec3(dot(C,vec3(.3,.6,.1))),.34);
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const fragment = `
varying vec3 P,C,D,N;
void main(){
 vec3 albedo=C,n=normalize(N);
 if(D.z>.5&&D.z<2.5){
   vec2 q=D.z<1.5 ? D.xy*vec2(4.,3.2) : D.xy*vec2(4.,.3);
   q.x+=.5*floor(q.y);
   vec2 f=fract(q);
   float t=(D.z<1.5?.22:.06)*f.y+.1*sin(f.x*6.28);
   albedo*=1.+2.*(t-.085)*(1.-smoothstep(.2,.82,fwidth(q.x)+fwidth(q.y)));
 }
 albedo*=.72+.5*ns(P.xz*1.4+P.y*2.);
 vec3 light=irradiance(n)*.8+sunLow*sunlight(P,3.)*max(0.,dot(n,sun));
 vec3 c=albedo*light/PI;
 // Lamps behind the panes hold their output while the daylight fades.
 if(D.z>2.5)c=vec3(1.,.47,.16)*.085+clearSky(reflect(normalize(P-cameraPosition),n),sun)*.05;
 gl_FragColor=vec4(mist(c,P),1.);
}`

const cream=[.9,.813,.681], ochre=[.854,.66,.46], brick=[.59,.29,.175]
const oak=[.26,.162,.109], plank=[.37,.227,.162], stone=[.534,.465,.434]
const green=[.18,.29,.225], slate=[.28,.302,.327], dark=[.126,.093,.08]

export function farms(mesh,height,ao) {
  const built=[]
  const sites=[[225,-285],[-120,-385],[-345,115]].map(([x,z])=>survey(height,x,z))
  for(let site=0;site<sites.length;site++){
    const [X,Z]=sites[site],angle=[.218,-.357,1.214][site]
    const positions=[],normals=[],surfaces=[],details=[]
    let X0,Z0,Y0,C,S
    const cs=Math.cos(angle),sn=Math.sin(angle)
    function place(x,z,a=0){
      X0=X+x*cs-z*sn
      Z0=Z+x*sn+z*cs
      C=Math.cos(angle+a);S=Math.sin(angle+a)
      Y0=height(X0,Z0)
    }
    function ground(x,z){return height(X0+x*C-z*S,Z0+x*S+z*C)-Y0}
    // Bake elongated penumbrae into the landscape's woodland occlusion map.
    function shadow(w,d,h,a){
      if(!ao)return
      ao.save()
      const {width,height}=ao.canvas
      ao.setTransform(width/2400,0,0,height/2400,width*.5,height*.5)
      ao.translate(X0,Z0)
      for(let j=0;j<=16;j++){
        const t=j/16
        ao.save()
        ao.translate(-.32*h*t*2.7,h*t*2.7)
        ao.rotate(a+angle)
        ao.fillStyle='rgba(0,0,0,'+(.22-.115*t)+')'
        ao.fillRect(-w*.54,-d*.54,w*1.08,d*1.08)
        ao.restore()
      }
      ao.restore()
    }
    function face(points,normal,color,kind=0){
      const [a,b,c]=normal, l=Math.hypot(a,b,c)
      for(const i of points.length===4?[0,1,2,2,3,0]:[0,1,2]){
        const [x,y,z]=points[i]
        positions.push(X0+x*C-z*S,y+Y0,Z0+x*S+z*C)
        normals.push((a*C-c*S)/l,b/l,(a*S+c*C)/l)
        surfaces.push(...color)
        details.push(Math.abs(a)>.9?z:x,y,kind)
      }
    }
    function box(x,z,w,d,y,h,color,kind=0) {
      const l=x-w*.5,r=x+w*.5,f=z+d*.5,b=z-d*.5,t=y+h
      for(const s of [-1,1]){
        const u=x+s*w*.5,v=z+s*d*.5
        face([[l,y,v],[r,y,v],[r,t,v],[l,t,v]],[0,0,s],color,kind)
        face([[u,y,b],[u,y,f],[u,t,f],[u,t,b]],[s,0,0],color,kind)
      }
      face([[l,t,b],[l,t,f],[r,t,f],[r,t,b]],[0,1,0],color,kind)
    }
    function pane(x,z,s,y,lit,shutter){
      const panel=(x1,y1,w,h,offset,color,kind=0)=>{
        const z1=z+s*offset
        face([[x1-w/2,y1,z1],[x1+w/2,y1,z1],[x1+w/2,y1+h,z1],
          [x1-w/2,y1+h,z1]],[0,0,s],color,kind)
      }
      panel(x,y-.05,1.36,1.64,.04,dark)
      panel(x,y,1.19,1.46,.06,slate,lit?3:0)
      for(const a of [-1,1])panel(x+a*.919,y,.467,1.55,.07,shutter,2)
      panel(x,y,.086,1.5,.09,oak)
      panel(x,y+.86,1.19,.079,.09,oak)
      box(x,z+s*.105,1.57,.251,y-.131,.13,stone)
    }
    function building(x,z,a,w,d,h,pitch,walls,roof,barn=false) {
      place(x,z,a)
      shadow(w,d,h+.6*pitch,a)
      const W=w/2,D=d/2, R=D+.49, E=W+.43
      Y0+=Math.max(0,...[-W,W].flatMap(u=>[-D,D].map(v=>ground(u,v))))+.14
      box(0,0,w+.18,d+.18,-7,7.23,stone)
      box(0,0,w,d,.19,h-.19,walls,barn?2:0)
      const ridge=h+pitch
      for(const s of [-1,1]){
        face([[s*W,h,-D],[s*W,ridge,0],[s*W,h,D]],[s,0,0],walls,barn?2:0)
        face([[-E,ridge+.16,0],[E,ridge+.16,0],[E,h-.14,s*R],[-E,h-.14,s*R]],
          [0,R,s*(pitch+.3)],roof,1)
        box(0,s*R,E*2,.124,h-.345,.22,oak)
        for(const t of [-1,1])
          face([[t*E,ridge+.16,0],[t*E,h-.14,s*R],[t*E,h-.375,s*R],[t*E,ridge-.13,0]],
            [t,0,0],oak)
        // Shadow under eaves and gable vent.
        box(0,s*D,w,.094,h-.343,.34,oak)
        box(s*W,0,.098,1.12,h+.34,.893,dark)
        for(let i=-2;i<=2;i++)
          box(s*(W+.071),0,.05,1.177,h+.78+i*.165,.06,plank)
        if(barn){
          box(0,s*D,w*.33,.11,0,h*.82,dark)
          for(const j of [-1,1])
            box(j*w*.08,s*(D+.095),w*.15,.148,.02,h*.77,oak,2)
          for(const j of [-.47,-.28,-.175,.175,.28,.47])
            box(w*j,s*(D+.061),.18,.19,.13,h-.22,dark)
        } else {
          box(0,s*(D+.032),1.685,.099,.206,2.52,oak,2)
          box(0,s*(D+.19),2.18,.52,2.726,.127,plank)
          for(let j=0;j<3;j++)
            box(0,s*(D+.38*j+.23),2.22,.41,-1,1.23-j*.14,stone)
          for(let i=-2;i<=2;i++){
            const offset=i*w*.193
            if(i!==0)pane(offset,s*D,s,.84,(site+i+s)%3!==0,green)
            if(h>5.6)pane(offset,s*D,s,3.737,(site+s-i)%2!==0,oak)
          }
        }
      }
      box(0,0,E*2,.227,ridge+.087,.16,roof)
      if(!barn){
        const x=-W*.57
        box(x,-.61,.835,.94,ridge-.86,2.31,stone)
        box(x,-.61,1.026,1.11,ridge+1.285,.192,brick)
        for(const b of [-.187,.187])
          box(x+b,-.61,.268,.31,ridge+1.47,.38,oak)
      }
    }
    if(site===1){
      building(-7,-3,Math.PI/2,15,7,5.1,3.65,cream,slate)
      place(-7,5)
      shadow(4.65,4.65,13.2,0)
      box(0,0,4.58,4.58,-5,15.95,cream)
      box(0,0,4.92,4.92,8.074,.27,stone)
      box(0,0,5.22,5.22,10.82,.33,oak)
      for(const s of [-1,1]){
        box(0,s*2.293,1.299,.073,8.75,1.84,dark)
        box(s*2.293,0,.073,1.299,8.75,1.84,dark)
        face([[-2.63,11.14,s*2.63],[2.63,11.14,s*2.63],[0,18,0]],[0,.37,s],green,1)
        face([[s*2.63,11.14,-2.63],[s*2.63,11.14,2.63],[0,18,0]],[s,.37,0],green,1)
      }
      box(0,0,.134,.134,17.92,1.55,dark)
      box(0,0,.75,.14,18.947,.11,dark)
      building(9,3,.163,13,6.6,3.79,2.27,ochre,brick)
    } else {
      building(-6,-6,0,16.9,8.41,site===0?6.41:4.08,3.13,site===0?cream:ochre,brick)
      building(12,1,1.604,18.6,9,4.91,3.19,plank,site===0?slate:brick,true)
      if(site===0)building(-13,10,.08,12,5.78,3.47,2.158,oak,brick,true)
    }
    // A timber fence follows the slope. The gate faces the lake.
    place(0,0)
    for(const [x,z,n,dx,dz] of [[-21,-11,8,0,3.16],[20,-12,9,0,3.14],
      [-21,16,6,3.046,0],[6,16,5,2.8,0],[-18,-14,12,3,0]]){
      for(let j=0;j<n;j++){
        const u=x+dx*j,v=z+dz*j,y=ground(u,v)
        box(u,v,.153,.177,y-.4,1.686,plank)
        if(j===0)continue
        const base=ground(u-dx,v-dz)
        for(const h of [.49,1.009])
          face([[u-dx,base+h,v-dz],[u,y+h,v],[u,y+h+.125,v],[u-dx,base+h+.125,v-dz]],
            [dz,0,-dx],oak)
      }
    }
    const geometry=new T.BufferGeometry()
    for(const [key,values] of Object.entries({position:positions,normal:normals,surface:surfaces,detail:details}))
      geometry.setAttribute(key,new T.Float32BufferAttribute(values,3))
    mesh(geometry,vertex,fragment)
    built.push(geometry)
  }
  return built
}
