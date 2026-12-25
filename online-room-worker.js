// KURO Games realtime Worker — production target: kurogame Cloudflare account.
// WebSocket room membership is authorized exclusively by KURO GAME ONLINE D1.
const encoder = new TextEncoder();
import { adaptUnoSnapshot, chooseUnoAction, createSeededRandom } from "./kuro-ai/index.mjs";
import { KURO_AI_PLAYER_ID } from "./kuro-ai/d1-runner.mjs";
import { readKuroAiRuntimeSettings, getKuroAiGameSettings, reserveKuroAiRoom, setKuroAiRoomStatus, releaseKuroAiRoom } from "./kuro-ai/runtime-config.mjs";
import { recordKuroAiRuntimeMetric, isKuroAiCircuitOpen } from "./kuro-ai/metrics.mjs";

const UNON_GAME_ID = "faa155cb-2143-4361-9a96-dc759d334e46";
const BLOCK_FPS_GAME_ID = "804a2b62-28e5-4e4a-a60e-f6c0386e819b";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_MESSAGE_BYTES = 32 * 1024;
const MAX_PLAYERS = 35;
const ROOM_IDLE_TTL_MS = 15 * 60 * 1000;

const UNON_RULES=(()=>{
const COLORS=["red","blue","yellow","green"],ACTIONS=["SKIP","REV","D2"];
const plus=c=>!!c&&["D2","W4"].includes(c.value);
function secureRng(){const b=new Uint32Array(1);globalThis.crypto.getRandomValues(b);return b[0]/4294967296}
function makeDeck(){const d=[];let n=0;const add=(color,value)=>d.push({id:"c"+n++,color,value});for(const c of COLORS){add(c,"0");for(let v=1;v<=9;v++){add(c,String(v));add(c,String(v))}for(const v of ACTIONS){add(c,v);add(c,v)}}for(let k=0;k<4;k++){add("wild","W");add("wild","W4")}return d}
function shuffle(a,rng){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function smooth(a,rng){shuffle(a,rng);for(let i=2;i<a.length;i++){const c=a[i].color;if(c!=="wild"&&a[i-1].color===c&&a[i-2].color===c){let j=i+1;while(j<a.length&&a[j].color===c)j++;if(j<a.length)[a[i],a[j]]=[a[j],a[i]]}}return a}
const points=c=>/^\d$/.test(c.value)?+c.value:c.color==="wild"?50:20,clone=o=>JSON.parse(JSON.stringify(o));
function createGame({players,rng=secureRng,scoreMultiplier=2,ruleMode="official"}){if(!Array.isArray(players)||players.length<2||players.length>4)throw new Error("players must be 2-4");if(new Set(players.map(p=>p.userId)).size!==players.length)throw new Error("duplicate userId");
 let deck,hands,tries=0;do{deck=smooth(makeDeck(),rng);hands=players.map(()=>[]);for(let r=0;r<7;r++)hands.forEach(h=>h.push(deck.pop()));tries++}while(tries<300&&!hands.every(h=>{const c={};h.forEach(x=>{if(x.color!=="wild")c[x.color]=(c[x.color]||0)+1});const v=Object.values(c);return v.length>=3&&Math.max(...v)<=4}));
 let opening,blocked=["SKIP","REV","D2","W","W4"],guard=0;do{opening=deck.pop();if(blocked.includes(opening.value))deck.unshift(opening);guard++}while(blocked.includes(opening.value)&&guard<deck.length);
 return{ver:1,version:0,phase:"playing",scoreMultiplier,ruleMode:ruleMode==="local"?"local":"official",players:players.map((p,i)=>({userId:p.userId,name:String(p.name||"プレイヤー").slice(0,8),hand:hands[i]})),deck,pile:[opening],turn:0,direction:1,activeColor:opening.color,pendingDraw:0,drawn:null,unoPending:null,challengePending:null}}
function take(s,rng){if(!s.deck.length&&s.pile.length>1){const top=s.pile.pop();s.deck=smooth(s.pile,rng);s.pile=[top]}return s.deck.pop()||null}
function give(s,idx,n,rng,ev){let k=0;for(;k<n;k++){const c=take(s,rng);if(!c)break;s.players[idx].hand.push(c)}if(k)ev.push({type:"draw",to:s.players[idx].userId,count:k});return k}
function advance(s,skip){const n=s.players.length;s.turn=(((s.turn+s.direction*(1+skip))%n)+n)%n;s.drawn=null}
function finish(s,wi,reason){s.phase="finished";let pts=0;s.players.forEach((p,i)=>{if(i!==wi)p.hand.forEach(c=>pts+=points(c))});const scores={};s.players.forEach(p=>scores[p.userId]=0);scores[s.players[wi].userId]=reason==="forfeit"?0:Math.round((pts+50)*s.scoreMultiplier);s.result={winnerId:s.players[wi].userId,scores,reason}}
function applyAction(state,actor,action,ctx={}){
 const rng=ctx.rng||secureRng,now=Number.isFinite(Number(ctx.now))?Number(ctx.now):Date.now();
 const fail=(code,error)=>({ok:false,code,error});
 if(!action||typeof action!=="object")return fail("BAD_ACTION","不正な操作です");
 if(state.phase!=="playing")return fail("GAME_OVER","ゲームは終了しています");
 const s=clone(state),idx=s.players.findIndex(p=>p.userId===actor);
 if(idx<0)return fail("NOT_PLAYER","参加者ではありません");
 const ev=[];
 const challenge=s.challengePending||null;

 // A pending Wild Draw Four belongs only to the player who received it.
 // They may accept the draw or challenge it; no other turn action can interrupt.
 if(challenge){
  if((action.type==="uno"||action.type==="uno_timeout")&&actor===challenge.offenderId){
   if(s.unoPending!==actor)return fail("NO_UNO_PENDING","UNO宣言の対象ではありません");
   s.unoPending=null;
   if(action.type==="uno")ev.push({type:"uno",who:actor});
   else{give(s,idx,2,rng,ev);ev.push({type:"uno-penalty",who:actor})}
   s.version++;
   return{ok:true,state:s,events:ev,result:s.result||null};
  }
  if(actor!==challenge.challengerId)return fail("W4_CHALLENGE_PENDING","W4のチャレンジ判定中です");
  if(now>Number(challenge.deadlineAt||0)&&action.type!=="challenge_timeout")return fail("W4_CHALLENGE_EXPIRED","W4のチャレンジ期限が過ぎています");
  if(action.type!=="challenge"&&action.type!=="draw"&&action.type!=="challenge_timeout")return fail("W4_CHALLENGE_REQUIRED","W4を受けるか、チャレンジしてください");
  const offenderIndex=s.players.findIndex(p=>p.userId===challenge.offenderId);
  if(offenderIndex<0)return fail("W4_OFFENDER_MISSING","W4を出したプレイヤーを確認できません");
  s.challengePending=null;
  s.drawn=null;
  if(action.type==="challenge"&&challenge.wasIllegal===true){
   const count=give(s,offenderIndex,4,rng,ev);
   s.unoPending=s.unoPending===challenge.offenderId?null:s.unoPending;
   ev.push({type:"w4-challenge-success",by:actor,against:challenge.offenderId,count});
   s.turn=idx;
  }else{
   const count=give(s,idx,action.type==="challenge"?6:4,rng,ev);
   ev.push({type:action.type==="challenge"?"w4-challenge-failed":"w4-accepted",by:actor,against:challenge.offenderId,count});
   if(s.players[offenderIndex].hand.length===0){
    finish(s,offenderIndex,"win");
    ev.push({type:"win",by:challenge.offenderId});
   }else{
    // The player who received the challenge penalty loses this turn.
    advance(s,1);
   }
  }
  s.version++;
  return{ok:true,state:s,events:ev,result:s.result||null};
 }

 if(s.unoPending&&action.type!=="uno"&&action.type!=="uno_timeout")return fail("UNO_WINDOW","UNO宣言の判定中です。3秒後に続行できます");
 if(action.type==="uno"||action.type==="uno_timeout"){
  if(s.unoPending!==actor)return fail("NO_UNO_PENDING","UNO宣言の対象ではありません");
  s.unoPending=null;
  if(action.type==="uno")ev.push({type:"uno",who:actor});
  else{give(s,idx,2,rng,ev);ev.push({type:"uno-penalty",who:actor})}
  s.version++;
  return{ok:true,state:s,events:ev,result:s.result||null};
 }
 if(action.type==="challenge")return fail("NO_W4_CHALLENGE","チャレンジできるW4がありません");
 if(idx!==s.turn)return fail("NOT_YOUR_TURN","あなたの番ではありません");
 const me=s.players[idx],n=s.players.length,top=()=>s.pile[s.pile.length-1];
 const can=c=>s.ruleMode==="local"&&s.pendingDraw>0?plus(c):(c.color==="wild"||c.color===s.activeColor||c.value===top().value);

 if(action.type==="draw"){
  if(s.drawn)return fail("ALREADY_DRAWN","すでにカードを引いています");
  if(s.ruleMode==="local"&&s.pendingDraw>0){
   const count=s.pendingDraw;s.pendingDraw=0;give(s,idx,count,rng,ev);ev.push({type:"stack-draw",to:actor,count});
  }else if(s.ruleMode==="local"){
   let card=null,count=0;
   while(count<108){card=take(s,rng);if(!card)break;me.hand.push(card);count++;if(can(card))break}
   if(count)ev.push({type:"draw",to:actor,count});
   if(card&&can(card))s.drawn=card.id;else advance(s,0);
  }else{
   const card=take(s,rng);
   if(card){me.hand.push(card);ev.push({type:"draw",to:actor,count:1})}
   if(card&&can(card))s.drawn=card.id;else advance(s,0);
  }
 }else if(action.type==="pass"){
  if(s.ruleMode==="local")return fail("LOCAL_NO_PASS","ローカルルールではパスできません");
  if(!s.drawn)return fail("NOT_DRAWN","カードを引いてからターンを終了できます");
  advance(s,0);
 }else if(action.type==="play"){
  const ids=action.cardIds;
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)return fail("BAD_CARDS","カード指定が不正です");
  if(s.ruleMode!=="local"&&ids.length!==1)return fail("ONE_CARD_ONLY","公式ルールは1枚ずつ出してください");
  const cards=ids.map(cardId=>me.hand.find(card=>card.id===cardId));
  if(cards.some(card=>!card))return fail("NO_SUCH_CARD","持っていないカードです");
  if(!can(cards[0]))return fail("CANNOT_PLAY","そのカードは出せません");
  const same=cards.every(card=>card.value===cards[0].value),stack=s.ruleMode==="local"&&s.pendingDraw>0&&cards.every(plus);
  if(!same&&!stack)return fail("SAME_VALUE","同じ数字・記号か、重ね出しできる＋カードを選んでください");
  if(s.drawn){
   const drawn=me.hand.find(card=>card.id===s.drawn);
   if(!ids.includes(s.drawn)&&!(s.ruleMode==="local"&&drawn&&cards.every(card=>card.value===drawn.value)))return fail("ONLY_DRAWN","引いたカード、または同じ数字のカードを出してください");
  }
  if(cards.some(card=>card.color==="wild")&&!COLORS.includes(action.color))return fail("NEED_COLOR","色を選んでください");

  const previousColor=s.activeColor;
  const w4=cards.length===1&&cards[0].value==="W4";
  const officialW4=w4&&s.ruleMode!=="local";
  const w4WasIllegal=officialW4&&me.hand.some(card=>!ids.includes(card.id)&&card.color===previousColor);

  me.hand=me.hand.filter(card=>!ids.includes(card.id));
  let skip=0,extra=0;
  for(const card of cards){
   s.pile.push(card);
   s.activeColor=card.color==="wild"?action.color:card.color;
   if(card.value==="SKIP")skip++;
   else if(card.value==="REV"){s.direction*=-1;if(n===2)skip++}
   else if(card.value==="D2"){extra+=2;skip=1}
   else if(card.value==="W4"){
    if(s.ruleMode==="local"){extra+=4;skip=1}
   }
  }
  ev.push({type:"play",by:actor,cards:cards.map(({id,color,value})=>({id,color,value})),color:s.activeColor});
  s.drawn=null;

  if(officialW4){
   const target=(((idx+s.direction)%n)+n)%n;
   s.challengePending={
    offenderId:actor,
    challengerId:s.players[target].userId,
    colorAtPlay:previousColor,
    wasIllegal:w4WasIllegal,
    deadlineAt:now+10000
   };
   if(me.hand.length===1){s.unoPending=actor;ev.push({type:"uno-pending",who:actor})}
   s.turn=target;
  }else{
   if(me.hand.length===0){
    const actionCard=cards.some(card=>["SKIP","REV","D2","W4","W"].includes(card.value));
    if(s.ruleMode==="local"&&actionCard){give(s,idx,2,rng,ev);ev.push({type:"action-finish-penalty",who:actor})}
    else{finish(s,idx,"win");ev.push({type:"win",by:actor})}
   }
   if(s.phase!=="finished"){
    if(extra&&s.ruleMode==="local"){s.pendingDraw+=extra;skip=0}
    else if(extra){const target=(((idx+s.direction)%n)+n)%n;give(s,target,extra,rng,ev)}
    if(me.hand.length===1){s.unoPending=actor;ev.push({type:"uno-pending",who:actor})}
    advance(s,skip);
   }
  }
 }else if(action.type==="challenge_timeout"){
  return fail("NO_W4_CHALLENGE","チャレンジできるW4がありません");
 }else return fail("UNKNOWN_ACTION","未対応の操作です");

 s.version++;
 return{ok:true,state:s,events:ev,result:s.result||null};
}
function onLeave(state,userId,ctx={}){const rng=ctx.rng||secureRng;if(state.phase!=="playing")return{ok:true,state,events:[],result:state.result||null};const s=clone(state),idx=s.players.findIndex(p=>p.userId===userId);if(idx<0)return{ok:false,code:"NOT_PLAYER",error:"参加者ではありません"};const[left]=s.players.splice(idx,1),ev=[{type:"leave",who:userId}];s.deck=smooth(s.deck.concat(left.hand),rng);if(s.unoPending===userId)s.unoPending=null;if(idx<s.turn)s.turn--;else if(idx===s.turn){s.drawn=null;const n=s.players.length;s.turn=s.direction===1?idx%n:(idx-1+n)%n}if(s.players.length===1){finish(s,0,"forfeit");ev.push({type:"win",by:s.players[0].userId})}else if(s.turn>=s.players.length)s.turn=0;s.version++;return{ok:true,state:s,events:ev,result:s.result||null}}
function split(s){const challenge=s.challengePending?{offenderId:s.challengePending.offenderId,challengerId:s.challengePending.challengerId,colorAtPlay:s.challengePending.colorAtPlay,deadlineAt:s.challengePending.deadlineAt}:null;return{public:{ver:s.ver,version:s.version,phase:s.phase,ruleMode:s.ruleMode,players:s.players.map(p=>({userId:p.userId,name:p.name,handCount:p.hand.length})),turn:s.players[s.turn]?.userId||null,direction:s.direction,activeColor:s.activeColor,top:s.pile[s.pile.length-1],pileCount:s.pile.length,deckCount:s.deck.length,pendingDraw:s.pendingDraw,drawnPending:!!s.drawn,unoPending:s.unoPending||null,challengePending:challenge,result:s.result||null},private:Object.fromEntries(s.players.map(p=>[p.userId,{hand:p.hand,drawn:s.drawn&&p.hand.some(c=>c.id===s.drawn)?s.drawn:null}])),server:{deck:s.deck,pile:s.pile.slice(0,-1)}}}
return{COLORS,createGame,applyAction,onLeave,split,points}})();

