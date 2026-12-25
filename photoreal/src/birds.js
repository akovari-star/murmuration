import * as T from '../../vendor/three.module.min.js'

// One unit = half a wingspan. The bird faces -Z, with its back towards +Y.
// Feather vanes, coverts and the supporting wing share one deformation field.
const tau = Math.PI * 2, {sin, cos, abs} = Math
const ink = [30,29,34], copper = [113,79,49], midnight = [31,36,47]
const scale = (c, a) => c.map(channel => channel * a)
const blend = (c, d, a) => c.map((channel, i) => channel + (d[i] - channel) * a)

export function model(level = 3, eagle = false) {
  const pos = [], norm = [], pigment = [], type = [], index = [], plume = []
  const fine = level === 3, close = level >= 2
  const mantle = eagle ? copper : midnight
  const flight = eagle ? [69,54,49] : [50,46,46]
  const trim = eagle ? [179,131,84] : [181,163,126]
  // Part numbers: torso, wing, tail, glass, bill, attached foot, prey.
  function v(x,y,z,c,part=0,nx=0,ny=1,nz=0,u=0,t=0,age=0) {
    pos.push(x,y,z)
    pigment.push(c[0]/255,c[1]/255,c[2]/255)
    norm.push(nx,ny,nz)
    if(fine)plume.push(u,t,age)
    return type.push(part)-1
  }
  function quad(a,b,c,d){ index.push(a,b,d,b,c,d) }
  function strip(rows) {
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1], b=rows[i]
      for(let j=1;j<b.length;j++) quad(a[j-1],b[j-1],b[j],a[j])
    }
  }

  // Elliptical sections in (z, centre y, lateral radius, vertical radius)
  function loft(table,sides,part=0,cx=0) {
    strip(table.map(([z,y,w,h,top,bottom=top],i)=>{
      const row=[], a=table[Math.max(0,i-1)], b=table[Math.min(table.length-1,i+1)]
      if(w+h<1e-8){
        const pole=v(cx,y,z,blend(top,bottom,.5),part,0,0,i===0?-1:1)
        return new Array(sides+1).fill(pole)
      }
      for(let j=0;j<sides;j++){
        const angle=tau*j/sides, X=sin(angle), Y=cos(angle)
        const slope=-(X*X*(b[2]-a[2])+Y*Y*(b[3]-a[3])+Y*(b[1]-a[1]))/(b[0]-a[0])
        row.push(v(cx+X*w,y+Y*h,z,blend(top,bottom,.5-.5*Y),part,X,Y,slope))
      }
      row.push(row[0])
      return row
    }))
  }
  function glob(x,y,z,w,h,d,c,part) {
    const sections=[]
    for(let i=0;i<=6;i++){
      const a = i*Math.PI/6
      sections.push([z-d*cos(a),y,w*sin(a),h*sin(a),c])
    }
    loft(sections,10,part,x)
  }

  // The finest mesh carries a continuous contoured skull, neck, breast and rump.
  if(close) {
    const neck = eagle ? [171,118,62] : [31,49,55]
    const breast = eagle ? [84,55,40] : [37,34,41]
    const dorsal = eagle ? [95,68,46] : [29,37,43]
    const table = eagle ? [
      [-.339,.023,.017,.016,copper],[-.317,.033,.039,.037,copper],
      [-.284,.034,.054,.051,neck],[-.243,.032,.057,.049,neck],
      [-.211,.022,.053,.045,neck,copper],[-.15,.011,.067,.059,copper,breast],
      [-.096,.001,.083,.074,dorsal,breast],[-.018,-.003,.086,.076,dorsal,breast],
      [.067,-.005,.074,.061,dorsal,breast],[.17,-.009,.055,.038,copper,breast],
      [.224,-.017,.033,.02,ink],[.254,-.014,.002,.003,ink]
    ] : [
      [-.398,.017,.022,.021,ink],[-.375,.027,.052,.044,midnight],
      [-.342,.038,.071,.068,neck],[-.308,.041,.078,.073,neck],
      [-.274,.036,.078,.072,neck,breast],[-.226,.022,.081,.079,neck,breast],
      [-.173,.006,.094,.095,dorsal,breast],[-.093,-.002,.105,.112,dorsal,breast],
      [-.004,-.007,.107,.115,dorsal,breast],[.085,-.009,.101,.099,dorsal,breast],
      [.154,-.009,.084,.076,dorsal,breast],[.221,-.009,.067,.049,dorsal,breast],
      [.269,-.008,.044,.029,ink],[.295,-.009,.007,.004,ink]
    ]
    loft(table,fine?24:8)
    if(fine){
      // Scapulars and mantle plumage hug the fusiform back. Work from
      // rump to neck so successive ranks overlap towards the tail.
      for(let j=0;j<9;j++){
        const z0=(eagle?.108:.134)-j*(eagle?.045:.054)
        const color=j>=6?neck:dorsal
        for(let i=-5;i<=5;i++){
          const angle=(i+.45*(j%2))*.235
          const fleck=.5+.5*cos(j*71+i*37)
          strip([[0,.13],[.58,.151],[.91,.083],[1,.003]].map(([t,w])=>{
            const z=z0+t*(eagle?.091:.105)+.012*fleck-.016*angle*angle
            let k=1
            while(k<table.length-1&&table[k][0]<z)k++
            const a=table[k-1], b=table[k]
            const [,y,rx,ry]=blend(a.slice(0,4),b,(z-a[0])/(b[0]-a[0]))
            const camber=(eagle?.006:.008)*t
            const tint=blend(scale(color,.84+.29*fleck),trim,t===1?.69*fleck:0)
            return [-1,0,1].map(side=>{
              const theta=angle*(1.-t*.093)+side*w
              const X=sin(theta),Y=cos(theta), h=camber*(1.-.24*abs(side))
              return v(X*(rx+h),y+Y*(ry+h),z,scale(tint,side===0?1.19:.91),0,
                X+.16*side,Y,(a[3]-b[3])/(b[0]-a[0])+.07,side,t,.3+.5*fleck)
            })
          }))
        }
      }
    }
    const gold = eagle ? [203,142,54] : [220,164,76]
    loft(eagle?[
      [-.408,.009,.002,.003,ink],[-.404,.021,.006,.015,ink],
      [-.398,.031,.011,.017,ink],[-.384,.036,.018,.018,[64,54,44]],
      [-.361,.034,.023,.022,[106,85,58]],[-.339,.031,.029,.023,gold],[-.294,.023,.039,.019,gold]
    ]:[
      [-.52,.009,.001,.002,[94,63,38]],[-.456,.013,.011,.012,gold],
      [-.388,.015,.024,.021,gold],[-.35,.009,.032,.026,[140,96,60]]
    ],fine?12:5,4)
    if(fine){
      for(const s of [-1,1]){
        const x=s*(eagle?.048:.069), y=eagle?.041:.047, z=eagle?-.298:-.343
        const r=eagle?.0098:.0145
        glob(x,y,z,r*.52,r,r,eagle?gold:[91,66,41],4)
        glob(x+s*r*.28,y,z,r*.46,r*.79,r*.78,[12,9,10],3)
        glob(x+s*r*.69,y+r*.25,z-r*.24,r*.087,r*.133,r*.133,[255,249,217],3)
        if(eagle){
          glob(x,y+.008,z-.005,.008,.004,.024,[122,76,41],4)
          // Feathered tarsi and curled feet. A flexion at the hip lowers them during a catch.
          glob(s*.047,-.057,.07,.029,.039,.079,copper,5)
          loft([[.1,-.068,.011,.009,gold],[.149,-.081,.008,.01,gold],
            [.171,-.08,.012,.009,gold]],8,5,s*.044)
          for(let t=-1;t<=1;t++){
            loft([[.161,-.08,.004,.004,gold],[.193,-.084,.005,.006,gold],
              [.209,-.078,.004,.005,ink],[.214,-.068,.001,.001,ink]],6,5,s*.044+t*.011)
          }
        } else {
          glob(s*.035,-.068,.156,.013,.012,.056,[104,62,47],4)
          for(let t=-1;t<=1;t++)
            glob(s*.035+t*.009,-.062,.219,.003,.004,.047,[94,60,49],4)
        }
      }
    }
  } else if(level===1){
    loft([[-.498,.013,.001,.001,ink],[-.297,.038,.078,.078,ink],[-.047,-.005,.109,.115,ink],
        [.163,-.007,.089,.079,ink],[.3,-.013,.003,.004,ink]],5)
  } else {
    // At a few pixels, spend the triangle budget on swept wing edges.
    const bill=v(0,.039,-.482,ink), rump=v(0,-.013,.31,ink)
    const top=v(0,.13,-.091,ink), bottom=v(0,-.125,-.052,ink)
    for(const s of [-1,1]){
      const flank=v(s*.121,.014,-.098,ink)
      index.push(bill,flank,top,bill,bottom,flank,rump,top,flank,rump,flank,bottom)
    }
  }

  // Crowned vanes with a lighter shaft and subtly worn tips.
  function feather(part,s,x0,y0,z0,x1,y1,z1,width,color,light,camber=.01,finger=false) {
    const dx=x1-x0,dz=z1-z0,inv=1/Math.hypot(dx,dz)
    const age=.54+.43*sin(641*x1+317*z1+s)
    const rows = finger ? [[0,.55],[.35,1.3],[.58,1.17],[.68,.78],[.85,.64],[.965,.38],[1,.09]]
                      : fine ? [[0,.37],[.36,.97],[.77,1],[.95,.78],[1,.17]]
                      : [[0,.45],[.8,1],[1,.16]]
    strip(rows.map(([t,w])=>{
      const arc=4*t*(1-t), h=camber*arc
      const x=x0+t*dx-.009*arc,z=z0+t*dz
      const col=blend(color,light,t>.99?.21+age*.3:t>.94?.075:0)
      return (fine?[-1,-.07,0,.07,1]:[-1,0,1]).map(a=>{
        const f=a*width*w*inv*(part===1?(a<0?1.16:.91):1)
        const c=scale(col,a===0?1.33:a===1?1.11:a<0?.85:1)
        return v(s*(x+f*dz),y0+(y1-y0)*t+h-abs(a)*width*.165,z-f*dx,c,part,
          s*(.24*a*dz-(y1-y0)*dx*inv)*inv,1,(-.24*a*dx-(y1-y0)*dz*inv)*inv,a,t,age)
      })
    }))
  }
  if(close) {
    for(let i=-5.5;i<6;i++){
      const u=i/5.5, reach=(eagle?.516-.039*u*u:.564-.011*u*u)+.003*cos(i*23)
      feather(2,1,.028*u,-.014,.133,(eagle?.164:.141)*u,-.05-.021*u*u,reach,
        eagle?.024:.022,scale(flight,.91+.11*cos(i*27)),trim,.009)
      if(fine){
        feather(2,1,.044*u,.013,.162,(eagle?.101:.081)*u,-.012-.024*u*u,.365-.056*u*u,
          .021,scale(mantle,.89+.12*sin(43*i)),trim,.012)
      }
    }
  } else {
    quad(v(-.052,0,.138,ink,2),v(.052,0,.138,ink,2),v(.151,-.061,.555,ink,2),v(-.151,-.061,.555,ink,2))
  }

  // Sections are (span, height, leading edge, trailing edge). The starling
  // has a short arm and pointed hand. The eagle has a broad slotted hand.
  const shape=eagle?[
    [.04,.027,-.141,.163],[.17,.041,-.131,.219],[.31,.034,-.131,.239],
    [.46,.038,-.172,.202],[.568,.036,-.205,.161],[.686,.027,-.19,.137],
    [.772,.017,-.159,.088],[.815,.013,-.106,.013]
  ] : [
    [.046,.046,-.186,.141],[.171,.058,-.164,.211],[.306,.043,-.139,.238],
    [.444,.051,-.189,.216],[.543,.059,-.208,.189],[.663,.044,-.178,.155],
    [.775,.029,-.112,.139],[.884,.018,-.015,.126],[.996,.006,.097,.097]
  ]
  function section(x) {
    let i=1
    while(i<shape.length-1 && shape[i][0]<x)i++
    return blend(shape[i-1],shape[i],(x-shape[i-1][0])/(shape[i][0]-shape[i-1][0]))
  }
  // Height of the upper wing skin. Covert quills start just beneath it, so
  // each vane grows out of the wing instead of hovering over it.
  function skin(x,z) {
    const [,y,lead,trail]=section(x)
    const t=Math.min(1,Math.max(0,(z-lead)/((trail-lead)*.76)))
    return y+sin(Math.PI*t)*.018-.049*t
  }
  // The starling's hand ends inside the primaries. Beyond it the outline is
  // made of separate feathers, without a membrane stretched to the wingtip.
  const hand=close&&!eagle?[...shape.slice(0,7),[.832,.004,-.056,-.03]]:shape
  for(const s of [-1,1]){
    if(level===0){
      const a=v(s*.054,.048,-.174,ink,1),b=v(s*.06,.004,.18,ink,1)
      const c=v(s*.314,.012,.243,ink,1),d=v(s*.546,.055,-.208,ink,1)
      const e=v(s*.69,-.023,.166,ink,1),f=v(s*.801,.02,-.098,ink,1),g=v(s*1.005,0,.114,ink,1)
      quad(a,b,c,d)
      quad(d,c,e,f)
      index.push(e,f,g)
      continue
    }
    const rows=hand
    // Camber, droop and thickness all fade out as the hand narrows to a point.
    const taper=chord=>close?Math.min(1,chord/.2):1
    strip(rows.map(([x,y,lead,trail])=>{
      const chord = trail-lead
      return (close?[0,.22,.52,.76,1]:[0,1]).map(t=>{
        const base=blend(mantle,flight,t)
        return v(s*x,y+(sin(Math.PI*t)*.018-.049*t)*taper(chord),lead+chord*t*(close?.76:1),
          scale(base, .78+.21*sin(Math.PI*t)),1,0,1,.37*(t-.35))
      })
    }))
    if(!close)continue
    // The leading edge wraps down into the underwing. Its cambered
    // cross section gives visible thickness when viewed edge-on.
    strip(rows.map(([x,y,lead,trail])=>{
      const chord=trail-lead
      return [0,.064,.34,.76].map(t=>{
        const thickness=(1-x*x)*taper(chord)*(t===.064?.034:t===.34?.046:0)
        return v(s*x,y-.049*t/.76*taper(chord)-thickness,lead+chord*t,scale(mantle,.91),
          1,0,t===0?0:-1,t===0?-1:t-.38)
      })
    }))

    // Secondaries and primaries. Spanwise sweep increases at the wrist.
    const tips=eagle?[
      [.556,.199],[.627,.193],[.703,.183],[.786,.171],[.855,.158],
      [.929,.136],[.995,.081],[1.045,.019],[1.055,-.062],[1.024,-.15],
      [.958,-.218],[.871,-.245],[.795,-.221]
    ] : [
      [.551,.197],[.612,.182],[.676,.166],[.741,.159],[.811,.147],
      [.879,.135],[.941,.124],[1.003,.097],[.974,.073],[.92,.025],[.837,-.038]
    ]
    for(let j=0;j<10;j++){
      const x=.134+j*.041
      tips.unshift([.652-x,section(.652-x)[3]+.001*sin(j*9)])
    }
    tips.forEach(([tx,tz],i)=>{
      const primary=i>=10, t=(i-10)/(tips.length-11)
      const x=primary?.507+.237*t:tx*.87
      const [,y,lead,trail]=section(x)
      const z=primary ? (trail*.5+lead*.5)-t*.083 : lead*.57+trail*.43
      const tipY=primary ? (eagle?-.022:-.031)+.03*t+.004*sin(i*7) : y-.062
      feather(1,s,x,y-.008,z,tx,tipY,tz,primary?(eagle?.039:.034):.03,
        scale(flight,.93+.085*sin(i*32)+(eagle && primary?-.19:0)),trim,.013,eagle&&i>14)
    })
    if(fine){
      // Three overlapping ranks of greater, median and lesser coverts.
      for(let row=0;row<3;row++){
        const n=15+row*3
        for(let i=0;i<n;i++){
          const x=.096+(.686-row*.029)*(i+.5*(row%2))/n
          const [,y,lead,trail]=section(x)
          const chord=trail-lead, a=.166-row*.074,b=.707-row*.188+.026*cos(i*7.1)
          const color=scale(blend(flight,mantle,row*.37),.88+.12*sin(i*73)+.08*row)
          const qx=x-.044, [,,ql,qt]=section(qx), qz=ql+(qt-ql)*a+.01
          feather(1,s,qx,skin(qx,qz)+.003,qz,x,y-.009+row*.012,
            lead+chord*b,.031-row*.002,color,trim,.01)
        }
      }
      // Alula and small scapular feathers tuck over the elbow seam.
      for(let j=0;j<4;j++){
        const x=.526-.022*j, z=section(x)[2]+.005
        const tx=x+.139, tz=z+.042+.023*j
        feather(1,s,x,skin(x,z)-.002,z,tx,skin(tx,tz)+.014,tz,
          .019,scale(mantle,.8),trim,.01)
        // Scapulars lie back along the shoulder and follow the wing surface.
        const sx=(eagle?.074:.088)+.027*j, sz=-.1+.012*j
        const ex=sx+.034, ez=sz+(eagle?.2:.19)-.016*j
        feather(1,s,sx,skin(sx,sz)-.003,sz,ex,skin(ex,ez)+.02-.002*j,ez,
          .027,scale(mantle,1+.07*j),trim,.012)
      }
    }
  }

  if(eagle){
    // A small folded starling nestled in the talons, hidden until contact.
    loft([[-.039,-.148,.002,.002,ink],[-.016,-.153,.016,.018,ink],[.023,-.155,.024,.022,midnight],
      [.071,-.145,.017,.017,ink],[.128,-.142,.001,.001,ink]],12,6)
    for(const s of [-1,1])
      feather(6,s,.009,-.145,.009,.048,-.211,.07,.022,midnight,trim)
  }
  const geo=new T.InstancedBufferGeometry()
  // The left and right contour strips share construction logic, hence
  // opposite windings. Face the exterior towards the authored normals for
  // downstream DCC importers, which need coherent shading on both halves.
  let write=0
  for(let i=0;i<index.length;i+=3){
    const a=3*index[i],b=3*index[i+1],c=3*index[i+2]
    const ex=pos[b]-pos[a],ey=pos[b+1]-pos[a+1],ez=pos[b+2]-pos[a+2]
    const fx=pos[c]-pos[a],fy=pos[c+1]-pos[a+1],fz=pos[c+2]-pos[a+2]
    const dx=ey*fz-ez*fy,dy=ez*fx-ex*fz,dz=ex*fy-ey*fx
    if(dx*dx+dy*dy+dz*dz<1e-26)continue
    const dot=k=>dx*norm[k]+dy*norm[k+1]+dz*norm[k+2]
    const flip=dot(a)+dot(b)+dot(c)<0
    index[write++]=a/3
    index[write++]=(flip?c:b)/3
    index[write++]=(flip?b:c)/3
  }
  index.length=write
  geo.setIndex(index)
  if(fine)geo.setAttribute('plume',new T.Float32BufferAttribute(plume,3))
  for(const [name,arr,size] of [['position',pos,3],['normal',norm,3],['pigment',pigment,3],['part',type,1]])
    geo.setAttribute(name,new T.Float32BufferAttribute(arr,size))
  geo.normalizeNormals()
  return geo
}

