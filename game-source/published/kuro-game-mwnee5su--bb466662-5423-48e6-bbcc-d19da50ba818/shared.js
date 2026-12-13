
(function(){
"use strict";
const GAME_ID = "bb466662-5423-48e6-bbcc-d19da50ba818";
const LEVELS = {
  easy:{label:"EASY",max:10},
  normal:{label:"NORMAL",max:30},
  hard:{label:"HARD",max:100},
  expert:{label:"EXPERT",max:300},
  master:{label:"MASTER",max:1000},
  legend:{label:"LEGEND",max:10000}
};
const TIME_MODE_PREFIX = "number-time-";
const $ = id => document.getElementById(id);
let selectedLevel = "easy";
let playMode = "classic";
let answer = 0;
let chances = 5;
let attemptCount = 0;
let gameActive = false;
let startedAt = 0;
let elapsedMs = 0;
let timerId = null;
let pending = new Map();
let rankingRequestCounter = 0;
const rankingRequestIds = Object.create(null);
let sessionId = null;
let sessionNonce = null;
let serverElapsedMs = null;
let serverScoreRecorded = false;
let serverScoreImproved = false;
let serverSavedScore = 0;
let sessionUnavailableReason = "";
let guessPending = false;
let startingGame = false;

function timeModeFor(level){return TIME_MODE_PREFIX + level;}
function randomAnswer(max){return Math.floor(Math.random()*max)+1;}
function showScreen(id){
  ["menu","gameScreen","resultScreen"].forEach(name=>$(name).classList.toggle("hidden",name!==id));
}
function formatTime(ms){return (Math.max(0,Number(ms)||0)/1000).toFixed(6)+"秒";}
function setMode(mode){
  if(mode!=="classic"&&mode!=="time")return;
  playMode=mode;
  document.querySelectorAll(".mode[data-mode]").forEach(b=>b.classList.toggle("selected",b.dataset.mode===mode));
  $("menuRankBtn").classList.toggle("hidden",mode!=="time");
  $("menuRanking").classList.toggle("hidden",mode!=="time"||$("menuRanking").dataset.open!=="true");
}
function setLevel(level){
  if(!LEVELS[level])return;
  selectedLevel=level;
  document.querySelectorAll(".level[data-level]").forEach(b=>b.classList.toggle("selected",b.dataset.level===level));
  $("menuRankLevel").textContent=LEVELS[level].label;
  $("resultRankLevel").textContent=LEVELS[level].label;
  if(playMode==="time"&&$("menuRanking").dataset.open==="true")loadRanking("menuRankList");
}
function updateTimer(){
  if(!gameActive||playMode!=="time")return;
  elapsedMs=Math.max(0,performance.now()-startedAt);
  $("timeValue").textContent=formatTime(elapsedMs);
}
async function startGame(){
  if(startingGame)return;
  startingGame=true;
  try{
    clearInterval(timerId);timerId=null;
    const settings=LEVELS[selectedLevel];
    sessionId=null;sessionNonce=null;serverElapsedMs=null;
    serverScoreRecorded=false;serverScoreImproved=false;serverSavedScore=0;
    sessionUnavailableReason="";
    const eligibility=$("rankingEligibility");
    eligibility.className="rank-eligibility "+(playMode==="time"?"pending":"unranked");
    eligibility.textContent=playMode==="time"?"サーバー認証中…":"通常モード・ランキング対象外";
    guessPending=false;
    chances=playMode==="time"?Infinity:5;attemptCount=0;gameActive=false;elapsedMs=0;
    $("chancesLabel").textContent=playMode==="time"?"回答回数":"残りチャンス";
    $("chances").textContent=playMode==="time"?"無制限":"残り：5回";
    $("rangeText").textContent="範囲："+settings.max.toLocaleString("ja-JP").replace(/^/,"1〜");
    $("message").textContent="ゲーム認証を準備しています…";
    $("history").replaceChildren();
    $("guess").value="";$("guess").min="1";$("guess").max=String(settings.max);
    $("submitBtn").disabled=true;
    $("modeLabel").textContent=playMode==="time"?"タイムアタック":"通常モード";
    $("timerStat").classList.toggle("hidden",playMode!=="time");
    $("timeValue").textContent="0.000000秒";
    showScreen("gameScreen");

    if(!window.KURO_GUEST_MODE){
      try{
        const session=await onlineRequest("number_start",{playMode:playMode,level:selectedLevel});
        if(session&&session.ok===true&&session.sessionId&&session.nonce){
          sessionId=session.sessionId;
          sessionNonce=session.nonce;
          eligibility.className="rank-eligibility "+(playMode==="time"?"verified":"unranked");
          eligibility.textContent=playMode==="time"
            ?"サーバー認証済み・ランキング対象"
            :"サーバー認証済み・通常モード";
        }else{
          throw new Error("ゲーム認証情報を取得できませんでした。");
        }
      }catch(error){
        sessionUnavailableReason="auth";
        eligibility.className="rank-eligibility unranked";
        eligibility.textContent="認証失敗・今回の記録はランキング対象外";
        console.warn("KURO number game session failed:",error);
        $("message").textContent="サーバー認証に失敗しました。今回はローカルプレイとなり、ランキングには記録されません。";
      }
    }else{
      sessionUnavailableReason="guest";
      eligibility.className="rank-eligibility unranked";
      eligibility.textContent="ゲストプレイ・ランキング対象外";
      $("message").textContent="ゲストプレイ中です。ランキングには記録されません。";
    }

    answer=sessionId?0:randomAnswer(settings.max);
    gameActive=true;
    if(playMode==="time"){
      startedAt=performance.now();
      timerId=setInterval(updateTimer,30);
    }
    if(sessionId)$("message").textContent="隠された数字を当てよう！";
    $("submitBtn").disabled=false;
    $("guess").focus();
  }finally{
    startingGame=false;
  }
}
function addHistory(value,correct){
  const span=document.createElement("span");
  span.className=correct?"good":"";
  span.textContent=String(value)+(correct?" ✓":"");
  $("history").appendChild(span);
}
function finishGame(won){
  if(!gameActive)return;
  if(playMode==="time"&&won){
    const verifiedElapsed = !!sessionId && Number.isFinite(serverElapsedMs) && serverElapsedMs>=0;
    elapsedMs=verifiedElapsed?Math.max(0,serverElapsedMs):Math.max(0,performance.now()-startedAt);
    $("timeValue").textContent=formatTime(elapsedMs);
  }else if(playMode==="time"){
    updateTimer();
  }
  gameActive=false;
  clearInterval(timerId);timerId=null;
  $("submitBtn").disabled=true;
  $("resultEyebrow").textContent=won?(playMode==="time"?"TIME ATTACK CLEAR":"MISSION CLEAR"):"GAME OVER";
  $("resultTitle").textContent=won?"正解！":"ゲームオーバー";
  if(won&&playMode==="time"){
    $("resultValue").textContent=formatTime(elapsedMs);
    const serverTimed=!!sessionId&&Number.isFinite(serverElapsedMs)&&serverElapsedMs>=0;
    $("resultNote").textContent=serverTimed
      ?"サーバーが計測・検証したクリアタイムです。"
      :sessionUnavailableReason==="guest"
        ?"ゲストプレイのローカル計測です。このタイムはランキング対象外です。"
        :"サーバー認証に失敗したため、ローカル計測です。このタイムはランキング対象外です。";
    $("submitStatus").textContent=serverTimed
      ?"サーバー検証済み記録を確認しています…"
      :"今回のタイムはランキングに登録されません。";
    $("resultRanking").classList.remove("hidden");
    showScreen("resultScreen");
    submitTimeAndShowRanking();
  }else{
    $("resultValue").textContent=won?"クリア！":"正解は "+answer;
    $("resultNote").textContent=won
      ?"チャンスを "+attemptCount+" 回使って正解しました。"
      :"チャンスを使い切りました。次は正解を目指そう！";
    $("submitStatus").textContent=playMode==="time"?"今回はクリアできなかったため、ランキングには登録されません。":"通常モードの結果はランキング対象外です。";
    $("resultRanking").classList.add("hidden");
    showScreen("resultScreen");
  }
}
async function checkGuess(){
  if(!gameActive||guessPending)return;
  const input=$("guess");
  const raw=input.value.trim();
  const number=Number(raw);
  const max=LEVELS[selectedLevel].max;
  if(raw===""||!Number.isSafeInteger(number)||number<1||number>max){
    $("message").textContent="1〜"+max.toLocaleString("ja-JP")+"の整数を入力してください。";
    return;
  }

  if(sessionId){
    guessPending=true;
    $("submitBtn").disabled=true;
    try{
      const data=await onlineRequest("number_guess",{sessionId:sessionId,nonce:sessionNonce,guess:number});
      if(!data||data.ok!==true)throw new Error("サーバーが予想を確認できませんでした。");
      sessionNonce=data.nonce||null;
      attemptCount=Number(data.attempts)||attemptCount+1;
      if(playMode==="classic")chances=Number(data.remainingChances)||0;
      addHistory(number,data.correct===true);
      $("chances").textContent=playMode==="time"?"無制限":"残り："+chances+"回";
      if(data.correct===true){
        answer=number;
        serverElapsedMs=Number.isFinite(Number(data.elapsedUs))?Number(data.elapsedUs)/1000:(Number.isFinite(Number(data.elapsedMs))?Number(data.elapsedMs):null);
        serverScoreRecorded=data.scoreRecorded===true;
        serverScoreImproved=data.improved===true;
        serverSavedScore=Number(data.score)||0;
        finishGame(true);
        return;
      }
      if(data.lost===true){
        answer=Number(data.answer)||answer;
        finishGame(false);
        return;
      }
      $("message").textContent=data.direction==="higher"?"📈 もっと大きい数字！":"📉 もっと小さい数字！";
      input.value="";input.focus();
    }catch(error){
      console.warn("KURO verified number guess failed:",error);
      $("message").textContent="通信を確認できませんでした。接続を確認してからもう一度お試しください。";
    }finally{
      guessPending=false;
      if(gameActive)$("submitBtn").disabled=false;
    }
    return;
  }

  attemptCount++;if(playMode==="classic")chances--;
  addHistory(number,number===answer);
  $("chances").textContent=playMode==="time"?"無制限":"残り："+chances+"回";
  if(number===answer){
    finishGame(true);
    return;
  }
  $("message").textContent=number<answer?"📈 もっと大きい数字！":"📉 もっと小さい数字！";
  input.value="";input.focus();
  if(playMode==="classic"&&chances===0)finishGame(false);
}
function backToMenu(){
  gameActive=false;clearInterval(timerId);timerId=null;
  showScreen("menu");
}
function encodeBase64Utf8(value){
  const bytes=new TextEncoder().encode(value);let binary="";
  for(let i=0;i<bytes.length;i+=0x8000){const p=bytes.subarray(i,Math.min(i+0x8000,bytes.length));for(let j=0;j<p.length;j++)binary+=String.fromCharCode(p[j]);}
  return btoa(binary);
}
function decodeBase64Utf8(value){
  const binary=atob(value||"");const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function onlineRequest(action,extra){
  if(window.parent===window)return Promise.reject(new Error("KURO GAMESのゲーム画面から利用してください。"));
  const requestId=crypto.randomUUID?crypto.randomUUID():"req-"+Date.now()+"-"+Math.random();
  const bodyBase64=encodeBase64Utf8(JSON.stringify(Object.assign({action:action,gameId:GAME_ID},extra||{})));
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{pending.delete(requestId);reject(new Error("通信がタイムアウトしました。"));},10000);
    pending.set(requestId,{resolve:resolve,reject:reject,timeout:timeout});
    try{
      window.parent.postMessage({type:"kuro-online-proxy-request",requestId:requestId,path:"/functions/v1/kurogames-online",method:"POST",headers:{"Content-Type":"application/json"},bodyBase64:bodyBase64},"*");
    }catch(error){clearTimeout(timeout);pending.delete(requestId);reject(error);}
  });
}
window.addEventListener("message",event=>{
  if(event.source!==window.parent||!event.data||event.data.type!=="kuro-online-proxy-response")return;
  const request=pending.get(event.data.requestId);if(!request)return;
  clearTimeout(request.timeout);pending.delete(event.data.requestId);
  if(event.data.error){request.reject(new Error(String(event.data.error)));return;}
  const response=event.data.response||{};let data={};
  try{data=JSON.parse(decodeBase64Utf8(response.bodyBase64));}catch(_){}
  if(response.status<200||response.status>=300){request.reject(new Error(data.error||"ランキング通信に失敗しました。"));return;}
  request.resolve(data);
});
function renderRanking(targetId,rows){
  const target=$(targetId);target.replaceChildren();
  if(!Array.isArray(rows)||rows.length===0){
    const empty=document.createElement("div");empty.className="rank-status";empty.textContent="まだ記録がありません。最初の最速記録を目指そう！";target.appendChild(empty);return;
  }
  rows.forEach((row,index)=>{
    const line=document.createElement("div");line.className="rank-row";
    const no=document.createElement("span");no.className="rank-no";no.textContent=String(row.rank||index+1);
    const name=document.createElement("span");name.className="rank-name";
    const user=row.user||{};name.textContent=user.username||user.kuroId||"プレイヤー";
    const time=document.createElement("span");time.className="rank-time";time.textContent=formatTime(Number(row.score)/1000);
    line.append(no,name,time);target.appendChild(line);
  });
}
async function loadRanking(targetId){
  const target=$(targetId);
  const requestId=++rankingRequestCounter;
  rankingRequestIds[targetId]=requestId;
  const mode=timeModeFor(selectedLevel);
  target.innerHTML='<div class="rank-status">ランキングを読み込んでいます…</div>';
  try{
    const data=await onlineRequest("leaderboard",{mode:mode,limit:10});
    if(rankingRequestIds[targetId]!==requestId)return;
    renderRanking(targetId,data.scores||[]);
  }catch(error){
    if(rankingRequestIds[targetId]!==requestId)return;
    const item=document.createElement("div");item.className="rank-status";
    item.textContent=error.message||"ランキングを読み込めませんでした。";target.replaceChildren(item);
  }
}
async function submitTimeAndShowRanking(){
  if(serverScoreRecorded){
    $("submitStatus").textContent=serverScoreImproved
      ?"サーバー検証済みでランキングに記録しました！"+(serverSavedScore?" 自己ベスト："+formatTime(serverSavedScore):"")
      :"今回の記録は確認済みです。自己ベスト："+formatTime(serverSavedScore||elapsedMs)+"。";
  }else if(sessionId&&Number.isFinite(serverElapsedMs)&&serverElapsedMs>=0&&serverElapsedMs<(window.KURO_GAMES_PLATFORM==="mobile"?500:400)){
    $("submitStatus").textContent="タイムが短すぎるため、ランキングには登録されませんでした。";
  }else if(sessionId){
    $("submitStatus").textContent="プレイはサーバーで確認しましたが、ランキング記録を確定できませんでした。";
  }else{
    $("submitStatus").textContent=sessionUnavailableReason==="guest"
      ?"ゲストプレイのため、今回はランキング対象外です。"
      :"サーバー認証に失敗したため、今回はランキング対象外です。";
  }
  await loadRanking("resultRankList");
}
document.querySelectorAll(".mode[data-mode]").forEach(button=>button.addEventListener("click",()=>setMode(button.dataset.mode)));
document.querySelectorAll(".level[data-level]").forEach(button=>button.addEventListener("click",()=>setLevel(button.dataset.level)));
$("startBtn").addEventListener("click",startGame);
$("submitBtn").addEventListener("click",checkGuess);
$("guess").addEventListener("keydown",event=>{if(event.key==="Enter")checkGuess();});
$("backBtn").addEventListener("click",backToMenu);
$("retryBtn").addEventListener("click",startGame);
$("resultMenuBtn").addEventListener("click",backToMenu);
$("menuRankBtn").addEventListener("click",()=>{
  $("menuRanking").dataset.open="true";
  $("menuRanking").classList.remove("hidden");
  loadRanking("menuRankList");
});
$("menuRankLevel").textContent=LEVELS[selectedLevel].label;
$("resultRankLevel").textContent=LEVELS[selectedLevel].label;
$("timerStat").classList.add("hidden");
})();
