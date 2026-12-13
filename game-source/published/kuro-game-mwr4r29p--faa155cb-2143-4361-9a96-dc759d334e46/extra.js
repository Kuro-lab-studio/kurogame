// UNON オンライン対戦 — 七並べと同じ「サーバー方式」
//   ・マッチング／ルーム／準備OK・開始の投票／ゲーム進行は、すべて KUROGAMES のサーバー関数（kurogames-online）が行う
//   ・この端末は「操作を送る」「状態を受け取って表示する」だけ（手札や山札を端末に置かない）
//   ・サーバー側の仕様は SERVER_SPEC.md、UNOルール本体は uno-rules.mjs を参照
(function(root){
"use strict";
const GAME_ID="faa155cb-2143-4361-9a96-dc759d334e46";
const MAX_PLAYERS=4;           // ルームの最大人数（サーバーのUNOルールは2〜10人まで対応）
const ROOM_POLL_MS=7000,GAME_POLL_MS=12000,QUEUE_POLL_MS=2600;
const $=id=>document.getElementById(id);
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const E=()=>root.UnoEngine||{};

// ---------------------------------------------------------------- 通信（KuroGames共通SDK / Durable Objects）
let UID=null,SDK=null,sdkPromise=null;
let clientKeyPair=null,clientPublicJwk=null;
let snapshotPublic=null,snapshotPrivate=null,snapshotWinProof=null,snapshotLossProof=null,snapshotMatchId=null,snapshotVersion=-1,patchChain=Promise.resolve();
const onlineWinRecorded=new Set(),onlineWinPending=new Set(),onlineWinRefreshPending=new Set(),onlineWinRefreshTried=new Set();
const onlineLossRecorded=new Set(),onlineLossPending=new Set();
const roomConnections=new Map(),publicKeysByUser=new Map();
let lobbyWriteChain=Promise.resolve(),startRequestActive=false,netQueue=Promise.resolve();
const track=p=>{netQueue=netQueue.then(()=>p).catch(()=>{});return p};

async function ensureSDK(){
 if(sdkPromise)return sdkPromise;
 sdkPromise=(async()=>{
  if(root.KGReady&&typeof root.KGReady.then==="function")await root.KGReady;
  const kg=root.KuroGames;
  if(!kg||!kg.multiplayer||!kg.auth)throw new Error("KuroGames共通SDKを読み込めませんでした。");
  const user=await kg.auth.getUser();
  if(!user||!user.id)throw new Error("オンライン対戦にはKUROアカウントへのログインが必要です。");
  SDK=kg;UID=user.id;return kg;
 })().catch(e=>{sdkPromise=null;throw e});
 return sdkPromise;
}
function ruleModeNow(){
 const value=E().getRuleMode?E().getRuleMode():"official";
 return value==="local"?"local":"official";
}
function normalizeConnection(conn){
 if(!conn||!conn.room||typeof conn.getPlayers!=="function")throw new Error("オンラインルームへの接続が完了しませんでした。");
 conn.id=conn.room.id;conn.room_code=conn.room.room_code||"";
 conn.host_user_id=conn.room.host_user_id||conn.room.hostUserId||"";
 roomConnections.set(conn.id,conn);return conn;
}
function uiMembers(list){
 return (list||[]).map(p=>{
  const id=p.userId||p.id,name=p.displayName||p.name||"プレイヤー";
  return id?{userId:id,displayName:name,user:{display_name:name,username:name}}:null;
 }).filter(Boolean);
}
function isHostConnection(conn){return !!(conn&&UID&&conn.host_user_id===UID)}
function validPublicJwk(pub){return !!(pub&&pub.kty==="EC"&&pub.crv==="P-256"&&typeof pub.x==="string"&&typeof pub.y==="string")}
async function ensureClientKey(){
 if(clientKeyPair)return clientPublicJwk;
 if(!root.crypto||!root.crypto.subtle)throw new Error("安全な手札通信を利用できません。HTTPSで開いてください。");
 const key="kuro-unon-ecdh-v1:"+GAME_ID+":"+UID;
 try{
  const saved=root.sessionStorage&&root.sessionStorage.getItem(key);
  if(saved){
   const data=JSON.parse(saved);
   if(data&&data.privateJwk&&validPublicJwk(data.publicJwk)){
    clientKeyPair={privateKey:await root.crypto.subtle.importKey("jwk",data.privateJwk,{name:"ECDH",namedCurve:"P-256"},true,["deriveKey"])};
    clientPublicJwk=data.publicJwk;return clientPublicJwk;
   }
  }
 }catch(e){console.warn("UNONセッション鍵を復元できません。新しい鍵を作成します。",e)}
 const pair=await root.crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveKey"]);
 clientKeyPair={privateKey:pair.privateKey};
 clientPublicJwk=await root.crypto.subtle.exportKey("jwk",pair.publicKey);
 try{
  const privateJwk=await root.crypto.subtle.exportKey("jwk",pair.privateKey);
  if(root.sessionStorage)root.sessionStorage.setItem(key,JSON.stringify({publicJwk:clientPublicJwk,privateJwk}));
 }catch(e){console.warn("UNONセッション鍵を一時保存できませんでした。",e)}
 return clientPublicJwk;
}
function decodeBase64Bytes(value){
 const binary=root.atob(value);return Uint8Array.from(binary,ch=>ch.charCodeAt(0));
}
async function decryptPrivateEnvelope(envelope){
 if(!envelope||!envelope.epk||!envelope.iv||!envelope.ct)return null;
 if(!clientKeyPair)await ensureClientKey();
 const remote=await root.crypto.subtle.importKey("jwk",envelope.epk,{name:"ECDH",namedCurve:"P-256"},false,[]);
 const aes=await root.crypto.subtle.deriveKey({name:"ECDH",public:remote},clientKeyPair.privateKey,{name:"AES-GCM",length:256},false,["decrypt"]);
 const plain=await root.crypto.subtle.decrypt({name:"AES-GCM",iv:decodeBase64Bytes(envelope.iv)},aes,decodeBase64Bytes(envelope.ct));
 return JSON.parse(new TextDecoder().decode(plain));
}
function currentSnapshot(){
 return snapshotPublic?{public:snapshotPublic,private:snapshotPrivate||{hand:[],drawn:null},version:snapshotVersion,events:[],winProof:snapshotWinProof,lossProof:snapshotLossProof,matchId:snapshotMatchId}:null;
}
async function mergeUnonPatch(patch){
 if(!patch||typeof patch!=="object")return currentSnapshot();
 if(typeof patch.winProof==="string"&&patch.winProof)snapshotWinProof=patch.winProof;
 if(typeof patch.lossProof==="string"&&patch.lossProof)snapshotLossProof=patch.lossProof;
 if(typeof patch.matchId==="string"&&patch.matchId)snapshotMatchId=patch.matchId;
 const v=Number(patch.version);
 if(Number.isFinite(v)&&v<=snapshotVersion&&snapshotPublic)return currentSnapshot();
 if(patch.public&&typeof patch.public==="object")snapshotPublic=patch.public;
 else if(patch.publicDelta&&typeof patch.publicDelta==="object"){
  const next=Object.assign({},snapshotPublic||{});
  Object.keys(patch.publicDelta).forEach(key=>{
   const value=patch.publicDelta[key];if(value===null)delete next[key];else next[key]=value;
  });
  snapshotPublic=next;
 }
 if(patch.privateEnvelope){
  const own=await decryptPrivateEnvelope(patch.privateEnvelope);
  if(own)snapshotPrivate=own;
 }
 if(Number.isFinite(v))snapshotVersion=v;
 if(!snapshotPublic)return null;
 return {public:snapshotPublic,private:snapshotPrivate||{hand:[],drawn:null},version:snapshotVersion,events:Array.isArray(patch.events)?patch.events:[],removeId:patch.removeId||null,winProof:snapshotWinProof,lossProof:snapshotLossProof,matchId:snapshotMatchId};
}
async function maybeRecordOnlineWin(snap){
 const pub=snap&&snap.public,result=pub&&pub.result;
 if(!pub||pub.phase!=="finished"||!result||result.winnerId!==UID)return;
 const matchId=String(snap.matchId||snapshotMatchId||pub.matchId||""),roomId=String(room&&room.id||"");
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(matchId)||!roomId||
    onlineWinRecorded.has(matchId)||onlineWinPending.has(matchId))return;

 let winProof=typeof snap.winProof==="string"&&snap.winProof?snap.winProof:snapshotWinProof;
 if(!winProof&&!onlineWinRefreshPending.has(matchId)&&!onlineWinRefreshTried.has(matchId)){
  onlineWinRefreshPending.add(matchId);
  try{
   const conn=roomConnections.get(room.id)||room;
   if(conn&&typeof conn.getUnoSnapshot==="function"){
    const latest=await conn.getUnoSnapshot();
    if(latest&&latest.ok&&latest.patch){
     if(typeof latest.patch.winProof==="string"&&latest.patch.winProof){
      winProof=latest.patch.winProof;
      snapshotWinProof=winProof;
      if(typeof latest.patch.matchId==="string")snapshotMatchId=latest.patch.matchId;
      console.info("UNON勝利証明を再取得しました:",matchId);
     }
    }
   }
  }catch(error){
   console.warn("UNON勝利証明の再取得に失敗しました:",error);
  }finally{
   onlineWinRefreshPending.delete(matchId);
   onlineWinRefreshTried.add(matchId);
  }
 }
 if(!winProof){
  console.warn("UNON勝利証明が見つかりません。勝利数はまだ登録されていません:",matchId);
  return;
 }

 onlineWinPending.add(matchId);
 try{
  const kg=await ensureSDK();
  let saved=false,lastError=null;
  for(let attempt=0;attempt<2&&!saved;attempt++){
   try{
    await kg.ranking.submit(1,{
     mode:"wins-online",
     submissionId:matchId,
     metadata:{metric:"wins",source:"unon-online",matchId,roomId,winProof}
    });
    saved=true;
   }catch(error){
    lastError=error;
    if(attempt===0)await new Promise(resolve=>setTimeout(resolve,600));
   }
  }
  if(!saved)throw lastError||new Error("勝利数を登録できませんでした。");
  onlineWinRecorded.add(matchId);
  rankCache=null;
  console.info("UNONオンライン勝利数を記録しました:",matchId);
 }catch(error){
  console.warn("UNONオンライン勝利数の記録に失敗しました。",error);
 }finally{
  onlineWinPending.delete(matchId);
 }
}
async function maybeRecordOnlineLoss(snap){
 const pub=snap&&snap.public,result=pub&&pub.result;
 if(!pub||pub.phase!=="finished"||!result||result.reason!=="win"||result.winnerId===UID)return;
 const matchId=String(snap.matchId||snapshotMatchId||pub.matchId||""),roomId=String(room&&room.id||"");
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i.test(matchId)||!roomId||
    onlineLossRecorded.has(matchId)||onlineLossPending.has(matchId))return;
 const lossProof=typeof snap.lossProof==="string"&&snap.lossProof?snap.lossProof:snapshotLossProof;
 if(!lossProof)return;
 onlineLossPending.add(matchId);
 try{
  const kg=await ensureSDK();
  let saved=false,lastError=null;
  for(let attempt=0;attempt<2&&!saved;attempt++){
   try{
    await kg.stats.recordResult({
     mode:"wins-online",
     result:"loss",
     submissionId:matchId,
     metadata:{source:"unon-online",matchId,roomId,lossProof}
    });
    saved=true;
   }catch(error){
    lastError=error;
    if(attempt===0)await new Promise(resolve=>setTimeout(resolve,600));
   }
  }
  if(!saved)throw lastError||new Error("敗北数を登録できませんでした。");
  onlineLossRecorded.add(matchId);
  rankCache=null;
  console.info("UNONオンライン敗北数を記録しました:",matchId);
 }catch(error){
  console.warn("UNONオンライン敗北数の記録に失敗しました。",error);
 }finally{
  onlineLossPending.delete(matchId);
 }
}
function queuePatch(patch){
 patchChain=patchChain.catch(()=>{}).then(async()=>{
  const snap=await mergeUnonPatch(patch);
  await maybeRecordOnlineWin(snap);
  await maybeRecordOnlineLoss(snap);
  return snap;
 });
 return patchChain;
}
async function receiveUnonPatch(patch,conn){
 try{
  const snap=await queuePatch(patch);
  if(!snap||!snap.public||room!==conn)return;
  if(!inGame){if(snap.public.phase==="playing"||snap.public.phase==="finished")enterGame(snap,conn)}
  else applySnap(snap);
 }catch(e){
  console.warn("UNON状態の復号に失敗しました。",e);
  if(E().onlineNack)E().onlineNack("手札の同期に失敗しました。再接続してください。");
 }
}
async function readDurableState(conn){
 if(!conn||typeof conn.getDurableState!=="function"||typeof conn.getUnoSnapshot!=="function"||
    typeof conn.startUnoGame!=="function"||typeof conn.submitUnoAction!=="function")
  throw new Error("UNONのリアルタイム接続が利用できません。ページを再読み込みして再接続してください。");
 return conn.getDurableState();
}
function rosterFromState(conn,oldState){
 const prev=Array.isArray(oldState&&oldState.players)?oldState.players:[];
 const byId=new Map(prev.map(p=>[p.id,p]));
 const live=conn.getPlayers().map(p=>({id:p.userId,name:p.displayName||p.name||"プレイヤー"})).filter(p=>p.id);

 return live.map(p=>{
  const old=byId.get(p.id)||{};
  return {id:p.id,name:p.name||old.name||"プレイヤー",ready:old.ready===true,start:old.start===true,pub:publicKeysByUser.get(p.id)||old.pub||null};
 });
}
async function persistHostLobby(changeFn,conn){
 conn=conn||room;if(!isHostConnection(conn))return null;
 const operation=async()=>{
  for(let i=0;i<4;i++){
   const base=await readDurableState(conn);
   const old=base.state&&typeof base.state==="object"?base.state:{phase:"lobby",players:[]};
   if(old.phase==="playing"||old.phase==="finished")return old;
   const next={...old,phase:"lobby",ruleMode:ruleModeNow(),players:rosterFromState(conn,old)};
   if(typeof changeFn==="function")changeFn(next.players,next);
   const saved=await conn.updateHostState(next,base.updatedAt==null?null:base.updatedAt);
   if(saved&&saved.forbidden)throw new Error("ルームホストだけがロビー状態を更新できます。");
   if(saved&&saved.invalid)throw new Error("ロビー状態を保存できませんでした。");
   if(saved&&saved.conflict)continue;
   votes=next.players.map(p=>({userId:p.id,ready:p.ready===true,start:p.start===true}));
   members=uiMembers(conn.getPlayers());updateMembers(members,votes);return next;
  }
  throw new Error("ロビー状態の更新が競合しました。もう一度操作してください。");
 };
 const task=lobbyWriteChain.then(operation);lobbyWriteChain=task.catch(()=>{});return task;
}
async function maybeStartLobby(conn){
 conn=conn||room;if(!conn||!isHostConnection(conn)||startRequestActive||inGame)return null;
 const base=await readDurableState(conn),state=base.state||{},roster=Array.isArray(state.players)?state.players:[];
 if(state.phase!=="lobby"||roster.length<2||roster.length>MAX_PLAYERS)return null;
 if(!roster.every(p=>p&&p.ready===true&&p.start===true&&validPublicJwk(p.pub)))return null;
 startRequestActive=true;
 try{
  const result=await conn.startUnoGame(state.ruleMode==="local"?"local":"official");
  let snap=result&&result.patch?await queuePatch(result.patch):null;
  if(!snap)snap=await api.gameState(conn.id);
  if(snap&&!inGame)enterGame(snap,conn);
  return snap;
 }finally{startRequestActive=false}
}
async function lobbyVote(kind){
 const conn=room;if(!conn)throw new Error("ルームに接続していません。");
 if(kind!=="ready"&&kind!=="start")throw new Error("投票内容が正しくありません。");
 await conn.send("unon-vote",{vote:kind});
 // Durable Objects do not echo a player's own vote to that same socket.
 // If the host is the final voter, explicitly persist the host's vote and
 // run the quorum check locally instead of waiting for a broadcast that never arrives.
 if(isHostConnection(conn)){
  await persistHostLobby(players=>{
   const self=players.find(p=>p.id===UID);
   if(self){self.ready=true;if(kind==="start")self.start=true}
  },conn);
  await maybeStartLobby(conn);
 }
 const latest=await readDurableState(conn),state=latest&&latest.state;
 if(state&&(state.phase==="playing"||state.phase==="finished")){
  const snap=await api.gameState(conn.id);
  return {started:!!snap,snap:snap};
 }
 return {started:false};
}
async function handleLobbyMessage(message,conn){
 if(!message||room!==conn)return;
 if(message.type==="unon-key"&&isHostConnection(conn)){
  const pub=message.data&&message.data.pub;
  if(validPublicJwk(pub)&&message.from){publicKeysByUser.set(message.from,pub);await persistHostLobby(null,conn);await maybeStartLobby(conn)}
  return;
 }
 if(message.type==="unon-vote"&&isHostConnection(conn)){
  const kind=message.data&&message.data.vote;
  if((kind==="ready"||kind==="start")&&message.from){
   await persistHostLobby(players=>{
    const p=players.find(x=>x.id===message.from);if(p){p.ready=true;if(kind==="start")p.start=true}
   },conn);
   await maybeStartLobby(conn);
  }
  return;
 }
 if(message.type==="room-state-updated"){
  const state=message.data&&message.data.state;
  if(state&&Array.isArray(state.players)){
   const previousRosterCount=votes.length;
   votes=state.players.map(p=>({userId:p.id,ready:p.ready===true,start:p.start===true}));
   members=uiMembers(conn.getPlayers());updateMembers(members,votes);
   // The DO records votes and broadcasts lobby state. Only the host starts,
   // so its SDK can lock the Supabase matchmaking room before unon-start.
   if(state.phase==="lobby"&&isHostConnection(conn)){
    try{await maybeStartLobby(conn)}
    catch(e){console.warn("UNON ロビー開始:",e);const target=mode==="match"?$("mstat"):$("rmsg");if(target)target.textContent=e.message||"対戦を開始できませんでした。"}
   }
   if(state.phase==="lobby"&&previousRosterCount>=2&&state.players.length<2){
    const notice="相手が退出しました。もう一度マッチングするか、新しい参加者を待ってください。";
    if(mode==="match")$("mstat").textContent=notice;else $("rmsg").textContent=notice;
   }
   if((state.phase==="playing"||state.phase==="finished")&&!inGame){
    try{const snap=await api.gameState(conn.id);if(snap)enterGame(snap,conn)}catch(e){console.warn("UNON開始状態の取得:",e)}
   }
  }
  return;
 }
 if(message.type==="unon-patch")await receiveUnonPatch(message.data,conn);
}
const api={
 ranking:async()=>{
  const kg=await ensureSDK(),raw=await kg.ranking.get({mode:"wins-online",limit:20});
  return {myUserId:UID,rows:(raw||[]).map(item=>{
   const u=item.user||{},userId=String(item.userId||""),me=userId===UID||!!(item.isMe||item.me);
   return {userId:userId||null,name:String(u.display_name||u.username||u.kuroId||"プレイヤー"),wins:Math.max(0,Number(item.score)||0),isMe:me};
  })};
 },
 findMatch:async()=>{
  const kg=await ensureSDK(),result=await kg.multiplayer.findUnoRandomMatch(ruleModeNow());
  if(result&&result.status==="matched"&&result.room)result.room=normalizeConnection(result.room);
  return result;
 },
 matchStatus:async()=>{
  const kg=await ensureSDK(),result=await kg.multiplayer.getUnoRandomMatchStatus(ruleModeNow());
  if(result&&result.status==="matched"&&result.room)result.room=normalizeConnection(result.room);
  return result;
 },
 cancelMatch:async()=>{const kg=await ensureSDK();return kg.multiplayer.cancelUnoRandomMatch(ruleModeNow())},
 createRoom:async()=>{
  const kg=await ensureSDK(),conn=normalizeConnection(await kg.multiplayer.createRoom({maxPlayers:MAX_PLAYERS}));
  return {room:conn,members:uiMembers(conn.getPlayers())};
 },
 joinRoom:async code=>{
  const kg=await ensureSDK(),conn=normalizeConnection(await kg.multiplayer.joinRoom(code));
  return {room:conn,members:uiMembers(conn.getPlayers())};
 },
 leaveRoom:async id=>{
  const conn=roomConnections.get(id);if(!conn)return {ok:true};
  roomConnections.delete(id);await conn.leave();return {ok:true};
 },
 poll:async id=>{
  const conn=roomConnections.get(id)||room,result=await readDurableState(conn),state=result.state||{};
  const roster=Array.isArray(state.players)?state.players:[];
  return {members:uiMembers(conn.getPlayers()),votes:roster.map(p=>({userId:p.id,ready:p.ready===true,start:p.start===true})),roomStatus:state.phase==="playing"||state.phase==="finished"?"playing":"waiting",state,updatedAt:result.updatedAt==null?null:result.updatedAt};
 },
 vote:(id,kind)=>lobbyVote(kind),
 gameState:async id=>{
  const conn=roomConnections.get(id)||room,current=await readDurableState(conn),state=current.state||{};
  if(state.phase!=="playing"&&state.phase!=="finished")throw new Error("ゲーム開始を待っています。");
  const result=await conn.getUnoSnapshot();
  if(!result||!result.ok||!result.patch)throw new Error(result&&result.error||"対戦状態を取得できませんでした。");
  return queuePatch(result.patch);
 },
 gameAction:async(id,action)=>{
  const conn=roomConnections.get(id)||room;await readDurableState(conn);
  const actionId=root.crypto&&root.crypto.randomUUID?root.crypto.randomUUID():"unon-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  const result=await conn.submitUnoAction(actionId,action);
  if(!result||!result.ok)throw new Error(result&&result.error||"操作を受け付けられませんでした。");
  return result.patch?queuePatch(result.patch):currentSnapshot();
 }
};
// ---------------------------------------------------------------- 状態
let room=null,mode="",members=[],votes=[],afterId=null;
let roomTimer=null,gameTimer=null,queueTimer=null;
const reconnectGraceTimers=new Map();
const RECONNECT_GRACE_MS=45000;
let roomBusy=false,gameBusy=false,queueBusy=false,voteBusy=false,actBusy=false;
let inGame=false,gameVer=-1,gameFails=0,myTurnTick=0,rankCache=null;
let hubTab="match",rankKind="online",rankReq=0,rcode=null;
const M={state:"idle",sec:0,iv:null};