import {lighting} from './light.js'
const vertexShader = /* glsl */ `
attribute vec4 locationBank, motionAlarm;
attribute float individual, part;
attribute vec3 pigment;
uniform float reveal,time, scaleByDistance, carrying;
varying vec3 tint, N, viewDir, rest, spot;
varying float kind, distress, range;
#ifdef FINE
attribute vec3 plume;
varying vec3 vane;
#endif

// The integral of a softened joint. Subtracting these at the elbow and
// wrist partitions the span into three bone lengths with seamless skin.
float joint(float x, float r){
  float t=clamp(.5+.5*x/r,0.,1.);
  return max(0.,x-r)+r*t*t;
}
void main(){
  vec3 center = locationBank.xyz;
  vec3 F = normalize(motionAlarm.xyz + vec3(0.,0.,-.00001));
  vec3 R = normalize(cross(F,vec3(0.,1.,0.))+vec3(.000001,0.,0.));
  vec3 U = cross(R,F);
  vec3 p = position, n = normal;
  range = distance(center,cameraPosition);
  kind=part; distress=motionAlarm.w;
  rest=p;
#ifdef FINE
  vane=plume;
#endif
  // Scramble the index before deriving the clocks: adjacent birds in the
  // simulation may otherwise share noticeably correlated wingbeat phases.
  vec3 seed=fract(individual*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  seed=fract((seed.xxy+seed.yzz)*seed.zyx);
  float gust=sin((2.3+seed.z)*time+6.283*seed.x);
  float climb=smoothstep(-.06,.40,F.y);
  float dive=smoothstep(.04,.55,-F.y);
  float bank = locationBank.w+.029*gust;
  float turn = min(1.,abs(bank));
  float power, phase, radius, trim;
#ifdef EAGLE
  float cadence=.53*sin(time*1.67)+.47*sin(time*1.02);
  power = mix(smoothstep(.1,.55,cadence),1.,climb*.76);
  power *= 1.-dive*.96;
  phase = time*11.37+.7*sin(time*.8)+.22*gust;
  trim = .09+.093*climb-.075*dive;
  radius = 1.075 * (1.+.65*smoothstep(35.,160.,range));
  if(part==5.) {
    vec2 h = p.yz-vec2(-.049,.057);
    p.yz = mix(p.yz,vec2(-.049-h.y*.63,h.x+.055),carrying);
  }
  if(part==6.)p*=carrying;
#else
  float glide=sin(time*(2.18+seed.y*1.56)+seed.z*6.283+.34*gust);
  power = mix(smoothstep(-.96,-.38,glide+.17*seed.x-.34*dive),1.,max(distress,climb));
  power *= .93+.13*seed.y;
  phase = time*(39.+seed.x*10.4)+seed.y*6.283+gust*.83;
  trim = .122+.114*climb+.058*turn-.067*dive+.019*gust;
  // Counteract subpixel coverage loss at the horizon, continuously across LODs.
  float coverage=.29*smoothstep(10.,106.,range)+.71*smoothstep(28.,273.,range);
  radius = (.16+.84*reveal)*.206*(.93+seed.z*.14)*(1.+scaleByDistance*coverage);
#endif
  float beat=sin(phase);
  float recover=cos(phase);
  float side=sign(p.x);
  float stroke=beat+.22*beat*recover;
  float recovery=max(0.,recover);
  float tuck=recovery*recovery*power;
  if(part==1.){
    float span=abs(p.x);
    float hand=smoothstep(.50,1.,span);
    float outer=smoothstep(.19,.62,span);
    float reach=power*(1.+.071*bank*side);
    // The hand lags the shoulder. It closes and sweeps aft on the
    // recovery stroke, then fans out to carry the downstroke load.
#ifdef EAGLE
    float hinge=.05;
    vec3 angle=vec3(.06,.091,.198)+reach*(stroke*vec3(.53,.49,.43)+
        recover*vec3(.14,-.095,-.42));
    float sweep=.103*tuck+.253*dive;
    float twist=reach*recover*(.13+.29*hand);
    angle.z+=.045*gust+.083*sin(phase*2.)*reach;
#else
    float hinge=.067;
    vec3 angle=vec3(.067,.12,-.019)+reach*(stroke*vec3(.83,.82,.59)+
        recover*vec3(.265,-.19,-.839));
    float sweep=.24*tuck+.12*dive+.031*(1.-power);
    float twist=reach*recover*(.15+.42*hand);
    angle.z-=.23*tuck;
#endif
    angle+=vec3(.083,.074,-.105)*side*bank+.021*gust;
    vec3 cs=cos(angle),sn=sin(angle);
    float elbow=joint(span-.306,.117);
    float wrist=joint(span-.567,.135);
    vec3 bone=vec3(span-hinge-elbow,elbow-wrist,wrist);
    bone.yz*=vec2(1.-sweep*.19,1.-sweep*.62);
    float c=mix(mix(cs.x,cs.y,outer),cs.z,hand);
    float s=mix(mix(sn.x,sn.y,outer),sn.z,hand);
    float h=(p.y-.038)-(p.z+.061)*twist*outer;
    p.xy=vec2(side*(hinge+dot(bone,cs)-h*s),.038+dot(bone,sn)+h*c);
    p.z+=sweep*(.38*outer+.62*hand);
    n.xy=mat2(c,side*s,-side*s,c)*n.xy;
    n.z+=twist*outer;
  } else if(part==2.) {
    float fan=turn*.37+.23*climb+.09*(1.-power)-.16*dive;
    p.x*=1.+fan*smoothstep(.134,.48,p.z);
    p.y+=(p.z-.14)*(.048*power*recover+.087*turn-.055*climb+.041*gust);
    p.x+=.145*(p.z-.14)*sin(bank);
  }
  // Stabilise the head. The chest recoils as the upper arm accelerates.
  float head=part==1.?0.:1.-smoothstep(-.29,-.105,p.z);
  bank*=1.-.69*head;
  float c=cos(bank),s=sin(bank);
  mat3 frame=mat3(c*R-s*U,s*R+c*U,-F);
  trim+=.024*beat*power;
  float bodyY=p.y;
  p.y-=trim*p.z+power*beat*.024*(1.-head*.73);
  p.z+=trim*bodyY;
  n.yz=mat2(1.,trim,-trim,1.)*n.yz;
  vec3 P=center+frame*(p*radius);
  N=frame*n; viewDir=cameraPosition-P; spot=P;
  tint=pow(pigment,vec3(2.2))*(.91+.18*seed.y);
  gl_Position = projectionMatrix*viewMatrix*vec4(P,1.);
}`

