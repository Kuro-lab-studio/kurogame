(()=>{
const $=id=>document.getElementById(id), root=$('game');
if(!window.THREE){$('note').hidden=false;$('note').textContent='3Dの読み込みに失敗しました。ページを再読み込みしてください。';return}
const savedControlMode=(()=>{try{return localStorage.getItem('kuroWorldControlMode')||''}catch(_){return ''}})();
let touch=savedControlMode==='touch'?true:savedControlMode==='pc'?false:(navigator.maxTouchPoints>0||matchMedia('(pointer: coarse)').matches);
root.classList.toggle('touch',touch);
let renderer;
try{renderer=new THREE.WebGLRenderer({antialias:true})}catch(e){$('note').hidden=false;$('note').textContent='このブラウザでは3D表示(WebGL)が使えません。';return}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
root.prepend(renderer.domElement);
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x8fd0f5);
scene.fog=new THREE.Fog(0x8fd0f5,55,100);
const camera=new THREE.PerspectiveCamera(60,1,.1,200);
const hemi=new THREE.HemisphereLight(0xffffff,0x6b7a55,.8);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,.55);sun.position.set(8,20,5);scene.add(sun);
function resize(){const w=root.clientWidth,h=root.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()}
addEventListener('resize',resize);resize();

// ---- ブロック世界 ----
const N=160,TOP=32,WL=6,CH=16,C=N/CH,EMPTY=0,WATER=255,LAVA=254;
// [名前, 地の色, 模様]
const TYPES=[['草','#63b84a','dots'],['土','#a8754a','dots'],['石','#9aa3ab','dots'],['赤','#e4574b','flat'],['青','#3f7fe0','flat'],['葉','#3d8f46','leaf'],['砂','#e8d38e','dots'],['雪','#f4f8fb','dots'],['板','#c2904f','plank'],
['丸太','#7a5230','log'],['ガラス','#cfefff','glass'],['レンガ','#b5533c','brick'],['石レンガ','#858d96','brick'],['黄','#ffd23f','flat'],['緑','#2fae6b','flat'],['紫','#8a4fd1','flat'],['白','#f7f7f2','flat'],['黒','#262b33','flat'],['金','#f5b820','shine'],['宝石','#4fd8d0','shine'],['鉄','#d5d9de','plank'],['氷','#a9d8ff','shine'],['あかり','#ffe9a0','lamp'],['本棚','#9b6a3c','books'],
['丸石','#8c8f93','cobble'],['苔石','#6f8a62','cobble'],['砂岩','#d9c383','brick'],['黒曜石','#2a1f3d','dots'],['石炭鉱石','#9aa3ab','ore:#22262b'],['鉄鉱石','#9aa3ab','ore:#e0a883'],['金鉱石','#9aa3ab','ore:#ffd23f'],['ダイヤ鉱石','#9aa3ab','ore:#4fe0e8'],['赤い鉱石','#9aa3ab','ore:#e0262f'],
['白樺の丸太','#e6e2d3','birch'],['濃い板','#6e4a2b','plank'],['明るい板','#e2c98f','plank'],['桜の葉','#f3a6c4','leaf'],['かぼちゃ','#e8861f','log'],['スイカ','#6aa82f','log'],['干し草','#d9b629','hay'],['サボテン','#3f8a3a','log'],['粘土','#9fa9bd','dots'],['タイル','#e8e6df','tile'],['黒タイル','#3a3f47','tile'],
['ピンク','#f27fb2','wool'],['オレンジ','#f28c28','wool'],['水色','#5cc4ee','wool'],['黄緑','#9bd434','wool'],['茶色','#7b4f32','wool'],['灰色','#8b9097','wool'],['マグマブロック','#e2561b','magma'],['砂利','#8b8884','cobble'],['ネザーラック','#7a2e2e','dots'],['ソウルサンド','#5a4636','dots'],['グロウストーン','#ffd27a','lamp'],['ピストン','#c2904f','piston'],['レッドストーンランプ','#6b5a3a','rlamp'],['点灯ランプ','#ffd27a','lamp'],['ピストン(のびた)','#c2904f','piston'],['TNT','#d8343f','tnt']];
const GLASS=10,LAMP=22,RAIL=100,CART=101,SIGN=102,BED=103,DOOR=104,TORCH=106,LADDER=107,FLOWER=108,FENCE=109,WATER_ITEM=200,LAVA_ITEM=201,BUCKET=202,WHEAT=110,MAGMA=TYPES.findIndex(t=>t[0]==='マグマブロック'),TNT=TYPES.length-1,GRAVEL=TYPES.findIndex(t=>t[0]==='砂利'),NRACK=GRAVEL+1,SOUL=GRAVEL+2,GLOW=GRAVEL+3,PISTON=GRAVEL+4,RLAMP=GRAVEL+5,RLON=GRAVEL+6,PON=GRAVEL+7,PHEAD=118,LEVER=115,BUTTON=116,DUST=117,PORTAL=111,FLINT=112,SWORD=203,PICK=204,BOW=205,CHEST=113,HOPPER=114;
const COLORS=TYPES.map(t=>parseInt(t[1].slice(1),16));
function art(type){
  const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d');
  const [,base,kind]=TYPES[type],f=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
  const dark='rgba(0,0,0,.22)',light='rgba(255,255,255,.35)';
  if(kind==='glass'){f(light,0,0,16,16);g.clearRect(2,2,12,12);f(light,4,4,2,5);return c}
  f(base,0,0,16,16);
  if(!['lamp','shine','magma','tnt','piston','rlamp','books'].includes(kind))for(let y=0;y<16;y++)for(let x=0;x<16;x++){
    const r=((x*73856093)^(y*19349663)^(type*83492791))>>>0,q=r%100;
    if(q<20)f('rgba(0,0,0,.11)',x,y,1,1);else if(q>80)f('rgba(255,255,255,.09)',x,y,1,1);
  }
  if(kind==='dots'||kind==='leaf')for(let i=0;i<(kind==='leaf'?60:28);i++)f(i%2?dark:light,(i*7+type*3)%16,(i*11+i*i)%16,1,1);
  if(kind==='plank')for(let y=3;y<16;y+=4){f(dark,0,y,16,1);f(dark,(y*5)%16,y-3,1,3)}
  if(kind==='log')for(let x=1;x<16;x+=4){f(dark,x,0,1,16);f(light,x+2,(x*3)%10,1,5)}
  if(kind==='brick')for(let y=0;y<16;y+=4){f(light,0,y+3,16,1);f(light,(y%8)?3:11,y,1,3)}
  if(kind==='shine'){f(light,3,3,4,2);f(light,3,5,2,2);f(dark,10,11,3,2)}
  if(kind==='lamp'){f('#fff',4,4,8,8);f('#c98a1d',0,0,16,2);f('#c98a1d',0,14,16,2)}
  if(kind==='books'){for(let x=1;x<15;x+=2)for(const y of [2,9])f(['#c0392b','#2e6fb7','#2f8f55','#d9a520'][(x+y)%4],x,y,2,5)}
  if(kind==='cobble')for(let i=0;i<12;i++){const x=(i%4)*4+(i%3),y=Math.floor(i/4)*5+(i%2);f(dark,x,y,4,1);f(dark,x,y,1,4);f(light,x+1,y+1,2,1)}
  if(kind.startsWith('ore:'))for(const [x,y] of [[2,3],[9,2],[12,8],[4,10],[8,12]]){f(kind.slice(4),x,y,3,2);f(kind.slice(4),x+1,y+2,2,1)}
  if(kind==='birch')for(let i=0;i<9;i++)f('#2f2b28',(i*7)%13,(i*5+1)%15,3,1);
  if(kind==='hay'){for(let x=0;x<16;x+=2)f(x%4?dark:light,x,0,1,16);f('#a8442a',0,4,16,2);f('#a8442a',0,11,16,2)}
  if(kind==='tile'){f(dark,7,0,2,16);f(dark,0,7,16,2);f(light,1,1,5,1);f(light,10,10,5,1)}
  if(kind==='wool')for(let i=0;i<40;i++)f(i%2?dark:light,(i*5)%15,(i*3+Math.floor(i/5))%16,2,1);
  if(kind==='magma')for(let i=0;i<18;i++)f(i%3?'#ffb21f':'#7a1f0c',(i*7)%14,(i*5)%14,3,2);
  if(kind==='piston'){f('#a8743f',0,0,16,16);f('#8b9097',0,0,16,5);f('#6b7078',3,1,10,3);f('#7a5230',0,15,16,1)}
  if(kind==='rlamp'){f('#4a3d28',0,0,16,16);for(const [x,y] of [[2,2],[9,2],[2,9],[9,9]])f('#8a3a2a',x,y,5,5)}
  if(kind==='tnt'){f('#f4f4ee',0,5,16,6);for(let x=0;x<16;x+=4)f('#9a1f2b',x,0,1,5),f('#9a1f2b',x,11,1,5);const k='#14263a';f(k,2,6,3,1);f(k,3,7,1,3);f(k,6,6,1,4);f(k,9,6,1,4);f(k,7,7,1,1);f(k,8,8,1,1);f(k,11,6,3,1);f(k,12,7,1,3)}
  if(kind!=='shine'&&kind!=='lamp'){f(dark,0,15,16,1);f(dark,15,0,1,16)}
  return c;
}
const arts=TYPES.map((t,i)=>art(i));
const texture=c=>{const t=new THREE.CanvasTexture(c);t.magFilter=THREE.NearestFilter;return t};
const mats=arts.map((c,i)=>i===LAMP||i===MAGMA||i===GLOW||i===RLON?new THREE.MeshBasicMaterial({map:texture(c)}):new THREE.MeshLambertMaterial({map:texture(c),transparent:i===GLASS,depthWrite:i!==GLASS}));
function railArt(curve){
  const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');
  if(curve){ // 右(+x)と下(+z)をつなぐ曲線
    g.strokeStyle='#7a5230';g.lineWidth=4;for(const a of [.2,.55,.9]){const t=Math.PI+a*1.45;g.beginPath();g.moveTo(32+Math.cos(t)*6,32+Math.sin(t)*6);g.lineTo(32+Math.cos(t)*27,32+Math.sin(t)*27);g.stroke()}
    g.strokeStyle='#4a525c';g.lineWidth=3;for(const r of [10,22]){g.beginPath();g.arc(32,32,r,Math.PI,Math.PI*1.5);g.stroke()}
  }else{ // x方向の直線
    g.fillStyle='#7a5230';for(let x=2;x<32;x+=8)g.fillRect(x,5,4,22);
    g.fillStyle='#4a525c';g.fillRect(0,9,32,3);g.fillRect(0,20,32,3);
  }
  return c;
}
const railMats=[false,true].map(v=>new THREE.MeshLambertMaterial({map:texture(railArt(v)),transparent:true,alphaTest:.4,side:THREE.DoubleSide}));
const grassSide=(()=>{const c=art(1),g=c.getContext('2d');g.fillStyle=TYPES[0][1];g.fillRect(0,0,16,4);for(let x=0;x<16;x+=2)g.fillRect(x,4,1,1+(x*5)%3);return c})();
const side=new THREE.MeshLambertMaterial({map:texture(grassSide)}),grassTop=mats[0];
mats[0]=[side,side,grassTop,mats[1],side,side];
function topArt(type){
  const nm=TYPES[type][0],base=TYPES[type][1],c=document.createElement('canvas');c.width=c.height=16;
  const g=c.getContext('2d'),f=(col,x,y,w,h)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
  if(nm==='丸太'||nm==='白樺の丸太'){const e=nm==='丸太'?'#5e3f22':'#cfc9b4',i=nm==='丸太'?'#a8743f':'#e9e4cf';f(e,0,0,16,16);f(i,1,1,14,14);f(e,4,4,8,8);f(i,5,5,6,6);f(e,7,7,2,2)}
  else if(nm==='かぼちゃ'){f('#c4711a',0,0,16,16);f(base,2,2,12,12);f('#c4711a',7,2,2,12);f('#3d6b2a',7,6,3,4)}
  else if(nm==='スイカ'){f('#4f8a24',0,0,16,16);f('#7fc13a',2,2,12,12);f('#4f8a24',5,2,1,12);f('#4f8a24',10,2,1,12)}
  else if(nm==='サボテン'){f('#2d6e2c',0,0,16,16);f(base,2,2,12,12);for(const [x,y] of [[4,4],[10,5],[6,10],[11,11]])f('#e8f0c0',x,y,1,1)}
  else if(nm==='本棚'){f('#c2904f',0,0,16,16);f('#a8743f',0,5,16,1);f('#a8743f',0,10,16,1);f('#a8743f',7,0,1,16)}
  else if(nm==='TNT'){f('#8e8e8e',0,0,16,16);f('#6b6b6b',3,3,10,10);f('#2a2a2a',7,7,2,2);f('#7a5230',7,3,2,5)}
  else if(nm==='ピストン'||nm==='ピストン(のびた)'){f('#6b7078',0,0,16,16);f('#8b9097',1,1,14,14);f('#c2904f',5,5,6,6)}
  else if(nm==='砂岩'){f('#e4d193',0,0,16,16);for(let i=0;i<18;i++)f(i%2?'rgba(0,0,0,.1)':'rgba(255,255,255,.2)',(i*7)%16,(i*5)%16,2,1)}
  else if(nm==='干し草'){f('#e8c83a',0,0,16,16);f('#d9b629',2,2,12,12);f('#a8442a',0,7,16,2)}
  else return null;
  return c;
}
const TOPS=TYPES.map((t,i)=>i===0?arts[0]:topArt(i));
TYPES.forEach((t,i)=>{if(i&&TOPS[i]){const tm=new THREE.MeshLambertMaterial({map:texture(TOPS[i])});mats[i]=[mats[i],mats[i],tm,tm,mats[i],mats[i]]}});
const flat=new THREE.PlaneGeometry(1,1);flat.rotateX(-Math.PI/2);
const cube=new THREE.BoxGeometry(1,1,1);
const waterGeo=new THREE.PlaneGeometry(1,1);waterGeo.rotateX(-Math.PI/2);
const waterMat=new THREE.MeshLambertMaterial({color:0x2f8fe0,transparent:true,opacity:.7,side:THREE.DoubleSide});
const world=new Uint8Array(N*TOP*N); // 値は 種類+1
const inside=(x,y,z)=>x>=0&&x<N&&y>=0&&y<TOP&&z>=0&&z<N;
const id=(x,y,z)=>x+N*(z+N*y);
const get=(x,y,z)=>inside(x,y,z)?world[id(x,y,z)]:EMPTY;
const levels=new Map(); // 置いた水源は0、流れは1〜。自然の水は記録なし
const lamps=new Map(),facing=new Map();
let netMark=null;
const put=(x,y,z,v)=>{
  if(!inside(x,y,z))return;
  const i=id(x,y,z);world[i]=v;levels.delete(i);if(netMark)netMark(x,y,z,v);if(typeof window.KURO_WORLD_ON_BLOCK_CHANGE==="function"&&!window.KURO_WORLD_APPLYING){try{window.KURO_WORLD_ON_BLOCK_CHANGE(x,y,z,v)}catch(error){console.warn("[KURO world] block hook failed",error)}}
  if(v===LAMP+1||v===TORCH+1||v===RLON+1||v===GLOW+1)lamps.set(i,[x,y,z]);else lamps.delete(i);
};
const isFluid=v=>v===WATER||v===LAVA;
const block=(x,y,z,t)=>put(x,y,z,t+1);
const THIN=new Set([EMPTY,WATER,LAVA,RAIL+1,SIGN+1,BED+1,DOOR+2,TORCH+1,LADDER+1,FLOWER+1,WHEAT+1,PORTAL+1,LEVER+1,BUTTON+1,DUST+1]);
const isBlock=v=>!THIN.has(v);
const isOpaque=v=>isBlock(v)&&v!==GLASS+1&&v!==DOOR+1&&v!==FENCE+1&&v!==CHEST+1&&v!==HOPPER+1&&v!==PHEAD+1;
// 小物の形: [中心x,y,z, 幅,高さ,奥行き, 色]。向きは+z側が手前の壁
function parts(v,x,y,z){
  if(v===TORCH+1)return [[0,.28,0,.12,.56,.12,'#7a5230'],[0,.64,0,.18,.18,.18,'#ffcf3f',true]];
  if(v===FLOWER+1){const c=['#e0364a','#ffd23f','#8a4fd1','#ffffff'][(x*3+z)%4];return [[0,.22,0,.07,.44,.07,'#3d8f46'],[0,.5,0,.28,.16,.28,c],[0,.6,0,.1,.06,.1,'#f28c28']]}
  if(v===WHEAT+1)return [-.28,0,.28].flatMap(a=>[-.28,0,.28].flatMap(b=>[[a,.3,b,.05,.6,.05,'#9aa83a'],[a,.68,b,.1,.2,.1,'#e0bd3c']]));
  if(v===LADDER+1)return [[-.32,.5,.43,.1,1,.1,'#8a5a32'],[.32,.5,.43,.1,1,.1,'#8a5a32'],...[.15,.4,.65,.9].map(h=>[0,h,.43,.7,.08,.08,'#a8743f'])];
  if(v===FENCE+1){
    const out=[[0,.5,0,.24,1,.24,'#a8743f']];
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])if(isBlock(get(x+a,y,z+b)))for(const h of [.4,.8])out.push([a*.31,h,b*.31,a?.38:.1,.12,b?.38:.1,'#c2904f']);
    return out;
  }
  if(v===PORTAL+1)return [[0,.5,0,1,1,.14,'#8a4fd1'],[0,.5,0,.6,.7,.16,'#c58cff']];
  if(v===PHEAD+1){const [dx,dz]=heads.get(rk(x,y,z))||[0,1];return [dx?[dx*.4,.5,0,.2,1,1,'#c2904f']:[0,.5,dz*.4,1,1,.2,'#c2904f'],[0,.5,0,dx?1:.24,.24,dz?1:.24,'#8a5a32']]}
  if(v===LEVER+1){const on=srcOn.has(rk(x,y,z));return [[0,.08,0,.4,.16,.3,'#8b9097'],[on?.12:-.12,.3,0,.08,.4,.08,on?'#e0262f':'#7a5230']]}
  if(v===BUTTON+1)return [[0,.07,0,.32,.14,.32,srcOn.has(rk(x,y,z))?'#e0262f':'#9aa3ab']];
  if(v===DUST+1){const on=liveD.has(rk(x,y,z));return [[0,.03,0,.92,.05,.92,on?'#ff3b30':'#701414',on]]}
  if(v===CHEST+1)return [[0,.37,0,.88,.74,.88,'#a8743f'],[0,.78,0,.9,.1,.9,'#7a5230'],[0,.6,.45,.14,.18,.04,'#ffd23f']];
  if(v===HOPPER+1)return [[0,.82,0,.96,.2,.96,'#4a525c'],[0,.52,0,.66,.4,.66,'#5a626c'],[0,.15,0,.3,.3,.3,'#4a525c']];
  const upper=get(x,y-1,z)===v; // ドア
  if(v===DOOR+1)return [[0,.5,.41,1,1,.16,'#a8743f'],...(upper?[[-.2,.5,.41,.24,.4,.18,'#bfe6f7'],[.2,.5,.41,.24,.4,.18,'#bfe6f7']]:[[.3,.85,.41,.1,.1,.24,'#ffd23f']])];
  return [[-.41,.5,0,.16,1,1,'#a8743f'],...(upper?[[-.41,.5,-.2,.18,.4,.24,'#bfe6f7'],[-.41,.5,.2,.18,.4,.24,'#bfe6f7']]:[[-.41,.85,-.3,.24,.1,.1,'#ffd23f']])];
}
const DECOR=new Set([DOOR+1,DOOR+2,TORCH+1,LADDER+1,FLOWER+1,FENCE+1,WHEAT+1,PORTAL+1,CHEST+1,HOPPER+1,LEVER+1,BUTTON+1,DUST+1,PHEAD+1]);
const partMats=new Map();
const partMat=(color,glow)=>{if(!partMats.has(color))partMats.set(color,glow?new THREE.MeshBasicMaterial({color}):new THREE.MeshLambertMaterial({color}));return partMats.get(color)};
const lavaMat=new THREE.MeshBasicMaterial({map:texture(arts[MAGMA])});
const isRail=(x,y,z)=>get(x,y,z)===RAIL+1;
// つながる向き: [dx,dz]。1段の上り下りもつながる
const DIRS=[[1,0],[0,1],[-1,0],[0,-1]];
const links=(x,y,z)=>DIRS.filter(([a,b])=>[0,1,-1].some(d=>isRail(x+a,y+d,z+b)));

