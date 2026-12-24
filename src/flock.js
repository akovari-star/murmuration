// SI units, +Y up, right bank positive. The worker transfers the first
// array unchanged. Internal state stays on this side of the message port.
const K = 7;
const {sin, cos, sqrt, min, max, floor, abs} = Math;
const hash = (x,y,z) => (x&127) | ((y&63)<<7) | ((z&127)<<13);

// Two drifting slices through a seeded air field. Cubic interpolation
// gives a continuous crosswind gradient on either side of a cell border.
function gust(field,x,z) {
  const i=floor(x),j=floor(z),a=i&63,b=(i+1)&63,c=(j&63)<<6,d=((j+1)&63)<<6;
  x-=i; z-=j;
  x*=x*(3-2*x); z*=z*(3-2*z);
  return (1-z)*((1-x)*field[c+a]+x*field[c+b])+z*((1-x)*field[d+a]+x*field[d+b]);
}

export class Flock {
  constructor(count, seed=3271) {
    this.count = count;
    this.seed = seed;
    this.data = new Float32Array(count * 8);
    this.center = [0,62,0];
    this.radius = 42;
    this.velocity = [0,0,0];
    this.eagle = null;
    this.time = this.refresh = 0;
    this.blastTime = this.recovery = -Infinity;
    this.links = new Int32Array(count * K);
    this.head = new Int32Array(1<<20); // periodic addressing. distances never wrap
    this.next = new Int32Array(count);
    this.cells = new Int32Array(count);
    this.dist = new Float64Array(K);
    this.motion = new Float32Array(count * 4);
    this.traits = new Float32Array(count * 2);
    this.cellSize = 3.1 * (10000 / count) ** .23;
    this.spacing = 1.65 * (10000 / count) ** .24;
    // Initial conditions only. Sample a bent, folded sheet with a dense core
    // and a feathered perimeter. From here on individuals fly independently.
    const r = () => this.random();
    const gauss = () => (r()+r()+r()+r()-2)*1.73;
    const spread = (count / 10000)**.075;
    let cx=0,cy=0,cz=0,svx=0,svy=0,svz=0;
    for (let i=0; i<count; i++) {
      const t = (r()*2-1)*.92 + gauss()*.07;
      const a = gauss(), b = gauss();
      const depth = 1+.47*sin(6*t+.7);
      const x = spread*(71*t + a*3.1 + b*1.6);
      const y = spread*(12*sin(4*t+.45) + 6*sin(8*t-.3) + depth*(a*5.7+b*1.3));
      const z = spread*(22*sin(3.2*t-1.6) + depth*b*9 + a*3.1);
      const vx = 11 + 2*sin(4*t) + r() - .5;
      const vy = 3*cos(5*t+.3) + 1.4*sin(.09*z) + r() - .5;
      const vz = -7 + 4.8*sin(4*t+1.6) - .07*y + r() - .5;
      this.data.set([x,y,z,vx,vy,vz,0,0], i*8);
      this.traits[i*2] = r()*2-1;
      this.traits[i*2+1] = r()*6.2831853;
      cx+=x; cy+=y; cz+=z; svx+=vx; svy+=vy; svz+=vz;
    }
    for (let k=0;k<count*8;k+=8) {
      this.data[k]-=cx/count;
      this.data[k+1]+=62-cy/count;
      this.data[k+2]-=cz/count;
    }
    this.velocity = [svx/count,svy/count,svz/count];
    this.search(count);
    // Each bird stores its own message number, local onset, bank and lift
    // request. This is separate from the predator alarm used for display.
    this.cues=new Float32Array(count*4);
    this.nextCue=.35;
    this.serial=0;
    this.cover=new Uint16Array(32*16*32);
    this.nextCover=0;
    this.air=new Float32Array(4096);
    this.airSeed=seed^0x16b9;
    for(let i=0;i<this.air.length;i++) this.air[i]=this.drift()*2-1;
  }

  drift() {
    this.airSeed=(Math.imul(this.airSeed,1664525)+1013904223)>>>0;
    return this.airSeed/4294967296;
  }

