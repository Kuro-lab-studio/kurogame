const __kuroSend=(level,args)=>{try{parent.postMessage({type:'kuro-studio-console',level:level,values:Array.from(args).map(v=>{try{return typeof v==='string'?v:JSON.stringify(v)}catch(_){return String(v)}})},'*')}catch(_){}};['log','info','warn','error'].forEach(level=>{const base=console[level].bind(console);console[level]=(...args)=>{base(...args);__kuroSend(level,args)}});window.addEventListener('error',function(e){try{parent.postMessage({type:'kuro-studio-error',message:e.message},'*')}catch(_){}});
(() => {
  const SUITS = ['♠','♥','♦','♣'];
  const SUIT_ORDER = {'♠':0,'♥':1,'♦':2,'♣':3};
  const NAMES = {11:'J',12:'Q',13:'K',14:'A',15:'2'};
  const PLACE = ['大富豪','富豪','貧民','大貧民'];
  let PLAYERS = ['あなた','CPU 1','CPU 2','CPU 3'];
  let PLAYER_COUNT = 4;
  let RULES = {revolution:true,eightCut:true,joker:true,spade3:true};
  let state;
  let selected = new Set();
  let cpuTimer = null;
  let humanPassTimer = null;
  let rankingSubmittedThisGame = false;
  let rankingRoundId = null;
  let daifugoRankingRequestId = 0;

  const $ = id => document.getElementById(id);
  const cardLabel = c => c.joker ? 'JOKER' : (NAMES[c.rank] || String(c.rank));
  const cardText = c => c.joker ? '★' : c.suit;
  const isRed = c => !c.joker && (c.suit === '♥' || c.suit === '♦');
  const sortHand = hand => hand.sort((a,b) => (a.joker ? 99 : a.rank) - (b.joker ? 99 : b.rank) || (SUIT_ORDER[a.suit] ?? 9) - (SUIT_ORDER[b.suit] ?? 9));
  const activePlayers = () => state.hands.map((h,i) => h.length ? i : -1).filter(i => i >= 0);
  const getNextActive = from => {
    for (let step=1; step<=PLAYER_COUNT; step++) { const idx=(from+step)%PLAYER_COUNT; if (state.hands[idx].length) return idx; }
    return from;
  };
  const diamondThree = hand => hand.find(c => !c.joker && c.rank===3 && c.suit==='♦');

  function makeDeck(){
    const deck=[]; let id=0;
    for(const suit of SUITS) for(let rank=3;rank<=15;rank++) deck.push({id:id++,rank,suit,joker:false});
    if(RULES.joker) deck.push({id:id++,rank:16,suit:'',joker:true});
    return deck;
  }
  function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

  function showHome(){
    daifugoRankingRequestId++;
    if(daifugoOnlineGameActive)stopDaifugoOnlineGamePolling();
    if($('onlineOverlay')) $('onlineOverlay').style.display='none';
    if(cpuTimer) clearTimeout(cpuTimer);
    if(humanPassTimer) clearTimeout(humanPassTimer);
    $('setupOverlay').style.display='none';
    $('resultOverlay').classList.remove('show');
    const rankingPanel=$('rankingOverlay');
    rankingPanel.classList.remove('show');
    rankingPanel.style.display='none';
    rankingPanel.style.zIndex='';
    $('homeOverlay').style.display='grid';
  }

  function openSetup(){
    if(cpuTimer) clearTimeout(cpuTimer);
    if(humanPassTimer) clearTimeout(humanPassTimer);
    $('rankingOverlay').classList.remove('show');
    $('homeOverlay').style.display='none';
    $('setupOverlay').style.display='grid';
  }

  function startGame(){
    daifugoOnlineGameActive=false;
    rankingSubmittedThisGame=false;
    rankingRoundId=(window.crypto && typeof window.crypto.randomUUID==='function')
      ? window.crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
          const r=Math.random()*16|0;
          return (c==='x'?r:(r&0x3|0x8)).toString(16);
        });
    if(cpuTimer) clearTimeout(cpuTimer);
    if(humanPassTimer) clearTimeout(humanPassTimer);
    PLAYER_COUNT=Number(document.querySelector('input[name="playerCount"]:checked')?.value || 4);
    PLAYERS=Array.from({length:PLAYER_COUNT},(_,i)=>i===0?'あなた':`CPU ${i}`);
    RULES={revolution:$('ruleRevolution').checked,eightCut:$('ruleEight').checked,joker:$('ruleJoker').checked,spade3:$('ruleSpade3').checked};
    const deck=shuffle(makeDeck());
    const hands=Array.from({length:PLAYER_COUNT},()=>[]);
    deck.forEach((c,i)=>hands[i%PLAYER_COUNT].push(c));
    hands.forEach(sortHand);
    const starter=hands.findIndex(h=>diamondThree(h));
    state={hands,current:starter,lastPlay:null,passed:new Set(),revolution:false,finishOrder:[],gameOver:false,firstMove:false,message:'♦3を持っているプレイヤーが先攻（最初のカードは自由）！',playerCount:PLAYER_COUNT};
    $('activeRuleChips').innerHTML=[['revolution','革命'],['eightCut','8切り'],['joker','ジョーカー'],['spade3','スペ3返し']].filter(([key])=>RULES[key]).map(([,label])=>`<span class="rule-chip">${label}あり</span>`).join('') || '<span class="rule-chip">基本ルール</span>';
    selected.clear();
    rankingSubmittedThisGame=false;
    $('rankSubmitStatus').textContent='';
    $('rankingOverlay').classList.remove('show');
    $('homeOverlay').style.display='none';
    $('setupOverlay').style.display='none';
    $('resultOverlay').classList.remove('show');
    render();
    scheduleCpu();
  }

  function makeCombo(cards){
    if(!cards.length) return null;
    if(cards.length===1){
      const c=cards[0];
      return {count:1,rank:c.joker?16:c.rank,hasJoker:!!c.joker,single:c};
    }
    const natural=cards.filter(c=>!c.joker);
    if(!natural.length) return null;
    const base=natural[0].rank;
    if(natural.some(c=>c.rank!==base)) return null;
    if(cards.filter(c=>c.joker).length>1) return null;
    return {count:cards.length,rank:base+(cards.some(c=>c.joker)?0.01:0),hasJoker:cards.some(c=>c.joker),single:null};
  }

  function beats(combo, previous){
    if(!previous) return true;
    if(combo.count!==previous.count) return false;
    if(RULES.spade3 && combo.count===1 && previous.single?.joker && combo.single?.suit==='♠' && combo.single?.rank===3) return true;
    if(combo.count===1 && combo.single?.joker) return !previous.single?.joker;
    if(previous.count===1 && previous.single?.joker) return false;
    return state.revolution ? combo.rank < previous.rank : combo.rank > previous.rank;
  }

  function validatePlay(cards, player){
    if(!cards.length) return 'カードを選んでね。';
    const combo=makeCombo(cards);
    if(!combo) return '複数枚出すときは、同じ数字でそろえてね。';
    if(state.lastPlay && cards.length!==state.lastPlay.cards.length) return `場には${state.lastPlay.cards.length}枚出ているよ。同じ枚数で出そう。`;
    if(state.lastPlay && !beats(combo,state.lastPlay.combo)) return `${cards.length}枚で、場のカードより強い組み合わせを出してね。`;
    return '';
  }

  function possibleMoves(hand, previous, firstMove=false){
    const moves=[];
    const add=cards=>{
      const combo=makeCombo(cards); if(!combo) return;
      if(previous && !beats(combo,previous)) return;
      moves.push({cards,combo});
    };
    if(!previous){
      hand.forEach(c=>add([c]));
      const byRank={};
      hand.filter(c=>!c.joker).forEach(c=>(byRank[c.rank]??=[]).push(c));
      for(const rank of Object.keys(byRank)){
        const group=byRank[rank];
        for(let count=2;count<=Math.min(4,group.length);count++) add(group.slice(0,count));
        const joker=hand.find(c=>c.joker);
        if(joker) for(let count=2;count<=Math.min(4,group.length+1);count++) if(group.length>=count-1) add([...group.slice(0,count-1),joker]);
      }
    }else if(previous.count===1){
      hand.forEach(c=>add([c]));
    }else{
      const count=previous.count;
      const byRank={};
      hand.filter(c=>!c.joker).forEach(c=>(byRank[c.rank]??=[]).push(c));
      for(const rank of Object.keys(byRank)){
        const group=byRank[rank];
        if(group.length>=count) add(group.slice(0,count));
        const joker=hand.find(c=>c.joker);
        if(joker && group.length>=count-1) add([...group.slice(0,count-1),joker]);
      }
    }
    return moves;
  }

  function playCards(player,cards){
    if(daifugoOnlineGameActive){
      if(player!==0||daifugoOnlineActionBusy)return;
      if(daifugoOnlineOpponentGone)return;
      const onlineError=validatePlay(cards,player);
      if(onlineError){state.message=onlineError;render();return;}
      applyDaifugoOptimisticPlay(cards);
      void submitDaifugoOnlineAction('play',cards.map(c=>c.id));
      return;
    }
    const err=player===0 ? validatePlay(cards,player) : '';
    if(err){state.message=err;render();return;}
    const combo=makeCombo(cards);
    state.hands[player]=state.hands[player].filter(c=>!cards.some(x=>x.id===c.id));
    state.lastPlay={player,cards:cards.slice(),combo};
    state.passed=new Set();
    state.firstMove=false;
    let event='';
    if(state.hands[player].length===0){
      state.finishOrder.push(player);
      event=`${PLAYERS[player]}が上がった！`;
    }else{
      event=`${PLAYERS[player]}が${cards.length}枚出した。`;
    }
    if(RULES.revolution && cards.length===4){state.revolution=!state.revolution;event+=' 革命！';}
    state.message=event;
    selected.clear();

    if(state.finishOrder.length>=PLAYER_COUNT-1){endGame();return;}
    if(RULES.eightCut && cards.some(c=>!c.joker && c.rank===8)){
      const lead=player;
      state.lastPlay=null;state.passed.clear();
      state.current=state.hands[lead].length ? lead : getNextActive(lead);
      state.message+=' 8切り！場が流れたよ。';
    }else{
      state.current=getNextActive(player);
    }
    render();scheduleCpu();
  }

  function pass(player){
    if(daifugoOnlineGameActive){
      if(player!==0||daifugoOnlineActionBusy)return;
      if(daifugoOnlineOpponentGone)return;
      if(!state.lastPlay){state.message='最初にカードを出してね。';render();return;}
      void submitDaifugoOnlineAction('pass',[]);
      return;
    }
    if(!state.lastPlay){state.message='最初にカードを出してね。';render();return;}
    state.passed.add(player);
    const leader=state.lastPlay.player;
    const others=activePlayers().filter(p=>p!==leader);
    if(others.every(p=>state.passed.has(p))){
      state.lastPlay=null;state.passed.clear();
      state.current=state.hands[leader].length ? leader : getNextActive(leader);
      state.message='全員がパス。場が流れたよ！';
    }else{
      state.current=getNextActive(player);
      state.message=`${PLAYERS[player]}はパス。`;
    }
    selected.clear();render();scheduleCpu();
  }

  function chooseCpuMove(player){
    const hand=state.hands[player];
    const moves=possibleMoves(hand,state.lastPlay?.combo || null,state.firstMove);
    if(!moves.length) return null;
    if(state.lastPlay){
      // なるべく低いカードで返し、ジョーカーは温存する
      moves.sort((a,b)=>{
        const av=a.combo.rank+(a.combo.hasJoker?7:0)+(a.cards.some(c=>c.rank===8)?-0.2:0);
        const bv=b.combo.rank+(b.combo.hasJoker?7:0)+(b.cards.some(c=>c.rank===8)?-0.2:0);
        return state.revolution ? bv-av : av-bv;
      });
      if(moves.length>1 && Math.random()<0.09 && !state.firstMove) return null;
      return moves[0];
    }
    // リードでは低い数字を優先。手札をまとめて減らせるペア・組も少し優遇
    moves.sort((a,b)=>{
      const score=m=> (m.combo.rank*1.25) - (m.cards.length-1)*2.8 + (m.combo.hasJoker?8:0) + (m.cards.some(c=>c.rank===8)?1.2:0);
      return score(a)-score(b);
    });
    return moves[0];
  }

  function scheduleCpu(){
    if(daifugoOnlineGameActive&&state&&state.current!==0){render();return;}
    if(cpuTimer) clearTimeout(cpuTimer);
    if(humanPassTimer) clearTimeout(humanPassTimer);
    render();
    if(state.gameOver) return;
    if(state.current!==0){
      cpuTimer=setTimeout(()=>cpuTurn(),650+Math.random()*380);
    }else{
      const moves=possibleMoves(state.hands[0],state.lastPlay?.combo || null,state.firstMove);
      if(moves.length===0 && state.lastPlay){
        state.message='出せるカードがないため、自動でパスします…';
        render();
        humanPassTimer=setTimeout(()=>{
          if(!state.gameOver && state.current===0 && state.lastPlay &&
             possibleMoves(state.hands[0],state.lastPlay.combo,state.firstMove).length===0){
            pass(0);
          }
        },700);
      }
    }
  }
  function cpuTurn(){
    if(daifugoOnlineGameActive||state.gameOver || state.current===0) return;
    const player=state.current;
    const move=chooseCpuMove(player);
    if(move) playCards(player,move.cards);
    else pass(player);
  }

  async function submitDaifugoWin(rankingMode){
    const mode=rankingMode==='wins-online'?'wins-online':'wins-bot';
    const modeLabel=mode==='wins-online'?'オンライン対戦':'CPU対戦';
    const status=$('rankSubmitStatus');
    if(status) status.textContent=modeLabel+'の勝利数をランキングに登録しています...';
    try{
      if(!window.KuroGames) throw new Error('ランキングSDKを読み込めませんでした。');
      const config=await window.KuroGames.init({gameId:'2eb37847-1b7e-43e4-ad98-901d5b830ac4'});
      if(!config.features || config.features.ranking!==true) throw new Error('ランキング機能が無効になっています。');
      const result=await window.KuroGames.ranking.submit(1,{mode:mode,submissionId:rankingRoundId,metadata:{metric:'wins',game:'daifugo',opponentMode:mode==='wins-online'?'online':'bot'}});
      if(status) status.textContent=modeLabel+'ランキング登録完了！ 累計 '+(Number(result.score)||1)+'勝';
    }catch(error){
      const message=error && error.message ? error.message : '';
      if(status){
        status.textContent=(message.indexOf('KUROアカウント')>=0 || message.indexOf('ログイン')>=0)
          ? 'KUROアカウントでログインすると勝利数が登録されます。'
          : message.indexOf('サーバー検証方式への移行中')>=0
            ? 'CPU戦ランキングはサーバー検証対応中です。オンライン勝利数は引き続き登録できます。'
            : 'ランキング登録に失敗しました。ログイン状態と通信を確認してください。';
      }
      console.warn('大富豪ランキング登録:',error);
    }
  }

  async function loadDaifugoRanking(rankingMode){
    const requestId=++daifugoRankingRequestId;
    const mode=rankingMode==='wins-online'?'wins-online':'wins-bot';
    const modeLabel=mode==='wins-online'?'オンライン対戦':'CPU対戦';
    const overlay=$('rankingOverlay');
    const status=$('rankingStatus');
    const list=$('globalRankingList');
    $('rankingBotTab').classList.toggle('active',mode==='wins-bot');
    $('rankingOnlineTab').classList.toggle('active',mode==='wins-online');
    $('rankingBotTab').setAttribute('aria-pressed',mode==='wins-bot'?'true':'false');
    $('rankingOnlineTab').setAttribute('aria-pressed',mode==='wins-online'?'true':'false');
    overlay.classList.add('show');
    status.textContent=modeLabel+'ランキングを読み込んでいます...';
    list.innerHTML='';
    try{
      if(!window.KuroGames) throw new Error('ランキングSDKを読み込めませんでした。');
      const config=await window.KuroGames.init({gameId:'2eb37847-1b7e-43e4-ad98-901d5b830ac4'});
      if(requestId!==daifugoRankingRequestId)return;
      if(!config.features || config.features.ranking!==true) throw new Error('ランキング機能が無効になっています。');
      const rows=await window.KuroGames.ranking.get({mode:mode,limit:20});
      if(requestId!==daifugoRankingRequestId)return;
      if(!rows || !rows.length){
        status.textContent=modeLabel+'のランキング記録はまだありません。1位になると記録されます。';
        return;
      }
      status.textContent=modeLabel+'・累計勝利数 TOP '+rows.length;
      list.innerHTML=rows.map(function(row,index){
        const rank=Number(row.rank)||index+1;
        const name=escapeHtml(row.user && row.user.username ? row.user.username : 'プレイヤー');
        const wins=Math.max(0,Number(row.score)||0);
        return '<div class="global-rank-row"><div class="global-rank-no">'+rank+'位</div><div class="global-rank-name">'+name+'</div><div class="global-rank-wins">'+wins+'勝</div></div>';
      }).join('');
    }catch(error){
      if(requestId!==daifugoRankingRequestId)return;
      const message=error && error.message ? error.message : '';
      if(mode==='wins-bot' && message.indexOf('サーバー検証')>=0){
        status.textContent='CPU戦ランキングはサーバー検証対応中のため、一時停止しています。オンライン対戦ランキングは利用できます。';
      }else{
        status.textContent=(message.indexOf('KUROアカウント')>=0 || message.indexOf('ログイン')>=0)
          ? 'ランキングを見るにはKUROアカウントでログインしてください。'
          : 'ランキングを取得できませんでした。時間をおいて再度お試しください。';
      }
      console.warn('大富豪ランキング取得:',error);
    }
  }

  function endGame(){
    const remaining=activePlayers();
    if(remaining.length){state.finishOrder.push(...remaining);}
    state.gameOver=true;
    state.lastPlay=null;
    state.message='ゲーム終了！順位が決まったよ。';
    render();
    const rankHtml=state.finishOrder.map((p,i)=>`<div class="rank-row ${i===0?'first':''}"><span class="rank-name">${i+1}位　${escapeHtml(PLAYERS[p])}</span><span class="rank-title">${PLACE[i]||'順位確定'}</span></div>`).join('');
    $('ranking').innerHTML=rankHtml;
    const playerWon=state.finishOrder[0]===0;
    $('resultTitle').textContent=playerWon?'あなたが大富豪！':'ゲーム終了！';
    $('rankSubmitStatus').textContent=playerWon?(daifugoOnlineGameActive?'オンライン勝利数は対局サーバーで記録しました。':'CPU対戦の勝利数をランキングに登録しています...'):'1位のときにランキングへ加算されます。';
    if(!rankingSubmittedThisGame){
      rankingSubmittedThisGame=true;
      if(daifugoOnlineGameActive){
        $('rankSubmitStatus').textContent='オンラインの勝敗数は対局サーバーで記録しました。';
      }else if(playerWon){
        submitDaifugoWin('wins-bot');
      }else{
        $('rankSubmitStatus').textContent='CPU戦の敗北数は、サーバー検証対応後に集計されます。';
      }
    }
    $('resultOverlay').classList.add('show');
  }

  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function cardHTML(c,small=false,sel=false,playable=false){
    const red=isRed(c)?' red':''; const joker=c.joker?' joker':''; const selectedClass=sel?' selected':'';
    const playableClass=playable?' playable':''; const dimClass=(!small && state.current===0 && !state.gameOver && !playable)?' not-playable':'';
    const rank=c.joker?'J':cardLabel(c);
    const suit=cardText(c);
    return `<div class="card${red}${joker}${selectedClass}${playableClass}${dimClass}" data-card="${c.id}" aria-label="${escapeHtml(cardLabel(c)+' '+(c.suit||''))}"><div class="corner">${escapeHtml(rank)}<br>${escapeHtml(suit)}</div><div class="suit-big">${escapeHtml(suit)}</div><div class="rank-big">${escapeHtml(c.joker?'★':rank)}</div></div>`;
  }
  function seatHTML(i){
    const out=state.hands[i].length===0;
    const turn=state.current===i&&!state.gameOver;
    const finish=state.finishOrder.indexOf(i);
    const count=state.hands[i].length;
    const status=out?`<span class="place-tag">${PLACE[finish]||'上がり'}</span>`:(turn?'<span class="turn-dot"></span><span>'+(i===0?'あなたの番':(daifugoOnlineGameActive?'対戦相手の番':'CPU思考中'))+'</span>':'<span>待機中</span>');
    const backs=i===0?'':`<div class="back-cards">${Array.from({length:Math.min(count,9)},()=>'<span class="back"></span>').join('')}</div>`;
    return `<div class="seat-head"><div><div class="seat-name">${escapeHtml(PLAYERS[i])}</div><div class="seat-role">${i===0?'PLAYER':'<span class="cpu-avatar cpu-avatar-'+i+'" role="img" aria-label="CPUプレイヤー" title="CPUプレイヤー"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2" fill="currentColor"></circle><path d="M5 20c.4-4.2 3-6.5 7-6.5s6.6 2.3 7 6.5" fill="currentColor"></path></svg></span>'}</div></div><div class="seat-count">${out?'上がり':count+' 枚'}</div></div><div class="seat-status">${status}</div>${backs}`;
  }

  function render(){
    if(!state)return;
    [0,1,2,3].forEach(i=>{
      const el=$('seat'+i);
      if(i>=PLAYER_COUNT){el.style.display='none';return;}
      el.style.display='';
      el.className='seat '+(i===0?'seat-bottom':PLAYER_COUNT===2?'seat-top':PLAYER_COUNT===3?(i===1?'seat-top':'seat-left'):(i===1?'seat-left':i===2?'seat-top':'seat-right'));
      el.innerHTML=seatHTML(i);
      el.classList.toggle('active',state.current===i&&!state.gameOver);
      el.classList.toggle('finished',state.hands[i].length===0);
    });
    const hand=state.hands[0];
    $('handCount').textContent=`(${hand.length}枚)`;
    $('myCount').textContent=`${hand.length} 枚`;
    $('finishedCount').textContent=`${state.finishOrder.length} / ${PLAYER_COUNT-1}`;
    $('turnLabel').textContent=state.gameOver?'終了':PLAYERS[state.current];
    $('strength').textContent=state.revolution?'革命中':'通常';
    $('message').textContent=state.message;
    const plays=$('playedCards');
    if(state.lastPlay){
      plays.innerHTML=state.lastPlay.cards.map(c=>cardHTML(c,true,false)).join('');
      $('lastAction').textContent=`${PLAYERS[state.lastPlay.player]} が出したカード`;
    }else{
      plays.innerHTML='<div class="empty-table">場にカードはありません</div>';
      $('lastAction').textContent=state.gameOver?'ゲーム終了': '次の人がカードを出せます';
    }
    const humanTurn=state.current===0&&!state.gameOver&&!daifugoOnlineOpponentGone;
    const legalMoves=humanTurn?possibleMoves(hand,state.lastPlay?.combo || null,state.firstMove):[];
    const playableIds=new Set(legalMoves.flatMap(move=>move.cards.map(c=>c.id)));
    $('hand').innerHTML=hand.map(c=>cardHTML(c,false,selected.has(c.id),playableIds.has(c.id))).join('');
    $('hand').querySelectorAll('.card').forEach(el=>{
      el.addEventListener('click',()=>{
        if(state.current!==0||state.gameOver)return;
        const id=Number(el.dataset.card);
        if(selected.has(id))selected.delete(id);else selected.add(id);
        render();
      });
    });
    $('playBtn').disabled=!humanTurn||selected.size===0;
    $('passBtn').disabled=!humanTurn||!state.lastPlay;
    $('clearBtn').disabled=!humanTurn||selected.size===0;
    if(daifugoOnlineActionBusy){$('playBtn').disabled=true;$('passBtn').disabled=true;$('clearBtn').disabled=true;}
    $('handHint').textContent=!humanTurn?(state.gameOver?'ゲーム終了':`${PLAYERS[state.current]}の手番です`):
      (legalMoves.length===0?'出せるカードがないので自動パス':`${playableIds.size}枚が出せる候補（緑色） · 選んで「カードを出す」`);
  }

  
  const DAIFUGO_ONLINE_GAME_ID='2eb37847-1b7e-43e4-ad98-901d5b830ac4';
  let daifugoOnlineRoom=null;
  let daifugoOnlineUserId=null;
  let daifugoOnlineOffPlayers=null;
  let daifugoOnlineOffMessages=null;
  let daifugoOnlineOffClosed=null;
  let daifugoOnlineBusy=false;
  let daifugoMatchmakingActive=false;
  let daifugoMatchJoinPending=false;
  let daifugoMatchCancelRequested=false;
  let daifugoMatchStartedAt=0;
  let daifugoMatchClock=null;
  let daifugoMatchPollTimer=null;
  let daifugoMatchPollBusy=false;
  let daifugoOnlineReadyBusy=false;
  let daifugoReadySyncBusy=false;
  let daifugoReadyCountdownTimer=null;
  let daifugoReadyStatusTimer=null;
  let daifugoReadyHadTwoPlayers=false;
  let daifugoReadyReturnHandled=false;
  let daifugoOnlineGameActive=false;let daifugoOnlineLastVersion=-1;
  let daifugoOnlineGameStartBusy=false;
  let daifugoLobbyStartRequestBusy=false;
  let daifugoOnlineGamePollTimer=null;
  let daifugoOnlineGamePollBusy=false;
  let daifugoOnlineActionBusy=false;
  let daifugoOnlineGameEnded=false;
  let daifugoOnlineOpponentGone=false;
  let daifugoOnlineLastPublicState=null;

  function setDaifugoOnlineStatus(message,isError){
    const el=$('onlineStatus');
    if(!el)return;
    el.textContent=message;
    el.className='online-status'+(isError?' error':'');
  }
  function daifugoOnlineRulesFromForm(){
    return {
      revolution:$('onlineRuleRevolution').checked,
      eight:$('onlineRuleEight').checked,
      joker:$('onlineRuleJoker').checked,
      spade3:$('onlineRuleSpade3').checked
    };
  }
  function daifugoOnlineRulesLabel(rules){
    rules=rules||{};
    const labels=[];
    if(rules.revolution)labels.push('革命');
    if(rules.eight)labels.push('8切り');
    if(rules.joker)labels.push('ジョーカー');
    if(rules.spade3)labels.push('スペ3返し');
    return labels.length?labels.join(' ・ '):'追加ルールなし';
  }
  async function prepareDaifugoOnline(){
    if(!window.KuroGames)throw new Error('オンラインSDKを読み込めませんでした。');
    await window.KuroGames.init({gameId:DAIFUGO_ONLINE_GAME_ID});
    const user=await window.KuroGames.auth.getUser();
    if(!user||!user.id)throw new Error('オンライン対戦にはKUROアカウントでのログインが必要です。');
    daifugoOnlineUserId=user.id;
    const config=window.KuroGames.config||{};
    if(!config.features||config.features.multiplayer!==true){
      throw new Error('このゲームのオンライン対戦機能がまだ有効になっていません。');
    }
    return config;
  }
  function setDaifugoOnlinePane(lobby,view){
    const searching=view==='search';
    const ready=view==='ready';
    $('onlineHomePane').hidden=!!lobby||searching||ready;
    $('onlineLobbyPane').hidden=!lobby||searching||ready;
    $('onlineSearchingPane').hidden=!searching;
    $('onlineReadyPane').hidden=!ready;
  }
  function cleanupDaifugoOnlineSubscriptions(){
    [daifugoOnlineOffPlayers,daifugoOnlineOffMessages,daifugoOnlineOffClosed].forEach(function(off){
      if(typeof off==='function'){try{off();}catch(e){console.warn(e);}}
    });
    daifugoOnlineOffPlayers=null;
    daifugoOnlineOffMessages=null;
    daifugoOnlineOffClosed=null;
  }
  function renderDaifugoOnlinePlayers(players){
    const list=$('onlinePlayerList');
    list.innerHTML='';
    players=(players||[]).slice(0,2);
    $('onlinePlayerCount').textContent=players.length+' / 2';
    players.forEach(function(player){
      const row=document.createElement('div');
      row.className='online-player-row';
      const avatar=document.createElement('div');
      avatar.className='online-player-avatar';
      const name=String(player.displayName||'プレイヤー');
      avatar.textContent=name.slice(0,1).toUpperCase();
      const label=document.createElement('div');
      label.className='online-player-name';
      label.textContent=name;
      const tag=document.createElement('span');
      tag.className='online-player-tag';
      tag.textContent=player.userId===daifugoOnlineUserId?'あなた':(daifugoOnlineRoom&&daifugoOnlineRoom.room&&player.userId===daifugoOnlineRoom.room.host_user_id?'ホスト':'参加中');
      row.appendChild(avatar);row.appendChild(label);row.appendChild(tag);list.appendChild(row);
    });
    for(let i=players.length;i<2;i++){
      const empty=document.createElement('div');
      empty.className='online-player-row online-player-empty';
      const avatar=document.createElement('div');
      avatar.className='online-player-avatar';
      avatar.textContent='＋';
      const label=document.createElement('div');
      label.className='online-player-name';
      label.textContent='参加者を待っています';
      empty.appendChild(avatar);empty.appendChild(label);list.appendChild(empty);
    }
    $('onlineLobbyStatus').textContent=players.length>=2
      ?'2人揃いました。ロビー接続は正常です。'
      :'対戦相手を待っています。ルームコードを共有してください。';
  }
  async function enterDaifugoOnlineLobby(room,initialRules){
    cleanupDaifugoOnlineSubscriptions();
    daifugoOnlineRoom=room;
    setDaifugoOnlinePane(true);
    $('onlineRoomCodeDisplay').textContent=(room.room&&room.room.room_code)||'------';
    $('onlineLobbyStatus').textContent='ルームの状態を読み込んでいます…';
    let snapshot=await room.getState();
    let publicState=snapshot&&snapshot.state?snapshot.state:{};
    const isHost=!!(room.room&&room.room.host_user_id===daifugoOnlineUserId);
    if(isHost&&!snapshot.state){
      const nextState={phase:'lobby',rules:initialRules||{revolution:true,eight:true,joker:true,spade3:true}};
      const updated=await room.updateState(nextState,snapshot.updatedAt||null);
      if(updated&&updated.conflict){
        snapshot=await room.getState();
        publicState=snapshot&&snapshot.state?snapshot.state:nextState;
      }else{
        publicState=nextState;
      }
    }
    $('onlineLobbyRules').textContent='ルール：'+daifugoOnlineRulesLabel(publicState.rules);
    daifugoOnlineOffPlayers=room.onPlayersChange(renderDaifugoOnlinePlayers);
    daifugoOnlineOffMessages=room.onMessage(function(event){
      if(event&&event.type==='room-state-updated'){
        room.getState().then(function(latest){
          if(latest&&latest.state)$('onlineLobbyRules').textContent='ルール：'+daifugoOnlineRulesLabel(latest.state.rules);
        }).catch(function(error){console.warn('ルール同期:',error);});
      }
    });
    daifugoOnlineOffClosed=room.onRoomClosed(function(){
      cleanupDaifugoOnlineSubscriptions();
      daifugoOnlineRoom=null;
      setDaifugoOnlinePane(false);
      setDaifugoOnlineStatus('ホストがルームを閉じました。別のルームに参加できます。',true);
    });
  }
  function stopDaifugoMatchmakingTimers(){
    if(daifugoMatchClock){clearInterval(daifugoMatchClock);daifugoMatchClock=null;}
    if(daifugoMatchPollTimer){clearInterval(daifugoMatchPollTimer);daifugoMatchPollTimer=null;}
  }
  function stopDaifugoReadyTimers(){
    if(daifugoReadyCountdownTimer){clearInterval(daifugoReadyCountdownTimer);daifugoReadyCountdownTimer=null;}
    if(daifugoReadyStatusTimer){clearInterval(daifugoReadyStatusTimer);daifugoReadyStatusTimer=null;}
  }
  function updateDaifugoSearchElapsed(){
    const seconds=Math.max(0,Math.floor((Date.now()-daifugoMatchStartedAt)/1000));
    const mm=String(Math.floor(seconds/60)).padStart(2,'0');
    const ss=String(seconds%60).padStart(2,'0');
    $('onlineSearchElapsed').textContent='検索時間 '+mm+':'+ss;
  }
  async function cancelDaifugoRandomSearch(){
    daifugoMatchCancelRequested=true;
    daifugoMatchmakingActive=false;
    stopDaifugoMatchmakingTimers();
    if(!daifugoMatchJoinPending){
      try{if(window.KuroGames)await window.KuroGames.multiplayer.cancelRandomMatch();}catch(error){console.warn('マッチングキャンセル:',error);}
    }
    setDaifugoOnlinePane(false);
    setDaifugoOnlineStatus('ランダムマッチをキャンセルしました。',false);
  }
  async function pollDaifugoRandomMatch(){
    if(!daifugoMatchmakingActive||daifugoMatchPollBusy)return;
    daifugoMatchPollBusy=true;
    try{
      const result=await window.KuroGames.multiplayer.getRandomMatchStatus();
      if(daifugoMatchCancelRequested||!daifugoMatchmakingActive){
        if(result&&result.status==='matched'&&result.room){try{await result.room.leave();}catch(error){console.warn('キャンセル後の部屋退出:',error);}}
        else{try{await window.KuroGames.multiplayer.cancelRandomMatch();}catch(error){}}
        return;
      }
      if(result&&result.status==='matched'&&result.room){
        daifugoMatchmakingActive=false;
        stopDaifugoMatchmakingTimers();
        await enterDaifugoRandomReady(result.room,daifugoOnlineRulesFromForm());
      }else if(result&&result.status==='cancelled'){
        daifugoMatchmakingActive=false;
        stopDaifugoMatchmakingTimers();
        setDaifugoOnlinePane(false);
        setDaifugoOnlineStatus('検索状態が終了しました。もう一度ランダムマッチを開始してください。',true);
      }
    }catch(error){
      console.warn('ランダムマッチ状態確認:',error);
      if(daifugoMatchmakingActive)$('onlineSearchElapsed').textContent='検索中 · 接続を再確認しています';
    }finally{daifugoMatchPollBusy=false;}
  }
  function renderDaifugoReadyPlayers(players,readyState){
    const list=$('onlineReadyPlayers');
    if(!list)return;
    list.innerHTML='';
    players=(players||[]).slice(0,2);
    players.forEach(function(player){
      const isReady=!!(readyState&&Array.isArray(readyState.readyUserIds)&&readyState.readyUserIds.includes(player.userId));
      const card=document.createElement('div');
      card.className='online-ready-player';
      const avatar=document.createElement('div');
      avatar.className='online-ready-avatar';
      avatar.textContent=String(player.displayName||'P').slice(0,1).toUpperCase();
      const name=document.createElement('div');
      name.className='online-ready-name';
      name.textContent=player.userId===daifugoOnlineUserId?'あなた':String(player.displayName||'対戦相手');
      const status=document.createElement('span');
      status.className='online-ready-state'+(isReady?' is-ready':'');
      status.textContent=isReady?'準備完了':'準備中';
      card.appendChild(avatar);card.appendChild(name);card.appendChild(status);list.appendChild(card);
    });
    if(players.length<2){
      const waiting=document.createElement('div');
      waiting.className='online-ready-player';
      waiting.innerHTML='<div class="online-ready-avatar">?</div><div class="online-ready-name">接続を確認中</div><span class="online-ready-state">待機中</span>';
      list.appendChild(waiting);
    }
    const ownReady=!!(readyState&&Array.isArray(readyState.readyUserIds)&&readyState.readyUserIds.includes(daifugoOnlineUserId));
    $('onlineReadyRules').textContent='対戦ルール：'+daifugoOnlineRulesLabel(readyState&&readyState.rules);
    const finished=readyState&&readyState.phase==='started';
    const bothReady=!!(readyState&&readyState.bothReady);
    const manualStart=readyState&&readyState.manualStart===true;
    const isHost=!!(daifugoOnlineRoom&&daifugoOnlineRoom.room&&daifugoOnlineRoom.room.host_user_id===daifugoOnlineUserId);
    const button=$('onlineReadyToggle');
    button.disabled=!!(finished||daifugoOnlineReadyBusy);
    button.classList.toggle('is-ready',ownReady);
    button.textContent=finished?'対戦開始済み':ownReady?'準備を取り消す':'準備完了';
    const startButton=$('onlineStartGame');
    startButton.hidden=!(manualStart&&isHost&&!finished);
    startButton.disabled=!bothReady||daifugoOnlineGameStartBusy||daifugoLobbyStartRequestBusy||finished;
    startButton.textContent=bothReady?'対戦を開始する':'相手の準備完了を待っています';
    $('onlineReadyStatus').textContent=finished?'ホストが対戦を開始しました。':bothReady?(manualStart?'全員の準備が完了しました。ホストが開始できます。':'全員の準備が完了しました。対戦を開始しています。'):ownReady?'準備完了。相手の準備を待っています。':'準備ができたら「準備完了」を押してください。';
  }
  async function syncDaifugoReadyState(){
    if(!daifugoOnlineRoom||daifugoReadySyncBusy)return;
    daifugoReadySyncBusy=true;
    try{
      const results=await Promise.all([
        daifugoOnlineRoom.getState(),
        window.KuroGames.multiplayer.getDaifugoReadyState(daifugoOnlineRoom.room.id)
      ]);
      const snapshot=results[0];
      const secureReady=results[1]||{};
      const shared=snapshot&&snapshot.state&&snapshot.state.kind==='daifugo-random-match'?snapshot.state:{kind:'daifugo-random-match',phase:'ready',readyUserIds:[],startedAt:null,rules:{revolution:true,eight:true,joker:true,spade3:true}};
      const readyState=Object.assign({},shared,{
        readyUserIds:Array.isArray(secureReady.readyUserIds)?secureReady.readyUserIds:[],
        bothReady:secureReady.bothReady===true
      });
      const players=daifugoOnlineRoom.getPlayers();
      renderDaifugoReadyPlayers(players,readyState);
      if(readyState.phase==='started'){
        $('onlineReadyCountdown').textContent='START!';
        void startDaifugoOnlineGame(readyState.rules);
      }else if(readyState.bothReady&&readyState.manualStart!==true&&daifugoOnlineRoom.room&&daifugoOnlineRoom.room.host_user_id===daifugoOnlineUserId){
        // Quick-match and AI rooms keep their existing automatic start behavior.
        const startedState=Object.assign({},shared,{
          kind:'daifugo-random-match',
          phase:'started',
          readyUserIds:readyState.readyUserIds,
          startedAt:Date.now()
        });
        const updated=await daifugoOnlineRoom.updateState(startedState,snapshot&&snapshot.updatedAt||null,{hostOnly:true});
        if(updated&&!updated.conflict){
          $('onlineReadyCountdown').textContent='START!';
          void startDaifugoOnlineGame(startedState.rules);
          return;
        }
        $('onlineReadyStatus').textContent='対戦開始を同期しています…';
      }else{
        if(daifugoReadyCountdownTimer){clearInterval(daifugoReadyCountdownTimer);daifugoReadyCountdownTimer=null;}
        $('onlineReadyCountdown').textContent='';
      }
    }catch(error){console.warn('準備状態の同期:',error);}
    finally{daifugoReadySyncBusy=false;}
  }
  async function setDaifugoOnlineReady(nextReady){
    if(!daifugoOnlineRoom||daifugoOnlineReadyBusy)return;
    daifugoOnlineReadyBusy=true;
    try{
      const snapshot=await daifugoOnlineRoom.getState();
      const current=snapshot&&snapshot.state&&snapshot.state.kind==='daifugo-random-match'
        ?snapshot.state
        :{kind:'daifugo-random-match',phase:'ready',startedAt:null,rules:daifugoOnlineRulesFromForm()};
      if(current.phase==='countdown'||current.phase==='started')return;
      const secureReady=await window.KuroGames.multiplayer.setDaifugoReady(daifugoOnlineRoom.room.id,!!nextReady);
      const readyIds=Array.isArray(secureReady.readyUserIds)?secureReady.readyUserIds:[];
      const bothReady=secureReady.bothReady===true;
      const updatedState={
        kind:'daifugo-random-match',
        phase:'ready',
        readyUserIds:readyIds,
        startedAt:null,
        rules:current.rules||daifugoOnlineRulesFromForm()
      };
      if(snapshot&&snapshot.state&&snapshot.state.kind==='daifugo-random-match'&&snapshot.state.phase==='started'){
        await syncDaifugoReadyState();
        return;
      }
      await syncDaifugoReadyState();
    }catch(error){
      $('onlineReadyStatus').textContent=error&&error.message?error.message:'準備状態を更新できませんでした。';
    }finally{
      daifugoOnlineReadyBusy=false;
      await syncDaifugoReadyState();
    }
  }
  let daifugoOpponentReturnTimer=null;
  async function handleDaifugoOpponentLeft(){
    if(daifugoOnlineGameActive){
      daifugoOnlineOpponentGone=true;
      stopDaifugoOnlineGamePolling();
      if(state&&!state.gameOver){state.message='対戦相手が退出しました。対局は中断されています。';render();}
      return;
    }
    if(daifugoReadyReturnHandled)return;
    daifugoReadyReturnHandled=true;
    stopDaifugoReadyTimers();
    $('onlineReadyStatus').textContent='対戦相手が退出しました。ホームへ戻って再検索できます。';
    $('onlineReadyToggle').disabled=true;
    $('onlineReadyCountdown').textContent='';
  }
  async function enterDaifugoRandomReady(room,initialRules,manualStart){
    cleanupDaifugoOnlineSubscriptions();
    stopDaifugoReadyTimers();
    daifugoOnlineRoom=room;
    daifugoReadyHadTwoPlayers=false;
    daifugoReadyReturnHandled=false;
    daifugoOnlineReadyBusy=false;
    setDaifugoOnlinePane(false,'ready');
    $('onlineReadyStatus').textContent='対戦ルームに接続しました。準備状態を同期しています。';
    $('onlineReadyCountdown').textContent='';
    const players=room.getPlayers();
    daifugoReadyHadTwoPlayers=players.length>=2;
    daifugoOnlineOffPlayers=room.onPlayersChange(function(nextPlayers){
      renderDaifugoReadyPlayers(nextPlayers,null);
      if(nextPlayers.length>=2)daifugoReadyHadTwoPlayers=true;
      else if(daifugoReadyHadTwoPlayers)void handleDaifugoOpponentLeft();
      void syncDaifugoReadyState();
    });
    daifugoOnlineOffMessages=room.onMessage(function(event){
      if(event&&event.type==='room-state-updated')void syncDaifugoReadyState();
    });
    daifugoOnlineOffClosed=room.onRoomClosed(function(){
      void handleDaifugoOpponentLeft();
    });
    for(let attempt=0;attempt<6;attempt++){
      const snapshot=await room.getState();
      if(snapshot&&snapshot.state&&snapshot.state.kind==='daifugo-random-match')break;
      const initState={kind:'daifugo-random-match',phase:'ready',manualStart:manualStart===true,readyUserIds:[],startedAt:null,rules:initialRules||daifugoOnlineRulesFromForm()};
      const updated=await room.updateState(initState,snapshot&&snapshot.updatedAt||null);
      if(!updated||!updated.conflict)break;
    }
    await syncDaifugoReadyState();
    daifugoReadyStatusTimer=setInterval(function(){void syncDaifugoReadyState();},4000);
  }
  function stopDaifugoOnlineGamePolling(){
    if(daifugoOnlineGamePollTimer){clearInterval(daifugoOnlineGamePollTimer);daifugoOnlineGamePollTimer=null;}
    daifugoOnlineGamePollBusy=false;
  }
  function applyDaifugoOnlineGameSnapshot(result){
    const publicState=result&&result.publicState;const incomingVersion=Number(result&&result.version);if(Number.isInteger(incomingVersion)&&incomingVersion>=0&&incomingVersion<=daifugoOnlineLastVersion)return;if(Number.isInteger(incomingVersion)&&incomingVersion>=0)daifugoOnlineLastVersion=incomingVersion;
    if(!publicState||!Array.isArray(publicState.players))throw new Error('対局データを読み取れませんでした。');
    const me=publicState.players.find(player=>player.userId===daifugoOnlineUserId);
    const opponent=publicState.players.find(player=>player.userId!==daifugoOnlineUserId);
    if(!me||!opponent)throw new Error('対戦プレイヤー情報を取得できませんでした。');
    const toLocalIndex=userId=>userId===daifugoOnlineUserId?0:1;
    const finished=publicState.phase==='finished';
    const myHand=Array.isArray(result.hand)?result.hand:[];
    const opponentCount=Math.max(0,Number(opponent.cardCount)||0);
    const hiddenOpponentHand=Array.from({length:opponentCount},(_,index)=>({id:1000+index,rank:3,suit:'♠',joker:false}));
    const last=publicState.lastPlay;
    const lastCards=last&&Array.isArray(last.cards)?last.cards:[];
    const lastPlay=last?{
      player:toLocalIndex(last.userId),
      cards:lastCards,
      combo:{
        count:Number(last.count)||lastCards.length,
        rank:Number(last.comboRank)||0,
        hasJoker:!!last.hasJoker,
        single:lastCards.length===1?lastCards[0]:null
      }
    }:null;
    state={
      hands:finished?[[],[]]:[myHand,hiddenOpponentHand],
      current:publicState.currentUserId?toLocalIndex(publicState.currentUserId):0,
      lastPlay:lastPlay,
      passed:new Set((Array.isArray(publicState.passedUserIds)?publicState.passedUserIds:[]).map(toLocalIndex)),
      revolution:!!publicState.revolution,
      finishOrder:(Array.isArray(publicState.finishOrder)?publicState.finishOrder:[]).map(toLocalIndex),
      gameOver:false,
      firstMove:false,
      message:String(publicState.message||''),
      playerCount:2
    };
    PLAYER_COUNT=2;
    PLAYERS=['あなた',String(opponent.displayName||'対戦相手')];
    RULES={
      revolution:!!(publicState.rules&&publicState.rules.revolution),
      eightCut:!!(publicState.rules&&publicState.rules.eight),
      joker:!!(publicState.rules&&publicState.rules.joker),
      spade3:!!(publicState.rules&&publicState.rules.spade3)
    };
    daifugoOnlineLastPublicState=publicState;
    selected.clear();
    $('activeRuleChips').innerHTML=[['revolution','革命'],['eightCut','8切り'],['joker','ジョーカー'],['spade3','スペ3返し']]
      .filter(([key])=>RULES[key]).map(([,label])=>'<span class="rule-chip">'+label+'あり</span>').join('')||'<span class="rule-chip">基本ルール</span>';
    $('homeOverlay').style.display='none';
    $('setupOverlay').style.display='none';
    $('onlineOverlay').style.display='none';
    $('rankingOverlay').classList.remove('show');
    if(finished){
      if(!daifugoOnlineGameEnded){
        daifugoOnlineGameEnded=true;
        stopDaifugoOnlineGamePolling();
        $('resultOverlay').classList.remove('show');
        endGame();
      }
      return;
    }
    $('resultOverlay').classList.remove('show');
    scheduleCpu();
  }
  async function pollDaifugoOnlineGameState(){
    if(!daifugoOnlineGameActive||daifugoOnlineGamePollBusy||daifugoOnlineActionBusy||!daifugoOnlineRoom||daifugoOnlineOpponentGone)return;
    daifugoOnlineGamePollBusy=true;
    try{
      const latest=await window.KuroGames.multiplayer.getDaifugoGameState(daifugoOnlineRoom.room.id);
      if(daifugoOnlineGameActive)applyDaifugoOnlineGameSnapshot(latest);
    }catch(error){
      if(state&&!state.gameOver){state.message='通信を確認しています。接続が戻ると自動で再同期します。';render();}
      console.warn('大富豪オンライン状態取得:',error);
    }finally{daifugoOnlineGamePollBusy=false;}
  }
  function applyDaifugoOptimisticPlay(cards){
    if(!daifugoOnlineGameActive||!state||state.current!==0||!Array.isArray(cards)||!cards.length)return;
    const combo=makeCombo(cards);
    state.hands[0]=state.hands[0].filter(card=>!cards.some(selectedCard=>selectedCard.id===card.id));
    state.lastPlay={player:0,cards:cards.slice(),combo};
    state.passed=new Set();
    state.firstMove=false;
    if(RULES.revolution&&cards.length===4)state.revolution=!state.revolution;
    if(RULES.eightCut&&cards.some(card=>!card.joker&&card.rank===8)){
      state.lastPlay=null;
      state.passed.clear();
      state.current=state.hands[0].length?0:1;
      state.message='あなたがカードを出しました。8切り！場が流れました。';
    }else{
      state.current=1;
      state.message='あなたがカードを出しました。相手の手番です。';
    }
    selected.clear();
    render();
  }
  async function submitDaifugoOnlineAction(action,cardIds){
    if(!daifugoOnlineGameActive||daifugoOnlineActionBusy||!daifugoOnlineRoom)return;
    daifugoOnlineActionBusy=true;
    let resyncAfterError=false;
    if(action!=='play'&&state)state.message=action==='pass'?'パスを送信しています…':'送信しています…';
    if(action!=='play')render();
    try{
      const result=await window.KuroGames.multiplayer.submitDaifugoGameAction(daifugoOnlineRoom.room.id,action,cardIds||[]);
      applyDaifugoOnlineGameSnapshot(result);
    }catch(error){
      if(state){state.message=error&&error.message?error.message:'操作を送信できませんでした。';render();}
      console.warn('大富豪オンライン操作:',error);
      resyncAfterError=true;
    }finally{
      daifugoOnlineActionBusy=false;
      if(state&&!state.gameOver)render();
      if(resyncAfterError)void pollDaifugoOnlineGameState();
    }
  }
  async function startDaifugoOnlineFromLobby(){
    if(!daifugoOnlineRoom||daifugoOnlineGameStartBusy||daifugoLobbyStartRequestBusy)return;
    if(!daifugoOnlineRoom.room||daifugoOnlineRoom.room.host_user_id!==daifugoOnlineUserId){
      $('onlineReadyStatus').textContent='対戦を開始できるのはルームホストだけです。';
      return;
    }
    daifugoLobbyStartRequestBusy=true;
    try{
      const results=await Promise.all([
        daifugoOnlineRoom.getState(),
        window.KuroGames.multiplayer.getDaifugoReadyState(daifugoOnlineRoom.room.id)
      ]);
      const snapshot=results[0];
      const secureReady=results[1]||{};
      if(secureReady.bothReady!==true){
        $('onlineReadyStatus').textContent='参加者全員が準備完了してから開始できます。';
        await syncDaifugoReadyState();
        return;
      }
      const current=snapshot&&snapshot.state&&snapshot.state.kind==='daifugo-random-match'
        ?snapshot.state:{kind:'daifugo-random-match',rules:daifugoOnlineRulesFromForm()};
      const startedState=Object.assign({},current,{
        kind:'daifugo-random-match',
        phase:'started',
        readyUserIds:Array.isArray(secureReady.readyUserIds)?secureReady.readyUserIds:[],
        startedAt:Date.now()
      });
      const updated=await daifugoOnlineRoom.updateState(startedState,snapshot&&snapshot.updatedAt||null,{hostOnly:true});
      if(updated&&updated.conflict){
        await syncDaifugoReadyState();
        return;
      }
      await syncDaifugoReadyState();
    }catch(error){
      $('onlineReadyStatus').textContent=error&&error.message?error.message:'対戦を開始できませんでした。';
    }finally{
      daifugoLobbyStartRequestBusy=false;
      await syncDaifugoReadyState();
    }
  }
  async function startDaifugoOnlineGame(rules){
    if(daifugoOnlineGameActive||daifugoOnlineGameStartBusy||!daifugoOnlineRoom)return;
    daifugoOnlineGameStartBusy=true;
    stopDaifugoReadyTimers();
    daifugoOnlineOpponentGone=false;
    try{
      $('onlineReadyStatus').textContent='カードを配っています…';
      const initial=await window.KuroGames.multiplayer.startDaifugoGame(daifugoOnlineRoom.room.id,rules||daifugoOnlineRulesFromForm());
      daifugoOnlineLastVersion=-1;daifugoOnlineGameActive=true;
      daifugoOnlineGameEnded=false;
      daifugoOnlineActionBusy=false;
      rankingSubmittedThisGame=false;
      rankingRoundId=(window.crypto&&typeof window.crypto.randomUUID==='function')?window.crypto.randomUUID():'daifugo-online-'+Date.now()+'-'+Math.random().toString(36).slice(2);
      if(cpuTimer)clearTimeout(cpuTimer);
      if(humanPassTimer)clearTimeout(humanPassTimer);
      stopDaifugoOnlineGamePolling();
      $('rankSubmitStatus').textContent='';
      applyDaifugoOnlineGameSnapshot(initial);
      daifugoOnlineGamePollTimer=setInterval(function(){void pollDaifugoOnlineGameState();},1600);
    }catch(error){
      $('onlineReadyStatus').textContent=error&&error.message?error.message:'対局を開始できませんでした。';
      console.warn('大富豪オンライン開始:',error);
    }finally{daifugoOnlineGameStartBusy=false;}
  }

  async function openDaifugoOnline(){
    $('homeOverlay').style.display='none';
    $('setupOverlay').style.display='none';
    $('rankingOverlay').style.display='none';
    $('onlineOverlay').style.display='grid';
    setDaifugoOnlinePane(false);
    setDaifugoOnlineStatus('KUROアカウントとオンライン機能を確認しています…',false);
    try{
      await prepareDaifugoOnline();
      setDaifugoOnlineStatus('接続準備完了。ルーム作成・コード参加・ランダムマッチを選べます。',false);
    }catch(error){
      setDaifugoOnlineStatus(error&&error.message?error.message:'オンライン機能を利用できません。',true);
    }
  }
  async function createDaifugoOnlineRoom(){
    if(daifugoOnlineBusy)return;
    daifugoOnlineBusy=true;
    $('onlineCreateRoom').disabled=true;
    $('onlineQuickMatch').disabled=true;
    try{
      await prepareDaifugoOnline();
      const rules=daifugoOnlineRulesFromForm();
      const room=await window.KuroGames.multiplayer.createRoom({maxPlayers:2});
      await enterDaifugoRandomReady(room,rules,true);
    }catch(error){
      setDaifugoOnlinePane(false);
      setDaifugoOnlineStatus(error&&error.message?error.message:'ルームを作成できませんでした。',true);
    }finally{
      daifugoOnlineBusy=false;
      $('onlineCreateRoom').disabled=false;
      $('onlineQuickMatch').disabled=false;
    }
  }
  async function joinDaifugoOnlineRoom(code){
    if(daifugoOnlineBusy)return;
    code=String(code||'').trim().toUpperCase();
    if(!/^[A-Z0-9]{6}$/.test(code)){
      setDaifugoOnlineStatus('6文字のルームコードを入力してください。',true);
      return;
    }
    daifugoOnlineBusy=true;
    $('onlineJoinRoom').disabled=true;
    $('onlineQuickMatch').disabled=true;
    try{
      await prepareDaifugoOnline();
      const room=await window.KuroGames.multiplayer.joinRoom(code);
      await enterDaifugoRandomReady(room,null,true);
    }catch(error){
      setDaifugoOnlinePane(false);
      setDaifugoOnlineStatus(error&&error.message?error.message:'ルームに参加できませんでした。',true);
    }finally{
      daifugoOnlineBusy=false;
      $('onlineJoinRoom').disabled=false;
      $('onlineQuickMatch').disabled=false;
    }
  }
  async function quickMatchDaifugoOnline(){
    if(daifugoOnlineBusy||daifugoMatchmakingActive)return;
    daifugoOnlineBusy=true;
    daifugoMatchmakingActive=true;
    daifugoMatchCancelRequested=false;
    daifugoMatchStartedAt=Date.now();
    setDaifugoOnlinePane(false,'search');
    updateDaifugoSearchElapsed();
    daifugoMatchClock=setInterval(updateDaifugoSearchElapsed,1000);
    try{
      await prepareDaifugoOnline();
      if(!daifugoMatchmakingActive)return;
      daifugoMatchJoinPending=true;
      const first=await window.KuroGames.multiplayer.findRandomMatch();
      daifugoMatchJoinPending=false;
      if(daifugoMatchCancelRequested||!daifugoMatchmakingActive){
        if(first&&first.status==='matched'&&first.room){try{await first.room.leave();}catch(error){console.warn('キャンセル後の部屋退出:',error);}}
        else{try{await window.KuroGames.multiplayer.cancelRandomMatch();}catch(error){}}
        return;
      }
      if(first&&first.status==='matched'&&first.room){
        daifugoMatchmakingActive=false;
        stopDaifugoMatchmakingTimers();
        await enterDaifugoRandomReady(first.room,daifugoOnlineRulesFromForm());
      }else{
        daifugoMatchPollTimer=setInterval(function(){void pollDaifugoRandomMatch();},1300);
      }
    }catch(error){
      daifugoMatchJoinPending=false;
      daifugoMatchmakingActive=false;
      stopDaifugoMatchmakingTimers();
      setDaifugoOnlinePane(false);
      setDaifugoOnlineStatus(error&&error.message?error.message:'ランダムマッチに接続できませんでした。',true);
    }finally{daifugoOnlineBusy=false;}
  }
  async function leaveDaifugoOnlineRoom(){
    stopDaifugoOnlineGamePolling();
    daifugoOnlineGameActive=false;
    daifugoOnlineGameStartBusy=false;
    daifugoOnlineActionBusy=false;
    daifugoOnlineGameEnded=false;
    daifugoOnlineOpponentGone=false;
    if(daifugoMatchmakingActive||daifugoMatchJoinPending){
      daifugoMatchCancelRequested=true;
      daifugoMatchmakingActive=false;
      stopDaifugoMatchmakingTimers();
      if(!daifugoMatchJoinPending){try{await window.KuroGames.multiplayer.cancelRandomMatch();}catch(error){}}
    }
    stopDaifugoReadyTimers();
    if(daifugoOpponentReturnTimer){clearTimeout(daifugoOpponentReturnTimer);daifugoOpponentReturnTimer=null;}
    const room=daifugoOnlineRoom;
    daifugoOnlineRoom=null;
    cleanupDaifugoOnlineSubscriptions();
    if(room){
      try{await room.leave();}catch(error){console.warn('ルーム退出:',error);}
    }
    $('onlineOverlay').style.display='none';
    showHome();
  }