// ---- 地形づくり(毎回同じ地図) ----
const rand=(x,z)=>{const s=Math.sin((x+SX*17.17)*127.1+(z+SZ*29.31)*311.7)*43758.5453;return s-Math.floor(s)};
const mix=(a,b,t)=>a+(b-a)*t, smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
let SX=0,SZ=0;
function noise(x,z){const i=Math.floor(x)+SX,j=Math.floor(z)+SZ,u=smooth(x-Math.floor(x)),v=smooth(z-Math.floor(z));return mix(mix(rand(i,j),rand(i+1,j),u),mix(rand(i,j+1),rand(i+1,j+1),u),v)}
const riverX=z=>62+12*Math.sin(z*.045)+5*Math.sin(z*.11);
const streamZ=x=>112+7*Math.sin(x*.07);
const LAKE={x:122,z:112,r:17};
function terrain(x,z){
  let h=7+noise(x/18,z/18)*4+noise(x/7,z/7)*1.5-1.2;
  h+=20*smooth(1-Math.hypot(x-30,z-32)/38)+13*smooth(1-Math.hypot(x-128,z-28)/30);
  h=mix(7,h,smooth((Math.hypot(x-86,z-80)-12)/14)); // 村は平らに
  let d=Math.abs(x-riverX(z))-4;                     // 大きな川
  if(x>riverX(z)&&x<LAKE.x)d=Math.min(d,Math.abs(z-streamZ(x))-2.5); // 支流
  d=Math.min(d,Math.hypot(x-LAKE.x,z-LAKE.z)-LAKE.r);  // 湖
  if(d<0)h=d<-2?3:4; else if(d<9)h=mix(6,Math.max(6,h),smooth(d/9));
  const edge=Math.min(x,z,N-1-x,N-1-z);              // まわりは海
  if(edge<10)h=mix(3,h,smooth((edge-3)/7));
  return Math.max(2,Math.min(TOP-6,Math.round(h)));
}
const heights=new Uint8Array(N*N);
function tree(x,z){
  const h=heights[x+N*z],len=3+Math.floor(rand(z,x)*2);
  for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)for(let dy=0;dy<3;dy++){
    const r=dy===2?1:2;if(Math.abs(dx)<=r&&Math.abs(dz)<=r&&Math.abs(dx)+Math.abs(dz)<r*2)block(x+dx,h+len-1+dy,z+dz,5);
  }
  for(let i=0;i<len;i++)block(x,h+i,z,9);
}
function house(x0,z0,roof){
  const y0=7;
  for(let x=0;x<7;x++)for(let z=0;z<6;z++){
    block(x0+x,y0-1,z0+z,8);
    for(let y=0;y<4;y++){
      const wall=x===0||x===6||z===0||z===5, door=z===5&&x===3&&y<2, win=y===1&&((z===0&&(x===2||x===4))||((x===0||x===6)&&(z===2||z===3)));
      put(x0+x,y0+y,z0+z,door?EMPTY:win?GLASS+1:wall?9:EMPTY);
    }
    block(x0+x,y0+4,z0+z,roof);
    if(x>0&&x<6&&z>0&&z<5)block(x0+x,y0+5,z0+z,roof);
  }
}
function generate(){
  world.fill(EMPTY);
  for(let x=0;x<N;x++)for(let z=0;z<N;z++){
    const h=terrain(x,z);heights[x+N*z]=h;
    for(let y=0;y<h;y++){
      let t=y<h-4?2:1;
      if(y===h-1)t=h<=WL?6:h>=22?7:h>=17?2:0;
      if(t===2){const r=rand(x*3+y*17,z*5-y*11);if(r<.1)t=r<.045?28:r<.07?29:r<.083?30:r<.09?31:32}
      block(x,y,z,t);
    }
    for(let y=h;y<WL;y++)put(x,y,z,WATER);
  }
  for(let gx=6;gx<N-8;gx+=6)for(let gz=6;gz<N-8;gz+=6){
    const x=gx+Math.floor(rand(gx,gz)*4),z=gz+Math.floor(rand(gz,gx)*4),h=heights[x+N*z];
    const forest=noise(x/28+9,z/28+3);
    if(h>WL&&h<17&&rand(x,z)<(forest>.5?.85:.15)&&Math.hypot(x-86,z-80)>20&&Math.abs(z-80)>3)tree(x,z);
  }
  house(78,69,11);house(90,70,4);house(80,86,12);house(93,87,3);
  for(let x=75;x<=102;x++)for(let z=65;z<=96;z++){
    if(x!==75&&x!==102&&z!==65&&z!==96)continue;
    for(let y=0;y<6;y++)block(x,y,z,1);
    block(x,6,z,x%2||z%2?2:8);
    put(x,7,z,RAIL+1);
    for(let y=8;y<12;y++)put(x,y,z,EMPTY);
  }
  for(const bz of [38,80,134]){ // 橋
    const c=Math.round(riverX(bz));
    for(let x=c-12;x<=c+12;x++)for(let z=bz-1;z<=bz+1;z++){
      if(heights[x+N*z]<=WL)block(x,WL,z,8);
      for(let y=WL+1;y<WL+4;y++)put(x,y,z,EMPTY);
    }
  }
}

// ---- 区画ごとの描画 ----
const chunks=Array.from({length:C*C},(_,i)=>({cx:i%C,cz:Math.floor(i/C),meshes:[],dirty:true}));
const SIDES=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const m4=new THREE.Matrix4(),col=new THREE.Color(),scaleV=new THREE.Vector3();
function build(ch){
  ch.meshes.forEach(m=>{scene.remove(m);m.dispose()});ch.meshes=[];
  const groups=new Map(),water=[],rails=[[],[]],railSlopes=[],small=new Map(),flows=[],lava=[];
  for(let x=ch.cx*CH;x<(ch.cx+1)*CH;x++)for(let z=ch.cz*CH;z<(ch.cz+1)*CH;z++)for(let y=0;y<TOP;y++){
    const v=world[id(x,y,z)];
    if(v===EMPTY)continue;
    if(isFluid(v)){
      const level=levels.get(id(x,y,z)),above=get(x,y+1,z)===v,h=above?1:Math.max(.12,.85-(level||0)*(v===LAVA?.2:.1));
      if(v===LAVA)lava.push([x,y,z,h]);
      else if(level===undefined){if(!isBlock(get(x,y+1,z))&&!above)water.push([x,y,z])}
      else flows.push([x,y,z,h]);
      continue;
    }
    if(DECOR.has(v)){
      const a=facing.get(id(x,y,z))||0,c=Math.cos(a),sn=Math.sin(a);
      for(const [px,py,pz,w,h,d,color,glow] of parts(v,x,y,z)){
        if(!small.has(color))small.set(color,{glow,list:[]});
        small.get(color).list.push([x+.5+px*c+pz*sn,y+py,z+.5-px*sn+pz*c,w,h,d,a]);
      }
      continue;
    }
    if(v===SIGN+1||v===BED+1)continue;
    if(v===RAIL+1){
      const l=links(x,y,z);
      const uphill=l.find(([dx,dz])=>isRail(x+dx,y+1,z+dz));
      if(uphill){
        // Minecraft式: 低い側のレールだけを坂にし、上り先が高くなる向きへ傾ける。
        // X方向はZ軸回転、Z方向はX軸回転で傾ける。
        const [dx,dz]=uphill;
        const rx=dz!==0?(dz>0?-Math.PI/4:Math.PI/4):0;
        const rz=dx!==0?(dx>0?Math.PI/4:-Math.PI/4):0;
        railSlopes.push([x,y,z,rx,rz]);
      }else if(l.length===2&&l[0][0]*l[1][0]+l[0][1]*l[1][1]===0){
        const sx=l[0][0]+l[1][0],sz=l[0][1]+l[1][1];
        rails[1].push([x,y,z,sx>0?(sz>0?0:Math.PI/2):(sz>0?-Math.PI/2:Math.PI)]);
      }else rails[0].push([x,y,z,l.length&&l[0][1]?Math.PI/2:0]);
      continue;
    }
    if(SIDES.some(([a,b,c])=>inside(x+a,y+b,z+c)&&!isOpaque(get(x+a,y+b,z+c))&&get(x+a,y+b,z+c)!==v||(v!==GLASS+1&&get(x+a,y+b,z+c)===GLASS+1))){
      if(!groups.has(v-1))groups.set(v-1,[]);groups.get(v-1).push([x,y,z]);
    }
  }
  const add=(geo,mat,list,dy)=>{
    if(!list.length)return;
    const mesh=new THREE.InstancedMesh(geo,mat,list.length);
    list.forEach(([x,y,z,r],i)=>{if(r)m4.makeRotationY(r);else m4.identity();m4.setPosition(x+.5,y+dy,z+.5);mesh.setMatrixAt(i,m4)});
    mesh.frustumCulled=false;scene.add(mesh);ch.meshes.push(mesh);
  };
  groups.forEach((list,t)=>add(cube,mats[t],list,.5));
  add(waterGeo,waterMat,water,.82);
  const boxes=(mat,list)=>{ // [中心x,y,z, 幅,高さ,奥行き, 回転]
    if(!list.length)return;
    const mesh=new THREE.InstancedMesh(cube,mat,list.length);
    list.forEach(([px,py,pz,w,h,d,a],i)=>{m4.makeRotationY(a||0);m4.scale(scaleV.set(w,h,d));m4.setPosition(px,py,pz);mesh.setMatrixAt(i,m4)});
    mesh.frustumCulled=false;scene.add(mesh);ch.meshes.push(mesh);
  };
  const fluid=list=>list.map(([x,y,z,h])=>[x+.5,y+h/2,z+.5,1,h,1]);
  boxes(waterMat,fluid(flows));boxes(lavaMat,fluid(lava));
  small.forEach(({glow,list},color)=>boxes(partMat(color,glow),list));
  add(flat,railMats[0],rails[0],.04);add(flat,railMats[1],rails[1],.04);
  if(railSlopes.length){
    const mesh=new THREE.InstancedMesh(flat,railMats[0],railSlopes.length);
    const q=new THREE.Quaternion(),e=new THREE.Euler();
    railSlopes.forEach(([x,y,z,rx,rz],i)=>{
      e.set(rx,0,rz);q.setFromEuler(e);m4.compose(new THREE.Vector3(x+.5,y+.39,z+.5),q,new THREE.Vector3(1,1,1));mesh.setMatrixAt(i,m4);
    });
    mesh.frustumCulled=false;scene.add(mesh);ch.meshes.push(mesh);
  }
  ch.dirty=false;
}
const chunkDist=(ch,p)=>Math.hypot((ch.cx+.5)*CH-p.x,(ch.cz+.5)*CH-p.z);
function touchCell(x,z){ // 変更した区画と隣を作り直す
  for(const [a,b] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
    const i=Math.floor((x+a)/CH),j=Math.floor((z+b)/CH);
    if(i>=0&&i<C&&j>=0&&j<C)chunks[i+C*j].dirty=true;
  }
  paintMap(x,z);
}
function updateChunks(){
  const near=chunks.filter(ch=>{const v=chunkDist(ch,player.p)<115;ch.meshes.forEach(m=>m.visible=v);return v&&ch.dirty});
  near.sort((a,b)=>chunkDist(a,player.p)-chunkDist(b,player.p));
  near.slice(0,4).forEach(build);
}

// ---- 地図 ----
const mapCv=$('map'),mapCtx=mapCv.getContext('2d'),mapBase=document.createElement('canvas');
mapBase.width=mapBase.height=N;const baseCtx=mapBase.getContext('2d');
function paintMap(x,z){
  let y=TOP-1;while(y>0&&get(x,y,z)===EMPTY)y--;
  let v=get(x,y,z);if(v===RAIL+1)v=18;if(v===SIGN+1)v=9;if(v===BED+1)v=4;if(v===LAVA)v=15;if(DECOR.has(v))v=9;
  baseCtx.fillStyle=v===WATER?'#2f8fe0':'#'+col.setHex(COLORS[v?v-1:0]).multiplyScalar(.8+Math.min(y,26)*.012).getHexString();
  baseCtx.fillRect(x,z,1,1);
}
function drawMap(){
  mapCtx.drawImage(mapBase,0,0);
  mapCtx.fillStyle='#14263a';mapCtx.fillRect(player.p.x-4,player.p.z-4,8,8);
  mapCtx.fillStyle='#fff';mapCtx.fillRect(player.p.x-2,player.p.z-2,4,4);
}

// ---- スキンの部品: [x,y,z, 幅,高さ,奥行き, 色] ----
let titleOpen=true,tagS=null,dim=0,mount=null;
const HEAD={
 cap:c=>[[0,1.53,0,.5,.14,.46,c]],
 hair:c=>[[0,1.54,0,.5,.16,.5,c],[0,1.36,-.235,.5,.4,.06,c],[-.245,1.4,0,.06,.3,.46,c],[.245,1.4,0,.06,.3,.46,c]],
 crown:c=>[[0,1.53,0,.5,.1,.5,c],...[-.19,0,.19].map(x=>[x,1.63,0,.1,.14,.1,c])],
 wizard:c=>[[0,1.5,0,.8,.05,.8,c],[0,1.64,0,.46,.25,.46,c],[0,1.86,0,.3,.2,.3,c],[0,2.02,0,.14,.14,.14,c]],
 ears:c=>[[0,1.52,0,.46,.1,.44,c],[-.17,1.62,0,.12,.14,.1,c],[.17,1.62,0,.12,.14,.1,c]],
 bunny:c=>[[0,1.52,0,.46,.1,.44,c],[-.13,1.78,0,.1,.42,.1,c],[.13,1.78,0,.1,.42,.1,c]],
 none:()=>[]};
const FACE={none:()=>[],
 glasses:()=>[[-.11,1.3,.23,.16,.1,.02,'#111'],[.11,1.3,.23,.16,.1,.02,'#111'],[0,1.32,.23,.08,.03,.02,'#111']],
 mask:()=>[[0,1.17,0,.47,.17,.43,'#262b33']],
 beard:()=>[[0,1.14,0,.47,.12,.43,'#5a3b22'],[0,1.24,.215,.2,.05,.02,'#5a3b22']]};
const PRESETS=[
 {n:'ブロック君',skin:'#ffd2a6',hat:'#2f6df6',shirt:'#f26a21',pants:'#30456b',style:'cap',face:'none',cape:false},
 {n:'ゆうしゃ',skin:'#c58c5f',hat:'#4a2f1b',shirt:'#00a8a8',pants:'#3b3fb0',style:'hair',face:'none',cape:false},
 {n:'アレックス',skin:'#f0c8a0',hat:'#d9731e',shirt:'#5aa83a',pants:'#7b4f32',style:'hair',face:'none',cape:false},
 {n:'ゾンビ',skin:'#5a9a4a',hat:'#2a3a22',shirt:'#2aa5a5',pants:'#3b3fb0',style:'none',face:'none',cape:false},
 {n:'スケルトン',skin:'#e8e8e0',hat:'#c8c8c0',shirt:'#d6d6cc',pants:'#b8b8b0',style:'none',face:'none',cape:false},
 {n:'ニンジャ',skin:'#ffd2a6',hat:'#262b33',shirt:'#262b33',pants:'#262b33',style:'cap',face:'mask',cape:false},
 {n:'王さま',skin:'#ffd2a6',hat:'#f5b820',shirt:'#d8343f',pants:'#6a2fa0',style:'crown',face:'beard',cape:true},
 {n:'まほう使い',skin:'#ffd2a6',hat:'#6a2fa0',shirt:'#3f3a8a',pants:'#262b33',style:'wizard',face:'beard',cape:true},
 {n:'ネコ',skin:'#f2c08a',hat:'#e8861f',shirt:'#e8861f',pants:'#c26a10',style:'ears',face:'none',cape:false},
 {n:'うさぎ',skin:'#ffeef4',hat:'#ffffff',shirt:'#f27fb2',pants:'#f7f7f2',style:'bunny',face:'none',cape:false},
 {n:'かいぞく',skin:'#e0b088',hat:'#262b33',shirt:'#d8343f',pants:'#262b33',style:'cap',face:'beard',cape:false},
 {n:'ロボット',skin:'#aeb6bf',hat:'#4a525c',shirt:'#8b9097',pants:'#4a525c',style:'none',face:'glasses',cape:false},
 {n:'ヒーロー',skin:'#ffd2a6',hat:'#d8343f',shirt:'#2f6df6',pants:'#d8343f',style:'cap',face:'mask',cape:true},
 {n:'クリーパー風',skin:'#4fae3f',hat:'#3d8f46',shirt:'#4fae3f',pants:'#2f7a2f',style:'none',face:'none',cape:false},
 {n:'パンダ',skin:'#f7f7f2',hat:'#262b33',shirt:'#f7f7f2',pants:'#262b33',style:'ears',face:'none',cape:false},
 {n:'サングラス',skin:'#e0b088',hat:'#ffd23f',shirt:'#f27fb2',pants:'#5cc4ee',style:'hair',face:'glasses',cape:false}];
let me={...PRESETS[0],name:'ゲスト'};
try{const o=JSON.parse(localStorage.getItem('bi-skin'));if(o&&o.shirt)me={...me,...o}}catch(_){}

// ---- 四角いアバター ----
function part(w,h,d,color,y,parent){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));m.position.y=y;parent.add(m);return m}
function avatar(shirt,hat,o={}){
  const g=new THREE.Group(),pants=o.pants||0x30456b;
  part(.5,.55,.3,shirt,.775,g);
  part(.46,.42,.42,o.skin||0xffd2a6,1.27,g);
  for(const [x,y,z,w,h,d,c] of [...(HEAD[o.style]||HEAD.cap)(hat),...(FACE[o.face]||FACE.none)(),...(o.cape?[[0,.82,-.19,.46,.85,.06,shirt]]:[])])part(w,h,d,c,y,g).position.set(x,y,z);
  for(const x of [-.11,.11])part(.07,.08,.02,0x14263a,1.3,g).position.set(x,1.3,.215);
  const limb=(x,y,color,len,w)=>{const p=new THREE.Group();p.position.set(x,y,0);part(w,len,.24,color,-len/2,p);g.add(p);return p};
  g.userData.limbs=[limb(-.13,.5,pants,.5,.22),limb(.13,.5,pants,.5,.22),limb(-.35,1.04,shirt,.5,.18),limb(.35,1.04,shirt,.5,.18)];
  scene.add(g);return g;
}
function animate(g,moving,t){const s=moving?Math.sin(t*11)*.7:0;g.userData.limbs.forEach((l,i)=>l.rotation.x=(i===0||i===3)?s:-s)}

const solid=(x,y,z)=>isBlock(get(Math.floor(x),Math.floor(y),Math.floor(z)));
const wet=p=>get(Math.floor(p.x),Math.floor(p.y+.4),Math.floor(p.z))===WATER;
const R=.28,H=1.55;
function collides(p){
  if(p.x<R||p.x>N-R||p.z<R||p.z>N-R)return true;
  for(const x of [p.x-R,p.x+R])for(const z of [p.z-R,p.z+R])for(const y of [p.y+.01,p.y+H/2,p.y+H])if(solid(x,y,z))return true;
  return false;
}
const occupied=(x,y,z)=>[player,...mobs.filter(m=>!m.dead)].some(m=>m.p.x+R>x&&m.p.x-R<x+1&&m.p.z+R>z&&m.p.z-R<z+1&&m.p.y+H>y&&m.p.y<y+1);
function makeBody(g){return {g,p:new THREE.Vector3(),vy:0,ground:false}}
// 水中で岸にぶつかったら、上の足場へ自動でよじ登る
function climb(b,dx,dz){
  const l=Math.hypot(dx,dz);if(!l)return false;
  const base=Math.floor(b.p.y);
  for(let y=base+1;y<=base+3&&y-b.p.y<=2.3;y++){
    const q={x:b.p.x+dx/l*.4,y,z:b.p.z+dz/l*.4};
    const under=[-R,R].some(a=>[-R,R].some(c=>solid(q.x+a,y-.5,q.z+c)));
    if(under&&!collides(q)&&!collides({x:b.p.x,y,z:b.p.z})){b.p.set(q.x,q.y,q.z);b.vy=0;b.ground=true;return true}
  }
  return false;
}
function move(b,dx,dz,dt,flightInput){
  let blocked=false;const flying=flightInput!==undefined;const swim=!flying&&(wet(b.p)||inLava(b.p)&&get(Math.floor(b.p.x),Math.floor(b.p.y+.1),Math.floor(b.p.z))===LAVA);
  for(const [axis,d] of [['x',dx],['z',dz]]){const old=b.p[axis];b.p[axis]+=swim?d*.65:d;if(collides(b.p)){b.p[axis]=old;if(d)blocked=true}}
  if(flying){
    const oldY=b.p.y;
    b.vy=(Number(flightInput)||0)*8.5;
    b.p.y=Math.max(0,Math.min(TOP-H-.02,b.p.y+b.vy*dt));
    if(collides(b.p)){b.p.y=oldY;b.vy=0}
    b.ground=false;b.impact=0;
  }else{
    if(swim){
      const deep=isFluid(get(Math.floor(b.p.x),Math.floor(b.p.y+.9),Math.floor(b.p.z)));
      b.vy+=((deep?3:0)-b.vy)*Math.min(1,dt*6);
    }else if(onLadder(b.p))b.vy=b.climbing?3:Math.max(-1.5,b.vy-22*dt);
    else b.vy-=22*dt;
    const oy=b.p.y,fall=b.vy;b.p.y+=b.vy*dt;b.ground=false;b.impact=0;
    if(collides(b.p)||b.p.y<0){
      if(b.vy<0){b.ground=true;if(!swim)b.impact=-fall;b.p.y=Math.max(0,Math.floor(oy+.001));if(collides(b.p))b.p.y=oy}else b.p.y=oy;
      b.vy=0;
    }
  }
  if(blocked&&!flying&&(swim||wet({x:b.p.x,y:b.p.y-.8,z:b.p.z})))climb(b,dx,dz);
  b.g.position.copy(b.p);
  return blocked;
}
function turn(g,dx,dz){const a=Math.atan2(dx,dz),d=Math.atan2(Math.sin(a-g.rotation.y),Math.cos(a-g.rotation.y));g.rotation.y+=d*.25}

