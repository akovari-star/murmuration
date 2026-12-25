import {skyLookup} from './atmosphere.js'

// One light for everything in the scene. Every material returns scene-linear
// radiance; the exposure and film response are applied once, in post.js.
export const lighting=/* glsl */`
uniform float clockTime,day,wind,mirrorPass;
uniform vec3 sun,sunLow;
uniform sampler2D randomMap,irrMap,horizonNear,horizonFar,cookie;
#define PI 3.14159265
float ns(vec2 uv){return texture2D(randomMap,uv/256.).x;}
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
${skyLookup}
vec3 irradiance(vec3 n){
 return texture2D(irrMap,vec2(atan(n.x,-n.z)*.15915494+.5,asin(clamp(n.y,-1.,1.))*.31830989+.5)).rgb;
}
// Slope of the skyline towards the sun: bare hills in red, woodland seen
// from the grass in green, and woodland seen from 8 m up in blue.
vec4 skyline(vec2 p){
 vec2 n=p/2400.+.5,f=p/9200.+.5;
 float edge=max(abs(p.x),abs(p.y));
 return edge<1170.?texture2D(horizonNear,n):texture2D(horizonFar,f);
}
float sunlight(vec3 p,float above,float soft){
 vec4 h=skyline(p.xz);
 float s=sun.y/length(sun.xz);
 float bare=h.r-max(0.,above-12.)/1900.;
 float wood=mix(mix(h.g,h.b,sat(above/8.)),bare,sat((above-9.)/12.));
 float blur=mix(.0055,.017,smoothstep(700.,1500.,length(p.xz)));
 float light=smoothstep(-blur,blur,s-bare)*mix(.05,1.,smoothstep(-soft,soft,s-wood));
 vec2 q=(p.xz-sun.xz*(p.y/max(sun.y,.03)))/14000.+.5;
 return light*texture2D(cookie,q).r;
}
float sunlight(vec3 p,float above){return sunlight(p,above,.014);}
// Air between the camera and a surface. Distant hills approach the colour of
// the sky behind them; a shallow layer of evening mist lies over the water.
vec3 mist(vec3 c,vec3 p){
 vec3 d=p-cameraPosition;
 float dist=length(d);
 vec3 dir=d/max(dist,.001);
 float ya=abs(cameraPosition.y),yb=max(0.,p.y);
 vec3 beta=vec3(5.8,13.6,33.1)*1.5e-6+vec3(8.6e-5);
 vec3 T=exp(-beta*dist*(.35+.65*exp(-min(ya,yb)*.003)));
 vec3 far=clearSky(normalize(vec3(dir.x,.022+max(0.,dir.y)*.4,dir.z)),sun);
 // How much of the path lies in sunshine, from a few points along it.
 float glow=0.,slope=sun.y/length(sun.xz);
 for(int i=0;i<4;i++){
  float f=(float(i)+.5)/4.;
  vec2 q=mix(cameraPosition.xz,p.xz,f);
  glow+=.25*smoothstep(-.012,.045,slope-max(0.,skyline(q).g-mix(ya,yb,f)/700.));
 }
 // Air in the shadow of the hills is lit by the whole sky, not by the sunset.
 vec3 shade=irradiance(normalize(vec3(dir.x*.5,1.,dir.z*.5)))*.31831*.62;
 c=c*T+mix(shade,far,.05+.95*glow)*(1.-T);
 float H=13.,a=exp(-ya/H),b=exp(-yb/H),dy=yb-ya;
 float mean=abs(dy)<.2?(a+b)*.5:H*(a-b)/dy;
 vec2 q=p.xz*vec2(.0061,.0117)-vec2(.017,.004)*clockTime*(.35+wind);
 float banks=smoothstep(.2,.86,ns(q)*.62+ns(q*2.7+.31)*.38);
 float fog=1.-exp(-dist*mean*(.00004+.00042*banks*banks));
 float k=dot(dir,sun),g=mix(.0795775,.0795775*(1.-.36)/pow(1.36-1.2*k,1.5),.7);
 vec3 lit=(irradiance(vec3(0.,1.,0.))*.2+irradiance(normalize(vec3(dir.x,.1,dir.z)))*.09);
 lit+=sunLow*g*.3*glow;
 return mix(c,lit,fog);
}
`
