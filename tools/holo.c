#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{float x,y,z;}v3;
static inline v3 V(float x,float y,float z){v3 r={x,y,z};return r;}
static inline v3 add(v3 a,v3 b){return V(a.x+b.x,a.y+b.y,a.z+b.z);}
static inline v3 sub(v3 a,v3 b){return V(a.x-b.x,a.y-b.y,a.z-b.z);}
static inline v3 mul(v3 a,float s){return V(a.x*s,a.y*s,a.z*s);}
static inline float dot(v3 a,v3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline v3 cross(v3 a,v3 b){return V(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
static inline float len(v3 a){return sqrtf(dot(a,a));}
static inline v3 nrm(v3 a){return mul(a,1.f/len(a));}
static inline float clampf(float x,float a,float b){return x<a?a:x>b?b:x;}
static inline float mixf(float a,float b,float t){return a+(b-a)*t;}
static inline float smin(float a,float b,float k){float h=clampf(0.5f+0.5f*(b-a)/k,0,1);return mixf(b,a,h)-k*h*(1-h);}
static inline float smoothstep(float a,float b,float x){float t=clampf((x-a)/(b-a),0,1);return t*t*(3-2*t);}
/* rotation helpers */
static v3 rotX(v3 p,float a){float c=cosf(a),s=sinf(a);return V(p.x,c*p.y-s*p.z,s*p.y+c*p.z);}
static v3 rotY(v3 p,float a){float c=cosf(a),s=sinf(a);return V(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
static v3 rotZ(v3 p,float a){float c=cosf(a),s=sinf(a);return V(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}
#define D2R 0.0174533f
/* capsule list */
#define MAXC 40
static v3 CA[MAXC],CB[MAXC];static float RA[MAXC],RB[MAXC];static int CG[MAXC];static int NC=0;
static void cap(v3 a,v3 b,float ra,float rb,int g){CA[NC]=a;CB[NC]=b;RA[NC]=ra;RB[NC]=rb;CG[NC]=g;NC++;}
static float sdCap(v3 p,int i){v3 pa=sub(p,CA[i]),ba=sub(CB[i],CA[i]);float h=clampf(dot(pa,ba)/dot(ba,ba),0,1);return len(sub(pa,mul(ba,h)))-mixf(RA[i],RB[i],h);}
static v3 TIP;
/* hand built in local frame: x across (thumb +x), y toward fingers, z = back of hand (toward camera) */
static void finger(v3 base,float splay,float *flex,float *L,float r0,float r1,int g,v3 *tipOut){
  v3 dir=rotZ(V(0,1,0),splay*D2R); v3 axis=nrm(cross(dir,V(0,0,1))); /* bend axis */
  v3 p=base; v3 d=dir; float r=r0; float total=L[0]+L[1]+L[2]; float acc=0;
  for(int i=0;i<3;i++){
    /* rotate d around axis by flex (bend toward -z i.e. palm) */
    float a=-flex[i]*D2R; v3 k=axis; float c=cosf(a),s=sinf(a);
    d=add(add(mul(d,c),mul(cross(k,d),s)),mul(k,dot(k,d)*(1-c)));
    v3 q=add(p,mul(d,L[i])); acc+=L[i];
    float rn=mixf(r0,r1,acc/total);
    cap(p,q,r,rn,g); p=q; r=rn;
  }
  if(tipOut)*tipOut=p;
}
static int HAND_N;
static void build(){
  NC=0;
  /* palm: capsules from wrist fan to knuckles */
  v3 K[4]={V(0.028f,0.084f,0),V(0.007f,0.089f,0.001f),V(-0.014f,0.085f,0),V(-0.032f,0.075f,-0.002f)};
  v3 W[4]={V(0.016f,0.004f,0),V(0.005f,0.0f,0.002f),V(-0.008f,0.0f,0.002f),V(-0.018f,0.006f,0)};
  float pr[4]={0.0125f,0.0125f,0.012f,0.0115f};
  for(int i=0;i<4;i++)cap(W[i],K[i],pr[i]*1.05f,pr[i],0);
  /* forearm */
  cap(V(0,-0.09f,-0.002f),V(0,0.005f,0.0f),0.024f,0.021f,0);
  /* fingers */
  float Li[3]={0.044f,0.026f,0.021f},Lm[3]={0.048f,0.029f,0.022f},Lr[3]={0.045f,0.027f,0.021f},Lp[3]={0.034f,0.020f,0.018f};
  float Fi[3]={8,6,4},Fm[3]={28,34,22},Fr[3]={40,46,28},Fp[3]={46,50,30};
  finger(K[0],-10,Fi,Li,0.0098f,0.0074f,1,&TIP);
  finger(K[1],-2,Fm,Lm,0.0102f,0.0076f,1,NULL);
  finger(K[2],6,Fr,Lr,0.0097f,0.0072f,1,NULL);
  finger(K[3],14,Fp,Lp,0.0086f,0.0064f,1,NULL);
  /* thumb */
  v3 t0=V(0.020f,0.012f,-0.004f), t1=V(0.047f,0.040f,-0.014f);
  cap(t0,t1,0.0145f,0.0118f,0);
  v3 d=nrm(V(0.55f,0.80f,-0.12f)); v3 t2=add(t1,mul(d,0.033f));
  cap(t1,t2,0.0115f,0.0100f,1);
  v3 d2=nrm(V(0.35f,0.92f,-0.18f)); v3 t3=add(t2,mul(d2,0.027f));
  cap(t2,t3,0.0100f,0.0086f,1);
  HAND_N=NC;
}
/* hand global transform */
static float HRX=-22*D2R,HRY=-28*D2R,HRZ=-34*D2R; static v3 HPOS={-0.045f,-0.035f,0};
static v3 toLocal(v3 p){p=sub(p,HPOS);p=rotZ(p,-HRZ);p=rotY(p,-HRY);p=rotX(p,-HRX);return p;}
static v3 toWorld(v3 p){p=rotX(p,HRX);p=rotY(p,HRY);p=rotZ(p,HRZ);return add(p,HPOS);}
static float sdHand(v3 pw){
  v3 p=toLocal(pw);
  if(len(sub(p,V(0,0.06f,0)))>0.16f) return len(sub(p,V(0,0.06f,0)))-0.15f;
  float dp=1e9f,df=1e9f;
  for(int i=0;i<NC;i++){float d=sdCap(p,i); if(CG[i]==0) dp=smin(dp,d,0.014f); else df=smin(df,d,0.0035f);}
  return smin(dp,df,0.007f);
}
/* cube */
static v3 CC; static float CH=0.032f; static float CRX=28*D2R,CRY=38*D2R,CRZ=8*D2R;
static v3 cLocal(v3 p){p=sub(p,CC);p=rotZ(p,-CRZ);p=rotY(p,-CRY);p=rotX(p,-CRX);return p;}
static v3 cWorldDir(v3 d){d=rotX(d,CRX);d=rotY(d,CRY);d=rotZ(d,CRZ);return d;}
static float sdBox(v3 p,float h,float r){v3 q=V(fabsf(p.x)-h+r,fabsf(p.y)-h+r,fabsf(p.z)-h+r);v3 m=V(fmaxf(q.x,0),fmaxf(q.y,0),fmaxf(q.z,0));return len(m)+fminf(fmaxf(q.x,fmaxf(q.y,q.z)),0)-r;}
static float sdCube(v3 pw){return sdBox(cLocal(pw),CH,0.0025f);}
static v3 gradH(v3 p){float e=0.0004f;return nrm(V(sdHand(add(p,V(e,0,0)))-sdHand(sub(p,V(e,0,0))),sdHand(add(p,V(0,e,0)))-sdHand(sub(p,V(0,e,0))),sdHand(add(p,V(0,0,e)))-sdHand(sub(p,V(0,0,e)))));}
static v3 gradC(v3 p){float e=0.0003f;return nrm(V(sdCube(add(p,V(e,0,0)))-sdCube(sub(p,V(e,0,0))),sdCube(add(p,V(0,e,0)))-sdCube(sub(p,V(0,e,0))),sdCube(add(p,V(0,0,e)))-sdCube(sub(p,V(0,0,e)))));}
static float hash(int a,int b,int c){unsigned h=a*374761393u+b*668265263u+c*2147483647u;h=(h^(h>>13))*1274126177u;return (h&0xffff)/65535.f;}
int main(int argc,char**argv){
  int W=atoi(argv[1]),H=atoi(argv[2]);
  build();
  /* index tip in world, place cube touching it */
  v3 tipW=toWorld(TIP);
  v3 dir=nrm(V(0.55f,0.62f,-0.25f));
  float lo=0,hi=0.2f; for(int it=0;it<60;it++){float m=(lo+hi)/2;CC=add(tipW,mul(dir,m));float d=sdCube(tipW);if(d<0.0012f)lo=m;else hi=m;}
  CC=add(tipW,mul(dir,lo));
  fprintf(stderr,"tip %f %f %f cube %f %f %f\n",tipW.x,tipW.y,tipW.z,CC.x,CC.y,CC.z);
  v3 ro=V(0.03f,0.05f,0.40f); v3 ta=V(0.045f,0.035f,0.0f);
  v3 fw=nrm(sub(ta,ro)),rt=nrm(cross(fw,V(0,1,0))),up=cross(rt,fw);
  float fov=tanf(19*D2R);
  unsigned char*img=malloc(W*H*3);
  v3 ACC=V(0.47f,0.66f,0.98f);
  #pragma omp parallel for schedule(dynamic,4)
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){
    float u=(2*(i+0.5f)/W-1)*fov*W/H, v=(1-2*(j+0.5f)/H)*fov;
    v3 rd=nrm(add(add(fw,mul(rt,u)),mul(up,v)));
    /* background */
    float vg=1-0.55f*(u*u+v*v)/(fov*fov*1.6f);
    v3 col=mul(V(0.075f,0.085f,0.105f),clampf(vg,0.35f,1));
    /* floor plane y=-0.085 */
    if(rd.y<0){float t=(-0.085f-ro.y)/rd.y; v3 p=add(ro,mul(rd,t)); float rr=sqrtf(p.x*p.x+(p.z)*(p.z));
      float ring=fabsf(fmodf(rr+100,0.035f)-0.0175f); float lw=0.0006f*t/0.3f;
      float line=1-smoothstep(lw*0.5f,lw*1.6f,0.0175f-ring);
      float ang=atan2f(p.z,p.x); float rad=fabsf(fmodf(ang/(2*3.14159f)*16+100,1.f)-0.5f)*rr*6.28f/16;
      float rl=1-smoothstep(lw*0.4f,lw*1.4f,rad);
      float fade=expf(-rr*7)*smoothstep(0.6f,0.25f,t);
      float g=fmaxf(1-line,rl)*fade*0.35f; col=add(col,mul(ACC,g*0.35f)); }
    /* march cube */
    float tC=1e9f,t=0.05f; for(int s=0;s<160;s++){v3 p=add(ro,mul(rd,t));float d=sdCube(p);if(d<0.00005f){tC=t;break;}t+=d;if(t>1)break;}
    if(tC<1e8f){
      v3 p=add(ro,mul(rd,tC)); v3 n=gradC(p); v3 q=cLocal(p);
      float ax=fabsf(q.x),ay=fabsf(q.y),az=fabsf(q.z); float a,b; int face;
      if(ax>=ay&&ax>=az){a=q.y;b=q.z;face=q.x>0?0:1;}else if(ay>=az){a=q.x;b=q.z;face=q.y>0?2:3;}else{a=q.x;b=q.y;face=q.z>0?4:5;}
      float ua=(a+CH)/(2*CH)*3, ub=(b+CH)/(2*CH)*3;
      int ca=(int)fminf(fmaxf(ua,0),2.999f), cb=(int)fminf(fmaxf(ub,0),2.999f);
      float fa=ua-floorf(ua), fb=ub-floorf(ub);
      float gl=fminf(fminf(fa,1-fa),fminf(fb,1-fb));
      float grid=1-smoothstep(0.02f,0.06f,gl);
      float ndl=0.55f+0.45f*fmaxf(dot(n,nrm(V(-0.3f,0.8f,0.5f))),0);
      float cell=0.78f+0.22f*hash(ca,cb,face);
      /* contact glow */
      float dc=len(sub(p,tipW)); float cg=expf(-dc*dc/(0.012f*0.012f));
      float rings=0; {float x=dc/0.006f; rings=powf(0.5f+0.5f*cosf(x*6.2832f),6)*expf(-dc/0.02f);}
      v3 panel=mul(V(0.40f,0.70f,1.0f),cell*ndl*0.98f);
      v3 c=add(mul(panel,1-grid),mul(V(1,1,1),grid*1.25f));
      /* edges & corner brackets */
      float ex=CH-fabsf(q.x),ey=CH-fabsf(q.y),ez=CH-fabsf(q.z);
      float lo1=fminf(ex,fminf(ey,ez)), hi1=fmaxf(ex,fmaxf(ey,ez)); float mid1=ex+ey+ez-lo1-hi1;
      float isCorner=1-smoothstep(0.008f,0.010f,hi1);
      float th=mixf(0.0011f,0.0030f,isCorner);
      float onEdge=1-smoothstep(th,th+0.0007f,mid1);
      c=add(mul(c,1-onEdge),mul(V(1,1,1),onEdge*(0.85f+0.6f*isCorner)));
      c=add(c,mul(V(0.85f,0.92f,1),cg*0.55f+rings*0.28f));
      col=c;
    }
    /* march hand */
    t=0.05f; float tH=1e9f; for(int s=0;s<200;s++){v3 p=add(ro,mul(rd,t));float d=sdHand(p);if(d<0.00006f){tH=t;break;}t+=d*0.9f;if(t>1)break;}
    if(tH<tC){
      v3 p=add(ro,mul(rd,tH)); v3 n=gradH(p); v3 pl=toLocal(p);
      float ndv=fabsf(dot(n,rd)); float fr=powf(1-ndv,2.6f);
      float key=fmaxf(dot(n,nrm(V(-0.4f,0.6f,0.7f))),0);
      float scan=0.5f+0.5f*cosf(pl.y*900); scan=0.88f+0.12f*scan;
      float alpha=(0.12f+0.85f*fr+0.08f*key)*scan;
      /* forearm fade */
      alpha*=smoothstep(-0.055f,0.0f,pl.y);
      /* cut ring at wrist end */
      float cut=expf(-powf((pl.y+0.05f)/0.004f,2))*0.0f;
      v3 hc=add(mul(ACC,0.42f+1.7f*fr+0.30f*key),mul(V(1,1,1),powf(fr,5)*0.5f+cut));
      /* contact glow on fingertip */
      float dt=len(sub(p,tipW)); hc=add(hc,mul(V(1,1,1),expf(-dt*dt/(0.007f*0.007f))*1.2f));
      alpha=clampf(alpha+expf(-dt*dt/(0.007f*0.007f))*0.5f,0,1);
      col=add(mul(col,1-alpha),mul(hc,alpha));
    }
    int k=(j*W+i)*3; for(int c=0;c<3;c++){float x=(c==0?col.x:c==1?col.y:col.z); x=x/(1+0.15f*x); x=powf(clampf(x,0,1),1/1.1f); img[k+c]=(unsigned char)(x*255+0.5f);}
  }
  FILE*f=fopen(argv[3],"wb");fprintf(f,"P6 %d %d 255\n",W,H);fwrite(img,1,W*H*3,f);fclose(f);
  /* project tip to screen for overlay */
  v3 d=sub(tipW,ro); float zc=dot(d,fw); float sx=dot(d,rt)/zc/fov/((float)W/H), sy=dot(d,up)/zc/fov;
  printf("%f %f\n",(sx+1)/2,(1-sy)/2);
  return 0;
}