const player=makeBody(avatar(me.shirt,me.hat,me));
// [仕事, 服, 帽子, 家の前x, z, せりふ]
const VILLAGERS=[
 ['農家',0x6a8f3a,0xd9b629,82,77,['畑の小麦がよく育っているよ','水があると畑は元気になるんだ']],
 ['司書',0xe8e2d0,0x8a2f2f,94,77,['本棚をならべると図書館みたいになるよ','看板に思い出を書いてみたら?']],
 ['かじ屋',0x4a4f57,0x222222,82,93,['鉄の鉱石は地面の下にあるぞ','マグマには気をつけろよ','TNTは持ち物にあるぞ。使うときは離れろよ','クリーパーはシューッと鳴ったら走って逃げろ']],
 ['漁師',0x2f6fa8,0xf2efe6,96,94,['西の大きな川は泳げるよ','バケツがあれば水を運べるよ']],
 ['パン屋',0xf2efe6,0xc2904f,87,77,['夜はベッドで眠るのがいちばん','今日もいい天気だね']],
 ['石工',0x8c8f93,0x6e4a2b,99,82,['北西の山の上には雪があるよ','水とマグマがふれると石になるんだ']],
].map(([job,shirt,hat,x,z,lines])=>({job,shirt,hat,x:x+.5,z:z+.5,lines}));
const friends=VILLAGERS.map(v=>{
  const g=avatar(v.shirt,v.hat);
  part(.3,.34,.03,0x7a5230,.68,g).position.set(0,.68,.16); // 前かけ
  part(.7,.05,.66,v.hat,1.48,g);                           // 帽子のつば
  return Object.assign(makeBody(g),{dir:0,wait:0,job:v.job,lines:v.lines,said:0});
});
const spawn=(b,x,z)=>{let y=TOP-1;while(y>0&&!solid(x,y,z))y--;b.p.set(x,y+1,z);b.vy=0;b.g.position.copy(b.p)};
// ---- 生き物と体力 ----
function animal(color,face){
  const g=new THREE.Group();
  part(.55,.45,.8,color,.55,g);
  part(.4,.38,.3,face,.78,g).position.set(0,.78,.5);
  for(const x of [-.1,.1])part(.06,.06,.02,0x14263a,.84,g).position.set(x,.84,.66);
  g.userData.limbs=[[-.18,.28],[.18,.28],[-.18,-.28],[.18,-.28]].map(([x,z])=>{const p=new THREE.Group();p.position.set(x,.34,z);part(.16,.34,.16,face,-.17,p);g.add(p);return p});
  scene.add(g);return g;
}
const mobs=friends.map((f,i)=>Object.assign(f,{name:'村人('+f.job+')',person:true,villager:true,max:10,home:[VILLAGERS[i].x,VILLAGERS[i].z],r:.35,h:1.6}));
[[0xf2a7b5,0xe58a9b,70,50],[0xf2a7b5,0xe58a9b,96,56],[0xf7f7f2,0x6b5a50,90,104],[0xf7f7f2,0x6b5a50,108,76],[0xf7f7f2,0x6b5a50,80,56],[0xf2a7b5,0xe58a9b,96,110]]
  .forEach(([c,f,x,z])=>mobs.push(Object.assign(makeBody(animal(c,f)),{dir:0,wait:0,name:'どうぶつ',person:false,max:6,home:[x+.5,z+.5],r:.45,h:1})));
const SP={chicken:[0xf7f7f2,0xf2c94c,.55,'ニワトリ',4],sheep:[0xf7f7f2,0x2b2f36,1,'ヒツジ',8],wolf:[0xb9bdc2,0x8b9097,.9,'オオカミ',8],horse:[0x8a5a32,0x5a3a22,1.45,'うま',14]},WOOL=[0xf7f7f2,0xf27fb2,0x5cc4ee,0x9bd434,0x8b9097,0xe8861f];
[['chicken',88,100],['chicken',78,102],['chicken',104,92],['chicken',94,106],['sheep',90,50],['sheep',104,62],['sheep',66,60],['sheep',112,90],['wolf',40,50],['wolf',120,40],['horse',100,66],['horse',110,76]]
  .forEach(([k,x,z],i)=>{const [c,f,sc,name,max]=SP[k],m=Object.assign(makeBody(animal(k==='sheep'?WOOL[i%6]:c,f)),{dir:0,wait:0,name,kind:k,person:false,max,home:[x+.5,z+.5],r:.45*Math.max(.7,sc),h:Math.max(.6,sc)});m.g.scale.setScalar(sc);mobs.push(m)});
mobs.forEach(m=>Object.assign(m,{hp:m.max,dead:0,angry:0,cool:0,hurt:0,push:[0,0]}));
let hp=10,sinceHit=0,regen=0,swing=0;
function showHp(){$('hp').textContent='♥'.repeat(hp)+'♡'.repeat(10-hp);$('hp').setAttribute('aria-label','体力 '+hp+' / 10')}
function tint(g,on){g.traverse(o=>{if(o.material&&o.material.emissive)o.material.emissive.setHex(on?0xaa0000:0)})}
function damagePlayer(n){
  hp=Math.max(0,hp-n);sinceHit=0;
  if(!hp){note(bedSpawn?'たおれた… ベッドで復活しました':'たおれた… 村にもどりました');hp=10;mobs.forEach(m=>m.angry=0);respawn()}
  showHp();
}
function damageMob(m,n,from){
  m.hp-=n;m.hurt=.25;tint(m.g,true);
  if(from){const dx=m.p.x-from.x,dz=m.p.z-from.z,l=Math.hypot(dx,dz)||1;m.push=[dx/l*7,dz/l*7];m.vy=5;if(m.person)m.angry=8;else{m.dir=Math.atan2(dx,dz);m.wait=3;m.stop=false}}
  if(m.hp<=0){m.dead=15;m.g.visible=false;note(m.name+'をたおした');spawnOrbs(m.p.x,m.p.y+.6,m.p.z,m.foe?6:m.person?0:3)}else if(from)note(m.name+'にダメージ! のこり '+m.hp);
}
function talk(m){
  if(m.angry>0){say(m,'やめてよ!',2000);return}
  const text=isNight()?'もう夜だ。おばけに気をつけて':m.lines[m.said++%m.lines.length];
  m.talking=3;say(m,text,3500);
}
function mobStep(m,dt,t){
  if(m===mount||dim&&!m.foe)return;
  if(m.dead){m.dead-=dt;if(m.dead<=0){m.dead=0;m.hp=m.max;m.angry=0;m.g.visible=true;tint(m.g,false);spawn(m,...m.home)}return}
  if(m.hurt>0){m.hurt-=dt;if(m.hurt<=0)tint(m.g,false)}
  m.angry-=dt;m.cool-=dt;m.wait-=dt;
  if(m.wait<0){m.wait=1+Math.random()*3;m.dir=Math.random()*6.28;m.stop=Math.random()<.35}
  let x=m.stop?0:Math.sin(m.dir),z=m.stop?0:Math.cos(m.dir),speed=m.person?2:1.3;
  const dx=player.p.x-m.p.x,dz=player.p.z-m.p.z,d=Math.hypot(dx,dz);
  m.talking-=dt;
  if(m.villager&&m.talking>0&&m.angry<=0){x=z=0;turn(m.g,dx,dz)}
  else if(m.villager&&isNight()&&m.angry<=0){ // 夜は家の前に帰る
    const hx=m.home[0]-m.p.x,hz=m.home[1]-m.p.z,l=Math.hypot(hx,hz);x=l>1?hx/l:0;z=l>1?hz/l:0;
  }
  if(m.angry>0&&d<14){ // たたかれた仲間は追いかけて反撃する
    x=d>1?dx/d:0;z=d>1?dz/d:0;speed=m.foe?2.4:3.5;
    if(!m.creeper&&d<1.4&&Math.abs(player.p.y-m.p.y)<1.5&&m.cool<=0){m.cool=m.foe?2.5:1.2;damagePlayer(1)}
  }
  if(m.tame){ // なかまのオオカミはついてきて、敵をかむ
    if(d<4&&Math.random()<dt*.12)hearts(m,1);
    x=d>3?dx/d:0;z=d>3?dz/d:0;speed=d>9?6.5:3.4;if(d>26)spawn(m,player.p.x+1,player.p.z+1);
    const foe=mobs.find(f=>f.foe&&!f.dead&&Math.hypot(f.p.x-m.p.x,f.p.z-m.p.z)<2.5);
    if(m.kind==='wolf'&&foe&&m.cool<=0){m.cool=1;damageMob(foe,2,m.p)}
  }
  if(m.creeper){
    if(d<3&&Math.abs(player.p.y-m.p.y)<2){
      x=z=0;m.fuse+=dt;turn(m.g,dx,dz);
      if(!m.hiss){m.hiss=1;sound(2600,.9)}
      tint(m.g,Math.floor(m.fuse*8)%2===0);
      if(m.fuse>1.4){m.dead=1;m.g.visible=false;boom(Math.floor(m.p.x),Math.floor(m.p.y),Math.floor(m.p.z),m.charged?5:3);return}
    }else if(m.fuse>0){m.fuse=Math.max(0,m.fuse-dt*2);if(!m.fuse){m.hiss=0;tint(m.g,false)}}
  }
  const px=m.p.x,pz=m.p.z,moving=!!(x||z);
  move(m,(x*speed+m.push[0])*dt,(z*speed+m.push[1])*dt,dt);
  m.push=m.push.map(v=>v*Math.max(0,1-dt*8));
  if(m.impact>12)damageMob(m,Math.floor((m.impact-12)/2)+1);
  if(wet(m.p))m.vy=3;
  if(moving){turn(m.g,x,z);if(m.ground&&Math.hypot(m.p.x-px,m.p.z-pz)<speed*dt*.5)m.vy=8}
  animate(m.g,moving,t);
}

// ---- 爆発(クリーパーとTNT)・鉱石あつめ ----
const lit=new Set();
function fuse(x,y,z,t=2){
  const k=x+','+y+','+z;if(lit.has(k))return;lit.add(k);
  const f=new THREE.Mesh(new THREE.BoxGeometry(1.03,1.03,1.03),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8}));
  f.position.set(x+.5,y+.5,z+.5);scene.add(f);const iv=setInterval(()=>f.visible=!f.visible,150);
  sound(2600,.8);
  setTimeout(()=>{clearInterval(iv);scene.remove(f);lit.delete(k);if(get(x,y,z)===TNT+1){put(x,y,z,EMPTY);touchCell(x,z);boom(x,y,z,3.2)}},t*1000);
}
function boom(cx,cy,cz,r){
  const n=Math.ceil(r);let fx=0;
  for(let dx=-n;dx<=n;dx++)for(let dy=-n;dy<=n;dy++)for(let dz=-n;dz<=n;dz++){
    if(dx*dx+dy*dy+dz*dz>r*r)continue;
    const x=cx+dx,y=cy+dy,z=cz+dz,v=get(x,y,z);
    if(!inside(x,y,z)||y<1||v===EMPTY||isFluid(v)||v===28||Math.random()<.15)continue;
    if(v===TNT+1){fuse(x,y,z,.35);continue}
    if(v===SIGN+1)removeSign(x,y,z);else if(v===BED+1)removeBed(x,y,z);else if(isDoor(v))removeDoor(x,y,z);else put(x,y,z,EMPTY);
    wake(x,y,z);touchCell(x,z);checkSupport(x,y,z);
    if(fx<10&&Math.random()<.3){fx++;burst(x,y,z,v)}
  }
  for(let i=0;i<30;i++){
    const m=new THREE.Mesh(bitGeo,partMat(['#ffb21f','#ff7a1a','#3a3f47'][i%3],true));m.scale.setScalar(2.2);
    m.position.set(cx+.5+(Math.random()-.5)*2,cy+.5+Math.random()*2,cz+.5+(Math.random()-.5)*2);
    scene.add(m);bits.push({m,v:[(Math.random()-.5)*9,2+Math.random()*6,(Math.random()-.5)*9],life:.9});
  }
  sound(130,.8);
  const dp=Math.hypot(player.p.x-cx-.5,player.p.y+1-cy-.5,player.p.z-cz-.5);
  if(dp<r+2)damagePlayer(Math.max(1,Math.round(7*(1-dp/(r+2)))));
  mobs.forEach(m=>{if(m.dead)return;const d=Math.hypot(m.p.x-cx-.5,m.p.y-cy,m.p.z-cz-.5);
    if(d<r+2)damageMob(m,Math.max(1,Math.round(8*(1-d/(r+2)))),m.person?null:{x:cx+.5,z:cz+.5})});
}
function creeperBody(){
  const g=new THREE.Group(),c=0x4fae3f;
  part(.5,.7,.3,c,.85,g);part(.46,.46,.46,c,1.43,g);
  for(const x of [-.11,.11])part(.1,.1,.02,0x14263a,1.46,g).position.set(x,1.46,.235);
  part(.1,.16,.02,0x14263a,1.3,g).position.set(0,1.3,.235);
  g.userData.limbs=[[-.12,.12],[.12,.12],[-.12,-.12],[.12,-.12]].map(([x,z])=>{const p=new THREE.Group();p.position.set(x,.5,z);part(.22,.5,.22,c,-.25,p);g.add(p);return p});
  scene.add(g);return g;
}
// ---- チャット ----
let chatting=false;
// キャラクターの頭の上に出る吹き出し
const bubbles=[];
function dropBubble(i){const b=bubbles[i];scene.remove(b.s);b.s.material.map.dispose();b.s.material.dispose();bubbles.splice(i,1)}
function say(body,text,ms=5000){
  const old=bubbles.findIndex(b=>b.body===body);if(old>=0)dropBubble(old);
  const lines=[];for(let a=Array.from(text),i=0;i<a.length;i+=10)lines.push(a.slice(i,i+10).join(''));
  const c=document.createElement('canvas'),W=Math.max(120,Math.min(10,Array.from(text).length)*30+32),Ht=lines.length*36+28;
  c.width=W;c.height=Ht;const g=c.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,W,Ht);g.strokeStyle='#14263a';g.lineWidth=6;g.strokeRect(3,3,W-6,Ht-6);
  g.fillStyle='#14263a';g.font='bold 26px sans-serif';g.textAlign='center';g.textBaseline='middle';
  lines.forEach((l,i)=>g.fillText(l,W/2,14+18+i*36));
  const tex=new THREE.CanvasTexture(c),s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,depthTest:false,transparent:true,fog:false}));
  s.scale.set(W/120,Ht/120,1);s.renderOrder=10;scene.add(s);bubbles.push({body,s,life:ms/1000});
}
// ---- 💛(なついたしるし) ----
const heartTex=(()=>{const c=document.createElement('canvas');c.width=7;c.height=6;const g=c.getContext('2d');
  ['.##.##.','#######','#######','.#####.','..###..','...#...'].forEach((r,y)=>[...r].forEach((ch,x)=>{if(ch==='#'){g.fillStyle=(x<2&&y<2)?'#ffb3c9':'#ff3b6b';g.fillRect(x,y,1,1)}}));
  const t=new THREE.CanvasTexture(c);t.magFilter=t.minFilter=THREE.NearestFilter;return t})();
const hearts_=[];
function hearts(m,n=6){for(let i=0;i<n;i++){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:heartTex,transparent:true,depthTest:false,fog:false}));
  s.scale.set(.34,.3,1);s.renderOrder=11;s.visible=false;
  s.position.set(m.p.x+(Math.random()-.5)*.8,m.p.y+(m.h||1)+.1,m.p.z+(Math.random()-.5)*.8);scene.add(s);
  hearts_.push({s,v:.8+Math.random()*.5,life:1.5,t:0,delay:i*.09})}}
function heartStep(dt){for(let i=hearts_.length-1;i>=0;i--){const h=hearts_[i];
  if(h.delay>0){h.delay-=dt;continue}
  h.s.visible=true;h.life-=dt;h.t+=dt;h.s.position.y+=h.v*dt;h.s.position.x+=Math.sin(h.t*6+i)*.005;h.s.material.opacity=Math.min(1,h.life*1.5);
  if(h.life<=0){scene.remove(h.s);h.s.material.dispose();hearts_.splice(i,1)}}}
function bubbleStep(dt){heartStep(dt);
  for(let i=bubbles.length-1;i>=0;i--){
    const b=bubbles[i];b.life-=dt;
    if(b.life<=0||b.body.dead){dropBubble(i);continue}
    b.s.position.set(b.body.p.x,b.body.p.y+(b.body.h||1.7)+(b.body===player?.7:.35)+b.s.scale.y/2,b.body.p.z);
    b.s.visible=!(b.body===player&&first);
  }
  if(tagS){tagS.position.set(player.p.x,player.p.y+1.85,player.p.z);tagS.visible=!first&&!titleOpen}
}
function addChat(text){
  const log=$('chatlog'),d=document.createElement('div');d.textContent=text;log.append(d);
  while(log.children.length>6)log.firstChild.remove();
  setTimeout(()=>d.remove(),9000);
}
function openChat(){
  if(chatting||editing)return;
  chatting=true;for(const k in keys)keys[k]=false;
  showPalette(false);$('settings').hidden=true;if(document.pointerLockElement)document.exitPointerLock();
  $('chatform').hidden=false;$('chatText').value='';$('chatText').focus();
}
function closeChat(){chatting=false;$('chatform').hidden=true;$('chatText').blur()}
function villagerReply(t){
  if(/こんにちは|やあ|はじめまして|hello|hi/i.test(t))return 'こんにちは!ブロック村へようこそ';
  if(/TNT|ばくはつ|爆発/i.test(t))return 'TNTは火をつけたら走って逃げるんだよ';
  if(/クリーパー|おばけ|敵/.test(t))return '夜は家に入ってドアをしめるといいよ';
  if(/ありがとう/.test(t))return 'どういたしまして!';
  if(/ダイヤ|鉱石|ほり/.test(t))return '山の地下をほってみるといいよ';
  return null;
}
$('chatBtn').onclick=()=>{openChat();$('chatBtn').blur()};
$('chatCancel').onclick=closeChat;
$('chatform').onsubmit=e=>{
  e.preventDefault();const input=$('chatText'),t=input.value.trim();if(!t){input.focus();return}
  input.value='';input.focus();
  if(t[0]==='/'){runCmd(t);return}
  if(first)addChat(me.name+': '+t);else say(player,t);
  if(net.chat)net.chat(t);
  const v=mobs.filter(m=>m.villager&&!m.dead&&Math.hypot(m.p.x-player.p.x,m.p.z-player.p.z)<14).sort((a,b)=>Math.hypot(a.p.x-player.p.x,a.p.z-player.p.z)-Math.hypot(b.p.x-player.p.x,b.p.z-player.p.z))[0];
  if(v)setTimeout(()=>say(v,villagerReply(t)||v.lines[v.said++%v.lines.length]),800);
};