const fragmentShader = lighting+/* glsl */ `
uniform float science;
varying vec3 tint,N,viewDir,rest,spot;
varying float kind,distress,range;
#ifdef FINE
varying vec3 vane;
#endif
void main(){
  vec3 V=normalize(viewDir);
  vec3 n=N/max(length(N),1e-4);
  if(dot(n,V)<0.)n=-n;
  float diffuse=max(0.,dot(n,sun));
  float fres=clamp(1.-abs(dot(V,n)),0.,1.);
  float backlight=max(0.,dot(-V,sun));
  float rim=fres*fres*backlight*backlight;
  // Edge samples can extrapolate past the triangle; keep the colour physical.
  vec3 base=clamp(tint,0.,1.);
  float thin=0.;
#ifdef FINE
  if(vane.z>.0) {
    // Interpolate the shaft and vane coordinates of *each* feather rather
    // than drawing a fixed stripe field across a bending wing.
    float u=abs(vane.x), t=vane.y;
    float shaft=(1.-smoothstep(.007,.055,u))*(1.-smoothstep(.69,.98,t));
    float wear=smoothstep(.57,.98,u)*smoothstep(.2,.82,t);
    float edge=max(wear,smoothstep(.85,1.,t));
    float comb=t*(219.+vane.z*43.)-u*(14.+7.*t);
    float barb=sin(comb)*(1.-smoothstep(.48,2.1,fwidth(comb)));
    base*=1.+.118*barb+.18*shaft;
    base+=vec3(.05,.036,.022)*edge*(.32+.68*vane.z);
    thin=(kind==0.?.13:1.)*(.46*wear+.54*edge);
  }
  if(kind==0.){
    // Offset rows of short contour feathers on the breast and neck.
    vec2 q=vec2(atan(rest.x,rest.y)*4.3,(rest.z+.017*rest.y)*28.);
    float blur = clamp(fwidth(q.x)+fwidth(q.y),.07,1.);
    q.x+=.5*floor(q.y);
    vec2 f=fract(q)-.5;
    float edge=f.y+.78*f.x*f.x;
    float fleck=smoothstep(.22,.37,edge)*(1.-smoothstep(.06,.18,abs(f.x)));
    float jitter=fract(sin(dot(floor(q),vec2(47.07,31.09)))*789.26);
    base*=1.+(1.-blur)*(.23*edge+.27*(jitter-.5));
#ifdef EAGLE
    base+=vec3(.085,.043,.018)*fleck*(1.-blur);
#else
    base+=vec3(.24,.19,.14)*fleck*jitter*(1.-blur)*smoothstep(-.35,-.17,rest.z);
#endif
  }
#endif
  vec3 light=sunLow*sunlight(spot,30.+spot.y);
  vec3 col=base*(irradiance(n)+light*diffuse)/PI;
#ifndef DISTANT
  vec3 H=normalize(V+sun+vec3(0.,.0001,0.));
  float h=max(0.,dot(n,H)),gloss=kind==3.?240.:34.;
  float schlick=.04+.96*pow(1.-clamp(dot(V,n),0.,1.),5.);
  vec3 seen=clearSky(normalize(reflect(-V,n)+vec3(0.,.02,0.)),sun);
#ifndef EAGLE
  if(kind==0.){
    // Oil-film colours on the breast and neck, visible only in reflected light.
    float irid=smoothstep(.23,.66,fres+.128*sin(rest.z*21.));
    col+=mix(vec3(.030,.010,.036),vec3(.006,.036,.030),irid)*(irradiance(n)*.35+light*diffuse*.6)/PI;
  }
#endif
  col+=seen*schlick*(kind==3.?.9:.22);
  col+=light*schlick*pow(h,gloss)*(gloss+8.)*.04*(kind==3.?1.:.5);
  // Primaries let some of the low sun through.
  vec3 leak=vec3(.075,.042,.018)+base*.6;
  col+=leak*light*backlight*(kind==1.||kind==2.?.42:0.)*(.35+thin)/PI*2.;
  col+=leak*light*rim*1.5/PI;
#else
  col+=vec3(.011,.007,.0035)*light*rim;
#endif
  col=mist(col,spot);
  col=mix(col,vec3(1.,.13,.012)*(irradiance(vec3(0.,1.,0.)).g*.55+.001),science*smoothstep(.04,.7,distress));
  gl_FragColor=vec4(clamp(col,0.,300.),1.);
}`

