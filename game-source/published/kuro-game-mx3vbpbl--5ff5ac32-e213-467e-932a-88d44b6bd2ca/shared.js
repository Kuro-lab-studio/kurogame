(function(){
const cv=document.getElementById('c');
const R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true});
R.setPixelRatio(Math.min(devicePixelRatio,2));
const S=new THREE.Scene();
const cam=new THREE.PerspectiveCamera(45,1,.1,100);cam.position.set(0,0,5.5);
S.add(new THREE.HemisphereLight(0xffffff,0x886688,.9));
const dl=new THREE.DirectionalLight(0xfff0e0,1.1);dl.position.set(3,4,5);S.add(dl);const rl=new THREE.DirectionalLight(0x9ab8ff,.4);rl.position.set(-4,1,-3);S.add(rl);

const root=new THREE.Group();S.add(root);
const geo=new THREE.SphereGeometry(1,96,72);
const pos=geo.attributes.position, N=pos.count;
const dirs=new Float32Array(pos.array), rest=new Float32Array(N*3), disp=new Float32Array(N*3), vel=new Float32Array(N*3);
const colA=new Float32Array(N*3);geo.setAttribute('color',new THREE.BufferAttribute(colA,3));
const g=(a,s)=>Math.exp(-a*a/(2*s*s));
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
function hairMask(v){return sm(-.05,.05,v.y-(.62-Math.max(0,-v.z)*1.0+Math.max(0,v.z)*.08))}
function shape(v){
  const f=Math.max(0,v.z),p=v.clone();p.x*=.82;p.y*=1.12;p.z*=.9;
  if(v.y<-.1){const t=-.1-v.y;p.x*=1-.32*t*t}
  const ax=Math.abs(p.x),y=p.y;let b=0;
  b+=.1*g(p.x,.06)*g(y-.05,.2)+.14*g(p.x,.11)*g(y+.17,.07);
  b-=.065*g(ax-.3,.11)*g(y-.22,.09);
  b+=.05*g(y-.4,.06)*g(p.x,.5);
  b+=.05*g(p.x,.2)*g(y+.43,.07)-.012*g(p.x,.2)*g(y+.455,.012);
  b+=.05*g(ax-.5,.15)*g(y+.1,.2);
  b+=.06*g(p.x,.18)*g(y+.82,.1);
  p.z+=b*f;
  const h=hairMask(v);p.multiplyScalar(1+.035*h);
  return p;
}
const tmp=new THREE.Vector3();
for(let i=0;i<N;i++){tmp.set(dirs[i*3],dirs[i*3+1],dirs[i*3+2]);const p=shape(tmp);rest[i*3]=p.x;rest[i*3+1]=p.y;rest[i*3+2]=p.z}
function surf(x,y){const vx=x/.82,vy=y/1.12,vz=Math.sqrt(Math.max(.01,1-vx*vx-vy*vy));return shape(new THREE.Vector3(vx,vy,vz).normalize())}
const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:0});
const head=new THREE.Mesh(geo,mat);root.add(head);
const pick=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({visible:false}));pick.scale.set(.88,1.15,.95);root.add(pick);
const C=new THREE.Color(),SK=new THREE.Color(),HR=new THREE.Color(),LP=new THREE.Color(),BL=new THREE.Color(0xe8837a),DK=new THREE.Color(0x4a1a1c);
function paint(){
  for(let i=0;i<N;i++){
    const i3=i*3,v=tmp.set(dirs[i3],dirs[i3+1],dirs[i3+2]),f=Math.max(0,v.z);
    const x=rest[i3],y=rest[i3+1];
    C.copy(SK);
    C.lerp(BL,.45*g(Math.abs(x)-.5,.14)*g(y+.12,.16)*f);
    C.lerp(BL,.25*g(x,.1)*g(y+.2,.1)*f);
    C.multiplyScalar(1-.18*g(Math.abs(x)-.3,.12)*g(y-.22,.1)*f);
    C.lerp(LP,.9*g(x,.2)*g(y+.43,.045)*f);
    C.lerp(DK,.85*g(x,.19)*g(y+.457,.01)*f);
    C.lerp(HR,hairMask(v));
    const n=(Math.sin(i*12.9898)*43758.5453)%1*.015;
    colA[i3]=C.r+n;colA[i3+1]=C.g+n;colA[i3+2]=C.b+n;
  }
  geo.attributes.color.needsUpdate=true;
}
function nearest(p){let b=0,bd=1e9;for(let i=0;i<N;i++){const dx=rest[i*3]-p.x,dy=rest[i*3+1]-p.y,dz=rest[i*3+2]-p.z,d=dx*dx+dy*dy+dz*dz;if(d<bd){bd=d;b=i}}return b}
const parts=[];
function add(obj,rp){root.add(obj);parts.push({m:obj,rp:rp.clone(),idx:nearest(rp)})}
const skinM=new THREE.MeshStandardMaterial({roughness:.55}),hairM=new THREE.MeshStandardMaterial({roughness:.8});
const ec=document.createElement('canvas');ec.width=512;ec.height=256;const ex=ec.getContext('2d'),etex=new THREE.CanvasTexture(ec);
function paintEye(col){
  ex.fillStyle='#f4eeea';ex.fillRect(0,0,512,256);
  const gr=ex.createRadialGradient(128,128,10,128,128,44);gr.addColorStop(0,col);gr.addColorStop(.75,col);gr.addColorStop(1,'#1a1a1a');
  ex.fillStyle=gr;ex.beginPath();ex.arc(128,128,44,0,7);ex.fill();
  ex.strokeStyle='rgba(255,255,255,.25)';ex.lineWidth=2;for(let a=0;a<24;a++){ex.beginPath();ex.moveTo(128+Math.cos(a/24*6.283)*14,128+Math.sin(a/24*6.283)*14);ex.lineTo(128+Math.cos(a/24*6.283)*38,128+Math.sin(a/24*6.283)*38);ex.stroke()}
  ex.fillStyle='#050505';ex.beginPath();ex.arc(128,128,17,0,7);ex.fill();
  ex.fillStyle='rgba(255,255,255,.9)';ex.beginPath();ex.arc(116,114,7,0,7);ex.fill();
  etex.needsUpdate=true;
}
const eyeM=new THREE.MeshStandardMaterial({map:etex,roughness:.12});
const eyes=[],brows=[];
[-1,1].forEach(s=>{
  const grp=new THREE.Group(),ball=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),eyeM);
  const lid=new THREE.Mesh(new THREE.SphereGeometry(1.08,24,14,0,Math.PI*2,0,1.25),skinM);
  grp.add(ball,lid);grp.scale.setScalar(.125);
  const rp=surf(s*.3,.22);rp.z-=.035;add(grp,rp);eyes.push({ball,lid});
  const br=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),hairM);br.scale.set(.17,.03,.045);br.rotation.z=-s*.12;
  const bp=surf(s*.3,.4);bp.z+=.012;add(br,bp);brows.push(parts[parts.length-1]);
  const ear=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),skinM);ear.scale.set(.05,.14,.09);ear.rotation.z=s*.1;
  add(ear,new THREE.Vector3(s*.83,-.02,-.04));
  const ns=new THREE.Mesh(new THREE.SphereGeometry(1,10,8),new THREE.MeshStandardMaterial({color:0x2a1010}));ns.scale.set(.028,.018,.02);
  const np=surf(s*.065,-.2);np.z-=.005;add(ns,np);
});

