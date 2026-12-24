// Bake optical depth and single-scattered light of a stratocumulus field.
// Coordinates in km. Lookup is angular with more texels near the horizon.
#include <cmath>
#include <cstdio>
#include <thread>
#include <algorithm>
#include <atomic>
using namespace std;
constexpr int N=128,W=8192,H=1536;
float table[N*N*N];
unsigned char tex[H][W][3];
float mix(float a,float b,float x){return a+(b-a)*x;}
float sat(float v){return clamp(v,0.f,1.f);}
float smooth(float v){return v*v*(3.f-2.f*v);}
float noise(float x,float y,float z){
 int a=floorf(x),b=floorf(y),c=floorf(z);
 x=smooth(x-a);y=smooth(y-b);z=smooth(z-c);
 auto p=[&](int j,int k){int off=((k&127)<<14)+((j&127)<<7);
 return mix(table[off+(a&127)],table[off+((a+1)&127)],x);};
 return mix(mix(p(b,c),p(b+1,c),y),mix(p(b,c+1),p(b+1,c+1),y),z);
}
// Two dissimilar octaves drive large-scale advection. A second domain
// follows the curl of the first to break up edges into illuminated filaments.
float density(float x,float y,float z,int steps){
 float u=x*.82f+y*1.7f,v=z*1.38f,w=y*4.2f;
 float f=noise(u*.42,v*.42,w*.25)*.46f + noise(u,v,w)*.32f;
 u+=.43f*noise(u*2.7f,v*2.6f,w);
 v+=.56f*noise(v*3.1f,u*2.1f,w+.7f);
 float s=.17f;
 for(int k=0;k<steps;k++){
  float t=u*1.7f+v*1.12f;
  v=v*1.7f-u*1.12f;u=t;w*=2.02f;
  f+=s*noise(u+7,v+1,w);s*=.6f;
 }
 float h=abs(y-1.28f)*3.55f;
 return sat((f-.636f-1.25f*s-.245f*h*h)*16.f);
}
atomic<int> row=0;
void run(){
 for(int j;(j=row++)<H;){
  float t=1-(j+.5f)/H, a=t*t*1.57079633f, sy=sinf(a),xy=cosf(a)/max(.015f,sy);
  for(int i=0;i<W;i++){
   float b=((i+.5f)/W-.5f)*6.2831853f;
   float x=sinf(b)*xy, z=-cosf(b)*xy;
   float l=0,tr=1;
   float cir=noise(x*.6f,z*.8f,9)*.54f;
   float s=.24f,u=x*1.31f,v=z*6.5f+2.46f*noise(x,z,3)+.6f*noise(x*5,z*5,1);
   for(int k=0;k<7;k++){cir+=s*noise(u,v,13);s*=.6f;u*=2.04f;v*=2.02f;}
   if(sy>.02f){
    int n=39+min(160.f,11.f/sy);
    float dy=.58f/n;
    for(int k=0;k<n && tr>.012;k++){
     float y=1.f+(k+.5f)*dy;
     float f=density(x*y,y,z*y,8);
     if(f<.001f)continue;
     float shadow=0;
     for(float d=.025f;d<1.6f;d*=1.85f)
       shadow+=d*density(x*y+.3f*d,y+d*.104f,z*y-d,3);
     float ext=1-expf(-f*dy*9.7f/sy);
     l+=tr*ext*(.045f+.91f*expf(-shadow*6.f)+.09f*(y-1)*1.7f);
     tr*=1-ext;
    }
   }
   tex[j][i][0]=255*sat(1-tr);tex[j][i][1]=255*sat(l);tex[j][i][2]=255*sat((cir-.3f)*1.8f);
  }
 }
}
int main(){
 unsigned r=43258;
 for(auto& n:table){r=1664525*r+1013904223;n=(r>>8)/16777216.f;}
 thread th[6]; for(auto& t:th)t=thread(run);
 for(auto& t:th)t.join();
 fwrite(tex,1,sizeof(tex),stdout);
}