// ---- 看板 ----
const signs=new Map(),skey=(x,y,z)=>x+','+y+','+z;
function drawSign(text){
  const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');
  g.fillStyle='#c2904f';g.fillRect(0,0,256,128);g.strokeStyle='#7a5230';g.lineWidth=8;g.strokeRect(4,4,248,120);
  g.fillStyle='#14263a';g.textAlign='center';g.textBaseline='middle';g.font='bold 28px sans-serif';
  const lines=[];for(let a=Array.from(text),i=0;i<a.length;i+=8)lines.push(a.slice(i,i+8).join(''));
  lines.forEach((l,i)=>g.fillText(l,128,64+(i-(lines.length-1)/2)*34));
  return c;
}
function removeSign(x,y,z){const k=skey(x,y,z),o=signs.get(k);if(o){scene.remove(o.g);signs.delete(k)}if(get(x,y,z)===SIGN+1){put(x,y,z,EMPTY);touchCell(x,z)}}
function addSign(x,y,z,text,angle){
  removeSign(x,y,z);put(x,y,z,SIGN+1);
  const g=new THREE.Group();part(.12,.45,.12,0x7a5230,.22,g);part(.96,.52,.08,0x7a5230,.68,g);
  const mat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(drawSign(text))});
  for(const side of [1,-1]){const m=new THREE.Mesh(new THREE.PlaneGeometry(.96,.52),mat);m.position.set(0,.68,side*.045);m.rotation.y=side<0?Math.PI:0;g.add(m)}
  g.position.set(x+.5,y,z+.5);g.rotation.y=angle;scene.add(g);signs.set(skey(x,y,z),{g,text,angle});touchCell(x,z);
}
let editing=null;
function openEditor(x,y,z){
  const old=signs.get(skey(x,y,z));
  editing={x,y,z,angle:old?old.angle:Math.round(yaw/(Math.PI/2))*Math.PI/2};
  for(const k in keys)keys[k]=false;
  $('signText').value=old?old.text:'';$('editor').hidden=false;$('signText').focus();
}
function closeEditor(){$('editor').hidden=true;editing=null;$('signText').blur()}
$('editor').onsubmit=e=>{
  e.preventDefault();if(!editing)return;
  const {x,y,z,angle}=editing,v=get(x,y,z);
  if(v===EMPTY||v===WATER||v===SIGN+1)addSign(x,y,z,$('signText').value.trim(),angle);
  closeEditor();
};
$('cancel').onclick=closeEditor;

// ---- 水とマグマの流れ ----
const active=new Set();
const AROUND=[[0,0,0],...SIDES];
function wake(x,y,z){for(const [a,b,c] of AROUND)if(inside(x+a,y+b,z+c))active.add(id(x+a,y+b,z+c))}
function setFluid(x,y,z,v,level){put(x,y,z,v);if(v!==EMPTY)levels.set(id(x,y,z),level);wake(x,y,z);touchCell(x,z)}
function fluidStep(kind){
  const max=kind===LAVA?3:7;
  const todo=[...active].filter(i=>world[i]===kind).slice(0,400);
  for(const i of todo){
    active.delete(i);
    if(world[i]!==kind)continue;
    const x=i%N,z=Math.floor(i/N)%N,y=Math.floor(i/(N*N));
    let level=levels.get(i)||0;
    // マグマが水にふれると固まる
    if(kind===LAVA&&[[1,0,0],[-1,0,0],[0,1,0],[0,0,1],[0,0,-1],[0,-1,0]].some(([a,b,c])=>get(x+a,y+b,z+c)===WATER)){
      block(x,y,z,level?24:27);wake(x,y,z);touchCell(x,z);continue;
    }
    if(level>0){ // 元がなくなった流れは引いていく
      let want=get(x,y+1,z)===kind?1:99;
      if(want>1)for(const [a,b] of DIRS)if(get(x+a,y,z+b)===kind)want=Math.min(want,(levels.get(id(x+a,y,z+b))||0)+1);
      if(want>max){setFluid(x,y,z,EMPTY);continue}
      if(want!==level){level=want;levels.set(i,level);wake(x,y,z);touchCell(x,z)}
    }
    const below=get(x,y-1,z);
    if(y>0&&below===EMPTY){setFluid(x,y-1,z,kind,1);if(level)continue}
    if(level>0&&(below===EMPTY||below===kind))continue;
    if(level<max)for(const [a,b] of DIRS){
      const v=get(x+a,y,z+b),old=levels.get(id(x+a,y,z+b));
      if(inside(x+a,y,z+b)&&(v===EMPTY||v===FLOWER+1||v===TORCH+1||(v===kind&&old>level+1)))setFluid(x+a,y,z+b,kind,level+1);
    }
  }
}
let waterWait=0,lavaWait=0;
function fluids(dt){
  if((waterWait+=dt)>.25){waterWait=0;fluidStep(WATER)}
  if((lavaWait+=dt)>.8){lavaWait=0;fluidStep(LAVA)}
  for(const i of active)if(!isFluid(world[i]))active.delete(i);
}
const inLava=p=>[.1,.9].some(h=>get(Math.floor(p.x),Math.floor(p.y+h),Math.floor(p.z))===LAVA)||get(Math.floor(p.x),Math.floor(p.y-.1),Math.floor(p.z))===MAGMA+1;
const onLadder=p=>[.1,1].some(h=>get(Math.floor(p.x),Math.floor(p.y+h),Math.floor(p.z))===LADDER+1);

// ---- かけらと効果音 ----
const bits=[],bitGeo=new THREE.BoxGeometry(.13,.13,.13);
let audio=null;
function sound(freq,len){
  if(!soundOn)return;
  try{
    audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.resume();
    const n=Math.floor(audio.sampleRate*len),buf=audio.createBuffer(1,n,audio.sampleRate),data=buf.getChannelData(0);
    for(let i=0;i<n;i++)data[i]=(Math.random()*2-1)*(1-i/n);
    const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
    src.buffer=buf;filter.type='lowpass';filter.frequency.value=freq;gain.gain.value=.25;
    src.connect(filter);filter.connect(gain);gain.connect(audio.destination);src.start();
  }catch(_){}
}
function burst(x,y,z,v){
  const color=v>0&&v<=TYPES.length?TYPES[v-1][1]:'#a8743f';
  for(let i=0;i<10;i++){
    const m=new THREE.Mesh(bitGeo,partMat(color));m.position.set(x+.2+Math.random()*.6,y+.2+Math.random()*.6,z+.2+Math.random()*.6);
    scene.add(m);bits.push({m,v:[(Math.random()-.5)*3,1+Math.random()*2.5,(Math.random()-.5)*3],life:.6});
  }
  sound(900,.18);
}
function bitStep(dt){
  for(let i=bits.length-1;i>=0;i--){
    const b=bits[i];b.v[1]-=12*dt;b.life-=dt;
    b.m.position.x+=b.v[0]*dt;b.m.position.y+=b.v[1]*dt;b.m.position.z+=b.v[2]*dt;
    if(b.life<=0){scene.remove(b.m);bits.splice(i,1)}
  }
}

// ---- ドアと小物 ----
const isDoor=v=>v===DOOR+1||v===DOOR+2;
const doorBase=(x,y,z)=>isDoor(get(x,y-1,z))&&facing.has(id(x,y-1,z))&&facing.get(id(x,y-1,z))===facing.get(id(x,y,z))?y-1:y;
function setDoor(x,y,z,angle,v=DOOR+1){for(const h of [0,1]){put(x,y+h,z,v);facing.set(id(x,y+h,z),angle)}touchCell(x,z)}
function toggleDoor(x,y,z){
  const b=doorBase(x,y,z),open=get(x,b,z)===DOOR+1,angle=facing.get(id(x,b,z));
  setDoor(x,b,z,angle,open?DOOR+2:DOOR+1);
  if(!open&&(occupied(x,b,z)||occupied(x,b+1,z)))setDoor(x,b,z,angle,DOOR+2);
}
function removeDoor(x,y,z){const b=doorBase(x,y,z);for(const h of [0,1]){put(x,b+h,z,EMPTY);wake(x,b+h,z)}touchCell(x,z)}
// 支えがなくなった小物は壊れる
function checkSupport(x,y,z){
  for(const [a,b,c] of AROUND){
    const px=x+a,py=y+b,pz=z+c,v=get(px,py,pz),under=isBlock(get(px,py-1,pz));
    let keep=true;
    if(v===FLOWER+1||v===WHEAT+1)keep=under;
    if(v===TORCH+1)keep=under||DIRS.some(([i,j])=>isOpaque(get(px+i,py,pz+j)));
    if(v===LADDER+1){const f=facing.get(id(px,py,pz));keep=isBlock(get(px+Math.round(Math.sin(f)),py,pz+Math.round(Math.cos(f))))}
    if(isDoor(v)&&doorBase(px,py,pz)===py&&!under){removeDoor(px,py,pz);continue}
    if(!keep){put(px,py,pz,EMPTY);wake(px,py,pz);touchCell(px,pz)}
  }
}

// ---- 明かり(近いものから6個を光らせる) ----
const glows=Array.from({length:6},()=>{const l=new THREE.PointLight(0xffc766,0,9,1.5);scene.add(l);return l});
let glowWait=0;
function lightStep(dt){
  if((glowWait+=dt)<.3)return;glowWait=0;
  const near=[...lamps.values()].map(c=>[Math.hypot(c[0]-player.p.x,c[1]-player.p.y,c[2]-player.p.z),c]).sort((a,b)=>a[0]-b[0]);
  glows.forEach((l,i)=>{
    const c=near[i]&&near[i][1];l.intensity=c?1.1:0;
    if(c)l.position.set(c[0]+.5,c[1]+(get(...c)===LAMP+1?1.4:.8),c[2]+.5);
  });
}

// ---- ベッド(2マス) ----
const beds=new Map();let bedSpawn=null,sleeping=false;
function removeBed(x,y,z){
  const bed=beds.get(skey(x,y,z));if(!bed)return;
  scene.remove(bed.g);
  for(const [a,b,c] of bed.cells){beds.delete(skey(a,b,c));put(a,b,c,EMPTY);touchCell(a,c)}
  if(bedSpawn===bed){bedSpawn=null;note('ベッドがなくなりました')}
}
function addBed(x,y,z,dx,dz){ // (x,y,z)が足もと、(dx,dz)の先がまくら
  const cells=[[x,y,z],[x+dx,y,z+dz]];
  if(!cells.every(([a,b,c])=>inside(a,b,c)&&get(a,b,c)===EMPTY&&isBlock(get(a,b-1,c))))return false;
  const g=new THREE.Group();
  part(.96,.18,1.98,0x8a5a32,.2,g);
  for(const px of [-.4,.4])for(const pz of [-.9,.9])part(.14,.12,.14,0x6e4a2b,.06,g).position.set(px,.06,pz);
  part(.98,.2,1.4,0xd8343f,.39,g).position.set(0,.39,-.3);
  part(.94,.18,.56,0xf4f4ee,.38,g).position.set(0,.38,.7);
  part(.7,.1,.36,0xffffff,.52,g).position.set(0,.52,.74);
  g.position.set(x+.5+dx/2,y,z+.5+dz/2);g.rotation.y=Math.atan2(dx,dz);scene.add(g);
  const bed={g,cells};
  for(const [a,b,c] of cells){put(a,b,c,BED+1);beds.set(skey(a,b,c),bed);touchCell(a,c)}
  return true;
}
function useBed(x,y,z){
  const bed=beds.get(skey(x,y,z));if(!bed||sleeping)return;
  bedSpawn=bed;
  if(!isNight()){note('ここを復活地点にしました。夜になると眠れます',2200,true);return}
  sleeping=true;$('fade').style.opacity=1;
  setTimeout(()=>{clock=10;hp=10;showHp();settingsText();$('fade').style.opacity=0;sleeping=false;note('おはようございます',1800,true)},1200);
}
function respawn(){
  home();
  if(!bedSpawn)return;
  const [x,y,z]=bedSpawn.cells[0];
  for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1],[2,0],[0,2],[0,0]]){player.p.set(x+a+.5,y+.01,z+b+.5);if(!collides(player.p)){player.g.position.copy(player.p);return}}
  home();
}

// ---- トロッコ ----
const carts=[];let ride=null,noteTimer;
function note(text,ms=1800,force){if(!force)return;const n=$('note');n.textContent=text;n.hidden=false;clearTimeout(noteTimer);noteTimer=setTimeout(()=>n.hidden=true,ms)}
function addCart(x,y,z){
  const g=new THREE.Group();
  part(.9,.12,.9,0x4a525c,.18,g);
  for(const [w,d,px,pz] of [[.9,.1,0,.4],[.9,.1,0,-.4],[.1,.7,.4,0],[.1,.7,-.4,0]])part(w,.4,d,0x7d8793,.42,g).position.set(px,.42,pz);
  g.position.set(x+.5,y,z+.5);scene.add(g);
  const c={g,x,y,z,next:null,t:0,dir:[0,-1],speed:0,held:null,r:.55,h:.7};carts.push(c);return c;
}
const railFrom=(c,[dx,dz])=>{for(const dy of [0,1,-1])if(isRail(c.x+dx,c.y+dy,c.z+dz))return [c.x+dx,c.y+dy,c.z+dz];return null};
function nextCell(c){ // 直進を優先し、次に曲がる
  const [a,b]=c.dir;
  for(const d of [[a,b],[-b,a],[b,-a]]){const n=railFrom(c,d);if(n){c.dir=d;return n}}
  return null;
}
// (vx,vz)は画面基準の入力を世界の向きにしたもの。(f,s)は押しているキー
function rideStep(dt,vx,vz,f,s){
  const c=ride,pushing=Math.hypot(f,s)>.2;
  const fresh=pushing&&(!c.held||Math.hypot(f-c.held[0],s-c.held[1])>.7);
  if(!pushing)c.held=null;else if(fresh)c.held=[f,s];
  if(fresh){ // 押した瞬間に進む向きを決める
    if(c.next){
      const hx=c.next[0]-c.x,hz=c.next[2]-c.z;
      if(hx*vx+hz*vz<-.4){const from=[c.x,c.y,c.z];[c.x,c.y,c.z]=c.next;c.next=from;c.t=1-c.t;c.dir=[-hx,-hz];c.speed=0}
    }else{
      const best=DIRS.filter(d=>railFrom(c,d)).map(d=>[d[0]*vx+d[1]*vz,d]).sort((a,b)=>b[0]-a[0])[0];
      if(best&&best[0]>.2){c.dir=best[1];c.next=railFrom(c,c.dir);c.t=0;c.speed=0}
    }
  }
  c.speed=pushing?Math.min(running?10:7,c.speed+9*dt):Math.max(0,c.speed-5*dt);
  if(c.next&&!isRail(...c.next)){c.next=null;c.t=0}
  if(c.next){
    c.t+=c.speed*dt;
    if(c.t>=1){[c.x,c.y,c.z]=c.next;c.t-=1;c.next=nextCell(c);if(!c.next){c.t=0;c.speed=0}}
  }else c.speed=0;
  const n=c.next||[c.x,c.y,c.z],t=c.next?c.t:0;
  c.g.position.set(mix(c.x,n[0],t)+.5,mix(c.y,n[1],t),mix(c.z,n[2],t)+.5);
  player.p.set(c.g.position.x,c.g.position.y+.2,c.g.position.z);player.vy=0;player.g.position.copy(player.p);
  turn(player.g,c.dir[0],c.dir[1]);
}
function removeCart(c){if(ride===c)dismount();scene.remove(c.g);carts.splice(carts.indexOf(c),1)}
const nearCart=()=>carts.find(c=>Math.hypot(c.g.position.x-player.p.x,c.g.position.y-player.p.y,c.g.position.z-player.p.z)<2.2);
function dismount(){
  const c=ride;if(!c)return;
  if(c.next&&c.t>.5)[c.x,c.y,c.z]=c.next;
  c.next=null;c.t=0;c.speed=0;c.held=null;ride=null;
  const [a,b]=c.dir;
  for(const [dx,dz,dy] of [[-b,a,0],[b,-a,0],[-b,a,1],[b,-a,1],[0,0,1]]){
    player.p.set(c.x+dx+.5,c.y+dy+.01,c.z+dz+.5);if(!collides(player.p))break;
  }
  player.g.position.copy(player.p);
}
function toggleRide(){if(mount){mount=null;return}if(ride)dismount();else{const c=nearCart();if(c){ride=c;note('移動操作で走ります')}}}
$('ride').onclick=()=>{toggleRide();$('ride').blur()};
const home=()=>{if(dim)goDim(0);dismount();spawn(player,85.5,80.5);friends.forEach(f=>spawn(f,...f.home))};

