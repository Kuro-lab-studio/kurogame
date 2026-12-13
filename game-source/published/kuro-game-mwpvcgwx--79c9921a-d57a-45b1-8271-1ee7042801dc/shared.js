
(function () {
"use strict";
const GAME_ID="79c9921a-d57a-45b1-8271-1ee7042801dc";
const LEVELS={
 easy:{primes:[2,3,5,7],min:2,max:4,limit:180,base:200},
 normal:{primes:[2,3,5,7,11,13],min:3,max:5,limit:600,base:350},
 hard:{primes:[2,3,5,7,11,13,17,19,23],min:3,max:6,limit:2500,base:500}
};
const $=id=>document.getElementById(id);
const screens=["startScreen","gameScreen","resultScreen","rankingScreen"];
const pending=new Map();
let difficulty="easy",padLayout="classic",factors=[],inputBuffer="",targetNumber=60;
let score=0,combo=0,maxCombo=0,solvedCount=0,remaining=90,timerAnchor=0,timerId=null;
let gameActive=false,starting=false,submitting=false,skipping=false,finishing=false;
let verified=false,sessionId=null,nonce=null,guest=false,sessionError="";
let soundEnabled=true,audio=null,lastServerActionAt=0;
let rankingDifficulty="easy",rankingReturn="startScreen",rankingRequest=0;

function encode64(value){
 const bytes=new TextEncoder().encode(value);let binary="";
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode.apply(null,bytes.subarray(i,Math.min(i+0x8000,bytes.length)));
 return btoa(binary);
}
function decode64(value){
 const binary=atob(value||""),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return new TextDecoder().decode(bytes);
}
function onlineRequest(action,extra){
 if(window.parent===window)return Promise.reject(new Error("KURO GAMESのプレイヤー画面から起動してください。"));
 const requestId=window.crypto&&crypto.randomUUID?crypto.randomUUID():"prime-"+Date.now()+"-"+Math.random().toString(36).slice(2);
 const bodyBase64=encode64(JSON.stringify(Object.assign({action,gameId:GAME_ID},extra||{})));
 return new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{pending.delete(requestId);reject(new Error("通信がタイムアウトしました。"));},12000);
  pending.set(requestId,{resolve,reject,timeout});
  try{
   window.parent.postMessage({type:"kuro-online-proxy-request",requestId,path:"/functions/v1/kurogames-online",method:"POST",headers:{"Content-Type":"application/json"},bodyBase64},"*");
  }catch(error){clearTimeout(timeout);pending.delete(requestId);reject(error);}
 });
}
window.addEventListener("message",event=>{
 if(event.source!==window.parent||!event.data||event.data.type!=="kuro-online-proxy-response")return;
 const item=pending.get(event.data.requestId);if(!item)return;
 clearTimeout(item.timeout);pending.delete(event.data.requestId);
 if(event.data.error){item.reject(new Error(String(event.data.error)));return;}
 const response=event.data.response||{};let data={};
 try{data=JSON.parse(decode64(response.bodyBase64));}catch(_){}
 if(response.status<200||response.status>=300){item.reject(new Error(data.error||"ゲームサーバーとの通信に失敗しました。"));return;}
 item.resolve(data);
});