const mouthP=new THREE.Mesh(new THREE.SphereGeometry(1,20,12),new THREE.MeshStandardMaterial({color:0x4a0c14,roughness:.8}));
const teeth=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshStandardMaterial({color:0xfaf6ee}));teeth.scale.set(.8,.3,.5);teeth.position.set(0,.6,.55);mouthP.add(teeth);
add(mouthP,surf(0,-.458));
let heavy=false,voice=true,talkUntil=0,nextSay=4,mood='normal',moodUntil=0,cx=0,cy=0,lastMove=-9,actx=null,osc=null,og=null;
addEventListener('pointermove',e=>{cx=e.clientX/innerWidth*2-1;cy=-(e.clientY/innerHeight*2-1);lastMove=t});
function audio(){if(actx)return;try{actx=new (window.AudioContext||window.webkitAudioContext)();osc=actx.createOscillator();og=actx.createGain();osc.type='triangle';osc.frequency.value=300;og.gain.value=0;osc.connect(og).connect(actx.destination);osc.start()}catch(e){actx=null}}
function boom(){if(!actx||muted)return;const n=actx.createBufferSource(),b=actx.createBuffer(1,actx.sampleRate*.4,actx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3);n.buffer=b;const gg=actx.createGain();gg.gain.value=.5;n.connect(gg).connect(actx.destination);n.start()}
const smileM=new THREE.Mesh(new THREE.TorusGeometry(1,.1,8,24,Math.PI),new THREE.MeshStandardMaterial({color:0x7a2030,roughness:.6,side:THREE.DoubleSide}));
{const sp=surf(0,-.452);sp.z+=.012;add(smileM,sp)}
const baseParts=parts.length,darts=[],lumps=[],bombs=[];
let inflate=0,soot=0,heatUntil=0,coldUntil=0,elecUntil=0,fireUntil=0,penDown=false,penCol=new THREE.Color(),tool='hand',damage=0,score=0,hs=0,dizzyUntil=0,laughAt=0;
const stars=new THREE.Group();for(let i=0;i<5;i++){const m=new THREE.Mesh(new THREE.OctahedronGeometry(.07),new THREE.MeshBasicMaterial({color:0xffe14d}));const a=i/5*6.283;m.position.set(Math.cos(a)*.45,0,Math.sin(a)*.45);stars.add(m)}
stars.visible=false;root.add(stars);
const FN=60,fpos=new Float32Array(FN*3),fvel=new Float32Array(FN*3),flife=new Float32Array(FN);
for(let i=0;i<FN;i++)fpos[i*3+1]=-99;
const fgeo=new THREE.BufferGeometry();fgeo.setAttribute('position',new THREE.BufferAttribute(fpos,3));
const fire=new THREE.Points(fgeo,new THREE.PointsMaterial({size:.2,color:0xff8a1a,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));fire.frustumCulled=false;root.add(fire);
function flashScr(o){const fl=document.getElementById('flash');fl.style.transition='none';fl.style.opacity=o;requestAnimationFrame(()=>{fl.style.transition='opacity .5s';fl.style.opacity=0})}
function drawAt(idx){const bx=rest[idx*3],by=rest[idx*3+1],bz=rest[idx*3+2];for(let i=0;i<N;i++){const dx=rest[i*3]-bx,dy=rest[i*3+1]-by,dz=rest[i*3+2]-bz;if(dx*dx+dy*dy+dz*dz<.0056){colA[i*3]=penCol.r;colA[i*3+1]=penCol.g;colA[i*3+2]=penCol.b}}geo.attributes.color.needsUpdate=true}
addEventListener('pointerup',()=>{penDown=false});
cv.addEventListener('pointermove',e=>{if(tool!=='pen'||!penDown||!head.visible)return;setPtr(e);const h=ray.intersectObject(pick)[0];if(!h)return;drawAt(nearest(root.worldToLocal(h.point.clone())))});
const toolEl=document.getElementById('tool'),hintEl=document.getElementById('hint');
const hints={hand:'顔をつかんで、ひっぱれ!限界までのばすと…?',dart:'顔をタップしてダーツを投げよう!鼻に当てるとボーナス!',hammer:'顔をタップしてハンマーでボコッ!ためると…?',feather:'顔の上でなぞってくすぐろう!笑いすぎると…?',bomb:'顔をタップで爆弾セット!1.4秒後にドカーン!',pump:'顔をタップで空気入れ!ふくらみすぎると…?',spicy:'顔をタップで激辛ソース!火を吹くよ!',freeze:'顔をタップで冷凍!凍ったらダーツやハンマーでパリン!',shock:'顔をタップで電撃ビリビリ!',pen:'顔をなぞってらくがき!'};
const emo={hand:'',dart:'🎯',hammer:'🔨',feather:'🪶'};
document.querySelectorAll('#tools button').forEach(b=>b.addEventListener('click',()=>{tool=b.dataset.t;document.querySelectorAll('#tools button').forEach(x=>x.classList.toggle('on',x===b));hintEl.textContent=hints[tool];}));
['pointermove','pointerdown'].forEach(ev=>addEventListener(ev,e=>{toolEl.style.left=e.clientX+'px';toolEl.style.top=e.clientY+'px'},{passive:true}));
function addPts(n){score+=n;document.getElementById('pts').textContent=score}
function bump(idx,n,str,rad){const bx=rest[idx*3],by=rest[idx*3+1],bz=rest[idx*3+2],s2=2*(rad/2)*(rad/2);for(let i=0;i<N;i++){const dx=rest[i*3]-bx,dy=rest[i*3+1]-by,dz=rest[i*3+2]-bz,d=dx*dx+dy*dy+dz*dz;if(d>rad*rad)continue;const w=Math.exp(-d/s2)*str;vel[i*3]-=n.x*w;vel[i*3+1]-=n.y*w;vel[i*3+2]-=n.z*w}}
function blip(f,d){if(!actx||muted)return;const o=actx.createOscillator(),gg=actx.createGain();o.type='square';o.frequency.value=f;gg.gain.setValueAtTime(.12,actx.currentTime);gg.gain.exponentialRampToValueAtTime(.001,actx.currentTime+d);o.connect(gg).connect(actx.destination);o.start();o.stop(actx.currentTime+d)}
function makeDart(){
  const d=new THREE.Group(),c=[0xff3d7f,0x3d9bff,0x35d07f][Math.floor(Math.random()*3)];
  const tip=new THREE.Mesh(new THREE.ConeGeometry(.018,.1,8),new THREE.MeshStandardMaterial({color:0xcccccc,metalness:.8,roughness:.3}));tip.rotation.x=Math.PI;tip.position.y=.05;
  const br=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.12,10),new THREE.MeshStandardMaterial({color:0x333333}));br.position.y=.16;
  const sh=new THREE.Mesh(new THREE.CylinderGeometry(.008,.008,.1,6),new THREE.MeshStandardMaterial({color:0xdddddd}));sh.position.y=.27;
  const fm=new THREE.MeshStandardMaterial({color:c,side:THREE.DoubleSide});
  const f1=new THREE.Mesh(new THREE.PlaneGeometry(.09,.1),fm),f2=f1.clone();f1.position.y=f2.position.y=.33;f2.rotation.y=Math.PI/2;
  d.add(tip,br,sh,f1,f2);return d;
}
function useTool(h){
  audio();if(actx&&actx.state==='suspended')actx.resume();
  const lp=root.worldToLocal(h.point.clone()),idx=nearest(lp);
  const n=new THREE.Vector3(lp.x/.7744,lp.y/1.3225,lp.z/.9025).normalize();
  const base=new THREE.Vector3(rest[idx*3],rest[idx*3+1],rest[idx*3+2]);
  toolEl.classList.remove('sw');void toolEl.offsetWidth;toolEl.classList.add('sw');
  if(tool==='dart'){
    if(darts.length>=14){const o=darts.shift();root.remove(o.p.m);parts.splice(parts.indexOf(o.p),1)}
    const d=makeDart();d.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),n);
    add(d,base.clone().addScaledVector(n,-.02));darts.push({p:parts[parts.length-1],n:n.clone(),a:1});
    bump(idx,n,2.4,.45);damage+=1;blip(900,.08);
    const dn=base.distanceTo(surf(0,-.18)),de=Math.min(base.distanceTo(surf(-.3,.22)),base.distanceTo(surf(.3,.22)));
    if(de<.16){addPts(15);setMood('panic',3);speak('目はだめ〜!!');say('ひぃっ!',600)}
    else if(dn<.13){addPts(50);setMood('angry',3);speak('ブルズアイ!?ぼくの鼻なのに〜');say('BULLSEYE!',900)}
    else{addPts(dn<.35?20:10);setMood(Math.random()<.5?'surprised':'angry',3);if(Math.random()<.5)speak(pick1(['いたっ!','ぷすっ!?','ダーツはやめて〜','刺さってるよ〜!']))}
  }else if(tool==='hammer'){
    bump(idx,n,7,.9);damage+=3;hs=1;shake=.4;dizzyUntil=t+3;boom();blip(110,.2);addPts(30);
    const lm=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),new THREE.MeshStandardMaterial({color:0xff8f8f,roughness:.5}));lm.scale.setScalar(.02);
    add(lm,base.clone().addScaledVector(n,-.03));lumps.push({m:lm,s:.02});
    say('ボコッ!',700);setMood('sad',4);speak(pick1(['ぐえっ!','ピヨピヨ…星が見える〜','いてて…','ひどい…たんこぶできた']));
  }else if(tool==='bomb'){
    const bm=new THREE.Group();bm.add(new THREE.Mesh(new THREE.SphereGeometry(.09,14,10),new THREE.MeshStandardMaterial({color:0x151515,roughness:.4})));
    const tip=new THREE.Mesh(new THREE.SphereGeometry(.03,8,6),new THREE.MeshBasicMaterial({color:0xff4a1a}));tip.position.y=.11;bm.add(tip);
    add(bm,base.clone().addScaledVector(n,.08));const bp=parts[parts.length-1];bombs.push(bp);blip(500,.1);setMood('surprised',2);speak('えっ、それ爆弾!?');
    setTimeout(()=>{
      const k=parts.indexOf(bp);if(k<0||!head.visible)return;root.remove(bp.m);parts.splice(k,1);bombs.splice(bombs.indexOf(bp),1);
      bump(idx,n,-9,1.6);boom();shake=.7;flashScr(.9);soot=1;damage+=5;dizzyUntil=t+3;burst(0xff8a1a);addPts(40);say('ドカーン!',800);setMood('sad',4);speak('けほっ…まっくろだよ〜');
      if(damage>=10){damage=0;popIt()}
    },1400);
  }else if(tool==='pump'){
    inflate+=.14;bump(idx,n,-2,2);blip(300+inflate*700,.12);addPts(5);setMood('surprised',2);
    if(inflate>=1){inflate=0;say('パーン!',800);popIt()}else speak(pick1(['ふくらむ〜!','おなかいっぱい〜','わ〜まるくなる〜']));
  }else if(tool==='spicy'){
    heatUntil=t+4.5;fireUntil=t+2.5;shake=.25;addPts(20);blip(700,.3);setMood('panic',3);speak(pick1(['からーい!ひぃ〜!','火が出るぅ〜!','みず〜!みずちょうだい〜!']));
  }else if(tool==='freeze'){
    coldUntil=t+4.5;heatUntil=0;addPts(15);blip(1500,.15);setMood('sad',4);speak('さ、さむい〜…');
  }else if(tool==='shock'){
    elecUntil=t+1.8;shake=.3;damage+=2;addPts(25);flashScr(.5);blip(150,.5);setMood('surprised',2);speak('ビリビリビリ〜!');
  }else if(tool==='pen'){
    penCol.set(pick1(['#ff3d7f','#3d9bff','#ffe14d','#35d07f','#111111','#ffffff']));penDown=true;drawAt(idx);addPts(1);
    if(Math.random()<.4)speak(pick1(['らくがきしないで〜','くすぐったい〜','ひげ?ひげかいてる?']));
  }
  if((tool==='dart'||tool==='hammer')&&t<coldUntil){coldUntil=0;damage+=4;addPts(30);say('パリン!',700)}
  if(damage>=10){damage=0;popIt()}
}
cv.addEventListener('pointermove',e=>{
  if(tool!=='feather'||cooldown>0||!head.visible)return;
  setPtr(e);const h=ray.intersectObject(pick)[0];if(!h)return;
  const lp=root.worldToLocal(h.point.clone()),idx=nearest(lp);
  bump(idx,new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize(),.6,.5);
  mood='happy';moodUntil=t+2;damage+=.03;
  if(t>laughAt){laughAt=t+1.8;speak(pick1(['あはは!','くすぐったい〜!','ひゃひゃひゃ!','やめてぇ〜あはは!']));addPts(1)}
  if(damage>=10){damage=0;popIt()}
});
// state
let dragging=false,grab=null,off=new THREE.Vector3(),stretch=0,peak=0,pops=0,best=0,cooldown=0,t=0,nextBlink=2,shake=0;
const ray=new THREE.Raycaster(),mouse=new THREE.Vector2(),SIGMA=.5;
const cols=[0xffc94d,0x6fe3a1,0x7fb8ff,0xff8fb1,0xc79bff,0xff9a5c];
const msgEl=document.getElementById('msg');
function say(t,ms){msgEl.textContent=t;msgEl.classList.add('on');clearTimeout(say.t);say.t=setTimeout(()=>msgEl.classList.remove('on'),ms||700)}
const words=['ビヨーン!','むにゅ〜!','のび〜!','ぐにゃあ!','ぷるるん!'];