// Only nine floats are uploaded per visible bird, independent of model detail.
// The mirrored frustum is included for the lake's reflection pass.
function group(level, eagle, capacity, uniforms, scene){
  const geometry=model(level,eagle)
  const buffer=new T.InstancedInterleavedBuffer(new Float32Array(capacity*9),9)
  buffer.setUsage(T.DynamicDrawUsage)
  for(const [name,size,offset] of [['locationBank',4,0],['motionAlarm',4,4],['individual',1,8]])
    geometry.setAttribute(name,new T.InterleavedBufferAttribute(buffer,size,offset))
  geometry.instanceCount=0
  const defines={}
  if(eagle)defines.EAGLE=1
  if(level===3)defines.FINE=1
  if(level<2)defines.DISTANT=1
  const material=new T.ShaderMaterial({defines,uniforms,vertexShader,fragmentShader,side:T.DoubleSide})
  const mesh=new T.Mesh(geometry,material)
  mesh.name=eagle?'Golden eagle':'Starlings LOD '+level
  mesh.frustumCulled=false
  scene.add(mesh)
  return {mesh,buffer,array:buffer.array,n:0,capacity}
}
export class Birds {
  constructor(scene,shared){
    const uniforms=this.uniforms={...shared,time:{value:0},science:{value:0},
      reveal:{value:1},scaleByDistance:{value:1},carrying:{value:0}}
    this.groups=[50000,50000,3500,180].map((n,i)=>group(i,false,n,uniforms,scene))
    this.raptor=group(3,true,1,uniforms,scene)
    this.frustum=new T.Frustum()
    this.proj=new T.Matrix4()
  }
  update(data,eagle,camera,time,day,quality,science,focusIndex){
    const u=this.uniforms
    u.time.value=time
    u.science.value=science?1:0
    u.carrying.value=eagle?.carrying?1:0
    u.scaleByDistance.value=1.79*Math.min(1.24,Math.pow(80000/data.length,.32))
    const [far,mid,near,fine]=this.groups
    for(const g of this.groups)g.n=0
    camera.updateMatrixWorld()
    const {x:cx,y:cy,z:cz}=camera.position
    const planes=this.frustum.setFromProjectionMatrix(this.proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)).planes
    const lens=Math.min(2,camera.projectionMatrix.elements[5]/2.747)
    const q=(quality===0?.68:quality===1?1:1.28)*lens
    const high2=(4*q)**2, near2=(16*q)**2, mid2=(64*q)**2
    for(let i=0;i<data.length;i+=8){
      if(data[i+7]<0)continue
      const x=data[i],y=data[i+1],z=data[i+2]
      const dx=x-cx,dy=y-cy,dz=z-cz,dist2=dx*dx+dy*dy+dz*dz
      let inside=true,below=true
      for(let j=0;j<6;j++){
        const plane=planes[j], n=plane.normal
        const base=n.x*x+n.z*z+plane.constant+.81, h=n.y*y
        if(base+h<0)inside=false
        if(base-h<0)below=false
        if(!inside&&!below)break
      }
      if(!inside&&!below)continue
      let g=(dist2<high2||i===focusIndex*8)&&fine.n<fine.capacity?fine:
        dist2<near2&&near.n<near.capacity?near:dist2<mid2?mid:far
      const a=g.array, offset=g.n++*9
      a[offset]=x;a[offset+1]=y;a[offset+2]=z;a[offset+3]=data[i+6]
      a[offset+4]=data[i+3];a[offset+5]=data[i+4];a[offset+6]=data[i+5]
      a[offset+7]=data[i+7];a[offset+8]=i/8+1
    }
    const r=this.raptor
    r.n=eagle?1:0
    if(eagle){
      r.array.set(eagle.pos,0)
      r.array[3]=eagle.bank
      r.array.set(eagle.vel,4)
      r.array[8]=.5
    }
    for(const g of [far,mid,near,fine,r]){
      g.mesh.visible=g.n>0
      g.mesh.geometry.instanceCount=g.n
      if(g.n){
        g.buffer.clearUpdateRanges()
        g.buffer.addUpdateRange(0,g.n*9)
        g.buffer.needsUpdate=true
      }
    }
  }
}