  // An exposed bird initiates a change. Sample a few local candidates
  // with visual contact. Only the initiator knows the decision initially.
  initiate() {
    const {count,data:p,center,cues,links,time}=this;
    let best=-Infinity,leader=-1;
    for(let trial=0;trial<20;trial++) {
      const i=floor(count*this.drift()),k=8*i;
      if(p[k+7]<0 || links[i*K+4]<0) continue;
      const x=p[k]-center[0],y=p[k+1]-center[1],z=p[k+2]-center[2];
      const score=(x*p[k+3]+y*p[k+4]+z*p[k+5])*.08+this.drift()*45;
      if(score>best){ best=score; leader=i; }
    }
    this.nextCue=time+2.3+2.5*this.drift();
    if(leader<0) return;
    const k=leader*8,b=leader*4;
    const bank=(p[k]*p[k+5]-p[k+2]*p[k+3])/1400+this.drift()-.5;
    const lift=(65-p[k+1])/50+this.drift()-.5;
    cues[b]=++this.serial;
    cues[b+1]=time;
    cues[b+2]=(bank>0?1:-1)*(6+5*this.drift());
    cues[b+3]=(lift>0?1:-1)*(4+4*this.drift());
  }

  random() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223)>>>0;
    return this.seed / 4294967296;
  }

  // Amortize graph updates over a perception interval. Cells store linked
  // lists of data offsets + 1, so only touched cells have to be cleared.
  search(amount) {
    const {head,next,cells,count,data:p,links,dist} = this;
    const size=this.cellSize, scale = 1/size;
    for(let i=0, k=0; i<count; i++,k+=8) {
      if(p[k+7]<0) continue;
      const cell=hash(floor(p[k]*scale),floor(p[k+1]*scale),floor(p[k+2]*scale));
      cells[i]=cell;
      next[i]=head[cell];
      head[cell]=k+1;
    }
    let i=this.refresh;
    for(let n=0;n<amount;n++) {
      if(i>=count) i=0;
      const k=i*8, first=i*K;
      i++;
      const x=p[k],y=p[k+1],z=p[k+2];
      const ix=floor(x*scale),iy=floor(y*scale),iz=floor(z*scale);
      for(let j=0;j<K;j++){ dist[j]=Infinity; links[first+j]=-1; }
      // Test nearer cells first. Once the seventh neighbor is known, a
      // lower bound on distance excludes increasingly many entire buckets.
      const lx=x-ix*size,ly=y-iy*size,lz=z-iz*size;
      const sx=lx<size*.5 ? -1 : 1, sy=ly<size*.5 ? -1 : 1, sz=lz<size*.5 ? -1 : 1;
      for(let a=0;a<3;a++) {
        const cz=iz+(a===0?0:a===1?sz:-sz);
        const z2=cz===iz?0:(cz<iz?lz*lz:(size-lz)*(size-lz));
        if(z2>=dist[K-1]) break;
        for(let b=0;b<3;b++) {
          const cy=iy+(b===0?0:b===1?sy:-sy);
          const yz2=z2+(cy===iy?0:(cy<iy?ly*ly:(size-ly)*(size-ly)));
          if(yz2>=dist[K-1]) break;
          for(let c=0;c<3;c++) {
            const cx=ix+(c===0?0:c===1?sx:-sx);
            const xyz2=yz2+(cx===ix?0:(cx<ix?lx*lx:(size-lx)*(size-lx)));
            if(xyz2>=dist[K-1]) break;
            let item=head[hash(cx,cy,cz)];
            while(item) {
              const m=item-1;
              item=next[m>>3];
              if(m===k) continue;
              const dx=x-p[m],dy=y-p[m+1],dz=z-p[m+2];
              const d=dx*dx+dy*dy+dz*dz;
              if(d>=dist[K-1]) continue;
              let j=K-1;
              while(j>0 && d<dist[j-1]) {
                dist[j]=dist[j-1];
                links[first+j]=links[first+j-1];
                j--;
              }
              dist[j]=d;
              links[first+j]=m;
            }
          }
        }
      }
    }
    this.refresh=i;
    for(let j=0;j<count;j++) head[cells[j]]=0;
  }

  neighbors(index) {
    const list=[];
    if(index<0 || index>=this.count || this.data[index*8+7]<0) return list;
    for (let i=0;i<K;i++) {
      const k=this.links[index*K+i];
      if(k>=0 && this.data[k+7]>=0) list.push(k>>3);
    }
    return list;
  }

  blast() {
    this.blastTime=this.time;
    this.recovery=this.time+2;
  }

  summon() {
    if(this.eagle) return;
    const a=6.2831853*this.random();
    const [x,y,z]=this.center;
    this.eagle={
      pos:[x+115*sin(a),y+18+this.random()*20,z+115*cos(a)],
      vel:[-21*sin(a),-3,-21*cos(a)],bank:0,carrying:false,
      age:0,target:-1,success:this.random()<.48,depart:11+4*this.random()
    };
  }

  hunt(dt) {
    const e=this.eagle;
    e.age+=dt;
    const [x,y,z]=e.pos, [vx,vy,vz]=e.vel;
    if(e.age>e.depart+6) {
      this.eagle=null;
      return;
    }
    let tx,ty,tz,speed;
    if(e.age<e.depart) {
      const p=this.data;
      // Track one bird at a time, favoring stragglers already in the
      // flight path. Drop the lock if the quarry dodges past the eagle.
      let k=e.target;
      if(k<0 || (p[k]-x)*vx+(p[k+1]-y)*vy+(p[k+2]-z)*vz < -10) {
        let best=Infinity;
        for(let i=0;i<p.length;i+=8) {
          if(p[i+7]<0) continue;
          const dx=p[i]-x, dy=p[i+1]-y, dz=p[i+2]-z;
          const score=dx*dx+dy*dy+dz*dz-.85*(dx*vx+dy*vy+dz*vz);
          if(score<best){ best=score; k=i; }
        }
        e.target=k;
      }
      const dx=p[k]-x,dy=p[k+1]-y,dz=p[k+2]-z;
      const d=sqrt(dx*dx+dy*dy+dz*dz);
      if(e.success && e.age>2) {
        // A close pass can catch a different starling crossing the path.
        for(let i=0;i<p.length;i+=8) {
          if(p[i+7]<0) continue;
          const rx=p[i]-x,ry=p[i+1]-y,rz=p[i+2]-z;
          if(rx*rx+ry*ry+rz*rz<1.3*1.3) {
            e.carrying=true;
            e.depart=e.age;
            p[i+7]=-1;
            break;
          }
        }
      }
      const lead=min(d*.045,1.8);
      tx=dx+lead*p[k+3]; ty=dy+lead*p[k+4]; tz=dz+lead*p[k+5];
      speed=28;
      this.recovery=this.time+.8;
    } else {
      tx=vx; ty=7; tz=vz; speed=21;
    }
    const gain=speed/sqrt(tx*tx+ty*ty+tz*tz+.001);
    let ax=tx*gain-vx,ay=ty*gain-vy,az=tz*gain-vz;
    const steer=min(3.4,28/sqrt(ax*ax+ay*ay+az*az+.001));
    e.bank+=(Math.atan2((vx*az-vz*ax)*steer,9.81*speed)-e.bank)*dt*6;
    e.pos[0]+=dt*(e.vel[0]+=ax*steer*dt);
    e.pos[1]+=dt*(e.vel[1]+=ay*steer*dt);
    e.pos[2]+=dt*(e.vel[2]+=az*steer*dt);
  }

  // A small isolated knot can still supply seven close neighbors. Estimate
  // its visual isolation using coarse occupancy around each occupied cell,
  // so an escaping knot steers back toward the main body before it detaches.
  sampleCover() {
    const {cover,data:p}=this;
    cover.fill(0);
    for(let k=0;k<p.length;k+=8) {
      if(p[k+7]<0) continue;
      const x=floor(p[k]/12),y=floor(p[k+1]/12),z=floor(p[k+2]/12);
      for(let d=z-1;d<=z+1;d++) {
        for(let a=y-1;a<=y+1;a++) {
          const row=((d&31)<<9)|((a&15)<<5);
          cover[row+((x-1)&31)]++;
          cover[row+(x&31)]++;
          cover[row+((x+1)&31)]++;
        }
      }
    }
    this.nextCover=this.time+.17;
  }

  step(dt,wind=.35,indices=null) {
    if(dt<=0) return;
    this.time+=dt;
    if(this.eagle) this.hunt(dt);
    if(this.time>=this.nextCue) this.initiate();
    if(this.time>=this.nextCover) this.sampleCover();
    if (indices) {
      for (let l=0;l<this.links.length;l++) this.links[l]=indices[l]<<3;
    } else {
      this.search(min(this.count, Math.ceil(this.count*dt*6)));
    }
    const {count,links,data:p,motion:m,traits,time:t,spacing,center,velocity,eagle}=this;
    const [cx,cy,cz]=center, [svx,svy,svz]=velocity;
    const ex=eagle?eagle.pos[0]:0,ey=eagle?eagle.pos[1]:0,ez=eagle?eagle.pos[2]:0;
    const blast=t-this.blastTime;
    const after=t-this.recovery;
    const gather=max(0,min(1,after,(10-after)*.33));
    const order=min(1,sqrt(svx*svx+svy*svy+svz*svz)/13);
    const {cues,air,cover}=this;
    const breeze=(.68+.56*wind)*(.65+.57*order);
    const drift=t*(.08+.22*wind);
    const compact=max(0,min(1,(31-this.radius)/12));
    let totalRadius=0;
    let sx=0,sy=0,sz=0,ux=0,uy=0,uz=0,living=0;
    // Positions, velocities and alarms remain fixed for this entire pass.
    for(let i=0,k=0,b=0;i<count;i++,k+=8,b+=4) {
      if(p[k+7]<0) continue;
      const x=p[k],y=p[k+1],z=p[k+2];
      const vx=p[k+3],vy=p[k+4],vz=p[k+5];
      const speed=sqrt(vx*vx+vy*vy+vz*vz+.001);
      const dx=cx-x,dy=cy-y,dz=cz-z;
      const trait=traits[i*2],phase=traits[i*2+1];
      let alarm=max(0,p[k+7]-dt*.62);
      let ax=0,ay=0,az=0,fx=0,fy=0,fz=0,n=0;
      const gustX=gust(air,x*.024+y*.013-drift,z*.021-y*.008+drift*.51);
      const gustY=gust(air,z*.023+y*.014-drift*.6+20,x*.024-y*.012-drift*.83);
      let source=-1,serial=cues[b];
      const radius=spacing*(1+.26*compact+.1*trait+.25*gustX);
      for(let h=i*K;h<i*K+K;h++) {
        const j=links[h];
        if(j<0) continue;
        if(p[j+7]<0) continue;
        const rx=p[j]-x,ry=p[j+1]-y,rz=p[j+2]-z;
        const r=sqrt(rx*rx+ry*ry+rz*rz+.002);
        const ratio=radius/r;
        const pull=ratio>1 ? 7*(1-ratio) : .59*(1-ratio);
        fx+=rx*pull; fy+=ry*pull; fz+=rz*pull;
        ax+=p[j+3]-vx; ay+=p[j+4]-vy; az+=p[j+5]-vz;
        alarm=max(alarm,p[j+7]-.078);
        const q=j>>1;
        if(cues[q]>serial && t>=cues[q+1] && t-cues[q+1]<.47) {
          source=q;
          serial=cues[q];
        }
        n++;
      }
      // Onset is local, delayed by the observer's own reaction time. A
      // stored serial prevents an arriving front from echoing backward.
      // Contacts outside the seven-bird graph never receive a message.
      if(source>=0 && (!cues[b] || t-cues[b+1]>1.45)) {
        cues[b]=serial;
        cues[b+1]=t+.073+.026*trait;
        cues[b+2]=cues[source+2];
        cues[b+3]=cues[source+3];
      }
      const age=t-cues[b+1];
      const turn=cues[b] ? max(0,min(1,age*4,(1.8+.22*trait-age)*1.6)) : 0;
      const social=(4.8+.65*trait)*(1-.66*alarm)/max(1,n);
      ax=ax*social+fx;
      ay=ay*social+fy;
      az=az*social+fz;
      // Roost fidelity and visual contact with the distant mass.
      const far=sqrt(dx*dx+dy*dy+dz*dz);
      totalRadius+=far;
      // Fliers losing visual contact trim speed first, before their
      // separation becomes a detached satellite flock.
      const outward=-(dx*(vx-svx)+dy*(vy-svy)+dz*(vz-svz))/(1+far);
      const edge=max(0,min(1,(far-44)/30));
      const wide=cover[(floor(x/12)&31)|((floor(y/12)&15)<<5)|((floor(z/12)&31)<<9)];
      const isolated=max(0,1-wide/(.012*count));
      const home=.15*isolated+.019-.056*compact+.08*gather+.044*(1-order)
        +.006*max(0,far-54)+.009*edge*edge*max(0,outward)+.24*(1-n/K);
      const regroup=.46*isolated+(.22-.11*compact+gather*.32)+.68*(1-order)+.7*(1-n/K);
      ax+=dx*home+(svx-vx)*regroup;
      ay+=dy*home+(svy-vy)*regroup;
      az+=dz*home+(svz-vz)*regroup;
      // Starlings nearing the shoreline favor a turn back over open water.
      // Increase the restoring force smoothly, without clipping positions.
      const shore=sqrt(x*x+z*z);
      const lake=.00052*shore+.0004*max(0,shore-130)**2;
      ax-=x*lake;
      az-=z*lake;
      ay+=.32*(max(0,34-y)**2-max(0,y-109)**2)+(65-y)*(.045+.003*abs(65-y))-.75*vy;
      // Local shear and lift differ between adjacent air parcels.
      const shear=breeze*9.8*gustX+cues[b+2]*turn;
      ax-=vz*shear/speed;
      az+=vx*shear/speed;
      ay+=breeze*11.3*gustY+cues[b+3]*turn;
      ax+=sin(phase+t*1.5);
      ay+=.68*sin(phase*2+t*1.34);
      az+=cos(phase+t*1.31);
      // The sound front crosses the birds' individual positions. Recovery
      // is local first, then the separated streams can see each other again.
      if(blast<2.8) {
        const age=blast-sqrt((x+75)**2+(y-2)**2+(z-130)**2)/245;
        if(age>0 && age<.64) {
          const force=30*(1-age/.64);
          ax+=force*(.46+sin(.07*x+.056*z)+.64*sin(phase));
          ay+=force*(.5+.88*cos(.096*x)+.58*sin(2*phase));
          az+=force*(-.68+sin(.071*z)+.62*cos(phase));
          alarm=max(alarm,1-age*.5);
        }
      }
      if(eagle) {
        const rx=x-ex,ry=y-ey,rz=z-ez;
        const r2=rx*rx+ry*ry+rz*rz;
        if(r2<1024) {
          const r=sqrt(r2+.001);
          const power=1-r/32;
          const panic=52*power*power/r;
          ax+=panic*rx;
          ay+=panic*ry;
          az+=panic*rz;
          alarm=max(alarm,min(1,power*1.9));
        }
      }
      const goal=14+trait*.95+5.5*alarm+1.8*gustY+turn*2.35-edge*max(-3.5,min(2.5,outward*.38));
      // Preserve airspeed through a reversal. Redirect lift sideways
      // before sustained braking can leave a bird hanging in space.
      const along=(vx*ax+vy*ay+vz*az)/speed;
      const thrust=max(3.35*(goal-speed),6*(9-speed)-along)/speed;
      ax+=thrust*vx;
      ay+=thrust*vy;
      az+=thrust*vz;
      const limit=min(1,(14+16*alarm)/sqrt(ax*ax+ay*ay+az*az+.001));
      const roll=(vx*az-vz*ax)*limit/(9.81*speed);
      m[b]=vx+ax*limit*dt;
      m[b+1]=vy+ay*limit*dt;
      m[b+2]=vz+az*limit*dt;
      m[b+3]=alarm;
      p[k+6]+=(Math.atan(roll)-p[k+6])*dt*5.5;
    }
    for(let k=0,b=0;k<p.length;k+=8,b+=4) {
      if(p[k+7]<0) continue;
      ux+=(p[k+3]=m[b]); uy+=(p[k+4]=m[b+1]); uz+=(p[k+5]=m[b+2]);
      p[k+7]=m[b+3];
      sx+=(p[k]+=dt*m[b]); sy+=(p[k+1]+=dt*m[b+1]); sz+=(p[k+2]+=dt*m[b+2]);
      living++;
    }
    this.radius=totalRadius/living;
    center[0]=sx/living; center[1]=sy/living; center[2]=sz/living;
    velocity[0]=ux/living; velocity[1]=uy/living; velocity[2]=uz/living;
  }
}