const myVote=()=>votes.find(v=>v.userId===UID)||{ready:false,start:false};
function stopRoomPolling(){if(roomTimer){clearInterval(roomTimer);roomTimer=null}roomBusy=false}
function stopGamePolling(){if(gameTimer){clearInterval(gameTimer);gameTimer=null}gameBusy=false}
function clearReconnectGraceTimers(){for(const timer of reconnectGraceTimers.values())clearTimeout(timer);reconnectGraceTimers.clear()}
function clearMatch(){clearInterval(M.iv);M.iv=null;if(queueTimer){clearInterval(queueTimer);queueTimer=null}queueBusy=false}

// ---------------------------------------------------------------- 参加者カード（七並べと同じ見た目）
function slotsHtml(){
 const vf=id=>votes.find(v=>v.userId===id)||{ready:false,start:false};
 const cards=members.slice(0,MAX_PLAYERS).map((m,i)=>{
  const u=m.user||{},name=m.userId===UID?"あなた":String(u.display_name||u.username||"プレイヤー"),v=vf(m.userId);
  const av=typeof u.avatar_url==="string"&&/^https:\/\//i.test(u.avatar_url)?u.avatar_url:"";
  const icon=av?`<img class="room-avatar-img" src="${esc(av)}" alt="" loading="lazy">`:`<span class="room-avatar-fallback">${esc(name.slice(0,1).toUpperCase())}</span>`;
  return `<div class="slot on room-player c${i%4}"><div class="room-avatar">${icon}</div><span class="room-player-name">${esc(name)}</span><div class="room-statuses"><span class="room-status ${v.ready?"is-ready":""}">${v.ready?"✓ 準備OK":"準備待ち"}</span><span class="room-status ${v.start?"is-started":""}">${v.start?"▶ 開始済み":"開始待ち"}</span></div></div>`});
 while(cards.length<MAX_PLAYERS)cards.push('<div class="slot room-player room-empty"><div class="room-avatar room-empty-avatar">＋</div><span class="wait">参加者募集中</span></div>');
 return cards.join("");
}
function progressText(){
 const n=members.length,r=votes.filter(v=>v.ready===true).length,s=votes.filter(v=>v.start===true).length;
 return `準備OK ${r}/${n}人・開始 ${s}/${n}人`;
}
function updateMembers(m,v){
 members=(m||[]).slice();if(Array.isArray(v))votes=v.slice();
 if(mode==="match"&&M.state==="found")renderMatch();
 if(mode==="friend"&&!$("rmade").hidden){
  const n=members.length,mv=myVote();
  $("rslots").innerHTML=slotsHtml();
  $("rready").hidden=n<1;$("rready").disabled=n<1||mv.ready||voteBusy;$("rready").textContent=mv.ready?"準備OK済み":"準備OK";
  $("rgo").hidden=n<2;$("rgo").disabled=n<2||!mv.ready||mv.start||voteBusy;$("rgo").textContent=mv.start?"開始済み":"開始";
  $("rleave").hidden=false;
  if(n>=2)$("rmsg").textContent=n+"人で対戦準備中。"+progressText()+"。全員が両方押すと開始します。";
 }
}