// ---- 持ち物バー ----
let color=0,first=true,yaw=.6,pitch=.12,slot=0,running=false;
const hot=$('hot'),palette=$('palette');
const slots=[0,8,SWORD,PICK,BOW,FLINT,BUCKET,TNT,BED];
function isoCube(g,type){ // マイクラの持ち物のような立体ブロック
  const top=TOPS[type]||arts[type],sd=type===0?grassSide:arts[type];
  const P=(pts,col)=>{g.setTransform(1,0,0,1,0,0);g.fillStyle=col;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.fill()};
  g.imageSmoothingEnabled=false;
  g.setTransform(13/16,7/16,-13/16,7/16,16,3);g.drawImage(top,0,0);
  g.setTransform(13/16,7/16,0,12/16,3,10);g.drawImage(sd,0,0);
  g.setTransform(13/16,-7/16,0,12/16,16,17);g.drawImage(sd,0,0);
  P([[3,10],[16,17],[16,29],[3,22]],'rgba(0,0,0,.2)');P([[16,17],[29,10],[29,22],[16,29]],'rgba(0,0,0,.42)');
  g.setTransform(1,0,0,1,0,0);
}
function itemSprite(type){ // 16×16のドット絵
  if(![SWORD,PICK,BOW,FLINT,BUCKET,WATER_ITEM,LAVA_ITEM,CHEST,HOPPER,LEVER,BUTTON,DUST].includes(type))return null;
  const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d'),K='#1b1b1b';
  const P=(col,x,y,w=1,h=1)=>{g.fillStyle=col;g.fillRect(x,y,w,h)},D=(col,x,y,n,w,o=0)=>{for(let t=0;t<n;t++)P(col,x+t-o,y-t-o,w,w)};
  if(type===SWORD){
    for(let t=0;t<4;t++)P(K,2-t,11+t,3,3);for(let t=0;t<4;t++)P('#7a5230',3-t,12+t,1,1);
    D(K,6,9,8,4,1);for(let t=-3;t<=3;t++)P(K,3+t,8+t,4,4);
    D('#aab2ba',6,9,8,2);D('#e8edf0',6,9,8,1);for(let t=-3;t<=3;t++)P('#c2904f',4+t,9+t,2,2);
  }
  else if(type===PICK){
    D(K,2,13,8,3,1);D('#7a5230',2,13,8,1);
    for(let s=-5;s<=4;s++)P(K,8+s,5+s,4,4);
    for(let s=-5;s<=4;s++)P('#27a9a3',9+s,6+s,2,2);
    for(let s=-5;s<=4;s++)P('#7ff5ee',9+s,6+s,1,1);
  }
  else if(type===BOW){
    for(let y=1;y<=14;y++){const x=Math.round(12-7*Math.sin(Math.PI*(y-1)/13));P(K,x-1,y,3,1);P('#a8743f',x,y)}
    P('#e8e8e8',12,2,1,12);
  }
  else if(type===FLINT){P(K,4,5,8,8);P('#6f757c',5,6,6,6);P('#9aa0a6',5,6,3,3);g.clearRect(4,5,1,1);g.clearRect(11,12,1,1)}
  else if(type===BUCKET||type===WATER_ITEM||type===LAVA_ITEM){
    P(K,2,4,12,10);g.clearRect(2,13,1,1);g.clearRect(13,13,1,1);
    P('#c8cdd2',3,5,10,8);P('#8b9097',11,5,2,8);P('#e8edf0',3,5,2,8);
    P(type===WATER_ITEM?'#2f8fe0':type===LAVA_ITEM?'#f26a1b':'#4a525c',4,5,8,2);
    P(K,4,2,8,1);P(K,3,3,1,1);P(K,12,3,1,1);
  }
  else if(type===CHEST){P(K,1,3,14,11);P('#a8743f',2,4,12,9);P('#8a5a32',2,4,12,4);P('#c2904f',2,5,12,1);P(K,2,8,12,1);P(K,7,7,2,3);P('#ffd23f',7,8,2,1)}
  else if(type===HOPPER){P(K,1,2,14,4);P('#5a626c',2,3,12,2);P(K,2,6,12,3);P('#4a525c',3,6,10,2);P(K,4,9,8,3);P('#4a525c',5,9,6,2);P(K,6,12,4,3);P('#4a525c',7,12,2,2)}
  else if(type===LEVER){P(K,3,10,10,5);P('#8b9097',4,11,8,3);P('#7a5230',7,4,2,7);P(K,5,1,6,4);P('#e0262f',6,2,4,2)}
  else if(type===BUTTON){P(K,2,6,12,8);P('#9aa3ab',3,7,10,6);P(K,6,8,4,4);P('#e0262f',7,9,2,2)}
  else if(type===DUST){P(K,6,2,4,12);P(K,2,6,12,4);P('#e0262f',7,3,2,10);P('#e0262f',3,7,10,2);P('#ff7a70',7,7,2,2)}
  return c;
}
const icon=type=>{
  const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');g.imageSmoothingEnabled=false;
  const spr=itemSprite(type);if(spr){g.drawImage(spr,0,0,32,32);return c}
  if(type===RAIL)g.drawImage(railArt(false),0,0);
  else if(type===SIGN){g.fillStyle='#7a5230';g.fillRect(14,18,4,12);g.fillStyle='#c2904f';g.fillRect(3,5,26,15)}
  else if(type===BED){g.fillStyle='#8a5a32';g.fillRect(2,20,28,6);g.fillStyle='#d8343f';g.fillRect(2,13,19,8);g.fillStyle='#fff';g.fillRect(21,11,9,10)}
  else if(type===WHEAT){g.fillStyle='#9aa83a';for(let x=6;x<28;x+=7)g.fillRect(x,12,2,18);g.fillStyle='#e0bd3c';for(let x=5;x<28;x+=7)g.fillRect(x,4,4,10)}
  else if([DOOR,TORCH,LADDER,FENCE,FLOWER,WATER_ITEM,LAVA_ITEM,BUCKET].includes(type)){
    const R2=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
    if(type===DOOR){R2('#a8743f',8,2,16,28);R2('#bfe6f7',11,5,10,8);R2('#ffd23f',19,17,3,3)}
    if(type===TORCH){R2('#7a5230',14,12,4,18);R2('#ffcf3f',12,4,8,8)}
    if(type===LADDER){R2('#8a5a32',7,2,4,28);R2('#8a5a32',21,2,4,28);for(let y=5;y<30;y+=7)R2('#a8743f',7,y,18,3)}
    if(type===FENCE){R2('#a8743f',4,6,5,24);R2('#a8743f',23,6,5,24);R2('#c2904f',4,11,24,4);R2('#c2904f',4,20,24,4)}
    if(type===FLOWER){R2('#3d8f46',15,14,3,16);R2('#e0364a',10,5,13,10);R2('#ffd23f',14,8,5,4)}
    if(type===WATER_ITEM||type===LAVA_ITEM){R2('#aeb6bf',6,8,20,20);R2(type===WATER_ITEM?'#2f8fe0':'#f26a1b',9,8,14,9)}
    if(type===BUCKET){R2('#aeb6bf',6,8,20,20);R2('#4a525c',9,8,14,9)}
  }
  else if(type===LEVER){g.fillStyle='#8b9097';g.fillRect(8,20,16,6);g.fillStyle='#7a5230';g.fillRect(14,6,4,16);g.fillStyle='#e0262f';g.fillRect(13,4,6,4)}
  else if(type===BUTTON){g.fillStyle='#9aa3ab';g.fillRect(8,10,16,14);g.fillStyle='#e0262f';g.fillRect(12,14,8,6)}
  else if(type===DUST){g.fillStyle='#e0262f';g.fillRect(14,5,4,22);g.fillRect(5,14,22,4)}
  else if(type===CHEST){g.fillStyle='#a8743f';g.fillRect(3,9,26,18);g.fillStyle='#7a5230';g.fillRect(3,9,26,6);g.fillStyle='#ffd23f';g.fillRect(14,14,4,6)}
  else if(type===HOPPER){g.fillStyle='#4a525c';g.fillRect(4,6,24,6);g.fillRect(8,12,16,8);g.fillRect(13,20,6,8)}
  else if(type===FLINT){g.fillStyle='#555a60';g.fillRect(8,10,16,14);g.fillStyle='#8b9097';g.fillRect(10,12,6,5)}
  else if(type===SWORD){g.fillStyle='#d5d9de';g.fillRect(14,2,4,18);g.fillStyle='#7a5230';g.fillRect(8,20,16,3);g.fillRect(14,23,4,7)}
  else if(type===PICK){g.fillStyle='#7a5230';g.fillRect(14,8,4,22);g.fillStyle='#4fd8d0';g.fillRect(4,4,24,5)}
  else if(type===BOW){g.strokeStyle='#a8743f';g.lineWidth=4;g.beginPath();g.arc(8,16,13,-1.3,1.3);g.stroke();g.fillStyle='#fff';g.fillRect(8,3,1,26)}
  else if(type===CART){g.fillStyle='#7d8793';g.fillRect(3,8,26,16);g.fillStyle='#262b33';g.fillRect(6,24,6,6);g.fillRect(20,24,6,6)}
  else isoCube(g,type);
  return c;
};
const ITEMS=[...TYPES.map((t,i)=>[i,t[0]]),[RAIL,'レール'],[CART,'トロッコ'],[SIGN,'看板'],[BED,'ベッド'],[DOOR,'ドア'],[TORCH,'たいまつ'],[LADDER,'はしご'],[FENCE,'柵'],[FLOWER,'花'],[WHEAT,'小麦'],[WATER_ITEM,'水入りバケツ'],[LAVA_ITEM,'マグマ入りバケツ'],[BUCKET,'空のバケツ'],[FLINT,'火打ち石'],[SWORD,'剣'],[PICK,'ツルハシ'],[BOW,'弓'],[CHEST,'チェスト'],[HOPPER,'ホッパー'],[LEVER,'レバー'],[BUTTON,'ボタン'],[DUST,'レッドストーン線']];
function button(label,text,on,parent){const b=document.createElement('button');b.textContent=text;b.setAttribute('aria-label',label);b.onclick=()=>{on();b.blur()};parent.append(b);return b}
const slotButtons=slots.map((v,i)=>button('持ち物'+(i+1),'',()=>select(i),hot));
button('持ち物一覧','…',()=>showPalette(palette.hidden),hot);
const hand=new THREE.Group();
function select(i){
  slot=(i+9)%9;color=slots[slot];
  slotButtons.forEach((b,j)=>{b.replaceChildren(icon(slots[j]));b.title=ITEMS.find(x=>x[0]===slots[j])[1];b.setAttribute('aria-pressed',j===slot)});
  held.material=color<TYPES.length?mats[color]:color===WATER_ITEM?waterMat:color===LAVA_ITEM?lavaMat:color===BUCKET?partMat('#aeb6bf'):skin;
  const flatI=color>=TYPES.length;held.visible=!flatI;heldFlat.visible=flatI;
  if(flatI){let t=heldTex.get(color);if(!t){t=texture(icon(color));heldTex.set(color,t)}heldFlat.material.map=t;heldFlat.material.needsUpdate=true}
}
function showPalette(open){
  palette.hidden=!open;
  if(open){$('settings').hidden=true;$('chestUI').hidden=true;if(document.pointerLockElement)document.exitPointerLock()}
}
const invMain=document.createElement('div'),invGrid=document.createElement('div'),invTabs=document.createElement('div');
invMain.id='invMain';invGrid.id='invGrid';invTabs.id='invTabs';palette.append(invMain,invTabs);
const title=document.createElement('div');title.id='invTitle';title.textContent='持ち物(選ぶと下の枠に入る)';invMain.append(title,invGrid);
button('持ち物をとじる','とじる',()=>showPalette(false),title);
const CATS=[['all','すべて'],['build','建築'],['nature','自然'],['ore','鉱石'],['color','色'],['tool','道具'],['gear','しかけ']];
const BUILD=['板','ガラス','レンガ','石レンガ','砂岩','丸石','苔石','黒曜石','本棚','タイル','黒タイル','濃い板','明るい板','金','宝石','鉄','あかり','グロウストーン'],COLORN=['赤','青','黄','緑','紫','白','黒','ピンク','オレンジ','水色','黄緑','茶色','灰色'];
const catOf=(i,n)=>[SWORD,PICK,BOW,FLINT,BUCKET,WATER_ITEM,LAVA_ITEM].includes(i)?'tool':[DOOR,BED,RAIL,CART,SIGN,TORCH,LADDER,FENCE,CHEST,HOPPER,TNT,PISTON,RLAMP,LEVER,BUTTON,DUST].includes(i)?'gear':n.endsWith('鉱石')?'ore':COLORN.includes(n)?'color':BUILD.includes(n)?'build':'nature';
const itemBtns=ITEMS.filter(([i])=>i!==RLON&&i!==PON).map(([i,name])=>{const b=button(name,name,()=>{slots[slot]=i;select(slot);showPalette(false)},invGrid);b.prepend(icon(i));b.dataset.cat=catOf(i,name);return b});
function setTab(k){itemBtns.forEach(b=>b.hidden=k!=='all'&&b.dataset.cat!==k);invTabs.querySelectorAll('button').forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.t===k)))}
CATS.forEach(([k,label])=>{button(label,label,()=>setTab(k),invTabs).dataset.t=k});
setTab('all');

// 一人称で見える手
const skin=new THREE.MeshLambertMaterial({color:0xffd2a6});
const arm=new THREE.Mesh(new THREE.BoxGeometry(.13,.13,.45),skin);arm.position.set(.36,-.32,-.55);arm.rotation.set(.35,.25,0);
const held=new THREE.Mesh(new THREE.BoxGeometry(.16,.16,.16),skin);held.position.set(.3,-.22,-.72);held.rotation.set(.2,.6,0);
hand.add(arm);hand.add(held);camera.add(hand);scene.add(camera);
const heldFlat=new THREE.Mesh(new THREE.PlaneGeometry(.5,.5),new THREE.MeshBasicMaterial({transparent:true,alphaTest:.3,side:THREE.DoubleSide})),heldTex=new Map();
heldFlat.position.set(.34,-.2,-.72);heldFlat.rotation.set(.1,-.4,-.15);hand.add(heldFlat);
held.geometry=new THREE.BoxGeometry(.22,.22,.22);
select(0);

// ---- 設定 ----
let foesOn=true,lockOn=false,soundOn=true,clock=20; // clockは秒。1日=240秒
function settingsText(){
  $('setControlMode').textContent='操作方法: '+(touch?'タッチ操作':'PC操作')+' (切替)';
  $('setView').textContent='視点: '+(first?'一人称':'うしろから');
  $('setTime').textContent=isNight()?'朝にする':'夜にする';
  $('setFoe').textContent='夜の敵: '+(foesOn?'出る':'出ない');
  $('setLock').textContent='マウス視点の固定: '+(lockOn?'オン':'オフ');$('setLock').hidden=touch;
  $('setSound').textContent='効果音: '+(soundOn?'オン':'オフ');
  $('setMusic').textContent='BGM: '+(musicOn?'オン':'オフ');$('setWeather').textContent='天気: '+WM.find(a=>a[0]===wMode)[1];
}
function setView(v){first=v;player.g.visible=!v;hand.visible=v;pitch=v?.12:.65;if(!v&&document.pointerLockElement)document.exitPointerLock();settingsText()}
$('openSettings').onclick=()=>{if(document.pointerLockElement)document.exitPointerLock();$('settings').hidden=!$('settings').hidden;palette.hidden=true;settingsText();$('openSettings').blur()};
$('closeSettings').onclick=()=>$('settings').hidden=true;
$('setControlMode').onclick=()=>{touch=!touch;root.classList.toggle('touch',touch);try{localStorage.setItem('kuroWorldControlMode',touch?'touch':'pc')}catch(_){}sx=0;sy=0;jumpHeld=false;jumpQueued=false;if(knob)knob.style.transform='';if(!touch&&document.pointerLockElement)document.exitPointerLock();settingsText()};
$('setView').onclick=()=>setView(!first);
$('setTime').onclick=()=>{clock=isNight()?10:135;settingsText();$('settings').hidden=true};
$('setFoe').onclick=()=>{foesOn=!foesOn;settingsText()};
$('setLock').onclick=()=>{lockOn=!lockOn;if(!lockOn&&document.pointerLockElement)document.exitPointerLock();settingsText()};
$('setSound').onclick=()=>{soundOn=!soundOn;settingsText()};
$('goHome').onclick=()=>{home();$('goHome').blur()};

// ---- 入力 ----
const keys={};let jumpHeld=false,doubleJumpReady=true,jumpQueued=false,flying=false,flightDownHeld=false;
const flightToggle=$('flightToggle'),flightDown=$('flightDown');
function syncFlightControls(){
  if(flightToggle){flightToggle.textContent=flying?'✈ 飛行中 (G)':'✈ 飛行 (G)';flightToggle.setAttribute('aria-pressed',flying?'true':'false');}
  if(flightDown)flightDown.hidden=!flying;
  if(jb)jb.textContent=flying?'▲ 上昇':'ジャンプ';
}
function setFlying(on){
  const next=!!on;if(next===flying)return;
  if(next){
    if(ride)dismount();
    mount=null;player.vy=0;
    player.p.y=Math.min(TOP-H-.02,player.p.y+.45);
    player.g.position.copy(player.p);player.ground=false;jumpQueued=false;
  }else{player.vy=0;flightDownHeld=false;}
  flying=next;syncFlightControls();
  note(flying?'飛行開始: Space / ▲で上昇、Shift / ▼で下降、Gで切替':'飛行を終了しました',2200,true);
}
addEventListener('keydown',e=>{if(titleOpen)return;if(chatting){if(e.code==='Escape')closeChat();return}if(editing){if(e.code==='Escape')closeEditor();return}keys[e.code]=true;if(!e.repeat){
  if(e.code==='KeyV')setView(!first);
  if(e.code==='KeyG'){e.preventDefault();setFlying(!flying);}
  if(e.code==='F3'){e.preventDefault();toggleDbg();return}
  if(e.code==='KeyT'||e.code==='Enter'){e.preventDefault();openChat()}
  if(e.code==='KeyE')showPalette(palette.hidden);
  if(e.code==='Escape'){showPalette(false);$('settings').hidden=true;closeChest()}
  if(e.code==='KeyQ')toggleRide();
  if((e.code==='ShiftLeft'||e.code==='ShiftRight')&&ride)dismount();
  if(e.code==='KeyF')startMine();
  if(e.code==='KeyW'){if(performance.now()-lastW<300)running=true;lastW=performance.now()}
}if(e.code==='Space'&&!e.repeat){if(flying){jumpQueued=false}else if(!player.ground&&doubleJumpReady){player.vy=8;doubleJumpReady=false}else if(player.ground)jumpQueued=true}if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();const n=+e.key;if(n>=1&&n<=9)select(n-1);});
addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='KeyW')running=false;if(e.code==='KeyF')stopMine()});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;jumpHeld=false;jumpQueued=false;running=false;drag=null;stopMine()});
const jb=$('jump');
jb.onpointerdown=e=>{e.preventDefault();if(!jumpHeld){if(flying){jumpQueued=false}else if(!player.ground&&doubleJumpReady){player.vy=8;doubleJumpReady=false}else if(player.ground)jumpQueued=true}jumpHeld=true;jb.setPointerCapture(e.pointerId)};
jb.onpointerup=jb.onpointercancel=()=>jumpHeld=false;
if(flightToggle)flightToggle.addEventListener('click',e=>{e.preventDefault();setFlying(!flying);flightToggle.blur()});
if(flightDown){
  flightDown.onpointerdown=e=>{e.preventDefault();flightDownHeld=true;flightDown.setPointerCapture(e.pointerId)};
  flightDown.onpointerup=flightDown.onpointercancel=flightDown.onlostpointercapture=()=>{flightDownHeld=false};
}
syncFlightControls();
const stick=$('stick'),knob=$('knob');let sx=0,sy=0,sid=null;
function stickMove(e){const r=stick.getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/45,y=(e.clientY-r.top-r.height/2)/45;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}sx=x;sy=y;knob.style.transform='translate('+x*34+'px,'+y*34+'px)'}
stick.onpointerdown=e=>{sid=e.pointerId;stick.setPointerCapture(sid);stickMove(e)};
stick.onpointermove=e=>{if(e.pointerId===sid)stickMove(e)};
stick.onpointerup=stick.onpointercancel=()=>{sid=null;sx=sy=0;knob.style.transform=''};

let dist=7,drag=null,lastW=0,mining=false,progress=0,mouse=null;
const cv=renderer.domElement,ray=new THREE.Raycaster();
const locked=()=>document.pointerLockElement===cv;
const startMine=()=>{if(!mining){mining=true;progress=0}};
const stopMine=()=>{mining=false;progress=0};
const look=(dx,dy)=>{yaw-=dx*.005;pitch=Math.min(1.35,Math.max(first?-1.35:.12,pitch+dy*.004))};
// 狙っている画面上の点: マウス視点中は中央、それ以外は指やカーソルの位置
function aim(){
  const p=locked()?null:drag||mouse;
  if(!p)return {x:0,y:0};
  const r=cv.getBoundingClientRect();
  return {x:(p.x-r.left)/r.width*2-1,y:-(p.y-r.top)/r.height*2+1};
}
cv.oncontextmenu=e=>e.preventDefault();
cv.onpointerdown=e=>{
  if(drag||editing)return;
  palette.hidden=true;$('settings').hidden=true;$('chestUI').hidden=true;curChest=null;
  if(e.button===2){act('place');return}
  const d=drag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:0,mouse:e.pointerType==='mouse'};
  try{cv.setPointerCapture(e.pointerId)}catch(_){}
  d.timer=setTimeout(()=>{if(drag===d&&(d.moved<=14||locked())){d.long=true;startMine()}},250);
};
cv.onpointermove=e=>{
  if(e.pointerType==='mouse')mouse={x:e.clientX,y:e.clientY};
  if(locked()){look(e.movementX,e.movementY);return}
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
  drag.moved=Math.max(drag.moved,Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy));
  if(drag.moved>14)look(dx*1.4,dy*1.25);
};
function release(e,cancel){
  if(!drag||e.pointerId!==drag.id)return;
  const d=drag;clearTimeout(d.timer);
  if(!cancel&&!d.long&&(d.moved<=14||locked())){
    if(!d.mouse)act('place');
    else{
      act('attack');
      if(lockOn&&first&&!locked()&&palette.hidden&&cv.requestPointerLock)try{const q=cv.requestPointerLock();if(q&&q.catch)q.catch(()=>{})}catch(_){}
    }
  }
  drag=null;stopMine();
}
cv.onpointerup=e=>release(e,false);
cv.onpointercancel=e=>release(e,true);
cv.addEventListener('wheel',e=>{e.preventDefault();select(slot+Math.sign(e.deltaY))},{passive:false});