function showScreen(id){
 screens.forEach(key=>{const node=$(key);if(node)node.classList.toggle("hidden",key!==id);});
}
function styleChoiceButtons(){
 document.querySelectorAll("#difficultySelector [data-diff]").forEach(button=>{
  const active=button.dataset.diff===difficulty;
  button.classList.toggle("active",active);
  button.style.borderColor=active?"#6366f1":"#dbe2ec";
  button.style.background=active?"#eef2ff":"#f8fafc";
  button.style.color=active?"#3730a3":"#475569";
  const span=button.querySelector("span");if(span)span.style.color=active?"#4f46e5":"#94a3b8";
 });
 document.querySelectorAll("#padLayoutSelector [data-pad-layout]").forEach(button=>{
  const active=button.dataset.padLayout===padLayout;
  button.classList.toggle("active",active);
  button.style.borderColor=active?"#6366f1":"#dbe2ec";
  button.style.background=active?"#eef2ff":"#f8fafc";
  button.style.color=active?"#3730a3":"#475569";
 });
}
function applyPadLayout(){
 const grid=$("numpadGrid");if(!grid)return;
 const order=padLayout==="shifted"?["*","7","8","9","BS","4","5","6","C","1","2","3","0","ENTER"]:["7","8","9","BS","4","5","6","C","1","2","3","*","0","ENTER"];
 const map=new Map(Array.from(grid.querySelectorAll("button[data-key]")).map(button=>[button.dataset.key,button]));
 order.forEach(key=>{const button=map.get(key);if(button)grid.appendChild(button);});
 styleChoiceButtons();
}
function feedback(message,kind){
 const node=$("feedbackText");if(!node)return;
 node.textContent=message||"";
 node.classList.remove("opacity-0","text-emerald-600","text-rose-600","text-amber-600","text-indigo-600");
 if(!message){node.classList.add("opacity-0");return;}
 node.classList.add(kind==="bad"?"text-rose-600":kind==="warn"?"text-amber-600":kind==="info"?"text-indigo-600":"text-emerald-600");
}
function renderFormula(){
 const node=$("formulaDisplay");if(!node)return;
 const values=factors.map(String);if(inputBuffer!=="")values.push(inputBuffer);
 node.textContent=values.length?values.join(" × "):"素数の積を入力...";
}
function clearFormula(){factors=[];inputBuffer="";renderFormula();}
function renderStats(){
 if($("scoreDisplay"))$("scoreDisplay").textContent=String(score);
 if($("comboDisplay"))$("comboDisplay").textContent=String(combo);
 if($("timeDisplay"))$("timeDisplay").textContent=Math.max(0,remaining).toFixed(1);
 if($("timeBar"))$("timeBar").style.width=(Math.max(0,Math.min(90,remaining))/90*100)+"%";
}
function animateTarget(){
 const node=$("currentNumberDisplay");if(!node)return;
 node.classList.remove("animate-pop","animate-shake");void node.offsetWidth;node.classList.add("animate-pop");
}
function setTarget(value){
 const n=Number(value);if(!Number.isSafeInteger(n)||n<4)return;
 targetNumber=n;if($("currentNumberDisplay"))$("currentNumberDisplay").textContent=String(n);
 clearFormula();animateTarget();
}
function isPrime(n){
 if(!Number.isSafeInteger(n)||n<2)return false;if(n===2)return true;if(n%2===0)return false;
 for(let d=3;d*d<=n;d+=2)if(n%d===0)return false;return true;
}
function makeLocalTarget(level,previous){
 const config=LEVELS[level]||LEVELS.easy,min=Math.min.apply(null,config.primes);
 for(let attempt=0;attempt<100;attempt++){
  const count=config.min+Math.floor(Math.random()*(config.max-config.min+1));
  let product=1,made=0;
  for(let i=0;i<count;i++){
   const rest=count-i-1,options=config.primes.filter(p=>product*p*Math.pow(min,rest)<=config.limit);
   if(!options.length)break;
   product*=options[Math.floor(Math.pow(Math.random(),1.2)*options.length)];made++;
  }
  if(made===count&&product!==previous&&product>3&&!isPrime(product))return product;
 }
 return config.primes[0]*config.primes[1];
}
function localCheck(values){
 const config=LEVELS[difficulty];
 if(values.length<config.min||values.length>config.max)return {ok:false,reason:"素数の個数がこの難易度の範囲外です。"};
 if(values.some(v=>!Number.isSafeInteger(v)||v<2||v>2500))return {ok:false,reason:"2〜2500の数字を入力してください。"};
 const product=values.reduce((a,b)=>a*b,1);
 if(product!==targetNumber)return {ok:false,reason:"積が "+product+" になってしまう！"};
 const bad=values.find(v=>!isPrime(v));
 if(bad!==undefined)return {ok:false,reason:"「"+bad+"」はまだ分解できるぞ！（素数ではない）"};
 return {ok:true};
}
function playTone(frequency,duration){
 if(!soundEnabled)return;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
  if(!audio)audio=new Audio();if(audio.state==="suspended")audio.resume().catch(()=>{});
  const osc=audio.createOscillator(),gain=audio.createGain();osc.type="sine";osc.frequency.value=frequency;
  gain.gain.setValueAtTime(.0001,audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.07,audio.currentTime+.012);
  gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+duration);
  osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+duration+.02);
 }catch(_){}
}
function commitInput(){
 if(inputBuffer==="")return false;
 const value=Number(inputBuffer),config=LEVELS[difficulty];
 if(!Number.isSafeInteger(value)||value<2||value>2500){feedback("2〜2500の数字を入力してください。","warn");return false;}
 if(factors.length>=config.max){feedback("これ以上は入力できません。","warn");return false;}
 factors.push(value);inputBuffer="";renderFormula();return true;
}
function handleKey(key){
 if(!gameActive||submitting||skipping||finishing)return;
 if(/^\d$/.test(key)){
  if(inputBuffer.length>=4)return;inputBuffer+=key;renderFormula();playTone(540,.045);return;
 }
 if(key==="*"){
  if(!commitInput())feedback("数字を入力してから × を押してください。","warn");
  else playTone(720,.05);return;
 }
 if(key==="BS"){
  if(inputBuffer!=="")inputBuffer=inputBuffer.slice(0,-1);else factors.pop();
  renderFormula();playTone(300,.04);return;
 }
 if(key==="C"){clearFormula();feedback("","");playTone(260,.04);return;}
 if(key==="ENTER")submitAnswer();
}
function currentTimeLeft(){return Math.max(0,remaining-(performance.now()-timerAnchor)/1000);}
async function waitForServerRate(){
 const elapsed=performance.now()-lastServerActionAt;
 if(elapsed<115)await new Promise(resolve=>setTimeout(resolve,115-elapsed));
}
function syncServer(data){
 if(data&&data.nonce)nonce=data.nonce;
 if(Number.isFinite(Number(data.score)))score=Number(data.score);
 if(Number.isFinite(Number(data.combo)))combo=Number(data.combo);
 if(Number.isFinite(Number(data.maxCombo)))maxCombo=Number(data.maxCombo);
 if(Number.isFinite(Number(data.solvedCount)))solvedCount=Number(data.solvedCount);
 if(Number.isFinite(Number(data.timeLeft)))remaining=Math.max(0,Math.min(90,Number(data.timeLeft)));
 timerAnchor=performance.now();renderStats();
}
async function submitAnswer(){
 if(!gameActive||submitting||skipping||finishing)return;
 const values=factors.slice();if(inputBuffer!=="")values.push(Number(inputBuffer));
 if(!values.length||values.some(v=>!Number.isSafeInteger(v)||v<2)){feedback("式を入力してから確定しよう！","warn");return;}
 if(values.length>LEVELS[difficulty].max){feedback("因数の数が多すぎます。","warn");return;}
 submitting=true;const button=document.querySelector('#numpadGrid [data-key="ENTER"]');if(button)button.disabled=true;
 try{
  let result;
  if(verified){
   await waitForServerRate();
   result=await onlineRequest("prime_answer",{sessionId,nonce,factors:values});
   lastServerActionAt=performance.now();syncServer(result);
  }else{
   const local=localCheck(values);
   if(!local.ok){combo=0;remaining=Math.max(0,currentTimeLeft()-(values.length?3:0));timerAnchor=performance.now();result={correct:false,reason:local.reason};}
   else{
    combo++;maxCombo=Math.max(maxCombo,combo);solvedCount++;
    const earned=LEVELS[difficulty].base+values.length*50+combo*40;
    remaining=Math.min(90,currentTimeLeft()+Math.min(4.5,1.5+values.length*.5));timerAnchor=performance.now();
    score+=earned;result={correct:true,earnedPoints:earned,targetNumber:makeLocalTarget(difficulty,targetNumber)};
   }
   renderStats();
  }
  clearFormula();
  if(result.correct){
   setTarget(result.targetNumber||makeLocalTarget(difficulty,targetNumber));
   feedback("GREAT! +"+Number(result.earnedPoints||0)+" POINTS","good");playTone(880,.14);
  }else{
   combo=0;renderStats();feedback(result.reason||"もう一度分解してみよう！","bad");
   const node=$("currentNumberDisplay");if(node){node.classList.remove("animate-shake");void node.offsetWidth;node.classList.add("animate-shake");}
   playTone(180,.12);
  }
 }catch(error){feedback(error&&error.message?error.message:"判定に失敗しました。もう一度試してください。","bad");console.warn("[Prime Breaker] answer request failed:",error);}
 finally{
  submitting=false;if(button)button.disabled=false;
  if(gameActive&&currentTimeLeft()<=0){remaining=0;timerAnchor=performance.now();finishGame();}
 }
}
async function skipTarget(){
 if(!gameActive||submitting||skipping||finishing)return;
 skipping=true;const button=$("skipBtn");if(button)button.disabled=true;
 try{
  if(verified){
   await waitForServerRate();
   const result=await onlineRequest("prime_skip",{sessionId,nonce});
   lastServerActionAt=performance.now();syncServer(result);setTarget(result.targetNumber);
  }else{
   remaining=Math.max(0,currentTimeLeft()-5);timerAnchor=performance.now();combo=0;
   setTarget(makeLocalTarget(difficulty,targetNumber));renderStats();
  }
  feedback("問題をスキップしました（-5秒）","warn");playTone(420,.09);
 }catch(error){feedback(error&&error.message?error.message:"スキップできませんでした。","bad");}
 finally{
  skipping=false;if(button)button.disabled=false;
  if(gameActive&&currentTimeLeft()<=0){remaining=0;timerAnchor=performance.now();finishGame();}
 }
}
function updateTimer(){
 if(!gameActive||finishing)return;
 const shown=currentTimeLeft();
 if($("timeDisplay"))$("timeDisplay").textContent=shown.toFixed(1);
 if($("timeBar"))$("timeBar").style.width=(shown/90*100)+"%";
 if(shown<=0&&!submitting&&!skipping){remaining=0;timerAnchor=performance.now();finishGame();}
}
async function finishGame(){
 if(!gameActive||finishing)return;
 finishing=true;gameActive=false;if(timerId)clearInterval(timerId);timerId=null;
 remaining=currentTimeLeft();renderStats();showScreen("resultScreen");
 if($("finalScoreDisplay"))$("finalScoreDisplay").textContent=String(score);
 if($("solvedCountDisplay"))$("solvedCountDisplay").textContent=String(solvedCount);
 if($("maxComboDisplay"))$("maxComboDisplay").textContent=String(maxCombo);
 if($("rankBadge"))$("rankBadge").textContent="RANK: "+(score>=6000?"S":score>=4000?"A":score>=2500?"B":score>=1000?"C":"D");
 if($("scoreSaveStatus"))$("scoreSaveStatus").textContent=verified?"ランキング記録を確認しています…":"ローカルプレイのため、今回の記録はランキング対象外です。";
 playTone(360,.18);
 if(verified&&sessionId&&nonce){
  try{
   const result=await onlineRequest("prime_finish",{sessionId,nonce});
   if($("scoreSaveStatus"))$("scoreSaveStatus").textContent=result.recorded?"サーバー検証済みのスコアをランキングに記録しました！":"プレイ結果を確認しました。スコア0のためランキング記録はありません。";
  }catch(error){
   if($("scoreSaveStatus"))$("scoreSaveStatus").textContent="プレイ結果を確定できませんでした："+(error.message||"通信エラー");
   console.warn("[Prime Breaker] finish request failed:",error);
  }
 }
 finishing=false;
}
async function startGame(){
 if(starting)return;starting=true;const button=$("startBtn");if(button)button.disabled=true;
 const errorBox=$("primeStartError");if(errorBox){errorBox.textContent="";errorBox.classList.add("hidden");}
 try{
  if(timerId)clearInterval(timerId);timerId=null;gameActive=false;finishing=false;submitting=false;skipping=false;
  verified=false;sessionId=null;nonce=null;guest=window.KURO_GUEST_MODE===true;sessionError="";lastServerActionAt=0;
  score=0;combo=0;maxCombo=0;solvedCount=0;remaining=90;timerAnchor=performance.now();clearFormula();renderStats();
  if(!guest){
   try{
    const session=await onlineRequest("prime_start",{difficulty});
    if(!session||session.ok!==true||!session.sessionId||!session.nonce||!Number.isFinite(Number(session.targetNumber)))throw new Error("ゲーム認証情報を取得できませんでした。");
    verified=true;sessionId=session.sessionId;nonce=session.nonce;
    score=Number(session.score)||0;combo=Number(session.combo)||0;maxCombo=Number(session.maxCombo)||0;solvedCount=Number(session.solvedCount)||0;
    remaining=Math.max(0,Math.min(90,Number(session.timeLeft)||90));targetNumber=Number(session.targetNumber);
    lastServerActionAt=performance.now();
   }catch(error){sessionError=error&&error.message?error.message:"認証できませんでした。";console.warn("[Prime Breaker] session start failed:",error);guest=true;targetNumber=makeLocalTarget(difficulty,null);}
  }else{targetNumber=makeLocalTarget(difficulty,null);sessionError="ゲストプレイのため、ランキング対象外です。";}
  if($("scoreSaveStatus"))$("scoreSaveStatus").textContent="";
  if(errorBox&&sessionError){errorBox.textContent=sessionError+" ローカルプレイとして開始します。";errorBox.classList.remove("hidden");}
  if($("currentNumberDisplay"))$("currentNumberDisplay").textContent=String(targetNumber);
  clearFormula();feedback(verified?"サーバー認証済み！":"ローカルプレイ中","info");renderStats();
  showScreen("gameScreen");gameActive=true;timerAnchor=performance.now();timerId=setInterval(updateTimer,80);
 }catch(error){
  console.error("[Prime Breaker] start failed:",error);
  if(errorBox){errorBox.textContent="ゲームを開始できませんでした："+(error.message||"不明なエラー");errorBox.classList.remove("hidden");}
  showScreen("startScreen");
 }finally{starting=false;if(button)button.disabled=false;}
}
function openRanking(returnScreen){
 rankingReturn=returnScreen||"startScreen";rankingDifficulty=difficulty;
 updateRankingTabs();showScreen("rankingScreen");loadRanking();
}
function updateRankingTabs(){
 document.querySelectorAll("#rankingModeSelector [data-ranking-mode]").forEach(button=>button.classList.toggle("active",button.dataset.rankingMode===rankingDifficulty));
 if($("rankingSummary"))$("rankingSummary").textContent=(rankingDifficulty==="easy"?"初級":rankingDifficulty==="normal"?"中級":"上級")+"の検証済みランキング";
}
function renderRanking(rows){
 const target=$("rankingList");if(!target)return;target.replaceChildren();
 if(!Array.isArray(rows)||rows.length===0){const empty=document.createElement("div");empty.className="ranking-note";empty.textContent="まだ記録がありません。最初のランキング記録を目指そう！";target.appendChild(empty);return;}
 rows.forEach((row,index)=>{
  const line=document.createElement("div");line.className="ranking-row";
  const position=document.createElement("span");position.className="ranking-position";position.textContent=String(row.rank||index+1);
  const name=document.createElement("span");name.className="ranking-player";const user=row.user||{};
  name.textContent=user.username||user.display_name||user.kuroId||"プレイヤー";
  const points=document.createElement("span");points.className="ranking-points";points.textContent=(Number(row.score)||0).toLocaleString("ja-JP")+" pt";
  line.append(position,name,points);target.appendChild(line);
 });
}
async function loadRanking(){
 const target=$("rankingList");if(!target)return;const request=++rankingRequest;
 target.replaceChildren();const loading=document.createElement("div");loading.className="ranking-note";loading.textContent="ランキングを読み込んでいます…";target.appendChild(loading);
 try{
  const data=await onlineRequest("leaderboard",{mode:rankingDifficulty,limit:10});
  if(request!==rankingRequest)return;renderRanking(data.scores||[]);
 }catch(error){
  if(request!==rankingRequest)return;target.replaceChildren();
  const message=document.createElement("div");message.className="ranking-note";message.textContent=error&&error.message?error.message:"ランキングを読み込めませんでした。";target.appendChild(message);
 }
}
function backToTitle(){
 if(timerId)clearInterval(timerId);timerId=null;gameActive=false;finishing=false;starting=false;showScreen("startScreen");renderStats();
}
document.querySelectorAll("#difficultySelector [data-diff]").forEach(button=>{
 button.addEventListener("click",()=>{if(gameActive||starting||!LEVELS[button.dataset.diff])return;difficulty=button.dataset.diff;styleChoiceButtons();playTone(520,.045);});
});
document.querySelectorAll("#padLayoutSelector [data-pad-layout]").forEach(button=>{
 button.addEventListener("click",()=>{if(!["classic","shifted"].includes(button.dataset.padLayout))return;padLayout=button.dataset.padLayout;applyPadLayout();});
});
$("numpadGrid")?.addEventListener("click",event=>{
 const button=event.target.closest("button[data-key]");if(button&&!button.disabled)handleKey(button.dataset.key);
});
$("startBtn")?.addEventListener("click",startGame);
$("skipBtn")?.addEventListener("click",skipTarget);
$("showRankingBtn")?.addEventListener("click",()=>openRanking("startScreen"));
$("resultRankingBtn")?.addEventListener("click",()=>openRanking("resultScreen"));
$("rankingBackBtn")?.addEventListener("click",()=>showScreen(rankingReturn));
$("rankingRefreshBtn")?.addEventListener("click",loadRanking);
$("retryBtn")?.addEventListener("click",startGame);
$("backToTitleBtn")?.addEventListener("click",backToTitle);
document.querySelectorAll("#rankingModeSelector [data-ranking-mode]").forEach(button=>{
 button.addEventListener("click",()=>{if(!LEVELS[button.dataset.rankingMode])return;rankingDifficulty=button.dataset.rankingMode;updateRankingTabs();loadRanking();});
});
$("soundToggleBtn")?.addEventListener("click",()=>{
 soundEnabled=!soundEnabled;if($("soundIcon"))$("soundIcon").textContent=soundEnabled?"🔊":"🔇";if(soundEnabled)playTone(660,.06);
});
document.addEventListener("keydown",event=>{
 if(!gameActive||event.ctrlKey||event.metaKey||event.altKey)return;
 if(/^\d$/.test(event.key)){event.preventDefault();handleKey(event.key);}
 else if(event.key==="*"||event.key.toLowerCase()==="x"){event.preventDefault();handleKey("*");}
 else if(event.key==="Enter"){event.preventDefault();handleKey("ENTER");}
 else if(event.key==="Backspace"){event.preventDefault();handleKey("BS");}
 else if(event.key==="Escape"||event.key==="Delete"){event.preventDefault();handleKey("C");}
});
styleChoiceButtons();applyPadLayout();updateRankingTabs();renderStats();renderFormula();showScreen("startScreen");
})();