// ---------------------------------------------------------------- ルーム（ポーリング）
async function setRoom(r,m,md){
 const conn=normalizeConnection(r);
 clearReconnectGraceTimers();room=conn;mode=md||"friend";afterId=null;votes=[];
 stopRoomPolling();stopGamePolling();inGame=false;
 snapshotPublic=null;snapshotPrivate=null;snapshotWinProof=null;snapshotMatchId=null;snapshotVersion=-1;patchChain=Promise.resolve();
 publicKeysByUser.clear();lobbyWriteChain=Promise.resolve();startRequestActive=false;
 members=uiMembers(conn.getPlayers().length?conn.getPlayers():m||[]);updateMembers(members,[]);
 conn.onMessage(message=>{void handleLobbyMessage(message,conn).catch(e=>console.warn("UNONルームイベント:",e))});
 conn.onPlayersChange(list=>{
  if(room!==conn)return;
  const liveIds=new Set((list||[]).map(p=>p&&p.userId).filter(Boolean));
  for(const [id,timer] of reconnectGraceTimers){if(liveIds.has(id)){clearTimeout(timer);reconnectGraceTimers.delete(id);console.info("UNON 再接続を確認:",id)}}
  members=uiMembers(list||[]);updateMembers(members,votes);
  // 参加者一覧の変化だけでロビー状態を上書きしない（退出猶予はサーバーが管理）。
 });
 conn.onPlayerLeft(player=>{
  if(room!==conn||!player||!player.userId)return;
  const previousTimer=reconnectGraceTimers.get(player.userId);
  if(previousTimer)clearTimeout(previousTimer);
  const timer=setTimeout(()=>reconnectGraceTimers.delete(player.userId),RECONNECT_GRACE_MS+3000);
  reconnectGraceTimers.set(player.userId,timer);
  const notice="相手が切断しました。45秒間は再接続を待ちます。";
  if(inGame){if(E().onlineNack)E().onlineNack(notice)}
  else if(mode==="match")$("mstat").textContent=notice;
  else $("rmsg").textContent=notice;
  console.info("UNON 一時切断を検出。サーバー側で45秒の再接続猶予を開始:",player.userId);
 });
 conn.onRoomClosed(info=>{
  if(room!==conn)return;stopRoomPolling();stopGamePolling();
  const msg=info&&info.reason==="disbanded"?"ルームが閉じられました。":"ルーム接続が終了しました。";
  if(!inGame){if(mode==="friend")$("rmsg").textContent=msg;else $("mstat").textContent=msg}
 });
 const pub=await ensureClientKey();publicKeysByUser.set(UID,pub);
 const durable=await readDurableState(conn);
 if(isHostConnection(conn)){
  if(!durable.state||!Array.isArray(durable.state.players))await persistHostLobby(null,conn);
  else if(durable.state.phase==="lobby")await conn.send("unon-key",{pub:pub,ruleMode:ruleModeNow()});
 }else await conn.send("unon-key",{pub:pub,ruleMode:ruleModeNow()});
 // A host may be the last client to publish its key. The DO does not echo
 // the sender's state event, so check quorum locally after publishing it.
 if(isHostConnection(conn)){
  try{await maybeStartLobby(conn)}
  catch(e){console.warn("UNON 鍵登録後の開始確認:",e)}
 }
 await pollRoom();
 if(!inGame&&durable.state&&(durable.state.phase==="playing"||durable.state.phase==="finished")){
  const snap=await api.gameState(conn.id);if(snap)enterGame(snap,conn);
 }
 if(!inGame)roomTimer=setInterval(pollRoom,ROOM_POLL_MS);
}
async function pollRoom(){
 if(!room||roomBusy||voteBusy||inGame||document.hidden)return;roomBusy=true;
 try{
  const res=await api.poll(room.id,afterId);
  if(afterId===null&&res.cursor!==undefined)afterId=Number(res.cursor)||0;
  (res.messages||[]).forEach(m=>{const id=Number(m.id);if(Number.isSafeInteger(id))afterId=Math.max(afterId||0,id)});
  updateMembers(res.members||[],res.votes||[]);
  if(res.roomStatus==="playing"&&!inGame){
   const r=room;
   try{enterGame(await api.gameState(r.id),r)}catch(e){console.warn("UNON 開始待ち:",e)}
  }else if(res.roomStatus==="closed"&&!inGame){
   stopRoomPolling();
   if(mode==="friend"){$("rmade").hidden=true;$("rmsg").textContent="ルームが閉じられました。"}
   else{M.state="idle";M.sec=0;room=null;members=[];votes=[];renderMatch();$("mstat").textContent="ルームが閉じられました。もう一度マッチングできます。"}
   room=null;members=[];votes=[];
  }
 }catch(e){console.warn("UNON ルーム確認:",e)}
 finally{roomBusy=false}
}
async function submitVote(kind){
 if(!room||voteBusy)return;const mv=myVote();
 if(kind==="start"&&!mv.ready){(mode==="match"?$("mstat"):$("rmsg")).textContent="先に「準備OK」を押してください。";return}
 const before=votes.slice(),opt=Object.assign({userId:UID,ready:false,start:false},mv);opt[kind==="ready"?"ready":"start"]=true;if(kind==="start")opt.ready=true;
 votes=before.filter(v=>v.userId!==UID);votes.push(opt);updateMembers(members,votes);
 voteBusy=true;
 const btn=mode==="match"?(kind==="ready"?$("mready"):$("mgo")):(kind==="ready"?$("rready"):$("rgo"));
 if(btn)btn.classList.add("pending");
 try{
  const res=await api.vote(room.id,kind);
  if(res&&res.started){const r=room;if(!inGame)enterGame(res.snap||await api.gameState(r.id),r)}
  else{
   const statusNode=mode==="match"?$("mstat"):$("rmsg");
   statusNode.textContent=kind==="ready"?"準備OKを送りました。みんなを待っています。":"開始を送りました。全員の操作を待っています。";
   // The final vote may have been sent by the host itself, which receives no
   // echo from the DO. Check locally as well as on peer state broadcasts.
   if(isHostConnection(room)){
    try{await maybeStartLobby(room)}
    catch(startError){statusNode.textContent=startError.message||"対戦を開始できませんでした。"}
   }
  }
 }catch(e){votes=before;updateMembers(members,before);(mode==="match"?$("mstat"):$("rmsg")).textContent=e.message||"送信できませんでした。"}
 finally{voteBusy=false;if(btn)btn.classList.remove("pending");if(room&&!inGame)updateMembers(members,votes)}
}
async function exitRoom(){
 clearReconnectGraceTimers();stopRoomPolling();stopGamePolling();inGame=false;gameVer=-1;
 const jobs=[];
 if(M.state==="search"){jobs.push(api.cancelMatch().catch(()=>{}))}
 clearMatch();
 const old=room;room=null;mode="";members=[];votes=[];afterId=null;
 M.state="idle";M.sec=0;
 if(old&&old.id)jobs.push(api.leaveRoom(old.id).catch(e=>console.warn("UNON ルーム退出:",e)));
 track(Promise.all(jobs));   // 画面は即切り替え。通信は裏で完了させる
}