// 視線に沿ってマスを調べ、最初に当たるブロックかレールを返す
function pick(o,d){
  let prev=null;
  for(let t=0;t<60;t+=.02){
    const x=Math.floor(o.x+d.x*t),y=Math.floor(o.y+d.y*t),z=Math.floor(o.z+d.z*t),v=get(x,y,z);
    if(v!==EMPTY&&(!isFluid(v)||levels.get(id(x,y,z))===0)&&(v!==RAIL+1||o.y+d.y*t-y<.25)&&(v!==BED+1||o.y+d.y*t-y<.6))return {x,y,z,v,prev,t};
    if(!prev||prev[0]!==x||prev[1]!==y||prev[2]!==z)prev=[x,y,z];
  }
  return null;
}
// 視線と、足元中心の箱(幅r*2・高さh)がぶつかる距離
function rayBox(o,d,p,r,h){
  let a=0,b=60;
  for(const [k,lo,hi] of [['x',p.x-r,p.x+r],['y',p.y,p.y+h],['z',p.z-r,p.z+r]]){
    const inv=1/(d[k]||1e-9);let t0=(lo-o[k])*inv,t1=(hi-o[k])*inv;if(t0>t1)[t0,t1]=[t1,t0];
    a=Math.max(a,t0);b=Math.min(b,t1);if(a>b)return null;
  }
  return a;
}
function pickEntity(o,d){
  let best=null;
  for(const e of [...mobs.filter(m=>!m.dead),...carts]){
    const t=rayBox(o,d,e.p||e.g.position,e.r,e.h);
    if(t!==null&&(!best||t<best.t))best={e,t};
  }
  return best;
}
// バケツですくえる水・マグマ(流れの途中はすくえない)
function pickSource(o,d){
  for(let t=0;t<30;t+=.02){
    const x=Math.floor(o.x+d.x*t),y=Math.floor(o.y+d.y*t),z=Math.floor(o.z+d.z*t),v=get(x,y,z);
    if(isFluid(v)){if(!levels.get(id(x,y,z)))return {x,y,z,v}}
    else if(v!==EMPTY)return null;
  }
  return null;
}
function interact(o,d,what){
  if(what==='place'&&color===BOW){shoot(o,d);return}
  const hit=pick(o,d),ent=pickEntity(o,d);
  const far=p=>Math.hypot(p.x-player.p.x,p.y-player.p.y-1,p.z-player.p.z)>10;
  if(ent&&(!hit||ent.t<hit.t)){
    const m=ent.e,isCart=!m.p;
    if(far(isCart?m.g.position:m.p)){note('遠すぎます。近づいてね');return}
    if(!isCart){
      // タップ・右クリックは話す。左クリックと長押しは攻撃
      if(what==='place'&&m.villager){talk(m);return}
      if(what==='place'&&!m.person&&!m.foe&&!m.tame){m.tame=true;m.name='なかまの'+m.name;hearts(m);return}
      if(what==='place'&&m.kind==='horse'){mount=m;note('うまに乗った! Qかボタンでおりる');return}
      if(what==='place'&&!m.foe){note(m.name+'がこっちを見ている');return}
      swing=.25;damageMob(m,color===SWORD?5:color===PICK?3:2,player.p);return;
    }
    if(what==='attack')return;
    if(what==='break'){swing=.25;removeCart(m);note('トロッコを壊した')}else if(!ride){ride=m;note('移動操作で走ります')}
    return;
  }
  if(what==='place'&&color===BUCKET){
    const f=pickSource(o,d);
    if(!f||far({x:f.x+.5,y:f.y+.5,z:f.z+.5})){note('近くの水かマグマをねらってね');return}
    put(f.x,f.y,f.z,EMPTY);wake(f.x,f.y,f.z);touchCell(f.x,f.z);swing=.25;
    slots[slot]=f.v===LAVA?LAVA_ITEM:WATER_ITEM;select(slot);return;
  }
  if(!hit)return;
  const {x,y,z,v,prev}=hit;
  if(what==='attack')return;
  if(far({x:x+.5,y:y+.5,z:z+.5})){note('遠すぎます。近づいてね');return}
  if(what==='break'){
    swing=.25;burst(x,y,z,v);
    if(v===CHEST+1)chests.delete(skey(x,y,z));
    if(v===PISTON+1||v===PON+1){const k=rk(x,y,z),[hx,hz]=pdir.get(k)||[0,1];if(get(x+hx,y,z+hz)===PHEAD+1){put(x+hx,y,z+hz,EMPTY);touchCell(x+hx,z+hz)}heads.delete(rk(x+hx,y,z+hz));pushed.delete(k);pdir.delete(k)}
    if(v===PHEAD+1){const [hx,hz]=heads.get(rk(x,y,z))||[0,1];if(get(x-hx,y,z-hz)===PON+1)put(x-hx,y,z-hz,PISTON+1);pushed.delete(rk(x-hx,y,z-hz));heads.delete(rk(x,y,z))}
    if(v>=29&&v<=33)spawnOrbs(x+.5,y+.5,z+.5,4);else if(Math.random()<.12)spawnOrbs(x+.5,y+.5,z+.5,1);
    if(v===SIGN+1){removeSign(x,y,z);return}
    if(v===BED+1){removeBed(x,y,z);checkSupport(x,y,z);return}
    if(isDoor(v)){removeDoor(x,y,z);return}
    put(x,y,z,EMPTY);wake(x,y,z);
    if(v!==RAIL+1){ // 上に乗っていた物も壊れる
      if(isRail(x,y+1,z))put(x,y+1,z,EMPTY);
      removeSign(x,y+1,z);removeBed(x,y+1,z);
    }
    carts.filter(c=>c.x===x&&c.z===z&&(c.y===y||c.y===y+1)&&!isRail(c.x,c.y,c.z)).forEach(removeCart);
    touchCell(x,z);checkSupport(x,y,z);return;
  }
  if(v===LEVER+1){const k=rk(x,y,z);srcOn.has(k)?srcOn.delete(k):srcOn.add(k);touchCell(x,z);sound(600,.05);recalc();return}
  if(v===BUTTON+1){const k=rk(x,y,z);srcOn.add(k);touchCell(x,z);sound(700,.05);recalc();setTimeout(()=>{srcOn.delete(k);touchCell(x,z)},1500);return}
  if(v===CHEST+1){openChest(x,y,z);return}
  if(color===FLINT){if(v===28)lightPortal(x,y,z);else note('黒曜石に火打ち石を使ってね');return}
  if(v===TNT+1){fuse(x,y,z);return}
  if(isDoor(v)){toggleDoor(x,y,z);return}
  if(v===SIGN+1){openEditor(x,y,z);return}
  if(v===BED+1){useBed(x,y,z);return}
  if(color===CART){
    const spot=v===RAIL+1?[x,y,z]:isRail(x,y+1,z)?[x,y+1,z]:null;
    if(spot)addCart(...spot);else note('トロッコはレールの上に置いてね');
    return;
  }
  if(!prev)return;
  const [a,b,c]=prev,before=get(a,b,c);
  if(!inside(a,b,c)||(before!==EMPTY&&!isFluid(before)))return;
  const floor=isBlock(get(a,b-1,c));
  if(color===WATER_ITEM||color===LAVA_ITEM){setFluid(a,b,c,color===LAVA_ITEM?LAVA:WATER,0);swing=.25;slots[slot]=BUCKET;select(slot);return}
  if([SWORD,PICK,FLINT,BOW,BUCKET].includes(color)){note('これはブロックじゃないから置けないよ');return}
  const turned=Math.round(yaw/(Math.PI/2))*Math.PI/2;
  if(color===DOOR){
    if(!floor||get(a,b+1,c)!==EMPTY){note('ドアは床の上の、高さ2マスの場所に置いてね');return}
    setDoor(a,b,c,turned);
    if(occupied(a,b,c)||occupied(a,b+1,c))removeDoor(a,b,c);
    return;
  }
  if(color===TORCH||color===FLOWER||color===WHEAT||color===LEVER||color===BUTTON||color===DUST){
    if(!floor&&!(color===TORCH&&DIRS.some(([i,j])=>isOpaque(get(a+i,b,c+j))))){note('ブロックの上に置いてね');return}
    put(a,b,c,color+1);touchCell(a,c);swing=.25;return;
  }
  if(color===LADDER){
    const wall=DIRS.map(([i,j])=>[i,j]).sort(([i,j])=>(a+i===x&&c+j===z)?-1:1).find(([i,j])=>isBlock(get(a+i,b,c+j)));
    if(!wall){note('はしごは壁につけて置いてね');return}
    facing.set(id(a,b,c),Math.atan2(wall[0],wall[1]));put(a,b,c,LADDER+1);touchCell(a,c);swing=.25;return;
  }
  if(color===BED){
    const ax=-Math.sin(yaw),az=-Math.cos(yaw),dx=Math.abs(ax)>Math.abs(az)?Math.sign(ax):0,dz=dx?0:Math.sign(az);
    if(addBed(a,b,c,dx,dz))swing=.25;else note('ベッドは平らな床の2マスに置いてね');
    return;
  }
  if(color===SIGN){
    if(!isBlock(get(a,b-1,c))){note('看板はブロックの上に置いてね');return}
    openEditor(a,b,c);return;
  }
  if(color===RAIL){
    // 通常は足元のブロック上へ。坂では隣の高いブロックの側面から1段上に敷ける。
    let railY=b;
    if(!isBlock(get(a,railY-1,c))){
      const sideSupport=Math.abs(a-x)+Math.abs(c-z)===1&&b===y&&isBlock(get(x,y,z));
      if(sideSupport)railY=b+1;
      else{note('レールはブロックの上、または坂の側面から置いてね');return}
    }
    if(!inside(a,railY,c)||get(a,railY,c)!==EMPTY){note('そこにはレールを置けないよ');return}
    put(a,railY,c,RAIL+1);
  }else{
    block(a,b,c,color===FENCE?FENCE:color);
    if(color===PISTON){const ax=-Math.sin(yaw),az=-Math.cos(yaw);pdir.set(rk(a,b,c),Math.abs(ax)>Math.abs(az)?[Math.sign(ax),0]:[0,Math.sign(az)])}
    if(occupied(a,b,c)){put(a,b,c,before);return}
    wake(a,b,c);
  }
  swing=.25;touchCell(a,c);sound(500,.1);
}
function aimRay(){ray.setFromCamera(aim(),camera);return ray.ray}
function act(what){
  if(editing)return;
  const r=aimRay();interact(r.origin,r.direction,what);
}
// 狙いの枠と、壊している途中のひび
const edges=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01,1.01,1.01)),new THREE.LineBasicMaterial({color:0x111111}));
const crackCv=document.createElement('canvas');crackCv.width=crackCv.height=16;
const crackTex=new THREE.CanvasTexture(crackCv);crackTex.magFilter=THREE.NearestFilter;
const crack=new THREE.Mesh(new THREE.BoxGeometry(1.02,1.02,1.02),new THREE.MeshBasicMaterial({map:crackTex,transparent:true,depthWrite:false}));
scene.add(edges);scene.add(crack);
let target0='',stage=-1;
function drawCrack(n){
  if(n===stage)return;stage=n;
  const g=crackCv.getContext('2d');g.clearRect(0,0,16,16);g.fillStyle='#111';
  for(let i=0;i<n*14;i++){const a=i%7,r=Math.floor(i/7)+1;g.fillRect((8+Math.round(Math.cos(a*.9)*r*.8)+(i%3)-1)&15,(8+Math.round(Math.sin(a*.9)*r*.8))&15,1,1)}
  crackTex.needsUpdate=true;
}
function mineStep(dt){
  const r=aimRay(),hit=pick(r.origin,r.direction),ent=pickEntity(r.origin,r.direction);
  const onEntity=ent&&(!hit||ent.t<hit.t);
  const near=hit&&!onEntity&&Math.hypot(hit.x+.5-player.p.x,hit.y-.5-player.p.y,hit.z+.5-player.p.z)<=10;
  edges.visible=!!near;
  if(near){edges.position.set(hit.x+.5,hit.y+.5,hit.z+.5);crack.position.copy(edges.position)}
  const k=near?hit.x+','+hit.y+','+hit.z:onEntity?ent.e:'';
  if(k!==target0){target0=k;progress=0}
  if(mining&&k){
    swing=swing>0?swing:.25;progress+=dt;
    if(progress>=(onEntity?.25:color===PICK?.2:.5)){progress=0;interact(r.origin,r.direction,'break');if(onEntity)mining=false}
  }
  crack.visible=!!(mining&&near&&progress>0);
  if(crack.visible)drawCrack(1+Math.floor(progress*8));
}

// ---- 昼と夜(1日4分) ----
const DAYLEN=240,DAY=new THREE.Color(0x8fd0f5),NIGHT=new THREE.Color(0x070c22),DUSK=new THREE.Color(0xf2915a);
const isNight=()=>Math.sin(clock/DAYLEN*Math.PI*2)<-.1;
const sky=new THREE.Group();scene.add(sky);
const square=(size,color)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshBasicMaterial({color,fog:false,side:THREE.DoubleSide}));sky.add(m);return m};
const sunDisc=square(12,0xfff2a0),moonDisc=square(9,0xe6ecff),stars=[];
for(let i=0;i<90;i++){const a=rand(i,1)*6.283,h=.15+rand(i,2)*1.3,m=square(.5,0xffffff);m.position.set(Math.cos(a)*Math.cos(h)*130,Math.sin(h)*130,Math.sin(a)*Math.cos(h)*130);m.lookAt(0,0,0);stars.push(m)}
const clouds=Array.from({length:14},(_,i)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(10+rand(i,3)*14,1.5,6+rand(i,4)*10),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.7}));m.position.set(rand(i,5)*N,38,rand(i,6)*N);scene.add(m);return m});
function daylight(dt){
  clock=(clock+dt)%DAYLEN;
  const a=clock/DAYLEN*Math.PI*2,h=Math.sin(a),k=smooth((h+.25)/.5);
  scene.background.copy(NIGHT).lerp(DAY,k).lerp(DUSK,Math.max(0,1-Math.abs(h)/.35)*.6);
  scene.fog.color.copy(scene.background);
  hemi.intensity=.22+.58*k;sun.intensity=.05+.5*k;
  waterMat.color.setHex(0x2f8fe0).multiplyScalar(.35+.65*k);
  sky.position.copy(camera.position);
  sunDisc.position.set(Math.cos(a)*120,h*120,20);moonDisc.position.set(-Math.cos(a)*120,-h*120,-20);
  sunDisc.lookAt(camera.position);moonDisc.lookAt(camera.position);
  stars.forEach(m=>m.visible=k<.35);
  clouds.forEach(m=>{m.position.x=(m.position.x+dt*1.2)%N;m.material.color.setHex(0xffffff).multiplyScalar(.25+.75*k)});
  const label=isNight()?'☾ 夜':h<.35?(Math.cos(a)>0?'朝':'夕方'):'☀ 昼';
  if($('clock').textContent!==label){$('clock').textContent=label;settingsText()}
}
// 夜だけ現れる敵。朝になると消える
let foeWait=3,burnWait=0,stepWait=0;
function foeStep(dt){
  const foes=mobs.filter(m=>m.foe);
  foes.forEach(m=>{
    if(m.dead||!isNight()||!foesOn){scene.remove(m.g);mobs.splice(mobs.indexOf(m),1)}else m.angry=1;
  });
  foeWait-=dt;
  if(foeWait>0||!isNight()||!foesOn||foes.length>=3)return;
  foeWait=8;
  const a=Math.random()*6.283,r=11+Math.random()*3,x=player.p.x+Math.cos(a)*r,z=player.p.z+Math.sin(a)*r;
  if(x<2||z<2||x>N-2||z>N-2)return;
  const cr=Math.random()<.5,m=Object.assign(makeBody(cr?creeperBody():avatar(0x4b3b66,0x241b33)),{name:cr?'クリーパー':'夜のおばけ',creeper:cr,fuse:0,person:true,foe:true,max:6,hp:6,r:.35,h:1.6,dir:0,wait:0,dead:0,angry:1,cool:1,hurt:0,push:[0,0]});
  spawn(m,x,z);
  if(wet(m.p)){scene.remove(m.g);return}
  mobs.push(m);
}

// ---- ループ ----
let last=performance.now();const born=last;
function frame(now){
  const dt=Math.min(.033,(now-last)/1000),t=(now-born)/1000;last=now;
  updateChunks();
  if(titleOpen){ // スタート画面の間は村をぐるっとまわる
    hand.visible=false;const a=now/7000;
    camera.position.set(player.p.x+Math.cos(a)*18,player.p.y+9,player.p.z+Math.sin(a)*18);camera.lookAt(player.p.x,player.p.y+2,player.p.z);
    renderer.render(scene,camera);requestAnimationFrame(frame);return;
  }
  let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-sy;
  let s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+sx;
  const l=Math.hypot(f,s);if(l>1){f/=l;s/=l}
  const vx=-Math.sin(yaw)*f+Math.cos(yaw)*s,vz=-Math.cos(yaw)*f-Math.sin(yaw)*s;
  if(player.ground)doubleJumpReady=true;
  const jumpPressed=keys.Space||jumpHeld;
  const jumping=flying?jumpPressed:(jumpPressed||jumpQueued);
  const dash=flying?(running||Math.hypot(sx,sy)>.97):(running||keys.ShiftLeft||keys.ShiftRight||Math.hypot(sx,sy)>.97);
  if(ride)rideStep(dt,vx,vz,f,s);
  else if(flying){
    const vertical=(jumpPressed?1:0)-((keys.ShiftLeft||keys.ShiftRight||flightDownHeld)?1:0);
    const speed=dash?9:6.5;
    player.climbing=false;
    move(player,vx*speed*dt,vz*speed*dt,dt,vertical);
    jumpQueued=false;
  }else{
    if(jumping&&player.ground){player.vy=mount?10:8;jumpQueued=false}
    else if(jumping&&(wet(player.p)||inLava(player.p)))player.vy=4;
    player.climbing=jumping||f>.2;
    const speed=mount?(dash?14:10):dash?9:5.5;
    move(player,vx*speed*dt,vz*speed*dt,dt);
    if(mount){mount.p.copy(player.p);mount.g.position.copy(player.p);mount.g.rotation.y=player.g.rotation.y;mount.vy=0;player.g.position.y+=.55}
    if(onLadder(player.p))player.impact=0;
    if(player.impact>12)damagePlayer(Math.floor((player.impact-12)/2)+1);
  }
  carts.forEach(c=>{if(c===ride)return;c.g.position.set(c.x+.5,c.y,c.z+.5)});
  const nc=nearCart();$('ride').hidden=!ride&&!nc&&!mount;$('ride').textContent=ride||mount?'降りる':'トロッコに乗る';
  const moving=!ride&&l>.1;if(moving)turn(player.g,vx,vz);animate(player.g,moving,dash?t*1.5:t);
  if(swing>0){swing-=dt;player.g.userData.limbs[3].rotation.x=-2*Math.sin(Math.max(0,swing)/.25*Math.PI)}
  fluids(dt);lightStep(dt);bitStep(dt);sandStep(dt);ambStep(dt);portalStep(dt);hopperStep(dt);redstoneStep(dt);orbStep(dt);dbgStep(dt);
  if(moving&&player.ground&&(stepWait-=dt)<=0){stepWait=dash?.27:.4;sound(320,.07)}
  if((burnWait-=dt)<=0){
    burnWait=.6;
    if(!ride&&inLava(player.p))damagePlayer(2);
    mobs.filter(m=>!m.dead&&inLava(m.p)).forEach(m=>damageMob(m,2));
  }
  sinceHit+=dt;if(hp<10&&sinceHit>5&&(regen+=dt)>2){regen=0;hp++;showHp()}
  daylight(dt);weatherStep(dt);foeStep(dt);
  mobs.slice().forEach(m=>mobStep(m,dt,t));
  const target=new THREE.Vector3(player.p.x,player.p.y+1.2,player.p.z);
  const ox=Math.sin(yaw)*Math.cos(pitch),oy=Math.sin(pitch),oz=Math.cos(yaw)*Math.cos(pitch);
  let far=1.5;while(far<dist&&!isOpaque(get(Math.floor(target.x+ox*(far+.3)),Math.floor(target.y+oy*(far+.3)),Math.floor(target.z+oz*(far+.3)))))far+=.2;
  far=Math.min(far,dist);
  camera.position.set(target.x+ox*far,target.y+oy*far,target.z+oz*far);
  camera.lookAt(target);
  if(first){camera.position.set(player.p.x,player.p.y+1.4,player.p.z);camera.lookAt(player.p.x-ox,player.p.y+1.4-oy,player.p.z-oz)}
  $('cross').hidden=!(first&&locked());
  camera.updateMatrixWorld();mineStep(dt);bubbleStep(dt);
  if(first){hand.rotation.x=swing>0?-.6*Math.sin(Math.max(0,swing)/.25*Math.PI):0}
  renderer.render(scene,camera);
  drawMap();
  requestAnimationFrame(frame);
}
// ---- 経験値オーブ・レベル・F3画面 ----
let xp=0,lvl=0,dbgOn=false,dbgT=0,fps=60;
const orbs=[],orbGeo=new THREE.BoxGeometry(.18,.18,.18),orbMat=new THREE.MeshBasicMaterial({color:0x9bff3a});
function xpShow(){$('xpFill').style.width=Math.floor(xp/(5+lvl*3)*100)+'%';$('xpLv').textContent=lvl||''}
function addXp(n){
  xp+=n;let up=false;while(xp>=5+lvl*3){xp-=5+lvl*3;lvl++;up=true}
  if(up){tone(660,990,.5,'triangle',.08);tone(990,1320,.5,'triangle',.06,.12);note('レベルアップ! Lv '+lvl,1200)}
  xpShow();
}
function spawnOrbs(x,y,z,n){
  for(let i=0;i<n;i++){const m=new THREE.Mesh(orbGeo,orbMat);m.position.set(x+(Math.random()-.5)*.5,y,z+(Math.random()-.5)*.5);scene.add(m);orbs.push({m,v:[(Math.random()-.5)*3,3+Math.random()*2,(Math.random()-.5)*3],t:0})}
}
function orbStep(dt){
  for(let i=orbs.length-1;i>=0;i--){
    const o=orbs[i],p=o.m.position,dx=player.p.x-p.x,dy=player.p.y+.9-p.y,dz=player.p.z-p.z,d=Math.hypot(dx,dy,dz)||1;o.t+=dt;
    if(d<.8&&o.t>.4){scene.remove(o.m);orbs.splice(i,1);addXp(1);tone(1200+Math.random()*500,1900,.08,'sine',.03);continue}
    if(d<6&&o.t>.5){const sp=9*dt;p.x+=dx/d*sp;p.y+=dy/d*sp;p.z+=dz/d*sp}
    else{o.v[1]-=14*dt;p.x+=o.v[0]*dt;p.y+=o.v[1]*dt;p.z+=o.v[2]*dt;if(isBlock(get(Math.floor(p.x),Math.floor(p.y),Math.floor(p.z)))){p.y=Math.floor(p.y)+1.1;o.v=[0,0,0]}}
    o.m.rotation.y+=dt*4;if(o.t>90){scene.remove(o.m);orbs.splice(i,1)}
  }
}
function toggleDbg(){dbgOn=!dbgOn;$('dbg').hidden=!dbgOn}
function dbgStep(dt){
  fps+=(1/Math.max(dt,.001)-fps)*.1;if(!dbgOn||(dbgT+=dt)<.25)return;dbgT=0;
  $('dbg').textContent='ブロック島 1.0 ('+Math.round(fps)+' fps)\nXYZ: '+[player.p.x,player.p.y,player.p.z].map(n=>n.toFixed(1)).join(' / ')+'\n'+(dim?'ネザー':'オーバーワールド')+'  Lv '+lvl+'\nF3 でとじる';
}
// ---- レッドストーン: レバー・ボタン・線・ピストン・ランプ ----
const srcOn=new Set(),liveD=new Set(),onC=new Set(),autoDoor=new Set(),pushed=new Set(),pdir=new Map(),heads=new Map();
let rsBusy=false,rsWait=0;
const rk=(x,y,z)=>x+','+y+','+z,unk=k=>k.split(',').map(Number),D6=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
function pistonMove(x,y,z,on){
  const k=rk(x,y,z),[dx,dz]=pdir.get(k)||[0,1],fx=x+dx,fz=z+dz,hk=rk(fx,y,fz);
  if(on&&!pushed.has(k)){
    const line=[];let cx=fx,cz=fz;
    while(inside(cx,y,cz)&&get(cx,y,cz)!==EMPTY&&!isFluid(get(cx,y,cz))){ // 押す列(12こまで)
      const v=get(cx,y,cz);if(line.length>=12||v===28||v===PHEAD+1||v===PON+1)return;
      line.push([cx,cz,v]);cx+=dx;cz+=dz;
    }
    if(!inside(fx,y,fz)||!inside(cx,y,cz))return;
    for(let i=line.length-1;i>=0;i--){const [bx,bz,v]=line[i];put(bx+dx,y,bz+dz,v);wake(bx+dx,y,bz+dz);touchCell(bx+dx,bz+dz)}
    put(fx,y,fz,PHEAD+1);heads.set(hk,[dx,dz]);put(x,y,z,PON+1);pushed.add(k);
    touchCell(fx,fz);touchCell(x,z);sound(190,.2);
  }else if(!on&&pushed.has(k)){
    pushed.delete(k);if(get(fx,y,fz)===PHEAD+1)put(fx,y,fz,EMPTY);heads.delete(hk);
    put(x,y,z,PISTON+1);wake(fx,y,fz);touchCell(fx,fz);touchCell(x,z);sound(170,.2);
  }
}
function setC(k,on){
  const [x,y,z]=unk(k),v=get(x,y,z);
  if(v===RLAMP+1&&on||v===RLON+1&&!on){put(x,y,z,on?RLON+1:RLAMP+1);touchCell(x,z)}
  else if(v===PISTON+1||v===PON+1)pistonMove(x,y,z,on);
  else if(v===TNT+1&&on)fuse(x,y,z,1);
  else if(v===DOOR+1&&on){toggleDoor(x,y,z);autoDoor.add(k)}
  else if(v===DOOR+2&&!on&&autoDoor.has(k)){toggleDoor(x,y,z)}
  if(!on)autoDoor.delete(k);
}
function recalc(){
  if(rsBusy||!(srcOn.size||liveD.size||onC.size))return;
  rsBusy=true;
  try{
    const live=new Set(),q=[],srcs=[];
    for(const k of [...srcOn]){const [x,y,z]=unk(k),v=get(x,y,z);if(v===LEVER+1||v===BUTTON+1)srcs.push([x,y,z]);else srcOn.delete(k)}
    const feed=(x,y,z)=>{const k=rk(x,y,z);if(get(x,y,z)===DUST+1&&!live.has(k)){live.add(k);q.push([x,y,z])}};
    srcs.forEach(([x,y,z])=>D6.forEach(([a,b,c])=>feed(x+a,y+b,z+c)));
    while(q.length){const [x,y,z]=q.shift();for(const [a,c] of [[1,0],[-1,0],[0,1],[0,-1]])for(const b of [-1,0,1])feed(x+a,y+b,z+c)}
    const pw=new Set(),mark=(x,y,z)=>D6.forEach(([a,b,c])=>pw.add(rk(x+a,y+b,z+c)));
    srcs.forEach(([x,y,z])=>mark(x,y,z));live.forEach(k=>mark(...unk(k)));
    const next=new Set();
    pw.forEach(k=>{const [x,y,z]=unk(k),v=get(x,y,z);if(v===PISTON+1||v===PON+1||v===RLAMP+1||v===RLON+1||v===DOOR+1||v===DOOR+2||v===TNT+1)next.add(k)});
    onC.forEach(k=>{if(!next.has(k))setC(k,false)});
    next.forEach(k=>{if(!onC.has(k))setC(k,true)});
    onC.clear();next.forEach(k=>onC.add(k));
    for(const k of liveD)if(!live.has(k)){const [x,,z]=unk(k);touchCell(x,z)}
    for(const k of live)if(!liveD.has(k)){const [x,,z]=unk(k);touchCell(x,z)}
    liveD.clear();live.forEach(k=>liveD.add(k));
  }finally{rsBusy=false}
}
function redstoneStep(dt){if((rsWait+=dt)<.15)return;rsWait=0;recalc()}