function setPtr(e){const r=cv.getBoundingClientRect();mouse.x=((e.clientX-r.left)/r.width)*2-1;mouse.y=-((e.clientY-r.top)/r.height)*2+1;ray.setFromCamera(mouse,cam)}
cv.addEventListener('pointerdown',e=>{
  if(cooldown>0)return;setPtr(e);
  const h=ray.intersectObject(pick)[0];if(!h)return;
  if(tool!=='hand'){useTool(h);return}
  audio();if(actx&&actx.state==='suspended')actx.resume();heavy=false;speak(pick1(['うわっ!','いたたた!','ひゃあっ!','なにするの〜!']),1);dragging=true;cv.setPointerCapture(e.pointerId);
  grab=h.point.clone().sub(root.position);off.set(0,0,0);peak=0;
});
cv.addEventListener('pointermove',e=>{
  if(!dragging)return;setPtr(e);
  const n=new THREE.Vector3();cam.getWorldDirection(n);
  const pl=new THREE.Plane().setFromNormalAndCoplanarPoint(n.negate(),grab.clone().add(root.position));
  const p=new THREE.Vector3();
  if(ray.ray.intersectPlane(pl,p))off.copy(p).sub(root.position).sub(grab);
});
function release(){
  if(!dragging)return;dragging=false;
  if(peak>1.2){setMood(Math.random()<.5?'sad':'happy',4);speak(pick1(['ひどいよ〜','びよよ〜ん!','くらくらする〜','もう一回やって!']));say(words[Math.floor(Math.random()*words.length)])}
  best=Math.max(best,Math.round(peak*100));document.getElementById('best').textContent=best;
  peak=0;
}
cv.addEventListener('pointerup',release);cv.addEventListener('pointercancel',release);