export { UNON_RULES };

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}
function originAllowed(request, env) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
  // Ticket creation is initiated by the KUROLAB parent page. Do not add
  // sandboxed opaque origins or shared hosting domains to this CORS allowlist.
  return allowed.includes(origin);
}
function corsHeaders(request, env) {
  const origin = request.headers.get("origin");
  const allowedOrigin = origin && originAllowed(request, env);
  return {
    ...(allowedOrigin ? { "access-control-allow-origin": origin } : {}),
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-max-age": "600",
    "vary": "origin",
  };
}

// Sandboxed game iframes have an opaque browser origin ("null"). They do not
// call the ticket endpoint directly: the KUROLAB parent page obtains the
// short-lived ticket after Supabase auth and D1 room-membership verification.
// Keep opaque-origin support only for the subsequent signed-ticket WebSocket.
function roomWebSocketOriginAllowed(request, env) {
  const origin = request.headers.get("origin");
  return !origin || origin === "null" || originAllowed(request, env);
}
function b64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function fromB64url(text) {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - text.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function hmacKey(secret, usages) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, usages);
}
async function issueTicket(claims, secret) {
  const payload = b64url(encoder.encode(JSON.stringify(claims)));
  const key = await hmacKey(secret, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
  return payload + "." + b64url(signature);
}
async function verifyTicket(ticket, secret) {
  if (typeof ticket !== "string" || ticket.length > 4096) return null;
  const parts = ticket.split(".");
  if (parts.length !== 2) return null;
  try {
    const key = await hmacKey(secret, ["verify"]);
    const valid = await crypto.subtle.verify("HMAC", key, fromB64url(parts[1]), encoder.encode(parts[0]));
    if (!valid) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    if (!claims || typeof claims.sub !== "string" || !claims.sub ||
        typeof claims.room !== "string" || typeof claims.game !== "string" ||
        !Number.isInteger(claims.exp) || claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch (_) { return null; }
}
function validId(value, max = 128) {
  return typeof value === "string" && value.length > 0 && value.length <= max && /^[A-Za-z0-9_-]+$/.test(value);
}
async function getSupabaseUser(env, accessToken) {
  const response = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: "Bearer " + accessToken },
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user && typeof user.id === "string" && user.is_anonymous !== true ? user : null;
}
async function verifyRoomMembership(_env, accessToken, gameId, roomId, userId) {
  let response;
  try {
    response = await fetch("https://api.kurogame.cc.cd/api/kuro-d1/online-room", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + accessToken,
      },
      body: JSON.stringify({ action: "member_check", gameId, roomId }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    console.error("[kuro-online-room] D1 membership check failed:", error?.message || error);
    throw new Error("room_membership_unavailable");
  }
  if ([401, 403, 404, 410].includes(response.status)) return null;
  if (!response.ok) throw new Error("room_membership_unavailable");

  const data = await response.json().catch(() => null);
  if (!data || data.error || data.useLegacy === true || data.roomStatus === "closed" ||
      !Array.isArray(data.members) || typeof data.hostUserId !== "string" || !data.hostUserId) {
    return null;
  }
  const member = data.members.find(row =>
    row && String(row.userId || row.user_id || "") === userId
  );
  return member
    ? { ...member, isHost: data.hostUserId === userId, hostUserId: data.hostUserId }
    : null;
}
async function createTicket(request, env) {
  const headers = corsHeaders(request, env);
  if (!originAllowed(request, env)) return json({ error: "origin_not_allowed" }, 403, headers);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, headers);
  if (!env.TICKET_SECRET || env.TICKET_SECRET.length < 32) return json({ error: "service_not_configured" }, 503, headers);
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || token.length > 8192) return json({ error: "unauthorized" }, 401, headers);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return json({ error: "request_too_large" }, 413, headers);
    body = JSON.parse(raw);
  } catch (_) { return json({ error: "invalid_json" }, 400, headers); }
  const { roomId, gameId } = body || {};
  if (!validId(roomId) || !/^[0-9a-f-]{36}$/i.test(String(gameId || ""))) {
    return json({ error: "invalid_room_or_game" }, 400, headers);
  }
  let user = null;
  try { user = await getSupabaseUser(env, token); } catch (_) { user = null; }
  if (!user) return json({ error: "unauthorized" }, 401, headers);
  let member;
  try { member = await verifyRoomMembership(env, token, gameId, roomId, user.id); } catch (_) { member = null; }
  if (!member) return json({ error: "room_membership_required" }, 403, headers);
  const meta = user.user_metadata || {};
  const name = String(member.user && member.user.username || meta.username || meta.handle || "プレイヤー").slice(0, 24);
  const now = Math.floor(Date.now() / 1000);
  const ticket = await issueTicket({ typ: "kuro_account", sub: user.id, name, room: roomId, game: gameId, host: member.isHost === true, iat: now, exp: now + 60 }, env.TICKET_SECRET);
  return json({ ticket, expiresAt: (now + 60) * 1000 }, 200, headers);
}