// ---------------------------------------------------------------- ランダムマッチ
function syncOnlineRulePicker(){
 const selected=ruleModeNow();
 document.querySelectorAll("[data-online-rule]").forEach(button=>{
  const active=button.dataset.onlineRule===selected;
  button.classList.toggle("selected",active);button.setAttribute("aria-pressed",String(active));
  button.disabled=M.state!=="idle"||!!room;
 });
 const description=selected==="local"?"ローカルルール：同じ数字の複数出し、＋2／＋4の重ね出し、出せるまで引くルールです。":"公式ルール：1枚ずつ出し、＋2・＋4の重ね出しはできません。";
 ["onlineRuleDescription","roomRuleDescription"].forEach(id=>{const node=$(id);if(node)node.textContent=description;});
}
function renderMatch(){
 syncOnlineRulePicker();
 $("mslots").innerHTML=slotsHtml();const st=$("mstat"),n=members.length,found=M.state==="found";
 if(M.state==="idle")st.textContent="「相手をさがす」を押してください";
 else if(M.state==="search")st.innerHTML=`さがし中… ${M.sec}秒（2〜4人のオンライン参加者を検索中）<span class="think" aria-hidden="true"><i></i><i></i><i></i></span>`;
 else if(found)st.textContent=`${n}人で対戦準備中。${progressText()}。全員が両方押すと開始します。`;
 const mv=myVote();
 $("mfind").hidden=M.state!=="idle";$("mcancel").hidden=M.state!=="search";
 $("mready").hidden=!(found&&n>=2);$("mready").disabled=!(found&&n>=2)||mv.ready||voteBusy;$("mready").textContent=mv.ready?"準備OK済み":"準備OK";
 $("mgo").hidden=!(found&&n>=2);$("mgo").disabled=!(found&&n>=2)||!mv.ready||mv.start||voteBusy;$("mgo").textContent=mv.start?"開始済み":"開始";
 $("mleave").hidden=!found;
}
function resetMatch(){
 if(M.state==="search")track(api.cancelMatch().catch(()=>{}));
 clearMatch();M.state="idle";M.sec=0;renderMatch();
}
async function acceptMatch(res){
 if(!res||res.status!=="matched"||!res.room)return;
 clearMatch();M.state="found";
 const conn=normalizeConnection(res.room);
 await setRoom(conn,uiMembers(conn.getPlayers()),"match");
 if(res.autoAiPending===true){
  try{
   if(typeof conn.addAiOpponent!=="function")throw new Error("AI追加機能を利用できません。");
   // setRoom() has now registered the human player's public key and persisted
   // the initial lobby state required by the Durable Object's lobby guard.
   await conn.addAiOpponent({difficulty:"normal"});
  }catch(e){
   const detail=String(e&& (e.code||e.message)||"ai_join_failed").slice(0,180);
   console.warn("UNON 自動AI参加:",e);
   await exitRoom();
   M.state="idle";M.sec=0;renderMatch();
   $("mstat").textContent="KURO AIを追加できませんでした："+detail;
   return;
  }
 }
 renderMatch();
 if(res.autoAi===true)$("mstat").textContent="人間の相手が見つからなかったため、KURO AIとマッチしました。";
}
async function pollMatch(){
 if(queueBusy||M.state!=="search")return;queueBusy=true;
 try{
  const res=await api.matchStatus();
  if(res.status==="matched")await acceptMatch(res);
  else if(res.status==="idle"||res.status==="expired"||res.status==="cancelled"){clearMatch();M.state="idle";renderMatch();$("mstat").textContent="マッチングの待機が終了しました。もう一度さがしてください。"}
 }catch(e){console.warn("UNON マッチ確認:",e)}
 finally{queueBusy=false}
}
async function startMatch(){
 if(M.state!=="idle")return;
 clearMatch();M.state="search";M.sec=0;renderMatch();
 M.iv=setInterval(()=>{M.sec++;if(M.state==="search")renderMatch()},1000);
 try{
  const res=await api.findMatch();
  if(res.status==="matched")await acceptMatch(res);
  else{queueTimer=setInterval(pollMatch,QUEUE_POLL_MS);$("mstat").textContent="オンラインの対戦相手を探しています… 2〜4人でマッチします（15秒間は追加参加できます）"}
 }catch(e){clearMatch();M.state="idle";renderMatch();$("mstat").textContent=e.message||"マッチングを開始できませんでした。"}
}

// ---------------------------------------------------------------- ともだちルーム
async function copyCode(){
 const btn=$("rcopy"),code=String(rcode||$("rcode").textContent||"").trim().toUpperCase();
 if(!code){$("rmsg").textContent="先にルームを作成してください。";return}
 let ok=false;
 if(navigator.clipboard&&typeof navigator.clipboard.writeText==="function"){try{await navigator.clipboard.writeText(code);ok=true}catch(e){ok=false}}
 if(!ok){const f=document.createElement("textarea");f.value=code;f.setAttribute("readonly","");f.setAttribute("aria-hidden","true");f.style.cssText="position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0";document.body.appendChild(f);f.focus();f.select();f.setSelectionRange(0,f.value.length);try{ok=document.execCommand("copy")===true}catch(e){ok=false}f.remove()}
 if(ok){btn.classList.add("is-copied");btn.innerHTML='<span class="room-copy-icon" aria-hidden="true">✓</span><span>コピー済み</span>';$("rmsg").textContent="ルームコードをコピーしました。友達に共有してね！"}
 else{try{const r=document.createRange();r.selectNodeContents($("rcode"));const s=getSelection();s.removeAllRanges();s.addRange(r)}catch(e){}btn.innerHTML='<span class="room-copy-icon" aria-hidden="true">⌁</span><span>選択中</span>';$("rmsg").textContent="自動コピーできませんでした。選択されたコードをコピーしてください。"}
 clearTimeout(root.__unonCopyT);root.__unonCopyT=setTimeout(()=>{btn.classList.remove("is-copied");btn.innerHTML='<span class="room-copy-icon" aria-hidden="true">⧉</span><span>コピー</span>'},1800);
}
async function makeRoom(){
 $("rmsg").textContent="ルームを作成しています…";
 try{
  if(room)await exitRoom();
  const res=await api.createRoom();rcode=res.room.room_code;
  $("rcode").textContent=rcode;$("rmade").hidden=false;$("rgo").hidden=true;$("rgo").disabled=true;
  $("rmsg").textContent="ルームを作成しました。2〜4人で参加できます。";
  await setRoom(res.room,res.members||[],"friend");
 }catch(e){$("rmsg").textContent=e.message||"ルームを作成できませんでした。"}
}
async function joinRoom(){
 const v=$("rjoin").value.trim().toUpperCase();$("rjoin").value=v;
 if(!/^[A-Z0-9]{6}$/.test(v)){$("rmsg").textContent="ルームコードは6文字で入力してください。";return}
 $("rmsg").textContent="ルームに参加しています…";
 try{
  if(room)await exitRoom();
  const res=await api.joinRoom(v);rcode=res.room.room_code;
  $("rcode").textContent=rcode;$("rmade").hidden=false;$("rgo").hidden=true;$("rgo").disabled=true;
  $("rmsg").textContent="ルームに参加しました。ほかのプレイヤーを待っています。";
  await setRoom(res.room,res.members||[],"friend");
 }catch(e){$("rmsg").textContent=e.message||"ルームに参加できませんでした。"}
}

// ---------------------------------------------------------------- ランキング
async function renderRank(){
 const list=$("rkl"),req=++rankReq;
 document.querySelectorAll("[data-rk]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.rk===rankKind)));
 list.innerHTML='<li class="gap" style="--k:0">よみこみ中…</li>';$("rkme").textContent="";
 try{
  let rows,meId=null;
  if(rankKind==="online"){
   const res=(rankCache&&Date.now()-rankCache.t<20000)?rankCache.res:await api.ranking().then(r=>(rankCache={t:Date.now(),res:r},r));meId=res&&res.myUserId||UID;
   const all=((res&&Array.isArray(res.rows))?res.rows:[]).map(r=>({name:String(r.name||"プレイヤー"),me:!!(meId&&r.userId===meId),val:Math.max(0,Number(r.wins)||0),unit:"勝"})).sort((a,b)=>b.val-a.val||a.name.localeCompare(b.name));
   let last=null,rk=0;all.forEach((r,i)=>{if(i===0||r.val!==last)rk=i+1;r.rank=rk;last=r.val});rows=all;
  }else{
   await Promise.resolve(root.KGReady);const KG=root.KuroGames;if(!KG||!KG.ranking)throw new Error("KUROGAMESの中で開いてください。");
   let viewerId=UID;try{const viewer=await KG.auth.getUser();if(viewer&&viewer.id)viewerId=viewer.id}catch(_){}
   const res=await KG.ranking.get({mode:"wins-solo",limit:20});
   const all=(res||[]).map(r=>{const u=r.user||{};return{name:String(u.display_name||u.username||u.kuroId||"???"),me:!!r.isMe||!!r.me||!!(viewerId&&r.userId===viewerId),val:Math.max(0,Number(r.score)||0),unit:"勝"}}).sort((a,b)=>b.val-a.val||a.name.localeCompare(b.name));
   let last=null,rank=0;all.forEach((r,i)=>{if(i===0||r.val!==last)rank=i+1;r.rank=rank;last=r.val});rows=all;
  }
  if(req!==rankReq||hubTab!=="rank")return;
  if(!rows.length){list.innerHTML='<li class="gap" style="--k:0">まだ記録がありません。</li>';$("rkme").textContent=rankKind==="online"?"対戦が終了すると、ここに勝利回数ランキングが表示されます。":"ひとり用の勝利記録はまだありません。";return}
  list.innerHTML=rows.slice(0,10).map((r,k)=>`<li class="${r.me?"me":""}" style="--k:${k}"><span class="pl">${r.rank}位</span><span class="nm2">${esc(r.name)}</span><span class="pt">${r.val}${r.unit}</span></li>`).join("");
  const mine=rows.find(r=>r.me);
  $("rkme").textContent=mine?`あなたは ${mine.rank}位です（${mine.val}${mine.unit}）`:(rankKind==="online"?"あなたの対戦記録はまだありません。":"あなたのひとり用の勝利記録はまだありません。");
 }catch(e){if(req!==rankReq||hubTab!=="rank")return;list.innerHTML='<li class="gap" style="--k:0">ランキングを取得できませんでした。</li>';$("rkme").textContent=e.message||"KUROアカウントでログインしてください。"}
}

// ---------------------------------------------------------------- 画面（ホーム／ハブ）
function setTab(t){
 if(hubTab==="match"&&t!=="match"&&M.state==="search")resetMatch();
 hubTab=t;
 ["match","room","rank"].forEach(k=>{$("tab-"+k).setAttribute("aria-selected",k===t?"true":"false");$("pane-"+k).hidden=k!==t});
 if(t==="rank")renderRank();
 if(t==="match"&&M.state!=="found")renderMatch();
}
function openHub(t){
 $("setup").style.display="none";$("hub").style.display="block";
 if(M.state!=="found")resetMatch();
 setTab(t||"match");
}
async function toHome(){
 await exitRoom();
 $("rmade").hidden=true;$("rmsg").textContent="";rcode=null;
 $("hub").style.display="none";E().home&&E().home();
}

// ---------------------------------------------------------------- ゲーム（サーバーの状態を表示するだけ）
function enterGame(snap,r){
 room=r||room;if(!room||!snap||!snap.public)return;
 if(inGame){applySnap(snap);return;}
 stopRoomPolling();stopGamePolling();
 inGame=true;gameVer=Number(snap.version)||0;gameFails=0;
 clearMatch();$("hub").style.display="none";$("setup").style.display="none";
 E().onlineStart&&E().onlineStart(snap);
 if(snap.public.phase==="finished")return;
 gameTimer=setInterval(pollGame,GAME_POLL_MS);
}
function applySnap(res){
 if(!res||!res.public)return;
 const v=Number(res.version)||0;if(v<=gameVer&&!(res.public.phase==="finished"))return;
 gameVer=Math.max(gameVer,v);E().onlineApply&&E().onlineApply(res);
 if(res.public.phase==="finished")stopGamePolling();
}
async function pollGame(){
 if(!inGame||gameBusy||actBusy||!room||document.hidden)return;
 if(E().myTurn&&E().myTurn()&&(++myTurnTick%3))return;   // 自分の手番中は変化が少ないので3回に1回だけ
 gameBusy=true;
 try{
  const res=await api.gameState(room.id,gameVer);gameFails=0;
  if(res&&!res.unchanged)applySnap(res);
  if(res&&res.roomStatus==="closed"&&!(res.public&&res.public.phase==="finished")){stopGamePolling();E().onlineNack&&E().onlineNack("ルームが閉じられました。")}
 }catch(e){if(++gameFails>=5)E().onlineNack&&E().onlineNack("通信が不安定です。接続を確認してください。")}
 finally{gameBusy=false}
}
async function act(action){
 if(!inGame||!room||actBusy)return;actBusy=true;
 const undo=E().optimistic&&E().optimistic(action);   // 先に画面へ反映
 try{applySnap(await api.gameAction(room.id,action,gameVer))}
 catch(e){
  if(undo)undo();
  E().onlineNack&&E().onlineNack(e.message||"操作できませんでした。");
  try{const full=await api.gameState(room.id);if(full&&full.public){gameVer=Number(full.version)||gameVer;E().onlineApply&&E().onlineApply(full)}}catch(_){}
 }finally{actBusy=false;E().settle&&E().settle()}
}
async function afterGame(kind){
 rankCache=null;
 await exitRoom();E().home&&E().home();
 if(kind==="again")openHub("match");else toHome();
}

// ---------------------------------------------------------------- 配線
function wire(){
 if(!$("hub"))return;
 document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>setTab(b.getAttribute("data-tab"))));
 document.querySelectorAll("[data-online-rule]").forEach(b=>b.addEventListener("click",()=>{
  if(M.state!=="idle"||room)return;
  if(typeof E().setRuleMode==="function")E().setRuleMode(b.dataset.onlineRule);
  syncOnlineRulePicker();
 }));
 document.querySelectorAll("[data-rk]").forEach(b=>b.addEventListener("click",()=>{rankKind=b.dataset.rk;renderRank()}));
 $("hubhome").addEventListener("click",toHome);
 $("mfind").addEventListener("click",startMatch);
 $("mcancel").addEventListener("click",resetMatch);
 $("mready").addEventListener("click",()=>submitVote("ready"));
 $("mgo").addEventListener("click",()=>submitVote("start"));
 $("rready").addEventListener("click",()=>submitVote("ready"));
 $("rgo").addEventListener("click",()=>submitVote("start"));
 $("mleave").addEventListener("click",async()=>{$("mleave").disabled=true;await exitRoom();$("mleave").disabled=false;renderMatch();$("mstat").textContent="ルームから退出しました。もう一度マッチングできます。"});
 $("rleave").addEventListener("click",async()=>{$("rleave").disabled=true;await exitRoom();$("rleave").disabled=false;$("rmade").hidden=true;$("rmsg").textContent="ルームから退出しました。"});
 $("rmake").addEventListener("click",makeRoom);
 $("rcopy").addEventListener("click",copyCode);
 $("rjbtn").addEventListener("click",joinRoom);
 $("rjoin").addEventListener("keydown",e=>{if(e.key==="Enter")$("rjbtn").click()});
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)return;if(inGame)pollGame();else pollRoom()});
root.UnoOnline={openHub,toHome,act,afterGame,wire,get myId(){return UID}};
})(typeof globalThis!=="undefined"?globalThis:this);