// particles
const PN=120,pg=new THREE.BufferGeometry(),pp=new Float32Array(PN*3),pv=new Float32Array(PN*3);
pg.setAttribute('position',new THREE.BufferAttribute(pp,3));
const pm=new THREE.PointsMaterial({size:.16,color:0xffc94d});
const pts=new THREE.Points(pg,pm);pts.visible=false;pts.frustumCulled=false;root.add(pts);
let plife=0;
function burst(c){
  pm.color.setHex(c);pts.visible=true;plife=1.2;
  for(let i=0;i<PN;i++){pp[i*3]=pp[i*3+1]=pp[i*3+2]=0;const v=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(2+Math.random()*4);pv[i*3]=v.x;pv[i*3+1]=v.y;pv[i*3+2]=v.z}
  pg.attributes.position.needsUpdate=true;
}
const SKINS=[0xf3c9a5,0xe0a97f,0xc68642,0x8d5524,0xffdcc2,0x6b4226];
const HAIRS=[0x2a1a10,0x6b3e1c,0xd9b45a,0x151515,0xa83a1e,0xb8b8b8];
const EYES=['#5b8c3a','#3a6fb0','#6b3f1d','#4a4a4a','#2f8f8a'];
const LIPS=[0xc4585c,0xb04a50,0xd0706e,0x9a4048];
const pick1=a=>a[Math.floor(Math.random()*a.length)];
function newHead(){
  SK.setHex(pick1(SKINS));HR.setHex(pick1(HAIRS));LP.setHex(pick1(LIPS));
  skinM.color.copy(SK);hairM.color.copy(HR);paintEye(pick1(EYES));paint();
  for(let i=baseParts;i<parts.length;i++)root.remove(parts[i].m);parts.length=baseParts;darts.length=0;lumps.length=0;bombs.length=0;damage=0;inflate=0;soot=0;heatUntil=coldUntil=elecUntil=fireUntil=0;disp.fill(0);vel.fill(0);
  head.visible=true;parts.forEach(p=>p.m.visible=true);
}
function popIt(){
  dragging=false;boom();shake=.35;const fl=document.getElementById('flash');fl.style.transition='none';fl.style.opacity=.8;requestAnimationFrame(()=>{fl.style.transition='opacity .5s';fl.style.opacity=0});burst(SK.getHex());
  head.visible=false;parts.forEach(p=>p.m.visible=false);
  pops++;addPts(100);damage=0;document.getElementById('pops').textContent=pops;
  best=Math.max(best,Math.round(peak*100));document.getElementById('best').textContent=best;
  say('パンッ!!',900);cooldown=1.1;peak=0;
  setTimeout(()=>{newHead();setMood('happy',4);speak(pick1(['こんにちは!','また生まれたよ!','つぎはやさしくしてね']))},1000);
}