export class Room {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sockets = new Map();
    this.tail = Promise.resolve();
    this.lifecycleTail = Promise.resolve();
    this.loaded = false;
    this.data = { state: null, updatedAt: null, unonGame: null, unonCrypto: null, unonActionIds: [], unoDeadline: null, idleDeadline: null, disconnectDeadlines: [] };
    this.unonPrivateKey = null;
    this.unonCryptoPromise = null;
  }
  withLifecycleLock(task) {
    const run = this.lifecycleTail.then(task, task);
    this.lifecycleTail = run.catch(error => {
      console.error("[kuro-online-room] lifecycle task failed:", error);
    });
    return run;
  }
  async load() {
    if (this.loaded) return;
    const saved = await this.state.storage.get("room-state");
    if (saved && typeof saved === "object") this.data = { unonGame: null, unonCrypto: null, unonActionIds: [], unoDeadline: null, idleDeadline: null, disconnectDeadlines: [], ...saved };
    this.loaded = true;
  }
  async save() {
    await this.state.storage.put("room-state", this.data);
  }

  async scheduleAlarm() {
    const departures = Array.isArray(this.data.disconnectDeadlines) ? this.data.disconnectDeadlines.map(item => item && item.deadline) : [];
    const challengeDeadline=Number(this.data.unonGame?.challengePending?.deadlineAt)||null;
    const deadlines = [this.data.unoDeadline, challengeDeadline, this.data.idleDeadline, ...departures].filter(value => Number.isFinite(value) && value > 0);
    if (deadlines.length) await this.state.storage.setAlarm(Math.min(...deadlines));
    else await this.state.storage.deleteAlarm();
  }
  async ensureUnonCrypto() {
    if (!this.data.unonCrypto) {
      if (!this.unonCryptoPromise) {
        this.unonCryptoPromise = (async () => {
          const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
          this.data.unonCrypto = {
            publicKey: await crypto.subtle.exportKey("jwk", pair.publicKey),
            privateKey: await crypto.subtle.exportKey("jwk", pair.privateKey),
          };
          await this.save();
        })().finally(() => { this.unonCryptoPromise = null; });
      }
      await this.unonCryptoPromise;
    }
    if (!this.unonPrivateKey) {
      this.unonPrivateKey = await crypto.subtle.importKey("jwk", this.data.unonCrypto.privateKey,
        { name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]);
    }
    return this.data.unonCrypto.publicKey;
  }
  async sealUnonPrivate(userId, value) {
    const roster = this.data.state && Array.isArray(this.data.state.players) ? this.data.state.players : [];
    const member = roster.find(item => item && item.id === userId);
    const pub = member && member.pub;
    if (!pub || pub.kty !== "EC" || pub.crv !== "P-256" || typeof pub.x !== "string" || typeof pub.y !== "string") {
      throw new Error("player_public_key_missing");
    }
    const epk = await this.ensureUnonCrypto();
    const remote = await crypto.subtle.importKey("jwk", pub, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const key = await crypto.subtle.deriveKey({ name: "ECDH", public: remote }, this.unonPrivateKey,
      { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key,
      encoder.encode(JSON.stringify(value))));
    const toBase64 = bytes => {
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    };
    return { epk, iv: toBase64(iv), ct: toBase64(ciphertext) };
  }
  syncUnonRoomMetadata(game) {
    if (!game || !this.data.state || typeof this.data.state !== "object") return;
    this.data.state = {
      ...this.data.state,
      phase: game.phase === "finished" ? "finished" : "playing",
      matchId: game.matchId,
      game: null,
    };
  }
  async makeUnonPatch(userId, previousGame, nextGame, events, removeId, forceFull = false) {
    const nextSplit = UNON_RULES.split(nextGame);
    const previousSplit = previousGame ? UNON_RULES.split(previousGame) : null;
    const previousPublic = previousSplit && previousSplit.public;
    const nextPublic = nextSplit.public;
    const delta = {};
    if (!forceFull && previousPublic) {
      for (const key of Object.keys(nextPublic)) {
        if (!Object.prototype.hasOwnProperty.call(previousPublic, key) ||
            JSON.stringify(previousPublic[key]) !== JSON.stringify(nextPublic[key])) delta[key] = nextPublic[key];
      }
      for (const key of Object.keys(previousPublic)) {
        if (!Object.prototype.hasOwnProperty.call(nextPublic, key)) delta[key] = null;
      }
    }
    const previousPrivate = previousSplit && previousSplit.private[userId];
    const nextPrivate = nextSplit.private[userId];
    let privateEnvelope = null;
    if (nextPrivate && (!previousSplit || JSON.stringify(previousPrivate) !== JSON.stringify(nextPrivate))) {
      privateEnvelope = await this.sealUnonPrivate(userId, nextPrivate);
    }
    let winProof = null;
    let lossProof = null;
    const proofPeer = Array.from(this.sockets.values()).find(peer => peer.id === userId);
    const proofGameId = (proofPeer && proofPeer.gameId) || this.gameId || "";
    const proofRoomId = (proofPeer && proofPeer.roomId) || this.roomId || "";
    if (nextGame.phase === "finished" && nextGame.result &&
        nextGame.result.reason === "win" && nextGame.result.winnerId === userId) {
      if (proofGameId === UNON_GAME_ID &&
          UUID_RE.test(String(nextGame.matchId || "")) && validId(proofRoomId) &&
          typeof this.env.TICKET_SECRET === "string" && this.env.TICKET_SECRET.length > 0) {
        const now = Math.floor(Date.now() / 1000);
        winProof = await issueTicket({
          typ: "unon_win",
          sub: userId,
          room: proofRoomId,
          game: proofGameId,
          match: nextGame.matchId,
          iat: now,
          exp: now + 600,
        }, this.env.TICKET_SECRET);
        console.info("[kuro-online-room] UNON online win proof issued", {
          matchId: nextGame.matchId, userId, roomId: proofRoomId,
        });
      } else {
        console.error("[kuro-online-room] UNON online win proof context missing", {
          matchId: nextGame.matchId, userId, gameId: proofGameId,
          hasRoomId: !!proofRoomId, hasTicketSecret: !!this.env.TICKET_SECRET,
        });
      }
    }
    if (nextGame.phase === "finished" && nextGame.result &&
        nextGame.result.reason === "win" && nextGame.result.winnerId !== userId &&
        Array.isArray(nextGame.players) && nextGame.players.some(player => player && player.userId === userId)) {
      if (proofGameId === UNON_GAME_ID &&
          UUID_RE.test(String(nextGame.matchId || "")) && validId(proofRoomId) &&
          typeof this.env.TICKET_SECRET === "string" && this.env.TICKET_SECRET.length > 0) {
        const now = Math.floor(Date.now() / 1000);
        lossProof = await issueTicket({
          typ: "unon_loss",
          sub: userId,
          room: proofRoomId,
          game: proofGameId,
          match: nextGame.matchId,
          iat: now,
          exp: now + 600,
        }, this.env.TICKET_SECRET);
        console.info("[kuro-online-room] UNON online loss proof issued", {
          matchId: nextGame.matchId, userId, roomId: proofRoomId,
        });
      }
    }
    return {
      phase: nextGame.phase === "finished" ? "finished" : "playing",
      matchId: nextGame.matchId,
      version: nextGame.version,
      ...(forceFull || !previousPublic ? { public: nextPublic } : { publicDelta: delta }),
      events: Array.isArray(events) ? events.slice(0, 24) : [],
      removeId: removeId || null,
      privateEnvelope,
      winProof,
      lossProof,
    };
  }
  async broadcastUnonPatch(previousGame, nextGame, events, removeId, sourceSocket) {
    const recipients = [];
    for (const [socket, peer] of this.sockets) {
      if (socket === sourceSocket || !nextGame.players.some(item => item.userId === peer.id)) continue;
      recipients.push({ socket, peer });
    }
    await Promise.all(recipients.map(async ({ socket, peer }) => {
      const data = await this.makeUnonPatch(peer.id, previousGame, nextGame, events, removeId, !previousGame);
      this.send(socket, { type: "message", message: {
        id: crypto.randomUUID(), from: "", type: "unon-patch", data, at: this.data.updatedAt,
      } });
    }));
  }
  unonFailure(ws, requestId, error, code = "UNON_ERROR") {
    this.send(ws, { type: "unon-result", requestId, result: { ok: false, code, error } });
  }
  async addUnonAiOpponent(ws, player, message) {
    const requestId = String(message.requestId || "");
    if (this.gameId !== UNON_GAME_ID || !player.isHost) {
      return this.unonFailure(ws, requestId, "ホストだけがAI対戦相手を追加できます。", "FORBIDDEN");
    }
    let runtimeSettings;
    try { runtimeSettings = await readKuroAiRuntimeSettings(this.env?.KURO_GAME_ONLINE_DB, this.env); }
    catch (error) {
      console.error("[kuro-online-room] AI settings unavailable", error?.message || error);
      return this.unonFailure(ws, requestId, "AIの運用設定を取得できませんでした。", "AI_SETTINGS_UNAVAILABLE");
    }
    const gameSettings = getKuroAiGameSettings(runtimeSettings, UNON_GAME_ID);
    if (gameSettings.enabled !== true) {
      return this.unonFailure(ws, requestId, "AI対戦は現在無効です。", "AI_DISABLED");
    }
    const roomState = this.data.state;
    const roster = roomState && Array.isArray(roomState.players) ? roomState.players : [];
    if (!roomState || roomState.phase !== "lobby") {
      return this.unonFailure(ws, requestId, "ゲーム開始前のロビーでのみAIを追加できます。", "UNON_LOBBY_NOT_AVAILABLE");
    }
    if (!roster.some(item => item && item.id === player.id)) {
      return this.unonFailure(ws, requestId, "プレイヤーの接続準備が完了していません。", "UNON_PLAYER_NOT_READY");
    }
    if (roster.some(item => item && item.id === KURO_AI_PLAYER_ID)) {
      const current = roomState.aiOpponent || {};
      this.send(ws, { type: "unon-result", requestId, result: {
        ok: true,
        alreadyAdded: true,
        aiOpponent: {
          userId: KURO_AI_PLAYER_ID,
          displayName: "KURO AI",
          difficulty: ["easy", "normal", "hard", "expert"].includes(current.difficulty) ? current.difficulty : gameSettings.difficulty,
        },
        roomState,
      } });
      return;
    }
    if (roster.length < 1 || roster.length >= 4) {
      return this.unonFailure(ws, requestId, "このルームにはAIを追加できません。", "ROOM_FULL");
    }
    let reservation;
    try {
      reservation = await reserveKuroAiRoom(this.env?.KURO_GAME_ONLINE_DB, UNON_GAME_ID, this.roomId, runtimeSettings);
    } catch (error) {
      console.error("[kuro-online-room] AI capacity reservation failed", error?.message || error);
      return this.unonFailure(ws, requestId, "AIの稼働枠を確保できませんでした。", "AI_CAPACITY_UNAVAILABLE");
    }
    if (!reservation.ok) {
      return this.unonFailure(ws, requestId, "現在、AIの稼働上限に達しています。", "AI_LIMIT_REACHED");
    }
    const difficulty = gameSettings.difficulty;
    let publicKey;
    try {
      publicKey = await this.ensureUnonCrypto();
    } catch (error) {
      await releaseKuroAiRoom(this.env?.KURO_GAME_ONLINE_DB, UNON_GAME_ID, this.roomId).catch(() => {});
      return this.unonFailure(ws, requestId, "AIの暗号鍵を準備できませんでした。", "AI_KEY_SETUP_FAILED");
    }
    const aiPlayer = {
      id: KURO_AI_PLAYER_ID,
      name: "KURO AI",
      ready: true,
      start: true,
      pub: publicKey,
      isAi: true,
    };
    const nextState = {
      ...roomState,
      phase: "lobby",
      players: roster.concat([aiPlayer]),
      aiOpponent: { aiId: "kuro-ai-main", difficulty },
    };
    this.data.state = nextState;
    this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
    try {
      await this.save();
    } catch (error) {
      await releaseKuroAiRoom(this.env?.KURO_GAME_ONLINE_DB, UNON_GAME_ID, this.roomId).catch(() => {});
      throw error;
    }
    this.broadcast({ type: "state", state: nextState, updatedAt: this.data.updatedAt, from: player.id }, player.id);
    this.send(ws, { type: "unon-result", requestId, result: {
      ok: true,
      alreadyAdded: false,
      aiOpponent: { userId: KURO_AI_PLAYER_ID, displayName: "KURO AI", difficulty },
      roomState: nextState,
      updatedAt: this.data.updatedAt,
    } });
  }

  async runUnonAiTurns() {
    const startedAt = Date.now();
    let metricStatus = "ok";
    let metricErrorCode = null;
    let actionCount = 0;
    try {
      const database = this.env?.KURO_GAME_ONLINE_DB;
      if (await isKuroAiCircuitOpen(database, UNON_GAME_ID)) {
        metricStatus = "skipped";
        return;
      }
      let runtimeSettings;
      try {
        runtimeSettings = await readKuroAiRuntimeSettings(database, this.env);
        if (runtimeSettings.emergencyStop === true) {
          metricStatus = "skipped";
          return;
        }
      } catch (error) {
        metricStatus = "error";
        metricErrorCode = "AI_SETTINGS_UNAVAILABLE";
        console.warn("[kuro-online-room] AI turn skipped because runtime settings are unavailable", error?.message || error);
        return;
      }

      for (let step = 0; step < 6; step++) {
        const game = this.data.unonGame;
        if (game?.phase === "finished") {
          await releaseKuroAiRoom(database, UNON_GAME_ID, this.roomId).catch(error => {
            console.warn("[kuro-online-room] AI slot release failed", error?.message || error);
          });
          return;
        }
        if (!game || game.phase !== "playing" ||
            !Array.isArray(game.players) ||
            !game.players.some(item => item && item.userId === KURO_AI_PLAYER_ID)) return;
        const currentPlayer = game.players[game.turn];
        if (!currentPlayer || currentPlayer.userId !== KURO_AI_PLAYER_ID) return;

        if (game.challengePending && game.challengePending.challengerId === KURO_AI_PLAYER_ID) {
          const previousGame = game;
          const challengeAction = game.challengePending.wasIllegal === true ? "challenge" : "draw";
          const applied = UNON_RULES.applyAction(game, KURO_AI_PLAYER_ID, { type: challengeAction });
          if (!applied || applied.ok !== true) {
            metricStatus = "error";
            metricErrorCode = applied && applied.code || "AI_W4_CHALLENGE_REJECTED";
            return;
          }
          this.data.unonGame = applied.state;
          this.syncUnonRoomMetadata(applied.state);
          this.data.unoDeadline = applied.state.unoPending ? Date.now() + 3000 : null;
          this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
          await this.save();
          await this.scheduleAlarm();
          actionCount++;
          await this.broadcastUnonPatch(previousGame, applied.state, applied.events, null, null);
          continue;
        }

        const split = UNON_RULES.split(game);
        const aiPrivate = split.private && split.private[KURO_AI_PLAYER_ID];
        if (!aiPrivate || !Array.isArray(aiPrivate.hand)) {
          metricStatus = "error";
          metricErrorCode = "AI_PRIVATE_HAND_MISSING";
          console.error("[kuro-online-room] KURO AI private hand missing");
          return;
        }
        const aiOpponent = this.data.state && this.data.state.aiOpponent || {};
        const difficulty = ["easy", "normal", "hard", "expert"].includes(aiOpponent.difficulty)
          ? aiOpponent.difficulty : "normal";
        const snapshot = {
          public: split.public,
          private: { [KURO_AI_PLAYER_ID]: aiPrivate },
          version: Number(game.version) || 0,
        };
        const state = adaptUnoSnapshot(snapshot, KURO_AI_PLAYER_ID);
        const random = createSeededRandom(String(game.matchId || this.roomId) + ":" + state.version + ":" + step);
        const decision = chooseUnoAction(state, { difficulty, random });
        if (!decision || !decision.action || ["wait", "none"].includes(decision.action.type)) return;

        const previousGame = game;
        const applied = UNON_RULES.applyAction(game, KURO_AI_PLAYER_ID, decision.action);
        if (!applied || applied.ok !== true) {
          metricStatus = "error";
          metricErrorCode = applied && applied.code || "AI_ACTION_REJECTED";
          console.error("[kuro-online-room] KURO AI UNON action rejected", {
            code: applied && applied.code || "AI_ACTION_REJECTED",
            reason: decision.reason || null,
          });
          return;
        }
        this.data.unonGame = applied.state;
        this.syncUnonRoomMetadata(applied.state);
        this.data.unonActionIds = (Array.isArray(this.data.unonActionIds) ? this.data.unonActionIds : [])
          .concat([KURO_AI_PLAYER_ID + ":ai:" + String(previousGame.version || 0)]).slice(-128);
        this.data.unoDeadline = applied.state.unoPending ? Date.now() + 3000 : null;
        this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
        await this.save();
        actionCount++;
        await this.scheduleAlarm();
        await this.broadcastUnonPatch(previousGame, applied.state, applied.events, null, null);
        if (applied.state.phase !== "playing") {
          await releaseKuroAiRoom(database, UNON_GAME_ID, this.roomId).catch(error => {
            console.warn("[kuro-online-room] AI slot release failed", error?.message || error);
          });
          return;
        }
      }
    } catch (error) {
      metricStatus = "error";
      metricErrorCode = error?.code || "AI_RUNNER_ERROR";
      console.error("[kuro-online-room] KURO AI UNON turn failed", {
        code: String(metricErrorCode).slice(0, 64),
        message: String(error?.message || error).slice(0, 160),
      });
      throw error;
    } finally {
      await recordKuroAiRuntimeMetric(this.env?.KURO_GAME_ONLINE_DB, UNON_GAME_ID, {
        status: metricStatus, errorCode: metricErrorCode, actionCount,
        durationMs: Date.now() - startedAt
      });
    }
  }

  async startUnonGame(ws, player, message, serverConsensus = false) {
    const requestId = String(message.requestId || "");
    if (!player.isHost && serverConsensus !== true) return this.unonFailure(ws, requestId, "ホストだけがゲームを開始できます。", "FORBIDDEN");
    if (this.data.unonGame && this.data.unonGame.phase === "playing") {
      return this.unonFailure(ws, requestId, "ゲームはすでに進行中です。", "ALREADY_STARTED");
    }
    const roomState = this.data.state;
    const roster = roomState && Array.isArray(roomState.players) ? roomState.players : [];
    if (!roomState || roomState.phase !== "lobby" || roster.length < 2 || roster.length > 4 ||
        !roster.every(item => item && item.ready === true && item.start === true)) {
      return this.unonFailure(ws, requestId, "2〜4人が参加し、全員が準備OKになると開始できます。", "NOT_READY");
    }
    for (const item of roster) {
      if (!item.pub || item.pub.kty !== "EC" || item.pub.crv !== "P-256" ||
          typeof item.pub.x !== "string" || typeof item.pub.y !== "string") {
        return this.unonFailure(ws, requestId, "プレイヤーの暗号鍵を確認できません。再入室してください。", "KEY_MISSING");
      }
    }
    const ruleMode = message.ruleMode === "local" ? "local" : "official";
    let game;
    try {
      game = UNON_RULES.createGame({ players: roster.map(item => ({ userId: item.id, name: item.name })), ruleMode });
      game.matchId = crypto.randomUUID();
    } catch (error) {
      return this.unonFailure(ws, requestId, error && error.message || "ゲームを開始できません。");
    }
    const nextState = { ...roomState, phase: "playing", ruleMode, matchId: game.matchId, game: null };
    this.data = { ...this.data, state: nextState, unonGame: game, unonActionIds: [], unoDeadline: null,
      updatedAt: Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1) };
    await this.save();
    await setKuroAiRoomStatus(this.env?.KURO_GAME_ONLINE_DB, UNON_GAME_ID, this.roomId, "playing").catch(error => {
      console.warn("[kuro-online-room] AI slot status update failed", error?.message || error);
    });
    await this.scheduleAlarm();
    this.broadcast({ type: "state", state: nextState, updatedAt: this.data.updatedAt, from: player.id });
    const patch = await this.makeUnonPatch(player.id, null, game, [], null, true);
    this.send(ws, { type: "unon-result", requestId, result: { ok: true, patch, roomState: nextState, updatedAt: this.data.updatedAt } });
    await this.broadcastUnonPatch(null, game, [], null, null);
    await this.runUnonAiTurns();
  }
  async getUnonSnapshot(ws, player, message) {
    const requestId = String(message.requestId || "");
    const game = this.data.unonGame;
    if (!game || !game.players.some(item => item.userId === player.id)) {
      return this.send(ws, { type: "unon-result", requestId, result: { ok: false, inactive: true } });
    }
    const patch = await this.makeUnonPatch(player.id, null, game, [], null, true);
    this.send(ws, { type: "unon-result", requestId, result: { ok: true, active: true, patch, roomState: this.data.state } });
  }
  async submitUnonAction(ws, player, message) {
    const requestId = String(message.requestId || "");
    const actionId = message.actionId;
    const action = message.action;
    if (typeof actionId !== "string" || actionId.length < 1 || actionId.length > 80 ||
        !action || typeof action !== "object" || Array.isArray(action) ||
        !["play", "draw", "pass", "uno", "challenge"].includes(action.type) ||
        (action.type === "play" && (!Array.isArray(action.cardIds) || action.cardIds.length < 1 || action.cardIds.length > 12 ||
          action.cardIds.some(id => typeof id !== "string" || id.length > 40) ||
          (action.color !== undefined && !UNON_RULES.COLORS.includes(action.color))))) {
      return this.unonFailure(ws, requestId, "操作データが正しくありません。", "BAD_ACTION");
    }
    const game = this.data.unonGame;
    if (!game || game.phase !== "playing") return this.unonFailure(ws, requestId, "ゲームは終了しています。", "GAME_OVER");
    if (!game.players.some(item => item.userId === player.id)) return this.unonFailure(ws, requestId, "参加者ではありません。", "NOT_PLAYER");
    const actionKey = player.id + ":" + actionId;
    const seen = Array.isArray(this.data.unonActionIds) ? this.data.unonActionIds : [];
    if (seen.includes(actionKey)) {
      const patch = await this.makeUnonPatch(player.id, null, game, [], null, true);
      return this.send(ws, { type: "unon-result", requestId, result: { ok: true, duplicate: true, patch, updatedAt: this.data.updatedAt } });
    }
    const applied = UNON_RULES.applyAction(game, player.id, action);
    if (!applied.ok) return this.send(ws, { type: "unon-result", requestId, result: applied });
    this.data.unonGame = applied.state;
    this.syncUnonRoomMetadata(applied.state);
    this.data.unonActionIds = seen.concat(actionKey).slice(-128);
    this.data.unoDeadline = applied.state.unoPending ? Date.now() + 3000 : null;
    this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
    await this.save();
    await this.scheduleAlarm();
    const patch = await this.makeUnonPatch(player.id, game, applied.state, applied.events, null, false);
    this.send(ws, { type: "unon-result", requestId, result: { ok: true, patch, updatedAt: this.data.updatedAt } });
    await this.broadcastUnonPatch(game, applied.state, applied.events, null, ws);
    await this.runUnonAiTurns();
  }
  async removeUnonPlayer(ws, player, message) {
    const requestId = String(message.requestId || "");
    const targetId = message.userId;
    if (!player.isHost) return this.unonFailure(ws, requestId, "ホストだけが退出処理できます。", "FORBIDDEN");
    if (typeof targetId !== "string" || !targetId || targetId === player.id) return this.unonFailure(ws, requestId, "退出対象が正しくありません。", "BAD_PLAYER");
    const game = this.data.unonGame;
    const roomState = this.data.state || {};
    const roster = Array.isArray(roomState.players) ? roomState.players.filter(item => item.id !== targetId) : [];
    if (game && game.phase === "playing" && game.players.some(item => item.userId === targetId)) {
      const applied = UNON_RULES.onLeave(game, targetId);
      if (!applied.ok) return this.unonFailure(ws, requestId, applied.error, applied.code);
      this.data.unonGame = applied.state;
      this.data.state = { ...roomState, players: roster, phase: applied.state.phase, matchId: applied.state.matchId };
      this.data.unoDeadline = applied.state.unoPending ? Date.now() + 3000 : null;
      this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
      await this.save();
      await this.scheduleAlarm();
      this.broadcast({ type: "state", state: this.data.state, updatedAt: this.data.updatedAt, from: player.id });
      const patch = await this.makeUnonPatch(player.id, game, applied.state, applied.events, targetId, false);
      this.send(ws, { type: "unon-result", requestId, result: { ok: true, patch, roomState: this.data.state, updatedAt: this.data.updatedAt } });
      await this.broadcastUnonPatch(game, applied.state, applied.events, targetId, ws);
    } else {
      this.data.state = { ...roomState, players: roster };
      this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
      await this.save();
      this.broadcast({ type: "state", state: this.data.state, updatedAt: this.data.updatedAt, from: player.id });
      this.send(ws, { type: "unon-result", requestId, result: { ok: true, roomState: this.data.state, updatedAt: this.data.updatedAt } });
    }
  }
  async handleUnonDepartures() {
    const entries = Array.isArray(this.data.disconnectDeadlines) ? this.data.disconnectDeadlines.slice() : [];
    const now = Date.now();
    const due = entries.filter(item => item && Number(item.deadline) <= now);
    if (!due.length) return;
    this.data.disconnectDeadlines = entries.filter(item => !item || Number(item.deadline) > now);
    await this.save();

    for (const departure of due) {
      const userId = departure.userId;
      if (typeof userId !== "string" || !userId) continue;
      if (Array.from(this.sockets.values()).some(item => item.id === userId)) continue;

      const roomState = this.data.state && typeof this.data.state === "object" ? this.data.state : {};
      const roster = Array.isArray(roomState.players) ? roomState.players : [];
      if (!roster.some(item => item && item.id === userId)) continue;

      const game = this.data.unonGame;
      const activeGame = game && game.phase === "playing" && game.players.some(item => item.userId === userId);
      const survivors = activeGame
        ? game.players.filter(item => item.userId !== userId).map(item => item.userId)
        : roster.filter(item => item && item.id !== userId).map(item => item.id);
      const survivorConnected = survivors.some(id => Array.from(this.sockets.values()).some(item => item.id === id));

      // Never award a forfeit win to a disconnected player.
      if (survivors.length > 0 && !survivorConnected) {
        this.data.disconnectDeadlines.push({ userId, deadline: Date.now() + 5000 });
        await this.save();
        await this.scheduleAlarm();
        continue;
      }

      const nextRoster = roster.filter(item => item && item.id !== userId);
      if (activeGame) {
        const applied = UNON_RULES.onLeave(game, userId);
        if (!applied.ok) continue;
        this.data.unonGame = applied.state;
        this.data.state = { ...roomState, players: nextRoster };
        this.syncUnonRoomMetadata(applied.state);
        this.data.unoDeadline = applied.state.unoPending ? Date.now() + 3000 : null;
        this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
        await this.save();
        await this.scheduleAlarm();
        this.broadcast({ type: "state", state: this.data.state, updatedAt: this.data.updatedAt, from: userId });
        await this.broadcastUnonPatch(game, applied.state, applied.events, userId, null);
        console.info("[kuro-online-room] finalized disconnected UNON player", { userId, roomId: this.roomId });
      } else {
        const nextState = { ...roomState, players: nextRoster, phase: nextRoster.length ? roomState.phase || "lobby" : "abandoned" };
        this.data.state = nextState;
        this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
        await this.save();
        await this.scheduleAlarm();
        this.broadcast({ type: "state", state: nextState, updatedAt: this.data.updatedAt, from: userId });
        console.info("[kuro-online-room] removed disconnected UNON lobby player", { userId, roomId: this.roomId });
      }
    }
  }
  async handleUnonAlarm() {
    let game = this.data.unonGame;
    if (!game || game.phase !== "playing") return;
    const now = Date.now();
    const challengeDeadline = Number(game.challengePending?.deadlineAt) || 0;
    if (game.challengePending && challengeDeadline > 0 && challengeDeadline <= now) {
      const pending = game.challengePending;
      const applied = UNON_RULES.applyAction(game, pending.challengerId, { type: "challenge_timeout" }, { now });
      if (applied.ok) {
        this.data.unonGame = applied.state;
        this.syncUnonRoomMetadata(applied.state);
        this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
        await this.save();
        await this.scheduleAlarm();
        await this.broadcastUnonPatch(game, applied.state, applied.events, null, null);
      } else {
        console.error("[kuro-online-room] W4 challenge timeout could not be resolved", { code: applied.code || "UNKNOWN" });
      }
      return;
    }
    if (!game.unoPending || !this.data.unoDeadline || this.data.unoDeadline > now) return;
    const applied = UNON_RULES.applyAction(game, game.unoPending, { type: "uno_timeout" }, { now });
    this.data.unoDeadline = null;
    if (!applied.ok) return;
    this.data.unonGame = applied.state;
    this.syncUnonRoomMetadata(applied.state);
    this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
    await this.save();
    await this.scheduleAlarm();
    await this.broadcastUnonPatch(game, applied.state, applied.events, null, null);
  }
  players() {
    const unique = new Map();
    for (const player of this.sockets.values()) unique.set(player.id, player);
    return Array.from(unique.values());
  }
  send(ws, payload) {
    try { ws.send(JSON.stringify(payload)); return true; }
    catch (_) {
      const player = this.sockets.get(ws);
      this.removeSocket(ws, player && player.id || "");
      return false;
    }
  }
  broadcast(payload, exceptUserId = null) {
    const encoded = JSON.stringify(payload);
    for (const [ws, player] of this.sockets) {
      if (exceptUserId && player.id === exceptUserId) continue;
      try { ws.send(encoded); }
      catch (_) { this.removeSocket(ws, player.id); }
    }
  }
  async fetch(request) {
    const userId = request.headers.get("x-kuro-user-id") || "";
    const gameId = request.headers.get("x-kuro-game-id") || "";
    this.gameId = gameId;
    this.roomId = request.headers.get("x-kuro-room-id") || "";
    const userName = (request.headers.get("x-kuro-user-name") || "プレイヤー").slice(0, 40);
    const isHost = request.headers.get("x-kuro-user-host") === "1";
    if (!userId || !gameId) return json({ error: "trusted_identity_required" }, 401);
    if (request.headers.get("Upgrade") !== "websocket") return json({ error: "websocket_required" }, 426);

    // Serialize new connections against the idle-cleanup alarm. A reconnect
    // cancels the pending cleanup before loading room state.
    return this.withLifecycleLock(async () => {
      await this.load();
      this.data.idleDeadline = null;
      this.data.disconnectDeadlines = (Array.isArray(this.data.disconnectDeadlines) ? this.data.disconnectDeadlines : []).filter(item => item && item.userId !== userId);
      await this.save();
      await this.scheduleAlarm();

      const distinct = new Set(Array.from(this.sockets.values(), p => p.id));
      const roomLimit = gameId === UNON_GAME_ID ? 4 : MAX_PLAYERS;
      if (!distinct.has(userId) && distinct.size >= roomLimit) {
        return json({ error: "room_full" }, 409);
      }
      const pair = new WebSocketPair();
      const client = pair[0], server = pair[1];
      server.accept();
      const player = { id: userId, name: userName, gameId, roomId: this.roomId, isHost, joinedAt: Date.now() };
      this.sockets.set(server, player);
      server.addEventListener("close", () => this.removeSocket(server, userId));
      server.addEventListener("error", () => this.removeSocket(server, userId));
      server.addEventListener("message", event => {
        this.tail = this.tail.then(() => this.onMessage(server, player, event.data)).catch(() => {
          this.send(server, { type: "error", error: "internal_error" });
        });
      });
      this.send(server, {
        type: "welcome",
        room: this.state.id.toString(),
        players: this.players(),
        state: this.data.state,
        updatedAt: this.data.updatedAt,
      });
      this.broadcast({ type: "players", players: this.players() }, userId);
      if (gameId === UNON_GAME_ID) {
        const resumeAi = this.tail.then(() => this.runUnonAiTurns()).catch(error => {
          console.error("[kuro-online-room] AI turn resume failed", error?.message || error);
        });
        this.tail = resumeAi;
        this.state.waitUntil(resumeAi);
      }
      return new Response(null, { status: 101, webSocket: client });
    });
  }
  removeSocket(ws, userId) {
    const cleanup = this.withLifecycleLock(async () => {
      const removed = this.sockets.delete(ws);
      if (!removed) return;

      const stillConnected = Array.from(this.sockets.values()).some(p => p.id === userId);
      if (!stillConnected) {
        this.broadcast({ type: "players", players: this.players() });
        const roster = this.data.state && Array.isArray(this.data.state.players) ? this.data.state.players : [];
        if (this.gameId === UNON_GAME_ID && roster.some(item => item && item.id === userId)) {
          const departures = Array.isArray(this.data.disconnectDeadlines) ? this.data.disconnectDeadlines.slice() : [];
          if (!departures.some(item => item && item.userId === userId)) {
            departures.push({ userId, deadline: Date.now() + 45000 });
            this.data.disconnectDeadlines = departures;
          }
        }
      }
      if (this.sockets.size === 0) this.data.idleDeadline = Date.now() + ROOM_IDLE_TTL_MS;
      await this.save();
      await this.scheduleAlarm();
    });
    // WebSocket event listeners are not request handlers; keep the alarm write alive.
    this.state.waitUntil(cleanup);
  }
  async alarm() {
    await this.withLifecycleLock(async () => {
      await this.load();
      await this.handleUnonDepartures();
      if (this.data.unoDeadline && this.data.unoDeadline <= Date.now()) await this.handleUnonAlarm();
      if (this.sockets.size === 0 && this.data.idleDeadline && this.data.idleDeadline <= Date.now()) {
        await releaseKuroAiRoom(this.env?.KURO_GAME_ONLINE_DB, UNON_GAME_ID, this.roomId).catch(error => {
          console.warn("[kuro-online-room] AI slot idle cleanup failed", error?.message || error);
        });
        await this.state.storage.deleteAll();
        this.loaded = false;
        this.unonPrivateKey = null;
        this.unonCryptoPromise = null;
        this.data = { state: null, updatedAt: null, unonGame: null, unonCrypto: null, unonActionIds: [], unoDeadline: null, idleDeadline: null, disconnectDeadlines: [] };
        console.info("[kuro-online-room] cleared storage after idle timeout");
        return;
      }
      await this.scheduleAlarm();
    });
  }
  async onMessage(ws, player, raw) {
    if (!this.sockets.has(ws)) return;
    if (typeof raw !== "string" || encoder.encode(raw).byteLength > MAX_MESSAGE_BYTES) {
      this.send(ws, { type: "error", error: "message_too_large_or_invalid" });
      return;
    }
    let message;
    try { message = JSON.parse(raw); } catch (_) {
      this.send(ws, { type: "error", error: "invalid_json" });
      return;
    }
    if (!message || typeof message.type !== "string") {
      this.send(ws, { type: "error", error: "invalid_message" });
      return;
    }
    if (message.type === "ping") {
      this.send(ws, { type: "pong", at: Date.now() });
      return;
    }
    if (message.type === "leave") {
      if (this.gameId === UNON_GAME_ID) {
        const roster = this.data.state && Array.isArray(this.data.state.players) ? this.data.state.players : [];
        if (roster.some(item => item && item.id === player.id)) {
          const departures = Array.isArray(this.data.disconnectDeadlines) ? this.data.disconnectDeadlines.filter(item => item && item.userId !== player.id) : [];
          departures.push({ userId: player.id, deadline: Date.now() + 250 });
          this.data.disconnectDeadlines = departures;
          await this.save();
          await this.scheduleAlarm();
        }
      }
      try { ws.close(1000, "left"); } catch (_) {}
      return;
    }
    if (message.type === "get-state") {
      this.send(ws, { type: "state-result", requestId: String(message.requestId || ""), result: { state: this.data.state, updatedAt: this.data.updatedAt, roomStatus: "waiting" } });
      return;
    }
    if (message.type === "refresh-role") {
      const requestId = String(message.requestId || "");
      const accessToken = typeof message.accessToken === "string" ? message.accessToken : "";
      if (!accessToken || accessToken.length > 8192) {
        this.send(ws, { type: "state-result", requestId, result: { ok: false, forbidden: true } });
        return;
      }
      try {
        const authUser = await getSupabaseUser(this.env, accessToken);
        if (!authUser || authUser.id !== player.id) {
          this.send(ws, { type: "state-result", requestId, result: { ok: false, forbidden: true } });
          return;
        }
        const membership = await verifyRoomMembership(this.env, accessToken, player.gameId, player.roomId, player.id);
        if (!membership) {
          this.send(ws, { type: "state-result", requestId, result: { ok: false, forbidden: true } });
          return;
        }
        // The membership is re-read from Supabase; clients cannot grant themselves host.
        player.isHost = membership.isHost === true;
        this.send(ws, {
          type: "state-result",
          requestId,
          result: { ok: true, isHost: player.isHost, hostUserId: membership.hostUserId },
        });
      } catch (error) {
        console.error("[kuro-online-room] host role refresh failed:", error);
        this.send(ws, { type: "state-result", requestId, result: { ok: false, error: "role_refresh_failed" } });
      }
      return;
    }
    if (message.type === "unon-ai-join") return this.addUnonAiOpponent(ws, player, message);
    if (message.type === "unon-start") return this.startUnonGame(ws, player, message);
    if (message.type === "unon-get") return this.getUnonSnapshot(ws, player, message);
    if (message.type === "unon-action") return this.submitUnonAction(ws, player, message);
    if (message.type === "unon-remove-player") return this.removeUnonPlayer(ws, player, message);
    if (message.type === "host-state-update") {
      const requestId = String(message.requestId || "");
      if (!player.isHost) {
        this.send(ws, { type: "state-result", requestId, result: { state: this.data.state, updatedAt: this.data.updatedAt, conflict: false, forbidden: true } });
        return;
      }
      if (!message.state || typeof message.state !== "object" || Array.isArray(message.state)) {
        this.send(ws, { type: "state-result", requestId, result: { state: this.data.state, updatedAt: this.data.updatedAt, conflict: false, invalid: true } });
        return;
      }
      const expected = message.expectedUpdatedAt || null;
      const current = this.data.updatedAt || null;
      // A host may migrate a pre-existing Supabase room snapshot into a new DO once.
      const legacySeed = player.isHost && current === null && expected !== null;
      if (expected !== current && !legacySeed) {
        this.send(ws, { type: "state-result", requestId, result: { state: this.data.state, updatedAt: this.data.updatedAt, conflict: true } });
        return;
      }
      let nextState = message.state;
      const currentState = this.data.state;
      // A host roster refresh must not erase votes already accepted by the server.
      // New members have no previous entry, so they still start with false votes.
      if (currentState && currentState.phase === "lobby" && nextState.phase === "lobby" &&
          Array.isArray(currentState.players) && Array.isArray(nextState.players)) {
        const previousById = new Map(currentState.players.filter(item => item && typeof item.id === "string").map(item => [item.id, item]));
        nextState = {
          ...nextState,
          players: nextState.players.map(item => {
            if (!item || typeof item.id !== "string") return item;
            const previous = previousById.get(item.id);
            if (!previous) return { ...item, ready: item.ready === true, start: item.start === true };
            return {
              ...item,
              ready: item.ready === true || previous.ready === true,
              start: item.start === true || previous.start === true,
              pub: item.pub || previous.pub || null,
            };
          }),
        };
      }
      this.data = { ...this.data, state: nextState, updatedAt: Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1) };
      await this.save();
      this.loaded = true;
      const result = { state: this.data.state, updatedAt: this.data.updatedAt, conflict: false, roomStatus: "waiting" };
      this.send(ws, { type: "state-result", requestId, result });
      this.broadcast({ type: "state", state: this.data.state, updatedAt: this.data.updatedAt, from: player.id }, player.id);
      return;
    }
    if (message.type === "host-game-patch") {
      const requestId = String(message.requestId || "");
      const patch = message.patch;
      const fail = (result) => this.send(ws, { type: "game-patch-result", requestId, result });
      if (!player.isHost) {
        fail({ forbidden: true });
        return;
      }
      if (!patch || typeof patch !== "object" || Array.isArray(patch) ||
          !["playing", "finished"].includes(patch.phase) ||
          typeof patch.matchId !== "string" || patch.matchId.length < 1 || patch.matchId.length > 100 ||
          !Number.isSafeInteger(patch.version) || patch.version < 0 ||
          !patch.public || typeof patch.public !== "object" || Array.isArray(patch.public) ||
          !Array.isArray(patch.public.players) ||
          !Array.isArray(patch.events) || patch.events.length > 24 ||
          !patch.privateUpdates || typeof patch.privateUpdates !== "object" || Array.isArray(patch.privateUpdates)) {
        fail({ invalid: true });
        return;
      }
      const publicIds = new Set(patch.public.players.map(item =>
        item && typeof item.userId === "string" ? item.userId : ""
      ).filter(Boolean));
      const updates = patch.privateUpdates;
      const updateIds = Object.keys(updates);
      if (updateIds.some(id => !publicIds.has(id))) {
        fail({ invalid: true });
        return;
      }
      for (const id of updateIds) {
        const envelope = updates[id];
        if (!envelope || typeof envelope !== "object" ||
            typeof envelope.iv !== "string" || envelope.iv.length > 128 ||
            typeof envelope.ct !== "string" || envelope.ct.length > 12000 ||
            !envelope.epk || typeof envelope.epk !== "object") {
          fail({ invalid: true });
          return;
        }
      }
      const removeId = typeof patch.removeId === "string" && patch.removeId.length <= 128
        ? patch.removeId
        : null;
      const currentState = this.data.state && typeof this.data.state === "object"
        ? this.data.state
        : {};
      const sameMatch = currentState.matchId === patch.matchId;
      const currentVersion = Number(currentState.game && currentState.game.version);
      if (sameMatch && Number.isSafeInteger(currentVersion) && patch.version <= currentVersion) {
        fail({ conflict: true, version: currentVersion });
        return;
      }

      // Persist the complete reconnect snapshot, but send only the public delta
      // and each recipient's own changed private-hand envelope over the socket.
      const privateState = sameMatch && currentState.game && currentState.game.priv &&
        typeof currentState.game.priv === "object"
        ? { ...currentState.game.priv }
        : {};
      for (const [id, envelope] of Object.entries(updates)) privateState[id] = envelope;
      if (removeId) delete privateState[removeId];
      const roster = Array.isArray(currentState.players)
        ? currentState.players.filter(item => !removeId || item.id !== removeId)
        : [];
      const nextState = {
        ...currentState,
        phase: patch.phase,
        matchId: patch.matchId,
        ...(removeId ? { players: roster } : {}),
        game: {
          version: patch.version,
          public: patch.public,
          priv: privateState,
          last: { events: patch.events },
        },
      };
      this.data = { ...this.data, state: nextState, updatedAt: Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1) };
      await this.save();
      this.loaded = true;
      this.send(ws, {
        type: "game-patch-result",
        requestId,
        result: { ok: true, updatedAt: this.data.updatedAt, version: patch.version },
      });
      const common = {
        phase: patch.phase,
        matchId: patch.matchId,
        version: patch.version,
        public: patch.public,
        events: patch.events,
        removeId,
      };
      for (const [peerSocket, peer] of this.sockets) {
        if (peer.id === player.id) continue;
        this.send(peerSocket, {
          type: "message",
          message: {
            id: requestId,
            from: player.id,
            type: "unon-patch",
            data: {
              ...common,
              privateEnvelope: Object.prototype.hasOwnProperty.call(updates, peer.id)
                ? updates[peer.id]
                : null,
            },
            at: this.data.updatedAt,
          },
        });
      }
      return;
    }
    if (message.type === "message") {
      const eventType = String(message.messageType || "data");
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(eventType)) {
        this.send(ws, { type: "error", error: "invalid_event_type" });
        return;
      }
      if (eventType === "kuro-ai-opponent-added" && player.isHost !== true) {
        this.send(ws, { type: "error", error: "host_required" });
        return;
      }
      if (eventType === "unon-key") {
        const pub = message.data && message.data.pub;
        if (!pub || pub.kty !== "EC" || pub.crv !== "P-256" ||
            typeof pub.x !== "string" || typeof pub.y !== "string" ||
            pub.x.length > 128 || pub.y.length > 128) {
          this.send(ws, { type: "error", error: "invalid_unon_public_key" });
          return;
        }
        const current = this.data.state && typeof this.data.state === "object"
          ? this.data.state
          : { phase: "lobby", ruleMode: message.data && message.data.ruleMode === "local" ? "local" : "official", players: [] };
        if (current.phase !== "lobby") return;
        const roster = Array.isArray(current.players) ? current.players.slice() : [];
        for (const connected of this.players()) {
          if (!roster.some(item => item && item.id === connected.id)) {
            roster.push({ id: connected.id, name: connected.name || "プレイヤー", ready: false, start: false, pub: null });
          }
        }
        const index = roster.findIndex(item => item && item.id === player.id);
        if (index < 0) {
          if (roster.length >= 4) {
            this.send(ws, { type: "error", error: "unon_room_full" });
            return;
          }
          roster.push({ id: player.id, name: player.name || "プレイヤー", ready: false, start: false, pub });
        } else {
          roster[index] = { ...roster[index], name: roster[index].name || player.name || "プレイヤー", pub };
        }
        this.data.state = { ...current, phase: "lobby", players: roster };
        this.data.updatedAt = Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1);
        await this.save();
        this.broadcast({ type: "state", state: this.data.state, updatedAt: this.data.updatedAt, from: player.id });
        // Start only through the host SDK after it locks the Supabase lobby.
        // Otherwise a started Durable Object can remain "waiting" in Postgres and
        // the matchmaking RPC may attach a late third/fourth player to a live game.
        return;
      }
      if (eventType === "unon-vote") {
        const vote = message.data && message.data.vote;
        if (vote !== "ready" && vote !== "start") {
          this.send(ws, { type: "error", error: "invalid_unon_vote" });
          return;
        }
        const roomState = this.data.state;
        const roster = roomState && Array.isArray(roomState.players) ? roomState.players : [];
        if (!roomState || roomState.phase !== "lobby") {
          this.send(ws, { type: "error", error: "unon_lobby_not_available" });
          return;
        }
        if (!roster.some(item => item && item.id === player.id)) {
          this.send(ws, { type: "error", error: "unon_room_membership_required" });
          return;
        }
        const nextPlayers = roster.map(item => item && item.id === player.id
          ? { ...item, ready: true, start: item.start === true || vote === "start" }
          : item);
        this.data = {
          ...this.data,
          state: { ...roomState, players: nextPlayers },
          updatedAt: Math.max(Date.now(), (Number(this.data.updatedAt) || 0) + 1),
        };
        await this.save();
        const nextState = this.data.state;
        this.broadcast({
          type: "state",
          state: nextState,
          updatedAt: this.data.updatedAt,
          from: player.id,
        }, player.id);
        // The host client observes this state broadcast and starts via
        // startUnoGame(), which locks the matchmaking room before the DO start.
        return;
      }
      if (this.gameId === BLOCK_FPS_GAME_ID) {
        const data = message.data && typeof message.data === "object" && !Array.isArray(message.data)
          ? message.data
          : {};
        const finite = value => Number.isFinite(Number(value));
        const vector = value => Array.isArray(value) && value.length === 3 &&
          value.every(finite) && value.every(item => Math.abs(Number(item)) <= 120);
        if (eventType === "fps-state") {
          const valid = ["x", "y", "z", "yaw", "pitch"].every(key => finite(data[key])) &&
            Math.abs(Number(data.x)) <= 52 && Math.abs(Number(data.z)) <= 52 &&
            Number(data.y) >= -2 && Number(data.y) <= 20 &&
            Math.abs(Number(data.yaw)) <= Math.PI * 8 && Math.abs(Number(data.pitch)) <= Math.PI;
          if (!valid) {
            this.send(ws, { type: "error", error: "invalid_fps_state" });
            return;
          }
          const now = Date.now();
          if (Number(player.fpsLastStateAt) && now - player.fpsLastStateAt < 40) return;
          player.fpsLastStateAt = now;
          message.data = {
            x: Number(data.x), y: Number(data.y), z: Number(data.z),
            yaw: Number(data.yaw), pitch: Number(data.pitch),
          };
        } else if (eventType === "fps-shot") {
          if (!vector(data.a) || !vector(data.b)) {
            this.send(ws, { type: "error", error: "invalid_fps_shot" });
            return;
          }
          message.data = { a: data.a.map(Number), b: data.b.map(Number) };
        } else if (eventType === "fps-hit") {
          const targetId = typeof data.targetId === "string" ? data.targetId : "";
          const damage = Number(data.damage);
          const connectedIds = new Set(Array.from(this.sockets.values(), entry => entry.id));
          if (!targetId || targetId === player.id || !connectedIds.has(targetId) ||
              !Number.isFinite(damage) || damage < 1 || damage > 100 ||
              !finite(data.sourceX) || !finite(data.sourceZ) ||
              Math.abs(Number(data.sourceX)) > 60 || Math.abs(Number(data.sourceZ)) > 60) {
            this.send(ws, { type: "error", error: "invalid_fps_hit" });
            return;
          }
          message.data = {
            targetId,
            damage: Math.round(damage),
            sourceX: Number(data.sourceX),
            sourceZ: Number(data.sourceZ),
          };
        } else if (eventType === "fps-died") {
          const killerId = typeof data.killerId === "string" ? data.killerId : "";
          const connectedIds = new Set(Array.from(this.sockets.values(), entry => entry.id));
          if (killerId && !connectedIds.has(killerId)) {
            this.send(ws, { type: "error", error: "invalid_fps_killer" });
            return;
          }
          message.data = { killerId: killerId || null };
        }
      }
      const item = {
        id: crypto.randomUUID(),
        from: player.id,
        type: eventType,
        data: message.data === undefined ? null : message.data,
        at: Date.now(),
      };
      this.broadcast({ type: "message", message: item }, player.id);
      return;
    }
    this.send(ws, { type: "error", error: "unsupported_type" });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      let aiEnabled = false;
      try {
        const settings = await readKuroAiRuntimeSettings(env?.KURO_GAME_ONLINE_DB, env);
        aiEnabled = settings.enabled === true && settings.emergencyStop !== true && settings.games.some(game => game.gameId === UNON_GAME_ID && game.enabled === true);
      } catch (error) {
        console.warn("[kuro-online-room] AI health settings unavailable", error?.message || error);
      }
      return json({ ok: true, service: "kuro-online-room", transport: "cloudflare-durable-objects", auth: "signed-in-account-only", aiEnabled });
    }
    if (url.pathname === "/guest-token" || url.pathname === "/guest/verify") {
      const headers = corsHeaders(request, env);
      if (!originAllowed(request, env)) return json({ error: "origin_not_allowed" }, 403, headers);
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
      return json({ error: "account_required", message: "オンライン対戦にはKUROアカウントへのログインが必要です。" }, 410, headers);
    }
    if (url.pathname === "/ticket") return createTicket(request, env);
    if (url.pathname === "/verify-unon-win" && request.method === "POST") {
      let body;
      try {
        const raw = await request.text();
        if (raw.length > 8192) return json({ error: "proof_too_large" }, 413);
        body = JSON.parse(raw);
      } catch (_) {
        return json({ error: "invalid_json" }, 400);
      }
      const claims = await verifyTicket(body && body.proof, env.TICKET_SECRET || "");
      if (!claims || !["unon_win", "unon_loss"].includes(claims.typ) || claims.game !== UNON_GAME_ID ||
          !UUID_RE.test(String(claims.sub || "")) ||
          !UUID_RE.test(String(claims.match || "")) ||
          !validId(claims.room)) {
        return json({ error: "invalid_or_expired_unon_win_proof" }, 403, { "cache-control": "no-store" });
      }
      return json({
        ok: true,
        claims: {
          typ: claims.typ,
          sub: claims.sub,
          room: claims.room,
          game: claims.game,
          match: claims.match,
          exp: claims.exp,
        },
      }, 200, { "cache-control": "no-store" });
    }
    const match = url.pathname.match(/^\/room\/([A-Za-z0-9_-]{1,128})$/);
    if (match) {
      if (!roomWebSocketOriginAllowed(request, env)) return json({ error: "origin_not_allowed" }, 403);
      if (request.headers.get("Upgrade") !== "websocket") return json({ error: "websocket_required" }, 426);
      const roomId = match[1];
      const claims = await verifyTicket(url.searchParams.get("ticket"), env.TICKET_SECRET || "");
      if (!claims || claims.typ !== "kuro_account" || claims.room !== roomId) return json({ error: "invalid_or_expired_ticket" }, 401);
      const headers = new Headers(request.headers);
      headers.delete("authorization");
      headers.delete("cookie");
      headers.set("x-kuro-user-id", claims.sub);
      headers.set("x-kuro-user-name", claims.name || "プレイヤー");
      headers.set("x-kuro-user-host", claims.host === true ? "1" : "0");
      headers.set("x-kuro-game-id", claims.game);
      headers.set("x-kuro-room-id", roomId);
      const forwarded = new Request(request, { headers });
      const roomKey = claims.game + ":" + roomId;
      console.info("[kuro-online-room] WebSocket ticket accepted; dispatching to Durable Object");
      try {
        const response = await env.ROOMS.get(env.ROOMS.idFromName(roomKey)).fetch(forwarded);
        if (response.status >= 500) {
          console.error("[kuro-online-room] Durable Object returned server error", {
            status: response.status,
          });
        }
        return response;
      } catch (error) {
        console.error("[kuro-online-room] Durable Object dispatch failed", {
          name: error?.name || "Error",
          message: String(error?.message || error).slice(0, 240),
        });
        throw error;
      }
    }
    return json({ error: "not_found" }, 404);
  },
};
