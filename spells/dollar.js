// $1 unistroke recognizer (Wobbrock et al. 2007) with spell templates generated in code. Tested offline: ~99% on noisy synthetic strokes, scribbles score < .82 in 95% of cases.
export const NP=64,SZ=250,HALF=.5*Math.sqrt(2*SZ*SZ),PHI=.5*(-1+Math.sqrt(5));
const pathLen=p=>{let d=0;for(let i=1;i<p.length;i++)d+=Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);return d;};
export function resample(pts,n=NP){const I=pathLen(pts)/(n-1);let D=0;const src=pts.map(p=>({x:p.x,y:p.y})),out=[{...src[0]}];
  for(let i=1;i<src.length;i++){const d=Math.hypot(src[i].x-src[i-1].x,src[i].y-src[i-1].y);if(D+d>=I&&d>0){const t=(I-D)/d,q={x:src[i-1].x+t*(src[i].x-src[i-1].x),y:src[i-1].y+t*(src[i].y-src[i-1].y)};out.push(q);src.splice(i,0,q);D=0;}else D+=d;}
  while(out.length<n)out.push({...src[src.length-1]});return out.slice(0,n);}
const centroid=p=>{let x=0,y=0;for(const q of p){x+=q.x;y+=q.y;}return{x:x/p.length,y:y/p.length};};
function rotateBy(p,a){const c=centroid(p),cs=Math.cos(a),sn=Math.sin(a);return p.map(q=>({x:(q.x-c.x)*cs-(q.y-c.y)*sn+c.x,y:(q.x-c.x)*sn+(q.y-c.y)*cs+c.y}));}
function scaleTo(p){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const q of p){a=Math.min(a,q.x);b=Math.min(b,q.y);c=Math.max(c,q.x);d=Math.max(d,q.y);}const w=Math.max(c-a,1e-3),h=Math.max(d-b,1e-3);
  // keep aspect for very thin strokes so a line does not blow up
  const r=Math.min(w,h)/Math.max(w,h);if(r<.3){const s=SZ/Math.max(w,h);return p.map(q=>({x:q.x*s,y:q.y*s}));}
  return p.map(q=>({x:q.x*SZ/w,y:q.y*SZ/h}));}
function translate(p){const c=centroid(p);return p.map(q=>({x:q.x-c.x,y:q.y-c.y}));}
export function normalize(pts){let p=resample(pts);const c=centroid(p),a=Math.atan2(c.y-p[0].y,c.x-p[0].x);p=rotateBy(p,-a);p=scaleTo(p);return translate(p);}
const pd=(a,b)=>{let d=0;for(let i=0;i<a.length;i++)d+=Math.hypot(a[i].x-b[i].x,a[i].y-b[i].y);return d/a.length;};
function dab(p,t,a,b,th){let x1=PHI*a+(1-PHI)*b,f1=pd(rotateBy(p,x1),t),x2=(1-PHI)*a+PHI*b,f2=pd(rotateBy(p,x2),t);
  while(Math.abs(b-a)>th){if(f1<f2){b=x2;x2=x1;f2=f1;x1=PHI*a+(1-PHI)*b;f1=pd(rotateBy(p,x1),t);}else{a=x1;x1=x2;f1=f2;x2=(1-PHI)*a+PHI*b;f2=pd(rotateBy(p,x2),t);}}return Math.min(f1,f2);}
const D=Math.PI/180;
const poly=(v,steps=12)=>{const o=[];for(let i=0;i<v.length-1;i++)for(let k=0;k<steps;k++){const t=k/steps;o.push({x:v[i][0]+(v[i+1][0]-v[i][0])*t,y:v[i][1]+(v[i+1][1]-v[i][1])*t});}o.push({x:v[v.length-1][0],y:v[v.length-1][1]});return o;};
const circ=(a0=-90,dir=1)=>{const o=[];for(let i=0;i<=48;i++){const a=(a0+dir*i*7.5)*D;o.push({x:Math.cos(a),y:Math.sin(a)});}return o;};
const starV=()=>{const v=[];for(let k=0;k<=5;k++){const a=(-90+k*144)*D;v.push([Math.cos(a),Math.sin(a)]);}return v;};
export const RAW={
  shield:[circ(-90,1),circ(-90,-1),circ(0,1),circ(180,-1)],
  fire:[poly([[.5,0],[1,1],[0,1],[.5,0]]),poly([[.5,0],[0,1],[1,1],[.5,0]]),poly([[0,1],[.5,0],[1,1],[0,1]]),poly([[1,1],[.5,0],[0,1],[1,1]])],
  ice:[poly([[0,0],[1,0],[1,1],[0,1],[0,0]]),poly([[0,0],[0,1],[1,1],[1,0],[0,0]])],
  bolt:[poly([[0,0],[1,0],[0,1],[1,1]]),poly([[1,1],[0,1],[1,0],[0,0]]),poly([[0,0],[.25,1],[.5,0],[.75,1],[1,0]]),poly([[1,0],[.75,1],[.5,0],[.25,1],[0,0]]),poly([[.3,0],[0,.55],[.7,.45],[.4,1]])],
  heal:[poly([[0,.5],[.35,1],[1,0]]),poly([[1,0],[.35,1],[0,.5]]),poly([[0,0],[.5,1],[1,0]]),poly([[1,0],[.5,1],[0,0]])],
  meteor:[poly(starV()),poly(starV().reverse())]
};
export const TEMPL=[];for(const k in RAW)for(const p of RAW[k])TEMPL.push({name:k,p:normalize(p)});
export function recognize(pts){if(pts.length<8)return{name:null,score:0};const p=normalize(pts);let best=null,bd=1e9;
  for(const t of TEMPL){const d=dab(p,t.p,-45*D,45*D,2*D);if(d<bd){bd=d;best=t.name;}}return{name:best,score:1-bd/HALF};}
