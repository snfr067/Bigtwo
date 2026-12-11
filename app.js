'use strict';
const B=BigTwo,$=id=>document.getElementById(id),NAMES=['您','AI 1','AI 2','AI 3'];
const GAME_KEY='tw-big-two-game-v1',SETTINGS_KEY='tw-big-two-settings-v1';
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
let settings={lastCard:false,twoPair:false,...read(SETTINGS_KEY,{})};
function validSaved(s){if(!s||s.version!==1||!Array.isArray(s.hands)||s.hands.length!==4||!s.hands.every(Array.isArray)||!Array.isArray(s.played)||!Array.isArray(s.history)||!Array.isArray(s.recent)||!s.settings||!Number.isInteger(s.turn)||s.turn<0||s.turn>3)return false;const cs=[...s.hands.flat(),...s.played];return cs.length===52&&new Set(cs).size===52&&cs.every(c=>Number.isInteger(c)&&c>=0&&c<52);}
let state=read(GAME_KEY,null);if(!validSaved(state))state=B.newGame(settings);
let selected=new Set(),timer=null,revision=0,message='',winShown=false;
let motion=null,motionTimer=null;
const MOTION={flight:440,stagger:55,pass:650,aiWait:550};
state.hands[0]=B.sortCards(state.hands[0]);
function persist(){write(GAME_KEY,state);}
function cardName(c){return B.SUITS[B.suit(c)]+B.RANKS[B.rank(c)];}
const PIP_POS={1:[[50,50]],2:[[50,18],[50,82]],3:[[50,18],[50,50],[50,82]],4:[[25,18],[75,18],[25,82],[75,82]],5:[[25,18],[75,18],[50,50],[25,82],[75,82]],6:[[25,18],[75,18],[25,50],[75,50],[25,82],[75,82]],7:[[25,18],[75,18],[50,34],[25,50],[75,50],[25,82],[75,82]],8:[[25,18],[75,18],[50,34],[25,50],[75,50],[50,66],[25,82],[75,82]],9:[[25,18],[75,18],[25,39],[75,39],[50,50],[25,61],[75,61],[25,82],[75,82]],10:[[25,18],[75,18],[50,29],[25,39],[75,39],[25,61],[75,61],[50,71],[25,82],[75,82]]};
function cardArt(r,s){const n=r==='A'?1:Number(r);return PIP_POS[n]?`<span class="card-art ${n===1?'ace':''}" aria-hidden="true">${PIP_POS[n].map(([x,y])=>`<span class="pip" style="--x:${x}%;--y:${y}%;--flip:${y>50?180:0}deg">${s}</span>`).join('')}</span>`:`<span class="court" aria-hidden="true"><span>${r}<small>${s}</small></span><span>${r}<small>${s}</small></span></span>`;}
function makeCard(c,interactive=false){const el=document.createElement(interactive?'button':'div');el.className='card'+([1,2].includes(B.suit(c))?' red':'')+(interactive&&selected.has(c)?' selected':'');el.setAttribute('aria-label',cardName(c));const r=B.RANKS[B.rank(c)],s=B.SUITS[B.suit(c)];el.innerHTML=`<span class="corner">${r}<small>${s}</small></span>${cardArt(r,s)}<span class="corner bottom">${r}<small>${s}</small></span>`;if(interactive){el.type='button';el.dataset.card=String(c);el.setAttribute('aria-pressed',String(selected.has(c)));el.addEventListener('click',()=>{if(state.winner!==null)return;if(selected.has(c))selected.delete(c);else selected.add(c);message='';renderHand();renderControls();});}return el;}
function renderSeats(){for(let p=0;p<4;p++){const el=$('seat'+p),n=state.hands[p].length,rec=state.recent[p];el.classList.toggle('active',motion?motion.p===p:state.winner===null&&state.turn===p);el.classList.toggle('is-acting',motion?.p===p);el.classList.toggle('last-play',!motion&&!!state.table&&state.lastPlayer===p);const name=document.createElement('span');name.className='seat-name';name.textContent=NAMES[p];const count=document.createElement('span');count.className='seat-count'+(n===1?' danger':'');count.textContent=n===1?'報單 · 1 張':`${n} 張`;const info=document.createElement('div');info.className='seat-info';info.append(name,count);el.replaceChildren(info);if(p!==0){const backs=document.createElement('div');backs.className='backs';backs.setAttribute('aria-hidden','true');backs.style.setProperty('--back-gaps',Math.max(1,n-1));for(let i=0;i<n;i++){const b=document.createElement('span');b.className='back';b.style.setProperty('--i',i);backs.append(b);}const action=document.createElement('span');action.className='seat-action';action.textContent=rec?.pass?'Pass':rec?.move?B.LABELS[rec.move.type]:'';el.append(backs,action);}}}
function renderHand(){const el=$('hand');el.replaceChildren(...state.hands[0].map(c=>makeCard(c,true)));el.style.setProperty('--gaps',Math.max(1,state.hands[0].length-1));const m=B.classify([...selected],state.settings);$('selectedInfo').textContent=selected.size?`${selected.size} 張 · ${m?B.LABELS[m.type]:'未成牌型'}`:'';}
function renderControls(){const human=!motion&&state.winner===null&&state.turn===0;const view=B.viewFor(state,0);$('message').textContent=message;$('pass').disabled=!human||!B.canPass(view);$('play').disabled=!human||!selected.size;$('clear').disabled=!selected.size;}
function render(){
 renderSeats();const t=$('tableCards');
 const shownTable=motion?.pass?motion.oldTable:state.table;
 const shownPlayer=motion?.pass?motion.oldPlayer:state.lastPlayer;
 t.replaceChildren(...(shownTable?shownTable.cards.map(c=>makeCard(c)):[]));
 t.classList.toggle('is-arriving',!!motion&&!motion.pass);
 $('turnText').textContent=motion?(motion.pass?`${NAMES[motion.p]} Pass`:`${NAMES[motion.p]} 出牌`):state.winner!==null?`${NAMES[state.winner]}獲勝`:state.turn===0?'輪到您出牌':`${NAMES[state.turn]} 出牌中`;
 $('tableLabel').textContent=shownTable?`${NAMES[shownPlayer]} · ${B.LABELS[shownTable.type]}`:state.opening?'首手須包含梅花 3':'新一輪 · 自由出牌';
 renderHand();renderControls();
}
// Capture the real on-screen origins BEFORE changing the hand or the table.
function rect(el){if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}
function captureAction(p){const seat=$('seat'+p),backs=[...seat.querySelectorAll('.back')];return {p,oldTable:state.table,oldPlayer:state.lastPlayer,anchor:rect(seat.querySelector('.seat-info')),backs:backs.map(rect),hand:p===0?new Map([...$('hand').querySelectorAll('[data-card]')].map(el=>[+el.dataset.card,rect(el)])):null};}
function clearMotion(){clearTimeout(motionTimer);motionTimer=null;document.querySelector('.motion-layer')?.remove();motion=null;$('tableCards').classList.remove('is-arriving');}
function animateAction(origin,action){
 const p=origin.p,rev=revision,pass=!!action.pass;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 motion={...origin,pass};render();
 const layer=document.createElement('div');layer.className='motion-layer';layer.setAttribute('aria-hidden','true');layer.dataset.actor=String(p);layer.dataset.kind=pass?'pass':'play';document.body.append(layer);
 let duration;
 if(pass){
  const badge=document.createElement('div');badge.className='pass-motion';badge.textContent='PASS';
  const seat=$('seat'+p),target=rect(p===0?seat.querySelector('.seat-info'):seat.querySelector('.backs'))||origin.anchor;
  badge.style.left=`${target.x+target.w/2}px`;badge.style.top=`${target.y+target.h/2}px`;layer.append(badge);
  duration=MOTION.pass;
  badge.animate(reduced?[{opacity:1},{opacity:1,offset:.8},{opacity:0}]:[{opacity:0,transform:'translate(-50%,-50%) scale(.72)'},{opacity:1,transform:'translate(-50%,-50%) scale(1.08)',offset:.19},{opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:.78},{opacity:0,transform:'translate(-50%,-65%) scale(.96)'}],{duration,fill:'both'});
 }else{
  const targets=[...$('tableCards').children];const n=action.move.cards.length;
  duration=reduced?240:MOTION.flight+(n-1)*MOTION.stagger;
  action.move.cards.forEach((c,i)=>{
   const end=rect(targets[i]);if(!end)return;
   const start=(p===0?origin.hand?.get(c):origin.backs[Math.max(0,origin.backs.length-n)+i])||origin.anchor||end;
   const sideways=p===1||p===3,angle=p===1?-90:p===3?90:0;
   const sw=sideways?start.h:start.w,sh=sideways?start.w:start.h;
   const dx=start.x+start.w/2-end.x-end.w/2,dy=start.y+start.h/2-end.y-end.h/2;
   const sx=sw/end.w,sy=sh/end.h;
   const ghost=makeCard(c);ghost.classList.add('flight-card');ghost.style.cssText=`left:${end.x}px;top:${end.y}px;width:${end.w}px;height:${end.h}px;`;layer.append(ghost);
   const transform=`translate(${dx}px,${dy}px) rotate(${angle}deg) scale(${sx},${sy})`;
   ghost.animate(reduced?[{opacity:0},{opacity:1}]:[{transform,opacity:1},{transform:'translate(0px,0px) rotate(0deg) scale(1,1)',opacity:1}],{duration:reduced?duration:MOTION.flight,delay:reduced?0:i*MOTION.stagger,easing:'cubic-bezier(.22,.72,.24,1)',fill:'both'});
  });
 }
 // No next action or winner dialog until the current motion has finished.
 motionTimer=setTimeout(()=>{if(rev!==revision)return;clearMotion();render();schedule();},duration+35);
}
function schedule(){clearTimeout(timer);if(motion)return;if(state.winner!==null){if(!winShown){winShown=true;const rev=revision;timer=setTimeout(()=>{if(rev!==revision)return;$('winTitle').textContent=state.winner===0?'您獲勝了！':`${NAMES[state.winner]} 獲勝`;$('winText').textContent='本局結束。';if(!document.querySelector('dialog[open]'))$('winDialog').showModal();},350);}return;}if(state.turn===0)return;const rev=revision,p=state.turn;timer=setTimeout(()=>{if(rev!==revision||state.turn!==p||state.winner!==null||motion)return;const origin=captureAction(p);const view=B.viewFor(state,p);const choice=B.chooseAI(view);const result=B.act(state,p,choice?choice.cards:null);if(result.error){const fallback=B.legalMoves(view)[0];const retry=B.act(state,p,fallback?fallback.cards:null);if(retry.error){message='AI 無法完成出牌';render();return;}}afterAction(origin);},MOTION.aiWait);}
function afterAction(origin){selected=new Set([...selected].filter(c=>state.hands[0].includes(c)));message='';persist();animateAction(origin,state.history.at(-1));}
function humanPlay(cards){if(motion||state.turn!==0||state.winner!==null)return;const origin=captureAction(0);const result=B.act(state,0,cards);if(result.error){message=result.error;renderControls();return;}selected.clear();afterAction(origin);}
function newRound(){revision++;clearTimeout(timer);clearMotion();state=B.newGame(settings);state.hands[0]=B.sortCards(state.hands[0]);selected.clear();message='';winShown=false;for(const d of document.querySelectorAll('dialog[open]'))d.close();persist();render();schedule();}
$('play').addEventListener('click',()=>humanPlay([...selected]));$('pass').addEventListener('click',()=>humanPlay(null));$('clear').addEventListener('click',()=>{selected.clear();message='';renderHand();renderControls();});
$('restart').addEventListener('click',()=>{if(state.winner!==null)newRound();else $('restartDialog').showModal();});$('confirmRestart').addEventListener('click',newRound);$('newRound').addEventListener('click',newRound);
$('settingsBtn').addEventListener('click',()=>{$('lastCard').checked=settings.lastCard;$('twoPair').checked=settings.twoPair;$('settingsDialog').showModal();});$('saveSettings').addEventListener('click',()=>{settings={lastCard:$('lastCard').checked,twoPair:$('twoPair').checked};write(SETTINGS_KEY,settings);$('settingsDialog').close();});
$('historyBtn').addEventListener('click',()=>{const list=$('historyList');list.replaceChildren();if(!state.history.length){list.textContent='尚無出牌紀錄';}else for(const h of state.history.slice().reverse()){const row=document.createElement('div');row.className='history-row';const name=document.createElement('strong');name.textContent=NAMES[h.p];const text=document.createElement('span');if(h.pass)text.textContent='Pass';else{const label=document.createElement('span');label.textContent=B.LABELS[h.move.type]+'　';text.append(label);for(const c of h.move.cards){const i=document.createElement('i');i.className=[1,2].includes(B.suit(c))?'played-red':'played-black';i.textContent=cardName(c);text.append(i);}}row.append(name,text);list.append(row);}$('historyDialog').showModal();});
for(const el of document.querySelectorAll('[data-close]'))el.addEventListener('click',()=>$(el.dataset.close).close());
// Install offline shell; request persistent storage when supported. Browsers decide whether to grant it.
async function checkOffline(){const el=$('offlineStatus');if(!('serviceWorker' in navigator)){el.textContent='離線快取：需要 HTTPS 網址及支援 Service Worker 的瀏覽器';return;}try{await navigator.serviceWorker.register('./sw.js',{scope:'./'});await navigator.serviceWorker.ready;const controlled=!!navigator.serviceWorker.controller;const persistent=await navigator.storage?.persisted?.().catch(()=>false);el.textContent=controlled?'離線快取：已就緒'+(persistent?'（已取得持久儲存權限）':''):'離線快取：首次安裝中';}catch(e){el.textContent='離線快取：尚未完成，請連線後重新開啟';console.warn('Offline registration:',e);}}
checkOffline();navigator.serviceWorker?.addEventListener('controllerchange',checkOffline);
if(navigator.storage?.persist){const requestPersistence=()=>{navigator.storage.persist().then(checkOffline).catch(()=>{});};document.addEventListener('pointerdown',requestPersistence,{once:true});}
persist();render();schedule();