// ---- チェストとホッパー ----
const chests=new Map();let curChest=null,hopWait=0;
const nameOf=i=>(ITEMS.find(x=>x[0]===i)||[0,'?'])[1];
const chestData=k=>{if(!chests.has(k))chests.set(k,Array(27).fill(null));return chests.get(k)};
function chestAdd(arr,item,n){ // 同じ種類は64こまでまとめる。入った数を返す
  let left=n;
  for(const sl of arr)if(sl&&sl.i===item&&sl.n<64){const t=Math.min(64-sl.n,left);sl.n+=t;left-=t}
  for(let j=0;j<arr.length&&left>0;j++)if(!arr[j]){const t=Math.min(64,left);arr[j]={i:item,n:t};left-=t}
  return n-left;
}
function drawChest(){
  const arr=chestData(curChest),g=$('chestGrid');g.replaceChildren();
  arr.forEach((sl,j)=>{
    const b=document.createElement('button');b.type='button';
    if(sl){b.append(icon(sl.i));const c=document.createElement('span');c.textContent=sl.n;b.append(c);b.setAttribute('aria-label',nameOf(sl.i)+' '+sl.n+'こ')}else b.setAttribute('aria-label','からのスロット');
    b.onclick=()=>{if(!sl)return;slots[slot]=sl.i;select(slot);if(--sl.n<=0)arr[j]=null;drawChest();note(nameOf(sl.i)+'を取り出した')};
    g.append(b);
  });
  $('chestHeld').textContent='いまの持ち物: '+nameOf(color);
}
function openChest(x,y,z){
  curChest=skey(x,y,z);for(const k in keys)keys[k]=false;
  if(document.pointerLockElement)document.exitPointerLock();
  palette.hidden=true;$('settings').hidden=true;$('chestUI').hidden=false;drawChest();sound(700,.1);
}
function closeChest(){$('chestUI').hidden=true;curChest=null}
$('chestClose').onclick=closeChest;
document.querySelectorAll('#chestPut button').forEach(b=>b.onclick=()=>{
  if(!curChest)return;const got=chestAdd(chestData(curChest),color,+b.dataset.n);
  note(got?nameOf(color)+'を'+got+'こ入れた':'チェストがいっぱいです');drawChest();
});
function hopperStep(dt){
  if((hopWait+=dt)<1)return;hopWait=0;
  const px=Math.floor(player.p.x),pz=Math.floor(player.p.z);
  for(let x=px-14;x<=px+14;x++)for(let z=pz-14;z<=pz+14;z++)for(let y=1;y<TOP-1;y++){
    if(get(x,y,z)!==HOPPER+1||get(x,y-1,z)!==CHEST+1)continue;
    const below=chestData(skey(x,y-1,z)),up=get(x,y+1,z);
    if(up===CHEST+1){ // 上のチェストから下のチェストへ1つずつ
      const src=chestData(skey(x,y+1,z)),sl=src.find(Boolean);
      if(sl&&chestAdd(below,sl.i,1)&&--sl.n<=0)src[src.indexOf(sl)]=null;
    }else if(up>=1&&up<=TYPES.length&&chestAdd(below,up-1,1)){ // 上のブロックは吸いこまれる
      put(x,y+1,z,EMPTY);wake(x,y+1,z);touchCell(x,z);sound(500,.05);
    }
  }
}

// ---- 砂・砂利が落ちる ----
let sandWait=0;
function sandStep(dt){
  if((sandWait+=dt)<.25)return;sandWait=0;
  const px=Math.floor(player.p.x),pz=Math.floor(player.p.z);
  for(let x=px-12;x<=px+12;x++)for(let z=pz-12;z<=pz+12;z++)for(let y=1;y<TOP;y++){
    const v=get(x,y,z);
    if((v===7||v===GRAVEL+1)&&get(x,y-1,z)===EMPTY){put(x,y-1,z,v);put(x,y,z,EMPTY);touchCell(x,z)}
  }
}
// ---- 弓 ----
const arrowGeo=new THREE.BoxGeometry(.05,.05,.7);
function shoot(o,d){
  const hit=pick(o,d),ent=pickEntity(o,d),tb=hit?hit.t:99;
  swing=.25;sound(1800,.12);
  const a=new THREE.Mesh(arrowGeo,partMat('#e8e2d0'));a.position.copy(o).addScaledVector(d,1);a.lookAt(o.clone().add(d));
  scene.add(a);bits.push({m:a,v:[d.x*45,d.y*45+3,d.z*45],life:Math.min(.5,Math.min(tb,ent?ent.t:99)/45)});
  if(ent&&ent.e.p&&ent.t<tb&&ent.t<40)damageMob(ent.e,4,player.p);
}
// ---- 天気: はれ・雨・雷雨・きり ----
const WM=[['auto','おまかせ'],['clear','はれ'],['rain','雨'],['storm','雷雨'],['fog','きり']];
let wMode='auto',weather='clear',wLeft=30,darkK=1,rainK=0,fogK=0,flash=0,boltWait=6;
const NETHERC=new THREE.Color(0x3a0d0d),WHITE=new THREE.Color(0xffffff);
const RN=700,rp=new Float32Array(RN*6),rv=new Float32Array(RN);
for(let i=0;i<RN;i++){const x=(Math.random()-.5)*32,y=Math.random()*20,z=(Math.random()-.5)*32;rp.set([x,y,z,x-.1,y-.9,z],i*6);rv[i]=22+Math.random()*10}
const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rp,3));
const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({color:0xa8c8ff,transparent:true,opacity:.5}));rain.frustumCulled=false;rain.visible=false;scene.add(rain);
const bolt=new THREE.Mesh(new THREE.BoxGeometry(.35,40,.35),new THREE.MeshBasicMaterial({color:0xf4f8ff,fog:false}));bolt.visible=false;scene.add(bolt);
function lightning(){
  const a=Math.random()*6.283,r=14+Math.random()*22,hx=Math.max(1,Math.min(N-2,Math.floor(player.p.x+Math.cos(a)*r))),hz=Math.max(1,Math.min(N-2,Math.floor(player.p.z+Math.sin(a)*r)));
  bolt.position.set(hx+.5,heights[hx+N*hz]+20,hz+.5);bolt.visible=true;flash=.18;
  setTimeout(()=>sound(110,1.3),300+r*15);
  mobs.forEach(m=>{if(m.creeper&&!m.dead&&Math.hypot(m.p.x-hx,m.p.z-hz)<10){m.charged=true;m.g.scale.setScalar(1.3)}}); // 雷にうたれたクリーパーは大爆発
}
let rainSnd=null;
function rainSound(k){
  if(!audio||!soundOn){if(rainSnd)rainSnd.gain.value=0;return}
  if(!rainSnd&&k>.05){
    const n=audio.sampleRate*2,b=audio.createBuffer(1,n,audio.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
    const src=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();src.buffer=b;src.loop=true;f.type='lowpass';f.frequency.value=1400;g.gain.value=0;
    src.connect(f);f.connect(g);g.connect(audio.destination);src.start();rainSnd=g;
  }
  if(rainSnd)rainSnd.gain.value=dim?0:k*.07;
}
function weatherStep(dt){
  sky.visible=!dim;clouds.forEach(c=>c.visible=!dim);
  if(dim){scene.background.copy(NETHERC);scene.fog.color.copy(NETHERC);scene.fog.near=15;scene.fog.far=75;hemi.intensity=.75;sun.intensity=.2;rain.visible=false;rainSound(0);return}
  if(wMode==='auto'&&(wLeft-=dt)<=0){wLeft=50+Math.random()*70;const r=Math.random();weather=r<.5?'clear':r<.72?'rain':r<.85?'storm':'fog'}
  const w=wMode==='auto'?weather:wMode,k=Math.min(1,dt*.6),wetT=w==='rain'||w==='storm'?1:0;
  darkK+=((w==='storm'?.5:w==='rain'?.75:w==='fog'?.85:1)-darkK)*k;rainK+=(wetT-rainK)*k;fogK+=((w==='fog'?1:0)-fogK)*k;
  scene.background.multiplyScalar(darkK);scene.fog.color.copy(scene.background);
  scene.fog.near=Math.max(3,55-fogK*45-rainK*20);scene.fog.far=100-fogK*60-rainK*35;
  hemi.intensity*=darkK;sun.intensity*=darkK;
  rain.visible=rainK>.05;rain.material.opacity=.5*rainK;
  if(rain.visible){
    rain.position.set(player.p.x,player.p.y-3,player.p.z);
    for(let i=0;i<RN;i++){let y=rp[i*6+1]-rv[i]*dt;if(y<0)y+=20;rp[i*6+1]=y;rp[i*6+4]=y-.9}
    rainGeo.attributes.position.needsUpdate=true;
  }
  rainSound(rainK);
  if(w==='storm'&&(boltWait-=dt)<=0){boltWait=7+Math.random()*10;lightning()}
  if(flash>0){flash-=dt;scene.background.lerp(WHITE,.85);scene.fog.color.copy(scene.background);if(flash<=0)bolt.visible=false}
}
// ---- BGMと環境音 ----
let musicOn=true,musicWait=2,ambWait=4;
const ac=()=>{try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.resume();return audio}catch(_){return null}};
function tone(f0,f1,len,type,vol,delay=0){
  const a=audio;if(!a)return;const t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();
  o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.linearRampToValueAtTime(f1,t+len);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+len);
  o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+len+.05);
}
function ambStep(dt){
  if(titleOpen||!audio)return;
  if(musicOn&&(musicWait-=dt)<=0){
    musicWait=2+Math.random()*3+(rainK>.5?1.5:0);
    const sc=dim?[98,116,131,147]:isNight()?[220,261.6,293.7,349.2,392]:[261.6,293.7,329.6,392,440,523.3],f=sc[Math.floor(Math.random()*sc.length)];
    tone(f,f,3,'triangle',.05);if(Math.random()<.4)tone(f*1.5,f*1.5,3,'sine',.03,.4);
  }
  if(soundOn&&(ambWait-=dt)<=0){
    ambWait=3+Math.random()*6;
    const near=dim?[]:mobs.filter(m=>!m.person&&!m.dead&&Math.hypot(m.p.x-player.p.x,m.p.z-player.p.z)<16),a=near[Math.floor(Math.random()*near.length)];
    if(a){const k=a.kind;
      if(k==='chicken'){tone(900,600,.1,'square',.025);tone(850,600,.1,'square',.025,.15)}
      else if(k==='sheep')tone(420,330,.6,'sawtooth',.02);else if(k==='wolf')tone(300,520,.7,'sine',.04);
      else if(k==='horse')tone(620,300,.5,'sawtooth',.02);else tone(200,130,.25,'sawtooth',.025);
    }else if(!dim&&rainK<.3){
      if(isNight())[0,.12,.24].forEach(d=>tone(4300,4300,.06,'sine',.012,d));
      else{tone(2600,3300,.12,'sine',.02);tone(2900,3500,.1,'sine',.02,.18)}
    }
  }
}
$('setMusic').onclick=()=>{musicOn=!musicOn;settingsText()};
$('setWeather').onclick=()=>{wMode=WM[(WM.findIndex(a=>a[0]===wMode)+1)%WM.length][0];wLeft=60;settingsText()};
// ---- ネザーポータル ----
const store=[null,null];let portalT=0,portalCool=0,overPos=[85,7,80];
function lightPortal(x,y,z){
  for(const ax of [0,1])for(let a=-3;a<=0;a++)for(let b=-4;b<=0;b++){
    const cx=x+(ax?0:a),cy=y+b,cz=z+(ax?a:0),at=(i,j)=>[cx+(ax?0:i),cy+j,cz+(ax?i:0)];
    let ok=true;
    for(let i=0;i<4&&ok;i++)for(let j=0;j<5&&ok;j++){
      const edge=i%3===0||j%4===0;if(edge&&i%3===0&&j%4===0)continue;
      const v=get(...at(i,j));if(edge?v!==28:v!==EMPTY)ok=false;
    }
    if(!ok)continue;
    for(let i=1;i<3;i++)for(let j=1;j<4;j++){const [px,py,pz]=at(i,j);put(px,py,pz,PORTAL+1);facing.set(id(px,py,pz),ax?Math.PI/2:0);touchCell(px,pz)}
    note('ネザーポータルが開いた! 中に入ってみよう');sound(300,.6);return;
  }
  note('黒曜石で たて5×よこ4 の枠(かどは不要)を作ってね');
}
function genNether(){
  world.fill(EMPTY);
  for(let x=0;x<N;x++)for(let z=0;z<N;z++){
    const n=noise(x/14,z/14),n2=noise(x/6+40,z/6),fl=Math.round(4+n*8+n2*2),ce=TOP-1-Math.round(2+noise(x/9+7,z/9)*4);
    for(let y=0;y<TOP;y++){
      if(y===0||y>=ce)block(x,y,z,NRACK);
      else if(y<fl)block(x,y,z,y===fl-1&&n2>.6?SOUL:NRACK);
      else if(y<6)put(x,y,z,LAVA);
    }
    if(rand(x*7,z*3)<.012)for(let y=ce-1;y>ce-4;y--)block(x,y,z,GLOW);
    heights[x+N*z]=Math.max(fl,6);
  }
  for(let x=74;x<=88;x++)for(let z=74;z<=88;z++)for(let y=1;y<30;y++)put(x,y,z,y<12?NRACK+1:EMPTY);
  for(let i=0;i<4;i++)for(let j=0;j<5;j++){ // 帰りのポータル
    const edge=i%3===0||j%4===0;if(edge&&i%3===0&&j%4===0)continue;
    if(edge)block(79+i,11+j,80,27);else{put(79+i,11+j,80,PORTAL+1);facing.set(id(79+i,11+j,80),0)}
  }
}
function goDim(d){
  if(ride)dismount();mount=null;
  store[dim]={w:world.slice(),lv:new Map(levels),la:new Map(lamps),h:heights.slice()};
  dim=d;levels.clear();lamps.clear();active.clear();
  const sv=store[d];
  if(sv){world.set(sv.w);sv.lv.forEach((v,k)=>levels.set(k,v));sv.la.forEach((v,k)=>lamps.set(k,v));heights.set(sv.h)}else genNether();
  const vis=!d;
  signs.forEach(o=>o.g.visible=vis);new Set(beds.values()).forEach(b=>b.g.visible=vis);carts.forEach(c=>c.g.visible=vis);
  mobs.forEach(m=>{if(!m.foe)m.g.visible=vis&&!m.dead});
  chunks.forEach(c=>c.dirty=true);
  for(let x=0;x<N;x++)for(let z=0;z<N;z++)paintMap(x,z);
  if(d)player.p.set(80.5,12.02,82.5);else player.p.set(...overPos);
  player.vy=0;player.g.position.copy(player.p);
}
function travel(){
  note('ポータルにすいこまれる…',1500);$('fade').style.opacity=1;
  setTimeout(()=>{if(!dim)overPos=[player.p.x,player.p.y,player.p.z];goDim(dim?0:1);$('fade').style.opacity=0},1000);
}
function portalStep(dt){
  if(portalCool>0)portalCool-=dt;
  const inP=get(Math.floor(player.p.x),Math.floor(player.p.y+.5),Math.floor(player.p.z))===PORTAL+1;
  if(inP&&portalCool<=0){if((portalT+=dt)>1.5){portalT=0;portalCool=8;travel()}}else portalT=0;
}