$('playBtn').addEventListener('click',()=>{
    if(state.current!==0||state.gameOver)return;
    const cards=state.hands[0].filter(c=>selected.has(c.id));
    const err=validatePlay(cards,0);
    if(err){state.message=err;render();return;}
    playCards(0,cards);
  });
  $('passBtn').addEventListener('click',()=>{if(state.current===0&&!state.gameOver)pass(0);});
  $('clearBtn').addEventListener('click',()=>{selected.clear();render();});
  $('restartTop').addEventListener('click',function(){if(daifugoOnlineRoom)void leaveDaifugoOnlineRoom();else openSetup();});
  $('againBtn').addEventListener('click',function(){if(daifugoOnlineGameActive)void leaveDaifugoOnlineRoom();else openSetup();});
  $('homeStart').addEventListener('click',openSetup);
  $('openOnline').addEventListener('click',openDaifugoOnline);
  $('onlineClose').addEventListener('click',leaveDaifugoOnlineRoom);
  $('onlineBackHome').addEventListener('click',leaveDaifugoOnlineRoom);
  $('onlineLeaveRoom').addEventListener('click',leaveDaifugoOnlineRoom);
  $('onlineCreateRoom').addEventListener('click',createDaifugoOnlineRoom);
  $('onlineQuickMatch').addEventListener('click',quickMatchDaifugoOnline);
  $('onlineCancelSearch').addEventListener('click',cancelDaifugoRandomSearch);
  $('onlineReadyToggle').addEventListener('click',function(){
    const stateReady=$('onlineReadyToggle').classList.contains('is-ready');
    void setDaifugoOnlineReady(!stateReady);
  });
  $('onlineStartGame').addEventListener('click',function(){void startDaifugoOnlineFromLobby();});
  $('onlineReadyLeave').addEventListener('click',leaveDaifugoOnlineRoom);
  $('onlineJoinRoom').addEventListener('click',function(){joinDaifugoOnlineRoom($('onlineJoinCode').value);});
  $('onlineJoinCode').addEventListener('input',function(){this.value=this.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);});
  $('onlineJoinCode').addEventListener('keydown',function(event){if(event.key==='Enter')joinDaifugoOnlineRoom(this.value);});
  $('onlineCopyCode').addEventListener('click',async function(){
    const code=$('onlineRoomCodeDisplay').textContent.trim();
    try{
      if(navigator.clipboard&&navigator.clipboard.writeText)await navigator.clipboard.writeText(code);
      else window.prompt('ルームコードをコピーしてください',code);
      $('onlineLobbyStatus').textContent='ルームコード：'+code;
    }catch(error){$('onlineLobbyStatus').textContent='ルームコード：'+code+'（手動でコピーしてください）';}
  });

  $('openRanking').addEventListener('click',function(){
    const panel=$('rankingOverlay');
    panel.style.display='grid';
    panel.style.zIndex='9999';
    loadDaifugoRanking('wins-bot');
  });
  $('rankingBotTab').addEventListener('click',function(){loadDaifugoRanking('wins-bot');});
  $('rankingOnlineTab').addEventListener('click',function(){loadDaifugoRanking('wins-online');});
  $('rankingBack').addEventListener('click',showHome);
  $('setupBackHome').addEventListener('click',showHome);
  $('homeFromResult').addEventListener('click',function(){if(daifugoOnlineRoom)void leaveDaifugoOnlineRoom();else showHome();});
  $('startConfigured').addEventListener('click',startGame);
  showHome();
})();

(function(){try{document.documentElement.style.overflowX='auto';document.body.style.overflowX='auto';document.querySelectorAll('img,video,svg,iframe').forEach(function(el){el.style.maxWidth='100%';});}catch(e){console.warn('KURO responsive fit',e);}})();
(function(){try{document.documentElement.style.overflowX='auto';document.body.style.overflowX='auto';document.querySelectorAll('img,video,svg,iframe').forEach(function(el){el.style.maxWidth='100%';});}catch(e){console.warn('KURO responsive fit',e);}})();