function resize(){const w=innerWidth,h=innerHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.position.z=w/h<.8?7.5:5.5;cam.updateProjectionMatrix()}
addEventListener('resize',resize);resize();
const M={normal:{lid:0,b:.1,bY:0,smile:.35,mo:0},happy:{lid:.5,b:-.05,bY:.02,smile:1.1,mo:0},sad:{lid:.25,b:-.4,bY:.04,smile:-.9,mo:0},angry:{lid:.35,b:.55,bY:-.02,smile:-.7,mo:0},surprised:{lid:-.45,b:-.05,bY:.09,smile:0,mo:.6},sleepy:{lid:1.3,b:-.1,bY:-.01,smile:.1,mo:.12},panic:{lid:-.35,b:.3,bY:.05,smile:-.5,mo:0}};
const E={lid:0,b:.1,bY:0,smile:.35,mo:0};
const LINES={normal:['ねえねえ、ひっぱってみて?','ぼくの顔、のびるんだよ','ちょっと暇だな〜','カーソル、気になる〜'],happy:['えへへ、たのしい!','きょうもいい顔してる?','ふふふ〜ん♪'],sad:['だれも遊んでくれない…','ひとりぼっちだよぉ'],angry:['むむっ!ひっぱるなよ!','おこったぞ!ぷんぷん!'],surprised:['わっ!なに!?','びっくりした!'],sleepy:['ふあぁ…ねむい…','zzz…']};
const bub=document.getElementById('bubble');
function setMood(m,dur){mood=m;moodUntil=t+(dur||5)}
function speak(txt,force){
  bub.textContent=txt;bub.classList.add('on');bub.style.transform='';
  talkUntil=t+Math.min(5,.6+txt.length*.17);
  clearTimeout(speak.h);speak.h=setTimeout(()=>bub.classList.remove('on'),talkUntil*1000-t*1000+1500);
  if(voice&&window.speechSynthesis){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(txt.replace(/[~♪…]/g,''));u.lang='ja-JP';u.pitch=1.7;u.rate=1.15;speechSynthesis.speak(u)}catch(e){}}
}
document.getElementById('snd').addEventListener('click',e=>{voice=!voice;e.target.textContent=voice?'🔊':'🔇';if(!voice&&window.speechSynthesis)speechSynthesis.cancel();if(og)og.gain.value=0;muted=!voice});
let muted=false;
const clock=new THREE.Clock();
function loop(){
  requestAnimationFrame(loop);
  const dt=Math.min(clock.getDelta(),.033);t+=dt;
  if(cooldown>0)cooldown-=dt;
  // targets
  const gx0=grab?grab.x:0,gy0=grab?grab.y:0,gz0=grab?grab.z:0;
  stretch=dragging?off.length():0;
  if(dragging){peak=Math.max(peak,stretch);if(stretch>2.7&&head.visible)popIt()}
  const k=dragging?160:70,damp=dragging?10:3.2;
  for(let i=0;i<N;i++){
    const i3=i*3;let w=0;
    if(dragging){const dx=rest[i3]-gx0,dy=rest[i3+1]-gy0,dz=rest[i3+2]-gz0;w=Math.exp(-(dx*dx+dy*dy+dz*dz)/(SIGMA*SIGMA))}
    const tx=off.x*w,ty=off.y*w,tz=off.z*w;
    vel[i3]+=((tx-disp[i3])*k-vel[i3]*damp)*dt;
    vel[i3+1]+=((ty-disp[i3+1])*k-vel[i3+1]*damp)*dt;
    vel[i3+2]+=((tz-disp[i3+2])*k-vel[i3+2]*damp)*dt;
    disp[i3]+=vel[i3]*dt;disp[i3+1]+=vel[i3+1]*dt;disp[i3+2]+=vel[i3+2]*dt;
    pos.array[i3]=rest[i3]+disp[i3];pos.array[i3+1]=rest[i3+1]+disp[i3+1];pos.array[i3+2]=rest[i3+2]+disp[i3+2];
  }
  pos.needsUpdate=true;geo.computeVertexNormals();
  parts.forEach(p=>{const j=p.idx*3;p.m.position.set(p.rp.x+disp[j],p.rp.y+disp[j+1],p.rp.z+disp[j+2])});
  bombs.forEach(b=>b.m.scale.setScalar(1+.18*Math.sin(t*28)));
  if(t<elecUntil)for(let i=0;i<N*3;i++)vel[i]+=(Math.random()-.5)*2.4;
  for(let i=0;i<FN;i++){
    if(flife[i]>0){flife[i]-=dt;fpos[i*3]+=fvel[i*3]*dt;fpos[i*3+1]+=fvel[i*3+1]*dt;fpos[i*3+2]+=fvel[i*3+2]*dt}
    else if(t<fireUntil){const m=mouthP.position;flife[i]=.4+Math.random()*.3;fpos[i*3]=m.x;fpos[i*3+1]=m.y;fpos[i*3+2]=m.z+.05;fvel[i*3]=(Math.random()-.5)*.8;fvel[i*3+1]=(Math.random()-.3)*.6;fvel[i*3+2]=2.2+Math.random()*1.5}
    else fpos[i*3+1]=-99;
  }
  fgeo.attributes.position.needsUpdate=true;
  darts.forEach(o=>{o.a=Math.max(0,o.a-dt*7);o.p.m.position.addScaledVector(o.n,o.a*1.2)});
  lumps.forEach(l=>{l.s+=(.13-l.s)*Math.min(1,dt*5);l.m.scale.setScalar(l.s)});
  stars.visible=t<dizzyUntil&&head.visible;stars.rotation.y=t*4;stars.position.y=1.25+Math.sin(t*5)*.04;
  if(t>nextBlink+.16)nextBlink=t+1.5+Math.random()*3;
  const bl=t>nextBlink&&t<nextBlink+.16?Math.sin((t-nextBlink)/.16*Math.PI):0;
  const wide=dragging?Math.min(1,stretch/1.5):0,r=Math.min(1,stretch/2.7),rr=Math.pow(r,1.5);
  const idle=t-lastMove>3;
  const tx=idle?Math.sin(t*.7)*.5:cx,ty=idle?Math.cos(t*.5)*.2:cy;
  eyes.forEach((e,i)=>{
    e.lid.rotation.x=(-.5-.5*wide+E.lid)+(1.3+.5*wide)*bl;
    e.ball.rotation.y+=((tx*.75)-e.ball.rotation.y)*Math.min(1,dt*14);
    e.ball.rotation.x+=((-ty*.55)-e.ball.rotation.x)*Math.min(1,dt*14);
    parts[i*4].m.scale.setScalar(.125+.05*rr);
  });
  const tm=dragging?M.panic:M[mood];for(const k in E)E[k]+=(tm[k]-E[k])*Math.min(1,dt*7);
  if(!dragging&&mood!=='normal'&&t>moodUntil)mood='normal';
  if(dragging&&r>.5&&!heavy){heavy=true;speak(pick1(['もうだめ〜!','のびすぎ〜!','やめて〜!','ちぎれる〜!']))}
  if(!dragging&&cooldown<=0&&head.visible&&t>nextSay&&t>talkUntil){const ms=Object.keys(LINES);const m=pick1(ms);setMood(m,5);speak(pick1(LINES[m]));nextSay=t+6+Math.random()*5}
  brows.forEach((p,i)=>{p.m.position.y+=E.bY+.05*wide;p.m.rotation.z=(i?1:-1)*(-(E.b+.35*rr))});
  const talking=t<talkUntil&&head.visible,talk=talking?.22+.28*Math.abs(Math.sin(t*13)):0;
  let open=dragging?Math.min(1,stretch/1.2)*(.6+.4*Math.sin(t*25)*rr):Math.min(1,E.mo+talk);
  if(t<fireUntil)open=.95;mouthP.scale.set(.1+.07*open,.002+.13*open,.05);mouthP.visible=head.visible&&open>.05;smileM.visible=head.visible&&open<.12;smileM.scale.set(.15,-.07*E.smile,.05);
  {const heat=Math.max(0,Math.min(1,heatUntil-t)),cold=Math.max(0,Math.min(1,coldUntil-t)),so=1-.7*soot;
  let tr=1,tg=1-.5*rr,tb=1-.55*rr;tg*=1-.55*heat;tb*=1-.7*heat;tr*=1-.45*cold;tg*=1-.15*cold;
  if(t<elecUntil&&Math.sin(t*60)>0){tr=1.7;tg=1.7;tb=1.2}
  mat.color.setRGB(tr*so,tg*so,tb*so)}
  root.rotation.y+=((dragging?0:cx*.4)-root.rotation.y)*Math.min(1,dt*6);
  root.rotation.x+=((dragging?0:-cy*.22)-root.rotation.x)*Math.min(1,dt*6);
  shake=Math.max(0,shake-dt);const sh=shake*.4+(r>.65?(r-.65)*.12:0);
  cam.position.x=(Math.random()-.5)*sh;cam.position.y=(Math.random()-.5)*sh;
  if(og){og.gain.value=dragging&&!muted?Math.min(.12,stretch*.06):0;osc.frequency.value=260+stretch*450+Math.sin(t*30)*20*rr}
  const mo=dragging?0:1,hp=mood==='happy'?Math.abs(Math.sin(t*7))*.1:0;
  root.position.y=(Math.sin(t*2)*.03+hp*mo-(mood==='sad'||mood==='sleepy'?.06:0)*mo);
  const rzT=mo*((mood==='happy'?Math.sin(t*4)*.14:0)+(mood==='sad'?-.14:0)+(mood==='sleepy'?Math.sin(t*.8)*.22:0)+(mood==='angry'?Math.sin(t*45)*.04:0)+(talking?Math.sin(t*9)*.05:0));
  root.rotation.z+=(rzT-root.rotation.z)*Math.min(1,dt*8)+(t<coldUntil?Math.sin(t*55)*.012:0);
  const sq=mo*(mood==='surprised'?.06:0);root.scale.set(1-sq*.5,1+sq,1-sq*.5);hs=Math.max(0,hs-dt*2.5);const hq=hs*hs;root.scale.x*=1+.25*hq;root.scale.z*=1+.25*hq;root.scale.y*=1-.4*hq;root.position.y-=.2*hq;root.scale.multiplyScalar(1+.55*inflate);inflate=Math.max(0,inflate-dt*.06);soot=Math.max(0,soot-dt*.2);
  if(bub.classList.contains('on')){const v=new THREE.Vector3(0,1.45,0).project(cam);bub.style.left=Math.min(innerWidth-110,Math.max(110,(v.x*.5+.5)*innerWidth))+'px';bub.style.top=Math.max(80,(-v.y*.5+.5)*innerHeight)+'px'}
  document.getElementById('bar').style.width=Math.min(100,Math.max(stretch/2.7,damage/10,inflate)*100)+'%';
  if(pts.visible){plife-=dt;for(let i=0;i<PN*3;i++){if(i%3===1)pv[i]-=9*dt;pp[i]+=pv[i]*dt}pg.attributes.position.needsUpdate=true;pm.opacity=1;if(plife<=0)pts.visible=false}
  R.render(S,cam);
}
newHead();loop();
})();