// ---- スタート画面とスキン ----
function drawAvatar(g,sp,S,cx,gy){
  const R=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(cx+(x-w/2)*S,gy-(y+h/2)*S,w*S,h*S)};
  if(sp.cape){R(0,.82,.66,.85,sp.shirt);R(0,.82,.66,.85,'#0004')}
  R(-.13,.25,.22,.5,sp.pants);R(.13,.25,.22,.5,sp.pants);
  R(0,.775,.5,.55,sp.shirt);R(-.35,.79,.18,.5,sp.shirt);R(.35,.79,.18,.5,sp.shirt);
  R(0,1.27,.46,.42,sp.skin);
  for(const x of [-.11,.11])R(x,1.3,.07,.08,'#14263a');
  for(const [x,y,z,w,h,d,c] of [...(HEAD[sp.style]||HEAD.cap)(sp.hat),...(FACE[sp.face]||FACE.none)()])if(z>=0)R(x,y,w,h,c);
}
function nameTag(text){
  const c=document.createElement('canvas'),g=c.getContext('2d');g.font='bold 28px sans-serif';
  const W=Math.ceil(g.measureText(text).width)+24;c.width=W;c.height=44;
  g.fillStyle='#0008';g.fillRect(0,0,W,44);g.font='bold 28px sans-serif';g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.fillText(text,W/2,23);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false,transparent:true,fog:false}));
  sp.scale.set(W/120,44/120,1);sp.renderOrder=9;scene.add(sp);return sp;
}
function refresh(){
  const g=$('prev').getContext('2d');g.clearRect(0,0,220,300);
  g.fillStyle='#0003';g.fillRect(40,288,140,8);drawAvatar(g,me,125,110,292);
  $('tname').textContent=$('uname').value||'ゲスト';
  document.querySelectorAll('#title [data-k]').forEach(b=>b.setAttribute('aria-pressed',String(me[b.dataset.k])===b.dataset.v));
}
const COLS=['#d8343f','#f26a21','#ffd23f','#5aa83a','#2fae6b','#5cc4ee','#2f6df6','#6a2fa0','#f27fb2','#7b4f32','#4a2f1b','#f7f7f2','#8b9097','#262b33'];
function group(label,key,list,swatch){
  const l=document.createElement('div');l.className='lab';l.textContent=label;
  const w=document.createElement('div');w.className='opts';$('custom').append(l,w);
  list.forEach(item=>{
    const [v,name]=Array.isArray(item)?item:[item,item],b=document.createElement('button');b.type='button';
    if(swatch){b.className='sw';b.style.background=v}else b.textContent=name;
    b.setAttribute('aria-label',label+' '+name);b.dataset.k=key;b.dataset.v=String(v);
    b.onclick=()=>{me[key]=v;me.n='カスタム';refresh();b.blur()};w.append(b);
  });
}
PRESETS.forEach(sp=>{
  const b=document.createElement('button'),c=document.createElement('canvas');b.type='button';c.width=44;c.height=66;
  drawAvatar(c.getContext('2d'),sp,26,22,64);b.append(c,sp.n);b.dataset.k='n';b.dataset.v=sp.n;
  b.onclick=()=>{Object.assign(me,sp);refresh();b.blur()};$('skins').append(b);
});
group('はだのいろ','skin',['#ffd2a6','#f0c8a0','#e0b088','#c58c5f','#8d5a3b','#5a3a26','#5a9a4a','#aeb6bf','#ffeef4'],true);
group('かみ・ぼうしの色','hat',COLS,true);
group('ふくの色','shirt',COLS,true);
group('ズボンの色','pants',COLS,true);
group('あたま','style',[['cap','ぼうし'],['hair','かみ'],['crown','王冠'],['wizard','とんがり'],['ears','ネコ耳'],['bunny','うさ耳'],['none','なし']]);
group('かお','face',[['none','なし'],['glasses','サングラス'],['mask','マスク'],['beard','ひげ']]);
group('マント','cape',[[false,'なし'],[true,'あり']]);
$('uname').value=window.KURO_WORLD_USERNAME||me.name;$('uname').readOnly=true;$('uname').maxLength=24;
$('startBtn').onclick=()=>{
  if(!window.__booted){me.name=String(window.KURO_WORLD_USERNAME||'ゲスト').slice(0,24);try{localStorage.setItem('bi-skin',JSON.stringify(me))}catch(_){}$('title').hidden=true;$('home').hidden=false;return}
  me.name=String(window.KURO_WORLD_USERNAME||'ゲスト').slice(0,24);
  try{localStorage.setItem('bi-skin',JSON.stringify(me))}catch(_){}
  scene.remove(player.g);player.g=avatar(me.shirt,me.hat,me);player.g.position.copy(player.p);
  if(tagS)scene.remove(tagS);tagS=nameTag(me.name);
  ac();titleOpen=false;$('title').hidden=true;last=performance.now();setView(first);if(window.__netGo)window.__netGo();
};
$('setSkin').onclick=()=>{$('settings').hidden=true;titleOpen=true;for(const k in keys)keys[k]=false;$('title').hidden=false;$('uname').value=window.KURO_WORLD_USERNAME||me.name;$('uname').readOnly=true;refresh()};
const SPL=['クリーパー、あくしゅ?','100%ブロック製!','ピストンもあるよ!','TNTにちゅうい!','ネザーにいこう!','ダイヤをほろう!','ひつじがいっぱい','うまにのろう!','ゾンビはおやすみ','F3をおしてみて!'];
$('splash').textContent=SPL[Math.floor(Math.random()*SPL.length)];
refresh();
function boot(){
generate();
for(let x=0;x<N;x++)for(let z=0;z<N;z++)paintMap(x,z);
home();
mobs.slice(friends.length).forEach(m=>spawn(m,...m.home));
showHp();
setView(true);
addCart(75,7,80);
for(const [x,z] of [[81,74],[93,75],[83,91],[96,92]]){setDoor(x,7,z,0);put(x+1,7,z+1,TORCH+1)}
for(let i=0;i<24;i++){const x=80+Math.floor(rand(i,7)*18),z=76+Math.floor(rand(i,8)*9);if(get(x,7,z)===EMPTY&&get(x,6,z)===1&&!(x===85&&z===80))put(x,7,z,FLOWER+1)}
for(let x=87;x<=92;x++)for(let z=80;z<=84;z++){ // 小麦畑
  for(let y=7;y<10;y++)put(x,y,z,EMPTY);
  if(z===82){put(x,6,z,WATER);put(x,5,z,2)}else{block(x,6,z,1);put(x,7,z,WHEAT+1)}
}
for(let x=79;x<=81;x++)for(let z=79;z<=81;z++){ // 井戸
  block(x,5,z,2);
  if(x===80&&z===80){put(x,6,z,WATER);put(x,7,z,EMPTY)}else block(x,7,z,24);
}
addBed(79,7,71,0,-1);addBed(92,7,89,0,-1);
addSign(84,7,78,'ようこそ!ブロック村',0);
chunks.filter(ch=>chunkDist(ch,player.p)<115).forEach(build);
requestAnimationFrame(frame);
}
// ---- KUROアカウントとCloudflare D1のワールド管理 ----
const enc = new TextEncoder();
async function hash(password, salt) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(String(salt) + ":" + String(password)));
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
}
const hm = text => { $("hmsg").textContent = String(text || ""); };
function seedOf(text) {
  let value = 7;
  for (const char of String(text || "")) value = (value * 31 + char.codePointAt(0)) % 9973;
  return value;
}
const LS = (key, value) => {
  try {
    if (value === undefined) return JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) { return null; }
};
let cur = null;
let net = { on: false };
let WLD = [];
const others = new Map();
window.KURO_WORLD_OTHERS = others;

function enter(world) {
  cur = world;
  net.on = false;
  SX = world ? Number(world.seed) % 97 : 0;
  SZ = world ? (Number(world.seed) * 7) % 89 : 0;
  $("home").hidden = true;
  window.__booted = true;
  boot();
  $("title").classList.remove("pre");
  $("startBtn").textContent = "▶ あそぶ";
  $("startBtn").onclick();
}

function renderWorldList() {
  const box = $("wlist");
  if (!box) return;
  const query = String($("wsearch").value || "").trim().toLocaleLowerCase();
  const lastId = String((LS("bi-last") || {}).id || "");
  const filtered = WLD.filter(item => !query || String(item.name || "").toLocaleLowerCase().includes(query))
    .sort((a, b) => Number(b.id === lastId) - Number(a.id === lastId));
  box.replaceChildren();
  filtered.forEach(world => {
    const row = document.createElement("div");
    row.className = "wrow";
    const name = document.createElement("div");
    name.className = "wn";
    name.textContent = (world.hasPassword ? "🔒 " : "") + world.name +
      (world.isOwner === true ? " ★" : "");
    const details = document.createElement("small");
    details.textContent = (world.id === lastId ? "つづきから ・ " : "") +
      (world.hasPassword ? "パスワードあり" : "だれでも入れる") +
      " ・ 👥 " + (Number(world.playerCount) || 0) + "人 ・ " +
      new Date(world.updatedAt || world.createdAt || Date.now()).toLocaleDateString("ja-JP");
    name.append(details);

    const password = document.createElement("input");
    password.type = "password";
    password.placeholder = "パスワード";
    password.maxLength = 20;
    password.autocomplete = "off";
    password.hidden = true;

    const join = document.createElement("button");
    join.type = "button";
    join.textContent = world.id === lastId ? "つづき" : "入る";
    join.onclick = async () => {
      if (world.hasPassword && password.hidden) {
        password.hidden = false;
        password.focus();
        return;
      }
      join.disabled = true;
      try {
        const passwordHash = world.hasPassword ? await hash(password.value, world.id) : "";
        const result = await KuroGames.world.join(world.id, { passwordHash });
        LS("bi-last", { id: world.id });
        enter({ id: world.id, name: world.name, seed: world.seed, room: result.room });
      } catch (error) {
        const code = String(error && error.message || "");
        hm(code.includes("world_password_required") ? "パスワードを入力してね" :
           code.includes("world_password_invalid") ? "パスワードがちがうよ" :
           code.includes("world_full") ? "このワールドは満員です" :
           code.includes("world_not_found") ? "このワールドは削除されたようです" :
           "ワールドに入れませんでした: " + code.slice(0, 90));
        join.disabled = false;
        if (world.hasPassword) password.value = "";
      }
    };

    const icon = document.createElement("div");
    icon.className = "wi";
    icon.style.setProperty("--h", ((Number(world.seed) || 0) * 37) % 360);
    const count = document.createElement("div");
    count.className = "cnt";
    count.textContent = "👥 " + (Number(world.playerCount) || 0);
    row.append(icon, name, count, password, join);

    if (world.isOwner === true) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "🗑";
      remove.style.minWidth = "44px";
      remove.className = "del";
      remove.onclick = async () => {
        if (remove.dataset.confirm !== "1") {
          remove.dataset.confirm = "1";
          remove.textContent = "ほんと?";
          setTimeout(() => {
            remove.dataset.confirm = "";
            remove.textContent = "🗑";
          }, 3000);
          return;
        }
        remove.disabled = true;
        try {
          await KuroGames.world.delete(world.id);
          hm("ワールドを削除しました");
          await refreshWorldList();
        } catch (error) {
          hm("削除できませんでした: " + String(error && error.message || "").slice(0, 80));
          remove.disabled = false;
        }
      };
      row.append(remove);
    }
    box.append(row);
  });
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "lab";
    empty.textContent = WLD.length ? "見つからないよ" : "まだワールドがないよ。下でつくってみよう";
    box.append(empty);
  }
}

async function refreshWorldList() {
  const worlds = await KuroGames.world.list({ limit: 100 });
  WLD = Array.isArray(worlds) ? worlds : [];
  $("hstat").textContent = "オンラインのワールド " + WLD.length + "こ";
  renderWorldList();
}

async function startHome() {
  const startButton = $("startBtn");
  if (startButton) startButton.disabled = true;
  $("solo").onclick = () => enter(null);
  $("wtoggle").onclick = () => {
    $("wnew").hidden = !$("wnew").hidden;
    if (!$("wnew").hidden) $("wname").focus();
  };
  $("wsearch").oninput = renderWorldList;
  $("hstat").textContent = "KUROアカウントを確認中…";
  $("uname").readOnly = true;
  $("uname").maxLength = 24;
  try {
    const config = await KuroGames.init({ gameId: "d5cb7d40-5c7e-4b41-a2a6-f0db55a87b7d" });
    const authUser = await KuroGames.auth.getUser();
    let profile = null;
    if (authUser && authUser.id) {
      try { profile = await KuroGames.auth.getProfile(); } catch (_) {}
    }
    const accountName = authUser && authUser.id
      ? String(profile && (profile.username || profile.displayName || profile.display_name) ||
          authUser.user_metadata && (authUser.user_metadata.username || authUser.user_metadata.display_name) ||
          authUser.email && authUser.email.split("@")[0] || "プレイヤー").trim().slice(0, 24)
      : "ゲスト";
    window.KURO_WORLD_USER_ID = authUser && authUser.id ? String(authUser.id) : "";
    window.KURO_WORLD_USERNAME = accountName || "プレイヤー";
    me.name = window.KURO_WORLD_USERNAME;
    $("uname").value = window.KURO_WORLD_USERNAME;
    $("uname").readOnly = true;
    $("uname").maxLength = 24;
    refresh();

    const canUseWorlds = !!(authUser && authUser.id && config && config.features && config.features.multiplayer === true);
    if (!canUseWorlds) {
      $("hstat").textContent = "ワールド作成・参加にはKUROアカウントのログインが必要です";
      $("wtoggle").hidden = true;
      $("wsearch").hidden = true;
      $("wlist").hidden = true;
      $("wnew").hidden = true;
      return;
    }

    $("wtoggle").hidden = false;
    $("wsearch").hidden = false;
    $("wlist").hidden = false;
    await refreshWorldList();
    setInterval(() => { void refreshWorldList().catch(() => {}); }, 15000);

    $("wmake").onclick = async () => {
      const name = String($("wname").value || "").trim();
      if (!name) { hm("ワールドの名前を入れてね"); return; }
      if (Array.from(name).length > 16) { hm("ワールド名は16文字までです"); return; }
      $("wmake").disabled = true;
      try {
        const id = crypto.randomUUID();
        const passwordText = String($("wpass").value || "");
        const passwordHash = passwordText ? await hash(passwordText, id) : "";
        const seed = seedOf(name + id);
        const result = await KuroGames.world.create({ id, name, passwordHash, seed });
        $("wname").value = "";
        $("wpass").value = "";
        $("wnew").hidden = true;
        LS("bi-last", { id });
        hm("ワールドを作成しました");
        enter({ id, name: result.world.name || name, seed: result.world.seed ?? seed, room: result.room });
      } catch (error) {
        const code = String(error && error.message || "");
        hm(code.includes("world_create_failed") ? "作成できませんでした。もう一度試してね" :
           code.includes("invalid_world_name") ? "ワールド名を確認してね" :
           "ワールドを作成できませんでした: " + code.slice(0, 80));
      } finally {
        $("wmake").disabled = false;
      }
    };
  } catch (error) {
    console.warn("[KURO 3D World] startup failed", error);
    $("hstat").textContent = "オンライン接続に失敗しました。ひとりで遊ぶことはできます";
    $("wtoggle").hidden = true;
    $("wsearch").hidden = true;
    $("wlist").hidden = true;
    $("wnew").hidden = true;
  } finally {
    if (startButton) startButton.disabled = false;
  }
}

function startNet() {
  if (!cur || !cur.id || !cur.room || net.on) return;
  net.on = true;
  if (typeof window.KURO_WORLD_CONNECT !== "function") {
    hm("ワールド同期機能を読み込めませんでした");
    return;
  }
  window.KURO_WORLD_CONNECT(cur.id, cur.room).catch(error => {
    net.on = false;
    console.warn("[KURO 3D World] sync start failed", error);
    hm("通信に接続できませんでした: " + String(error && error.message || "").slice(0, 90));
  });
}
function runCmd(t){
  const [c,...a]=t.slice(1).split(/\s+/),sys=m=>addChat('[システム] '+m);
  switch((c||'').toLowerCase()){
    case 'day':clock=10;settingsText();sys('朝になりました');break;
    case 'night':clock=135;settingsText();sys('夜になりました');break;
    case 'debug':toggleDbg();break;
    case 'pos':sys('x '+player.p.x.toFixed(1)+'  y '+player.p.y.toFixed(1)+'  z '+player.p.z.toFixed(1));break;
    case 'tp':{const n=a.map(Number);
      if(dim!==0){sys('ここではつかえません');break}
      if(n.length<2||n.length>3||!n.every(isFinite)){sys('つかいかた: /tp x z  または  /tp x y z');break}
      const x=Math.max(1,Math.min(N-2,n[0])),z=Math.max(1,Math.min(N-2,n.length===3?n[2]:n[1])),y=n.length===3?n[1]:heights[Math.floor(x)+N*Math.floor(z)]+1;
      player.p.set(x+.5,y,z+.5);player.vy=0;player.g.position.copy(player.p);sys('とびました');break}
    case 'home':home();sys('村にもどりました');break;
    case 'heal':hp=10;showHp();sys('体力が全回復');break;
    case 'kill':damagePlayer(10);break;
    case 'world':sys(cur?'ワールド: '+cur.name:'オフライン');break;
    case 'players':sys('いま '+(others.size+1)+'人: '+[me.name,...[...others.values()].map(o=>o.nm||'ゲスト')].join(', '));break;
    case 'clear':$('chatlog').textContent='';break;
    case 'help':sys('/day /night /pos /tp x z /home /heal /kill /players /world /clear   Tabキーでプレイヤー一覧');break;
    default:sys('そのコマンドはないよ。/help を見てね');
  }
}
window.__netGo=startNet;
$('toHome').onclick=()=>location.reload();
const pl=document.createElement('div');pl.className='box';pl.hidden=true;pl.style.cssText='position:absolute;left:50%;top:14%;transform:translateX(-50%);z-index:6;min-width:180px;font-size:14px;line-height:1.8;pointer-events:none';root.append(pl);
addEventListener('keydown',e=>{if(e.key!=='Tab'||titleOpen||chatting)return;e.preventDefault();
  pl.textContent='';const h=document.createElement('div');h.textContent='👥 プレイヤー '+(others.size+1)+'人';pl.append(h);
  [me.name,...[...others.values()].map(o=>o.nm||'ゲスト')].forEach(nm=>{const d=document.createElement('div');d.textContent='・'+nm;pl.append(d)});pl.hidden=false});
addEventListener('keyup',e=>{if(e.key==='Tab')pl.hidden=true});
$('hback').onclick=()=>{$('home').hidden=true;$('title').hidden=false};
window.KURO_WORLD_CONTEXT = {
  get player() { return player; },
  get skin() { return me; },
  get scene() { return scene; },
  get N() { return N; },
  get TOP() { return TOP; },
  get dimension() { return dim; },
  get titleOpen() { return titleOpen; },
  isInside(x, y, z) { return inside(x, y, z); },
  applyBlock(x, y, z, value) {
    if (!inside(x, y, z)) return;
    put(x, y, z, value);
    touchCell(x, z);
  },
  shouldSyncBlockValue(value) {
    return !isFluid(value) && ![SIGN + 1, BED + 1, DOOR + 1, DOOR + 2].includes(Number(value));
  },
  makeAvatar(skin) {
    const source = skin && typeof skin === "object" ? skin : {};
    const merged = Object.assign({}, me, source);
    return avatar(merged.shirt || me.shirt, merged.hat || me.hat, merged);
  },
  makeNameTag(name) { return nameTag(String(name || "プレイヤー").slice(0, 24)); },
  makeVector(x, y, z) { return new THREE.Vector3(x, y, z); },
  setUsername(name) {
    const fixed = String(name || "").trim().slice(0, 24) || "プレイヤー";
    window.KURO_WORLD_USERNAME = fixed;
    me.name = fixed;
    const input = document.getElementById("uname");
    if (input) { input.value = fixed; input.readOnly = true; input.maxLength = 24; }
    const tname = document.getElementById("tname");
    if (tname) tname.textContent = fixed;
    if (tagS) {
      scene.remove(tagS);
      if (tagS.material && tagS.material.map) tagS.material.map.dispose();
      if (tagS.material) tagS.material.dispose();
      tagS = nameTag(fixed);
    }
    refresh();
  }
};
startHome();

})();