(()=>{
const COLORS=["red","blue","yellow","green"],JPN={red:"赤",blue:"青",yellow:"黄",green:"緑"},TEXT={SKIP:"⦸",REV:"↺",D2:"+2",W:"W",W4:"+4"};
let deck, hands, pile, activeColor, turn, direction, finished, waitingColor, drawnCardIndex, unoTimer, humanUnoPending, hasDrawn, statusText;
let sel=[],unoArmed=false,onlineWildIdx=-1,onlineWildCardIds=[],lastPlayIdx=-1,pendingSnap=null,prevSnap=null,pendingSkip=0,pendingDraw=0,playerCount=4,difficulty="normal",waitingEffectCard=null,setupOnly=true,isDealing=false,ruleMode="official",awaiting=false;
const $=id=>document.getElementById(id);
function makeDeck(){let d=[];for(const color of COLORS){d.push({color,value:"0"});for(let n=1;n<=9;n++)for(let k=0;k<2;k++)d.push({color,value:String(n)});for(const value of ["SKIP","REV","D2"])for(let k=0;k<2;k++)d.push({color,value});}for(let k=0;k<4;k++){d.push({color:"wild",value:"W"},{color:"wild",value:"W4"});}return d}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function smooth(a){shuffle(a);for(let i=2;i<a.length;i++){const c=a[i].color;if(c!=="wild"&&a[i-1].color===c&&a[i-2].color===c){let j=i+1;while(j<a.length&&a[j].color===c)j++;if(j<a.length)[a[i],a[j]]=[a[j],a[i]]}}return a}
function refill(){if(deck.length>0)return; if(pile.length<=1)return;const keep=pile.pop();deck=smooth(pile);pile=[keep];}
function take(){refill();return deck.pop()||null}
function label(v){return TEXT[v]||v}
function cardNode(c,small=false){
 let e=document.createElement("div");e.className="card "+c.color+(small?" handcard":"");
 let mark=label(c.value), isAction=["SKIP","REV","D2","W4","W"].includes(c.value);
 let corner= c.value==="SKIP"?"⊘":c.value==="REV"?"↻":c.value==="D2"?"+2":c.value==="W4"?"+4":c.value==="W"?"W":c.value;
 e.innerHTML=`<div class="corner tl">${corner}</div><div class="face ${isAction?"action":""}">${mark}</div><div class="corner br">${corner}</div>`;
 return e
}
function top(){return pile[pile.length-1]}
function canPlay(c){if(ruleMode==="local"&&pendingDraw>0)return ["D2","W4"].includes(c.value);return c.color==="wild"||c.color===activeColor||c.value===top().value}
function start(){document.body.classList.remove("unon-online-match");window.ONL=null;unoArmed=false;pendingSnap=null;prevSnap=null;onlineWildIdx=-1;$("overlay").style.display="none";$("restart").textContent="↻ リスタート";clearTimeout(unoTimer);pendingDraw=0;hasDrawn=false;drawnCardIndex=null;humanUnoPending=false;isDealing=false;document.querySelectorAll(".deal-flight").forEach(e=>e.remove());$("setup").style.display="flex";$("dealLayer").innerHTML="";finished=true;renderEmpty();}
function renderEmpty(){ $("players").innerHTML=""; $("hand").innerHTML=""; $("topCard").innerHTML=""; $("status").textContent="人数と難易度を選択してください"; $("drawBtn").disabled=true; $("passBtn").disabled=true; $("unoBtn").disabled=true;}
function beginGame(){
 clearTimeout(unoTimer);pendingDraw=0;let ok,tries=0;do{deck=smooth(makeDeck());hands=Array.from({length:playerCount},()=>[]);pile=[];for(let round=0;round<7;round++)for(let p=0;p<playerCount;p++)hands[p].push(deck.pop());ok=hands.every(h=>{const c={};h.forEach(x=>{if(x.color!=="wild")c[x.color]=(c[x.color]||0)+1});const v=Object.values(c);return v.length>=3&&Math.max(...v)<=4});tries++}while(!ok&&tries<300);
 // 配る順番は「あなた→CPU1→CPU2→CPU3」を7周
  let opening;const openingActions=["SKIP","REV","D2","W","W4"];do{opening=deck.pop();if(openingActions.includes(opening.value))deck.unshift(opening)}while(openingActions.includes(opening.value));
 pile.push(opening);activeColor=opening.color;turn=0;direction=1;finished=false;waitingColor=false;waitingEffectCard=null;drawnCardIndex=null;humanUnoPending=false;hasDrawn=false;isDealing=true;
 $("setup").style.display="none";$("dealLayer").innerHTML="";render();setStatus("カードを配っています…");
 animateDeal();
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function animateDeal(){
 const handTargets=Array.from($("hand").querySelectorAll(".handcard"));
 const cpuPanels=Array.from($("players").querySelectorAll(".player")).slice(0,playerCount-1);
 const cpuTargets=cpuPanels.map(panel=>Array.from(panel.querySelectorAll(".backstack .back")));
 handTargets.forEach(el=>el.classList.add("deal-hidden"));cpuTargets.flat().forEach(el=>el.classList.add("deal-hidden"));
 const source=$("drawPile").getBoundingClientRect();const sx=source.left+source.width/2,sy=source.top+source.height/2;
 const flights=[];
 for(let round=0;round<7;round++){
  for(let p=0;p<playerCount;p++){
   const target=p===0?handTargets[round]:cpuTargets[p-1]?.[round];
   if(!target)continue;
   const rect=target.getBoundingClientRect();const tx=rect.left+rect.width/2,ty=rect.top+rect.height/2;
   const flight=document.createElement("div");flight.className="deal-flight"+(p===0?"":" cpu-flight");$("dealLayer").appendChild(flight);
   const midX=(sx+tx)/2+(Math.random()-.5)*25;const midY=(sy+ty)/2-48-Math.random()*28;const spin=(Math.random()-.5)*34;
   const animation=flight.animate([
    {left:sx+"px",top:sy+"px",transform:`translate(-50%,-50%) rotate(${spin}deg) scale(.55)`,opacity:0,offset:0},
    {left:midX+"px",top:midY+"px",transform:`translate(-50%,-50%) rotate(${spin*.55}deg) scale(1.08)`,opacity:1,offset:.55},
    {left:tx+"px",top:ty+"px",transform:`translate(-50%,-50%) rotate(${spin*.12}deg) scale(.92)`,opacity:1,offset:1}
   ],{duration:490,easing:"cubic-bezier(.2,.72,.2,1)",fill:"forwards"});
   flights.push(animation.finished.then(()=>{target.classList.remove("deal-hidden");flight.remove()}).catch(()=>{flight.remove()}));
   await wait(72);
  }
 }
 await Promise.all(flights);isDealing=false;if(window.ONL){const s=pendingSnap;pendingSnap=null;render();setOnlineStatus(prevSnap);if(s)onlineApply(s);return}render();setStatus("あなたの番です。色か数字を合わせてカードを出そう！");
}
const AV=["","🤖","🐱","🦊","🐼","🐸","🐧","🦁","🐙","🐯"],AVH=["","🙂","😄","😎","🤠","🥳","😺","🦊","🐼","🐸"],HEX={red:"#ed2939",blue:"#1675d1",yellow:"#f5c400",green:"#25c26a"};let pendingFly=null;
function grabFrom(p,i){const el=p===0?$("hand").children[i]:$("players").children[p-1];if(!el)return;const r=el.getBoundingClientRect();pendingFly={x:r.left+r.width/2,y:r.top+r.height/2,r:p===0?0:(Math.random()-.5)*50,s:p===0?.76:.5}}
function renderPile(){const t=$("topCard");t.innerHTML="";pile.slice(-4).forEach((c,k,a)=>{if(c.rot===undefined)c.rot=(Math.random()-.5)*30;const n=cardNode(c);n.style.cssText=`position:absolute;left:0;top:0;transform:rotate(${c.rot}deg)`;const last=k===a.length-1;if(!last)n.style.filter="brightness(.7)";t.appendChild(n);if(last&&pendingFly){const f=pendingFly;pendingFly=null;n.style.zIndex=5;const b=n.getBoundingClientRect(),dx=f.x-(b.left+b.width/2),dy=f.y-(b.top+b.height/2);n.animate([{transform:`translate(${dx}px,${dy}px) rotate(${f.r+220}deg) scale(${f.s})`},{transform:`translate(${dx*.3}px,${dy*.3-50}px) rotate(${c.rot*3}deg) scale(1.25)`,offset:.6},{transform:`translate(0,0) rotate(${c.rot}deg) scale(1)`}],{duration:540,easing:"cubic-bezier(.2,.8,.25,1)"})}})}
function flyCards(p,n){const s=$("drawPile").getBoundingClientRect(),el=p===0?$("hand"):$("players").children[p-1];if(!el)return;const r=el.getBoundingClientRect(),sx=s.left+s.width/2,sy=s.top+s.height/2,tx=r.left+r.width/2,ty=r.top+r.height/2;for(let k=0;k<n;k++){const f=document.createElement("div");f.className="deal-flight"+(p===0?"":" cpu-flight");$("dealLayer").appendChild(f);f.animate([{left:sx+"px",top:sy+"px",transform:"translate(-50%,-50%) scale(.9)",opacity:1},{left:tx+"px",top:ty+"px",transform:`translate(-50%,-50%) rotate(${(Math.random()-.5)*60}deg) scale(.8)`,opacity:.3}],{duration:520,delay:k*130,easing:"cubic-bezier(.3,.7,.3,1)",fill:"both"}).finished.then(()=>f.remove()).catch(()=>f.remove())}}
function fxText(t,col){const d=document.createElement("div");d.className="fxt";d.textContent=t;d.style.color=col;$("fx").appendChild(d);d.animate([{transform:"translate(-50%,-50%) scale(.2) rotate(-12deg)",opacity:0},{transform:"translate(-50%,-50%) scale(1.25) rotate(4deg)",opacity:1,offset:.3},{transform:"translate(-50%,-80%) scale(1)",opacity:0}],{duration:1100,easing:"ease-out"}).finished.then(()=>d.remove())}
function showFx(c,n=1){const m={SKIP:"スキップ！",REV:"リバース！",D2:"+2 !",W4:"+4 !!",W:"ワイルド！"}[c.value];if(m)fxText(m+(n>1?" ×"+n:""),HEX[c.color==="wild"?activeColor:c.color])}
function confetti(){for(let i=0;i<90;i++){const d=document.createElement("i");d.className="cf";d.style.cssText=`left:${Math.random()*100}vw;background:${Object.values(HEX)[i%4]}`;document.body.appendChild(d);d.animate([{transform:"translateY(-10vh) rotate(0)"},{transform:`translateY(110vh) translateX(${(Math.random()-.5)*200}px) rotate(${Math.random()*900}deg)`}],{duration:2200+Math.random()*2200,delay:Math.random()*900,easing:"ease-in"}).finished.then(()=>d.remove())}}
function cpuColor(p){if(difficulty==="easy")return COLORS[Math.floor(Math.random()*4)];const n={red:0,blue:0,yellow:0,green:0};hands[p].forEach(x=>{if(x.color!=="wild")n[x.color]++});const b=Math.max(...COLORS.map(k=>n[k]));let o=COLORS.filter(k=>n[k]===b&&k!==activeColor);if(!o.length)o=COLORS.filter(k=>k!==activeColor);return o[Math.floor(Math.random()*o.length)]}
function setStatus(s){$("status").textContent=s}
function render(){const players=$("players");players.innerHTML="";for(let p=1;p<playerCount;p++){let el=document.createElement("div");el.className="player"+(turn===p?" active":"");el.innerHTML=`<div class="av">${window.ONL?AVH[p%AVH.length]:AV[p%AV.length]}</div><div class="nm">${PN(p)}</div><div class="count">${hands[p].length}枚</div><div class="backstack">${Array(Math.min(7,hands[p].length)).fill('<div class="back"></div>').join("")}</div>`;players.appendChild(el)}let you=document.createElement("div");you.className="player"+(turn===0?" active":"");you.innerHTML=`<div class="av">😎</div><div class="nm">あなた</div><div class="count">${hands[0].length}枚</div>`;players.appendChild(you);
renderPile();let h=$("hand");h.innerHTML="";hands[0].forEach((c,i)=>{let el=cardNode(c,true);el.style.setProperty("--r",((i-(hands[0].length-1)/2)*2.2)+"deg");let drawnMatch=ruleMode==="local"&&hasDrawn&&drawnCardIndex!==i&&hands[0][drawnCardIndex]&&c.value===hands[0][drawnCardIndex].value;let blocked=awaiting||finished||isDealing||turn!==0||waitingColor||humanUnoPending||(hasDrawn&&drawnCardIndex!==i&&!drawnMatch);if(sel.length){const first=hands[0][sel[0]];if(c.value!==first.value&&!(ruleMode==="local"&&pendingDraw>0&&["D2","W4"].includes(c.value)&&["D2","W4"].includes(first.value)))blocked=true}else if(!canPlay(c)&&!(ruleMode==="local"&&hands[0].some((x,k)=>k!==i&&x.value===c.value&&canPlay(x))))blocked=true; if(blocked)el.classList.add("disabled");else{el.classList.add("playable");if(sel.includes(i))el.classList.add("sel");el.onclick=()=>pick(i)}h.appendChild(el)});
$("drawBtn").disabled=awaiting||finished||isDealing||turn!==0||waitingColor||humanUnoPending||hasDrawn||(ruleMode==="local"&&pendingDraw===0&&hands[0].some(c=>canPlay(c)));$("passBtn").disabled=awaiting||finished||isDealing||turn!==0||waitingColor||humanUnoPending||!hasDrawn||ruleMode==="local";$("unoBtn").disabled=window.ONL?(finished||isDealing||!ONL.unoPending||ONL.unoPending!==ONL.myId):(finished||isDealing||turn!==0||!humanUnoPending);$("unoBtn").classList.toggle("armed",!!(window.ONL&&unoArmed));$("colorChoice").style.display=waitingColor?"flex":"none";$("dir").textContent=direction===1?"↻":"↺";$("center").style.setProperty("--ac",HEX[activeColor]||"#fff");$("playBtn").style.display=sel.length?"":"none";$("playBtn").textContent=`これで出す（${sel.length}枚）`;if(sel.length)$("drawBtn").disabled=true;}
function finish(p){finished=true;clearTimeout(unoTimer);render();
 if(window.ONL){const r=ONL.result||{},sc=(r.scores&&r.scores[ONL.myId])||0;
  $("headline").textContent=p===0?"🎉 勝利！":"😵 "+PN(p)+"の勝ち";
  $("message").textContent=p===0?(r.reason==="forfeit"?"ほかのプレイヤーが全員退出しました":"手札をすべて出し切った！"+(sc?" スコア "+sc+"点":"")):"次は勝てるはず！";
  $("again").textContent="もう一度さがす";$("overlay").style.display="flex";setStatus("ゲーム終了");if(p===0)confetti();return}
 $("again").textContent="もう一度遊ぶ";
 $("headline").textContent=p===0?"🎉 勝利！":"😵 "+PN(p)+"の勝ち";$("message").textContent=p===0?"手札をすべて出し切った！":"次は勝てるはず！";$("overlay").style.display="flex";setStatus("ゲーム終了");if(p===0){confetti();reportScore()}else recordGame(false)}
function applyColorAndEffect(c,p,selected){if(c.color==="wild"){activeColor=selected||COLORS[Math.floor(Math.random()*4)]}else activeColor=c.color;
let skip=0,extra=0;if(c.value==="SKIP")skip=1;if(c.value==="REV"){direction*=-1;if(hands.length===2)skip=1}if(c.value==="D2"){extra=2;skip=1}if(c.value==="W4"){extra=4;skip=1}
return {skip,extra}}
function pick(i){if(finished||isDealing||turn!==0||waitingColor||humanUnoPending)return;const c=hands[0][i];if(!c)return;if(window.ONL)return onlinePick(i);if(ruleMode!=="local"){if(canPlay(c))play(0,[i]);return}
 const isStackCard=x=>pendingDraw>0&&["D2","W4"].includes(x.value);
 if(sel.length){if(sel.includes(i))sel=sel.filter(x=>x!==i);else{const first=hands[0][sel[0]];if(c.value===first.value||(isStackCard(c)&&isStackCard(first)))sel.push(i)}if(sel.length&&!canPlay(hands[0][sel[0]]))sel=[];render();return}
 if(!canPlay(c)){const j=hands[0].findIndex((x,k)=>k!==i&&(x.value===c.value||(isStackCard(x)&&isStackCard(c)))&&canPlay(x));if(j<0||hasDrawn)return;sel=[j,i];render();setStatus("同じ数字をまとめて出せるよ。「出す」を押してね");return}
 const same=hands[0].some((x,j)=>j!==i&&(x.value===c.value||(isStackCard(x)&&isStackCard(c))));
 if(!same){play(0,[i]);return}sel=[i];render();setStatus("同じ数字、または＋2／＋4を追加で選べます。「出す」を押してね")}
function play(p,idxs,selected){if(finished||p!==turn)return;if(!Array.isArray(idxs))idxs=[idxs];if(ruleMode!=="local"&&idxs.length>1)return;const first=hands[p][idxs[0]];if(!first||!canPlay(first))return;const cards=idxs.map(i=>hands[p][i]);if(cards.some(c=>!c||!(c.value===first.value||(ruleMode==="local"&&pendingDraw>0&&["D2","W4"].includes(c.value)&&["D2","W4"].includes(first.value)))))return;
grabFrom(p,idxs[idxs.length-1]);[...idxs].sort((a,b)=>b-a).forEach(i=>hands[p].splice(i,1));cards.forEach(c=>pile.push(c));sel=[];
 if(cards[0].color==="wild"&&!selected&&p===0){waitingColor=true;waitingEffectCard=cards;render();setStatus("色を選んでください");return}
 finishPlay(p,cards,selected)}
function finishPlay(p,cards,selected){let skip=0,extra=0;cards.forEach(c=>{const e=applyColorAndEffect(c,p,selected);if(c.value==="D2"||c.value==="W4"){extra+=e.extra;skip=1}else skip+=e.skip});
 showFx(cards[0],cards.length);
 let actionPenalty=false;if(hands[p].length===0){const actionCard=cards.some(c=>["SKIP","REV","D2","W4","W"].includes(c.value));if(ruleMode==="local"&&actionCard){for(let k=0;k<2;k++){const d=take();if(d)hands[p].push(d)}flyCards(p,2);actionPenalty=true;setStatus("アクションカードでは上がれません。2枚引いて続行！")}else{finish(p);return}}
 if(extra&&ruleMode==="local"){pendingDraw+=extra;skip=0}else if(extra){const t=(p+direction+playerCount)%playerCount;for(let k=0;k<extra;k++){const d=take();if(d)hands[t].push(d)}flyCards(t,extra)}
 hasDrawn=false;drawnCardIndex=null;pendingSkip=skip;
 if(p===0&&hands[0].length===1){humanUnoPending=true;render();setStatus("残り1枚！ UNOボタンを押して宣言（3秒以内）");clearTimeout(unoTimer);unoTimer=setTimeout(penaltyUNO,3000);return}
 if(p!==0&&hands[p].length===1){fxText("UNO!","#ffd65a")}
 render();setStatus(JPN[activeColor]+"に変更"+(cards.length>1?"（"+cards.length+"枚同時！）":"")+(actionPenalty?"。2枚引いてゲーム続行":"")+(extra?(ruleMode==="local"?"。＋"+extra+"（重ね出し可）":"。次のプレイヤーが"+extra+"枚引く"):""));setTimeout(()=>advance(skip),650)}
$("colorChoice").querySelectorAll("button").forEach(b=>b.onclick=()=>{if(!waitingColor||turn!==0)return;if(window.ONL){waitingColor=false;const ids=onlineWildCardIds.slice();onlineWildCardIds=[];onlineWildIdx=-1;render();sendPlayCards(ids,b.dataset.color);return}waitingColor=false;const cs=waitingEffectCard;waitingEffectCard=null;finishPlay(0,cs,b.dataset.color)});
$("playBtn").onclick=()=>{if(!sel.length||turn!==0||awaiting)return;const ix=[...sel];if(window.ONL){const cards=ix.map(i=>hands[0][i]).filter(Boolean),ids=cards.map(c=>c.id);if(!ids.length){sel=[];render();return}if(cards.some(c=>c.color==="wild")){sel=[];onlineWildCardIds=ids;waitingColor=true;render();setStatus("色を選んでください")}else{sendPlayCards(ids)}return}sel=[];play(0,ix)};
function cpuMulti(p,idx){if(ruleMode!=="local")return[idx];const c=hands[p][idx];if(!c)return[idx];const same=hands[p].map((x,k)=>k).filter(k=>k!==idx&&(hands[p][k].value===c.value||(pendingDraw>0&&["D2","W4"].includes(hands[p][k].value)&&["D2","W4"].includes(c.value))));return(!same.length||difficulty==="easy"||Math.random()<.4)?[idx]:[idx,...same]}
function penaltyUNO(){if(!humanUnoPending)return;humanUnoPending=false;for(let i=0;i<2;i++){let c=take();if(c)hands[0].push(c)}flyCards(0,2);render();setStatus("UNO宣言忘れ！2枚ペナルティ");setTimeout(()=>advance(pendingSkip),900)}
$("unoBtn").onclick=()=>{if(window.ONL){if(ONL.unoPending===ONL.myId&&!finished&&!isDealing){UnoOnline.act({type:"uno"});return}return}if(!humanUnoPending)return;clearTimeout(unoTimer);humanUnoPending=false;render();setStatus("UNO! 宣言成功");fxText("UNO!","#ffd65a");setTimeout(()=>advance(pendingSkip),650)};
function advance(skip=0){if(finished)return;turn=(turn+direction*(1+skip)+playerCount*playerCount)%playerCount;hasDrawn=false;drawnCardIndex=null;render();pubOnline();if(turn===0){setStatus("あなたの番です");}else{setStatus(`${PN(turn)} の番…`);if(!window.ONL)setTimeout(cpuTurn,800)}}
function nextTurn(){advance(0)}
function chooseCPUCard(p){let playable=hands[p].map((c,i)=>({c,i})).filter(x=>canPlay(x.c));if(!playable.length)return -1;if(difficulty==="easy")return playable[Math.floor(Math.random()*playable.length)].i;
if(difficulty==="normal"){return playable[Math.floor(Math.random()*playable.length)].i}
let opponentSmallest=Math.min(...hands.filter((h,i)=>i!==p).map(h=>h.length));let scored=playable.map(({c,i})=>{let score=0;if(c.value==="W4")score+=5;if(c.value==="D2")score+=4;if(c.value==="SKIP")score+=3;if(c.value==="REV")score+=2;if(c.color===activeColor)score+=1;let colorCount=hands[p].filter(x=>x.color===c.color).length;score-=colorCount*.25;if(hands[p].length===2)score+=4;if(opponentSmallest<=2&&["D2","W4","SKIP"].includes(c.value))score+=3;return {i,score}});scored.sort((a,b)=>b.score-a.score);return scored[0].i}
function cpuTurn(){if(finished||turn===0||window.ONL)return;const p=turn;let idx=chooseCPUCard(p);if(idx===-1){let d=null;if(ruleMode==="local"&&pendingDraw>0){const count=pendingDraw;pendingDraw=0;for(let k=0;k<count;k++){d=take();if(d)hands[p].push(d)}flyCards(p,count);render();setStatus(`CPU ${p} が＋カードの分を引きました。続けてプレイします`);setTimeout(cpuTurn,700);return}else if(ruleMode==="local"){let count=0;do{d=take();if(d){hands[p].push(d);count++}}while(d&&!canPlay(d)&&count<108);if(d&&canPlay(d)){flyCards(p,count);idx=hands[p].length-1}else{if(count)flyCards(p,count);render();setStatus(`CPU ${p} は出せるカードがなく、${count}枚引いてパス`);setTimeout(nextTurn,700);return}}else{d=take();if(d){hands[p].push(d);flyCards(p,1)}idx=d&&canPlay(d)?hands[p].length-1:-1;if(idx<0){render();setStatus(`CPU ${p} はカードを引いてパス`);setTimeout(nextTurn,700);return}}}let c=hands[p][idx];let choose=c.color==="wild"?cpuColor(p):undefined;setStatus(`CPU ${p} がカードを出した`);setTimeout(()=>play(p,cpuMulti(p,idx),choose),450)}
$("drawBtn").onclick=()=>{if(finished||turn!==0||waitingColor||humanUnoPending||hasDrawn)return;if(window.ONL){UnoOnline.act({type:"draw"});return}if(ruleMode==="local"&&pendingDraw>0){const count=pendingDraw;pendingDraw=0;for(let k=0;k<count;k++){const d=take();if(d)hands[0].push(d)}flyCards(0,count);render();pubOnline();setStatus(count+"枚引きました。あなたのターンです。続けてプレイできます");return}if(ruleMode==="local"){let c=null,count=0;do{c=take();if(c){hands[0].push(c);count++}}while(c&&!canPlay(c)&&count<108);if(count)flyCards(0,count);if(c&&canPlay(c)){hasDrawn=true;drawnCardIndex=hands[0].length-1;render();pubOnline();setStatus("出せるカードを引きました。そのカードを出してください")}else{render();pubOnline();setStatus("出せるカードがありません。ターン終了");setTimeout(nextTurn,700)}return}let c=take();if(!c){setStatus("山札がありません");return}hands[0].push(c);flyCards(0,1);hasDrawn=true;drawnCardIndex=hands[0].length-1;render();pubOnline();if(canPlay(c))setStatus("引いたカードを出すか、パスできます");else{setStatus("カードを引きました。パスします");setTimeout(nextTurn,700)}};
$("passBtn").onclick=()=>{if(window.ONL){if(hasDrawn&&turn===0&&!finished)UnoOnline.act({type:"pass"});return}if(hasDrawn&&turn===0&&!finished){hasDrawn=false;drawnCardIndex=null;setStatus("ターン終了");setTimeout(nextTurn,500)}};$("drawPile").onclick=()=>$("drawBtn").click();
$("restart").onclick=()=>{if(window.ONL){UnoOnline.afterGame("home");return}start()};$("again").onclick=()=>{if(window.ONL){UnoOnline.afterGame("again");return}finished=false;$("overlay").style.display="none";playerCount=selectedPlayers;difficulty=selectedDifficulty;ruleMode=selectedRule;beginGame()};$("homeBtn").onclick=()=>{if(window.ONL){UnoOnline.afterGame("home");return}$("overlay").style.display="none";start()};
let selectedPlayers=4,selectedDifficulty="normal",selectedRule="official";
function setSelectedRule(value){
 selectedRule=value==="local"?"local":"official";ruleMode=selectedRule;
 const description=selectedRule==="local"?"ローカルルール：同じ数字の複数出し、＋2／＋4の重ね出し、出せるまで引くルールです。アクションカードで上がると2枚引きます。":"公式ルール：1枚ずつ出し、＋2・＋4の重ね出しはできません。";
 $("ruleChoices").querySelectorAll("button").forEach(button=>button.classList.toggle("selected",button.dataset.rule===selectedRule));
 $("ruleDescription").textContent=description;
 document.querySelectorAll("[data-online-rule]").forEach(button=>{const active=button.dataset.onlineRule===selectedRule;button.classList.toggle("selected",active);button.setAttribute("aria-pressed",String(active))});
 const onlineDescription=selectedRule==="local"?"ローカルルール：同じ数字の複数出し、＋2／＋4の重ね出し、出せるまで引くルールです。":"公式ルール：1枚ずつ出し、＋2・＋4の重ね出しはできません。";
 ["onlineRuleDescription","roomRuleDescription"].forEach(id=>{const node=$(id);if(node)node.textContent=onlineDescription;});
}
setSelectedRule(selectedRule);
$("playerChoices").querySelectorAll("button").forEach(b=>b.onclick=()=>{selectedPlayers=Number(b.dataset.players);$("playerChoices").querySelectorAll("button").forEach(x=>x.classList.remove("selected"));b.classList.add("selected")});
$("difficultyChoices").querySelectorAll("button").forEach(b=>b.onclick=()=>{selectedDifficulty=b.dataset.difficulty;$("difficultyChoices").querySelectorAll("button").forEach(x=>x.classList.remove("selected"));b.classList.add("selected")});
$("ruleChoices").querySelectorAll("button").forEach(b=>b.onclick=()=>setSelectedRule(b.dataset.rule));
$("startGame").onclick=()=>{playerCount=selectedPlayers;difficulty=selectedDifficulty;ruleMode=selectedRule;pendingDraw=0;beginGame()};
const CP=c=>/^\d$/.test(c.value)?+c.value:c.color==="wild"?50:20;
function calcScore(){let t=0;hands.forEach((hd,i)=>{if(i)hd.forEach(c=>t+=CP(c))});return Math.round((t+50)*({easy:1,normal:2,hard:3}[difficulty]||2))}
let KG=null,stats={games:0,wins:0,best:0};
const showStats=()=>{const e=$("stats");if(e)e.textContent=KG&&stats.games?`🏆 ベスト ${stats.best}点 ・ ${stats.wins}勝 / ${stats.games}戦`:""};
window.KGReady=(async()=>{try{if(!window.KuroGames)return;const ini=await KuroGames.init({gameId:"faa155cb-2143-4361-9a96-dc759d334e46"});KG=KuroGames;window.KGFeatures=(ini&&ini.features)||{};
 const r=(window.KGFeatures||{}).cloudSave===false?null:await KG.save.get("stats"),v=r&&typeof r==="object"&&"value" in r?r.value:r;if(v&&typeof v==="object")stats={...stats,...v};showStats()}catch(e){console.warn("KuroGames",e)}})();
async function recordGame(win,score=0){stats.games++;if(win){stats.wins++;stats.best=Math.max(stats.best,score)}
 try{if(KG&&(window.KGFeatures||{}).cloudSave!==false)await KG.save.set("stats",stats)}catch(e){console.warn(e)}showStats()}
async function reportScore(){const sc=calcScore();$("message").textContent="手札をすべて出し切った！";await recordGame(true,sc);
 try{if(KG&&(window.KGFeatures||{}).ranking!==false){await KG.ranking.submit(1,{mode:"wins-solo",submissionId:(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random()),metadata:{metric:"wins",source:"unon-solo",difficulty,players:playerCount}});$("message").textContent+=" 🏆勝利数ランキングに登録しました"}}catch(e){
   const reason=String(e&&e.message||"");
   if(reason.includes("サーバー検証方式への移行中")){
    $("message").textContent+=" CPUひとり用の勝利数ランキングはサーバー検証対応中です。オンライン対戦の勝利数は登録できます。";
   }else if(reason.includes("CPU最強設定のみ")){
    $("message").textContent+=" 🏆ランキング対象はCPU最強の「つよい」のみです";
   }
   console.warn(e);
  }}
function PN(p){return window.ONL?(ONL.names[p]||"プレイヤー"):"CPU "+p}
function pubOnline(){}   // 旧方式の名残（サーバー方式では端末から状態を送らない）

// ===== オンライン対戦: サーバーの状態(snap)を画面に反映する =====
function mapSnap(snap){
 const pub=snap.public,priv=snap.private||{hand:[],drawn:null},n=pub.players.length;setSelectedRule(pub.ruleMode==="local"?"local":"official");if(window.ONL)ONL.unoPending=pub.unoPending||null;
 let mi=pub.players.findIndex(p=>p.userId===ONL.myId);if(mi<0)mi=0;
 const order=Array.from({length:n},(_,k)=>pub.players[(mi+k)%n]);
 playerCount=n;
 hands=order.map((p,k)=>k===0?(priv.hand||[]).slice():Array.from({length:p.handCount},()=>({color:"back",value:""})));
 const tp=pub.top;if(tp&&(!pile.length||pile[pile.length-1].id!==tp.id)){pile.push({...tp});if(pile.length>6)pile.shift()}
 const ti=pub.players.findIndex(p=>p.userId===pub.turn);turn=ti<0?0:(ti-mi+n)%n;
 direction=pub.direction;activeColor=pub.activeColor;pendingDraw=Math.max(0,Math.floor(Number(pub.pendingDraw)||0));
 hasDrawn=!!pub.drawnPending&&turn===0;drawnCardIndex=null;
 if(hasDrawn){drawnCardIndex=hands[0].findIndex(c=>c.id===priv.drawn);if(drawnCardIndex<0)hasDrawn=false}
 ONL.names=order.map(p=>p.name);ONL.order=order;
 return{order,mi}}
function setOnlineStatus(snap,ev){
 const evs=(snap&&snap.events)||[];let pre="";
 if(evs.some(e=>e.type==="uno-penalty"))pre="UNO宣言忘れ！2枚ペナルティ。";
 else if(evs.some(e=>e.type==="leave"))pre="プレイヤーが退出しました。";
 if(window.ONL&&snap&&snap.public&&snap.public.unoPending===ONL.myId){setStatus("UNO! を宣言してください！");return}
 if(finished)return;
 const mine=turn===0?(hasDrawn?(ruleMode==="local"?"引いたカードを出してください":"引いたカードを出すか、パスできます"):(ruleMode==="local"&&pendingDraw>0?`＋カードを重ねるか、${pendingDraw}枚引いて続行できます`:"あなたの番です")):`${PN(turn)} の番…`;
 setStatus(pre+mine)}
function onlinePick(i){
 const c=hands[0][i];if(!c||awaiting)return;
 if(ruleMode!=="local"){
  if(!canPlay(c)||(hasDrawn&&i!==drawnCardIndex))return;
  if(c.color==="wild"){onlineWildCardIds=[c.id];waitingColor=true;render();setStatus("色を選んでください");return}
  sendPlayCards([c.id]);return;
 }
 const plus=x=>!!x&&(x.value==="D2"||x.value==="W4");
 const compatible=(a,b)=>!!a&&!!b&&(a.value===b.value||(pendingDraw>0&&plus(a)&&plus(b)));
 const drawn=hasDrawn?hands[0][drawnCardIndex]:null;
 const allowedByDraw=idx=>!hasDrawn||idx===drawnCardIndex||!!(drawn&&hands[0][idx]&&hands[0][idx].value===drawn.value);
 if(sel.length){
  if(sel.includes(i)){
   if(hasDrawn&&i===drawnCardIndex&&sel.length>1)return;
   const next=sel.filter(k=>k!==i);
   if(!next.length)sel=[];
   else{
    const anchor=hasDrawn&&next.includes(drawnCardIndex)?drawnCardIndex:next.find(k=>canPlay(hands[0][k]));
    sel=anchor===undefined?[]:[anchor,...next.filter(k=>k!==anchor)];
   }
  }else{
   const first=hands[0][sel[0]];
   if(!allowedByDraw(i)||!compatible(first,c))return;
   sel.push(i);
  }
  render();
  setStatus(sel.length?`同じ数字・記号、または重ね出しできる＋カードを選択中（${sel.length}枚）。「出す」を押してください`:"カードを選んでください");
  return;
 }
 let anchor=i;
 if(hasDrawn){if(!drawn||!allowedByDraw(i))return;anchor=drawnCardIndex}
 else if(!canPlay(c)){
  anchor=hands[0].findIndex((x,k)=>k!==i&&x&&x.value===c.value&&canPlay(x));
  if(anchor<0)return;
 }
 const first=hands[0][anchor];if(!first||!canPlay(first))return;
 const group=[anchor];
 for(let k=0;k<hands[0].length;k++){
  if(k===anchor||!allowedByDraw(k))continue;
  if(compatible(first,hands[0][k]))group.push(k);
 }
 if(group.length>1){sel=hasDrawn?(i===anchor?[anchor]:[anchor,i]):(anchor===i?[i]:[anchor,i]);render();setStatus("同じ数字・記号、または＋カードを追加選択できます。「出す」を押してください");return}
 if(first.color==="wild"){onlineWildCardIds=[first.id];waitingColor=true;render();setStatus("色を選んでください");return}
 sendPlayCards([first.id]);
}
function sendPlayCards(cardIds,color){
 const ids=(Array.isArray(cardIds)?cardIds:[]).filter(id=>typeof id==="string");
 if(!ids.length||ids.length>12)return;
 const action={type:"play",cardIds:ids};if(color)action.color=color;
 unoArmed=false;lastPlayIdx=hands[0].findIndex(card=>card.id===ids[ids.length-1]);UnoOnline.act(action);
}
// 最小応答（private/name 省略）を補完する
function normalize(snap){
 const pub=snap.public;if(!pub||!pub.players)return snap;
 const nm=new Map(((window.ONL&&ONL.order)||[]).map(p=>[p.userId,p.name]));
 pub.players.forEach(p=>{if(p.name==null)p.name=nm.get(p.userId)||"プレイヤー"});
 if(!snap.private)snap.private={hand:(hands[0]||[]).filter(c=>c.color!=="pending"),drawn:null};
 return snap}
function bumpPrev(uid,d){if(!prevSnap||!prevSnap.public)return;prevSnap={...prevSnap,public:{...prevSnap.public,players:prevSnap.public.players.map(p=>p.userId===uid?{...p,handCount:p.handCount+d}:p)}}}
// 楽観的更新：サーバー応答を待たずに自分の操作を画面へ反映（確定はサーバーの状態で上書き）
function optimistic(a){
 if(!window.ONL||finished||isDealing||turn!==0||awaiting||waitingColor)return null;
 const n=hands.length,save={hands:hands.map(h=>h.slice()),pile:pile.slice(),turn,direction,activeColor,hasDrawn,drawnCardIndex,pendingDraw,sel:sel.slice(),prev:prevSnap};
 const undo=()=>{hands=save.hands;pile=save.pile;turn=save.turn;direction=save.direction;activeColor=save.activeColor;hasDrawn=save.hasDrawn;drawnCardIndex=save.drawnCardIndex;pendingDraw=save.pendingDraw;sel=save.sel;prevSnap=save.prev;awaiting=false;render()};
 if(a.type==="draw"){
  awaiting=true;
  if(ruleMode==="local"){render();setStatus("ローカルルールのドローを処理しています…")}
  else{hands[0].push({id:"?"+Date.now(),color:"pending",value:""});flyCards(0,1);bumpPrev(ONL.myId,1);render();setStatus("カードを引いています…")}}
 else if(a.type==="pass"){
  awaiting=true;hasDrawn=false;drawnCardIndex=null;turn=(turn+direction+n)%n;render();setStatus(`${PN(turn)} の番…`)}
 else if(a.type==="play"){
  if(Array.isArray(a.cardIds)&&a.cardIds.length>1){awaiting=true;sel=[];render();setStatus("選択したカードをまとめて出しています…");return undo}
  const i=hands[0].findIndex(c=>c.id===a.cardIds[0]);if(i<0)return null;
  const c=hands[0][i];awaiting=true;
  grabFrom(0,i);hands[0].splice(i,1);pile.push({...c});if(pile.length>6)pile.shift();
  activeColor=c.color==="wild"?a.color:c.color;
  let skip=0,extra=0;
  if(c.value==="SKIP")skip=1;else if(c.value==="REV"){direction*=-1;if(n===2)skip=1}else if(c.value==="D2"){extra=2;skip=1}else if(c.value==="W4"){extra=4;skip=1}
  hasDrawn=false;drawnCardIndex=null;sel=[];
  if(hands[0].length){   // 上がりの確定はサーバーに任せる
   if(extra){if(ruleMode==="local")pendingDraw+=extra;else{const t=((direction%n)+n)%n,o=ONL.order&&ONL.order[t];for(let k=0;k<extra;k++)hands[t].push({color:"back",value:""});flyCards(t,extra);if(o)bumpPrev(o.userId,extra)}}
   turn=(((turn+direction*(1+skip))%n)+n)%n}
  render();showFx(c);if(hands[0].length)setStatus(turn===0?"あなたの番です":`${PN(turn)} の番…`)}
 else return null;
 return undo}
function onlineApply(snap,fromDeal){
 if(!window.ONL)return;
 snap=normalize(snap);awaiting=false;
 if(isDealing){pendingSnap=snap;return}
 const pub=snap.public,old=new Map(((prevSnap&&prevSnap.public&&prevSnap.public.players)||[]).map(p=>[p.userId,p.handCount])),oldTop=pile.length?pile[pile.length-1].id:null,prevTurnUser=prevSnap&&prevSnap.public?prevSnap.public.turn:null;
 const evs=snap.events||[],playEv=evs.filter(e=>e.type==="play").slice(-1)[0];
 const oldIdx=pile.length;                          // 先に取り札の位置を控える
 const {order,mi}=mapSnap(snap);
 const topChanged=pile.length&&pile[pile.length-1].id!==oldTop;
 if(topChanged){const by=playEv?playEv.by:prevTurnUser,rel=order.findIndex(p=>p.userId===by);
  if(rel>0)grabFrom(rel,0);else if(rel===0&&lastPlayIdx>=0)grabFrom(0,lastPlayIdx)}
 lastPlayIdx=-1;
 sel=[];waitingColor=false;onlineWildCardIds=[];humanUnoPending=false;finished=false;$("overlay").style.display="none";$("setup").style.display="none";
 render();
 order.forEach((p,k)=>{const was=old.get(p.userId);if(was!==undefined&&p.handCount>was)flyCards(k,p.handCount-was)});
 if(topChanged)showFx(pile[pile.length-1]);
 if(evs.some(e=>e.type==="uno"))fxText("UNO!","#ffd65a");
 prevSnap=snap;ONL.result=pub.result||null;ONL.unoPending=pub.unoPending||null;
 if(pub.phase==="finished"&&pub.result){if(ONL.done)return;ONL.done=true;const w=order.findIndex(p=>p.userId===pub.result.winnerId);setTimeout(()=>finish(w<0?0:w),900);return}
 setOnlineStatus(snap)}
window.UnoEngine={
 home:()=>start(),
 getRuleMode:()=>selectedRule,
 setRuleMode:setSelectedRule,
 onlineStart:snap=>{
  document.body.classList.add("unon-online-match");
  window.ONL={names:[],myId:UnoOnline.myId,result:null,order:[],done:false};
  ruleMode=snap.public.ruleMode==="local"?"local":"official";difficulty="normal";sel=[];unoArmed=false;waitingColor=false;onlineWildCardIds=[];pendingDraw=0;pendingSnap=null;finished=false;humanUnoPending=false;hasDrawn=false;pile=[];
  $("setup").style.display="none";$("overlay").style.display="none";$("restart").textContent="⌂ ホームへ";
  mapSnap(snap);prevSnap=snap;
  if(snap.public.phase==="finished"){isDealing=false;render();onlineApply(snap);return}
  if(Number(snap.version)===0){isDealing=true;render();setStatus("カードを配っています…");animateDeal()}
  else{isDealing=false;render();setOnlineStatus(snap)}},
 onlineApply:snap=>onlineApply(snap),
 optimistic,
 myTurn:()=>!!window.ONL&&!finished&&!isDealing&&turn===0,
 settle:()=>{if(awaiting){awaiting=false;render()}},
 onlineNack:msg=>{setStatus(msg||"操作できませんでした");if(window.ONL)render()}};
$("onlineBtn").onclick=()=>UnoOnline.openHub("match");$("rankBtn").onclick=()=>UnoOnline.openHub("rank");UnoOnline.wire();
start();
})();

(function(){try{document.documentElement.style.overflowX='auto';document.body.style.overflowX='auto';document.querySelectorAll('img,video,svg,iframe').forEach(function(el){el.style.maxWidth='100%';});}catch(e){console.warn('KURO responsive fit',e);}})();