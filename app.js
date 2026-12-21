'use strict';
const B=BigTwo,$=id=>document.getElementById(id),NAMES=['您','AI 1','AI 2','AI 3'];
const GAME_KEY='tw-big-two-game-v1',SETTINGS_KEY='tw-big-two-settings-v1';
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
let settings={lastCard:false,twoPair:false,cheatSpade2:false,cheatFour:false,cheatStraightFlush:false,...read(SETTINGS_KEY,{})};
function validSaved(s){if(!s||s.version!==1||!Array.isArray(s.hands)||s.hands.length!==4||!s.hands.every(Array.isArray)||!Array.isArray(s.played)||!Array.isArray(s.history)||!Array.isArray(s.recent)||!s.settings||!Number.isInteger(s.turn)||s.turn<0||s.turn>3)return false;const cs=[...s.hands.flat(),...s.played];return cs.length===52&&new Set(cs).size===52&&cs.every(c=>Number.isInteger(c)&&c>=0&&c<52);}
// Deal normally first, then exchange only reserved cards into the human hand.
// All choices use the shuffled deck; every player still has exactly 13 unique cards.
function newGameWithCheats(options,random=Math.random){
 const game=B.newGame(options,random),reserved=new Set();
 if(options.cheatSpade2)reserved.add(51);
 // Reserve disjoint special patterns, so multiple enabled options are usable independently.
 let flushRanks=[];
 if(options.cheatStraightFlush){const choices=B.STRAIGHTS.flatMap(seq=>[0,1,2,3].map(suit=>({seq,suit}))).filter(({seq,suit})=>!seq.some(rank=>reserved.has(rank*4+suit)));const {seq,suit}=choices[Math.floor(random()*choices.length)];flushRanks=seq;for(const rank of seq)reserved.add(rank*4+suit);}
 if(options.cheatFour){const ranks=Array.from({length:13},(_,i)=>i).filter(rank=>!flushRanks.includes(rank)&&![0,1,2,3].some(suit=>reserved.has(rank*4+suit)));const rank=ranks[Math.floor(random()*ranks.length)];for(let suit=0;suit<4;suit++)reserved.add(rank*4+suit);}
 for(const card of reserved){if(game.hands[0].includes(card))continue;const p=game.hands.findIndex(h=>h.includes(card)),i=game.hands[p].indexOf(card),j=game.hands[0].findIndex(c=>!reserved.has(c));[game.hands[0][j],game.hands[p][i]]=[game.hands[p][i],game.hands[0][j]];}
 game.turn=game.hands.findIndex(h=>h.includes(0));
 game.initialHandOrder=game.hands[0].slice();game.handSorted=false;return game;
}
let state=read(GAME_KEY,null);if(!validSaved(state))state=newGameWithCheats(settings);
let selected=new Set(),timer=null,revision=0,message='',winShown=false;
let motion=null,motionTimer=null,toastTimer=null;
const MOTION={flight:440,stagger:55,pass:650,aiWait:550};
// Older saves never stored the original deal order. Preserve their current order.
function ensureHandOrder(game){
 const order=game.initialHandOrder;
 if(!Array.isArray(order)||new Set(order).size!==order.length||!order.every(c=>Number.isInteger(c)&&c>=0&&c<52)||!game.hands[0].every(c=>order.includes(c))){game.initialHandOrder=game.hands[0].slice();game.handSorted=false;}
 if(typeof game.handSorted!=='boolean')game.handSorted=false;
}
function toggleHandOrder(game){
 ensureHandOrder(game);game.handSorted=!game.handSorted;
 const remaining=new Set(game.hands[0]);
 game.hands[0]=game.handSorted?B.sortCards(game.hands[0]):game.initialHandOrder.filter(c=>remaining.has(c));
}
ensureHandOrder(state);
function persist(){write(GAME_KEY,state);}
function cardName(c){return B.SUITS[B.suit(c)]+B.RANKS[B.rank(c)];}
const PIP_POS={1:[[50,50]],2:[[50,18],[50,82]],3:[[50,18],[50,50],[50,82]],4:[[25,18],[75,18],[25,82],[75,82]],5:[[25,18],[75,18],[50,50],[25,82],[75,82]],6:[[25,18],[75,18],[25,50],[75,50],[25,82],[75,82]],7:[[25,18],[75,18],[50,34],[25,50],[75,50],[25,82],[75,82]],8:[[25,18],[75,18],[50,34],[25,50],[75,50],[50,66],[25,82],[75,82]],9:[[25,18],[75,18],[25,39],[75,39],[50,50],[25,61],[75,61],[25,82],[75,82]],10:[[25,18],[75,18],[50,29],[25,39],[75,39],[25,61],[75,61],[50,71],[25,82],[75,82]]};
function cardArt(r,s){const n=r==='A'?1:Number(r);return PIP_POS[n]?`<span class="card-art ${n===1?'ace':''}" aria-hidden="true">${PIP_POS[n].map(([x,y])=>`<span class="pip" style="--x:${x}%;--y:${y}%;--flip:${y>50?180:0}deg">${s}</span>`).join('')}</span>`:`<span class="court" aria-hidden="true"><span>${r}<small>${s}</small></span><span>${r}<small>${s}</small></span></span>`;}
function makeCard(c,interactive=false){const el=document.createElement(interactive?'button':'div');el.className='card'+([1,2].includes(B.suit(c))?' red':'')+(interactive&&selected.has(c)?' selected':'');el.setAttribute('aria-label',cardName(c));const r=B.RANKS[B.rank(c)],s=B.SUITS[B.suit(c)];el.innerHTML=`<span class="corner">${r}<small>${s}</small></span>${cardArt(r,s)}<span class="corner bottom">${r}<small>${s}</small></span>`;if(interactive){el.type='button';el.dataset.card=String(c);el.setAttribute('aria-pressed',String(selected.has(c)));el.addEventListener('click',()=>selectCard(c));}return el;}
function selectCard(c){if(state.winner!==null||!state.hands[0].includes(c))return;if(selected.has(c))selected.delete(c);else selected.add(c);message='';renderHand();renderControls();}
// Capture on the stable hand container, not the cards that renderHand replaces.
// A tap selects its starting card; a swipe never also triggers a card click.
let handGesture=null;
const handAnimations=new Map();
function cancelHandAnimations(){for(const anim of handAnimations.values())anim.cancel();handAnimations.clear();}
// Convert viewport coordinates into the fixed landscape canvas, including portrait fallback.
function rotatedCanvas(){return window.matchMedia('(orientation: portrait)').matches;}
function gamePoint(x,y){const b=document.body.getBoundingClientRect();return rotatedCanvas()?{x:y-b.top,y:b.right-x}:{x:x-b.left,y:y-b.top};}
function animateHandOrder(){
 const before=new Map([...handEl.querySelectorAll('[data-card]')].map(el=>[+el.dataset.card,rect(el)]));
 cancelHandAnimations();handEl.classList.add('sorting-layout');
 toggleHandOrder(state);selected.clear();message='';persist();renderHand();renderControls();
 // FLIP: each actual card moves from its own old position (including selection lift).
 for(const el of handEl.querySelectorAll('[data-card]')){
  const c=+el.dataset.card,a=before.get(c),b=rect(el);if(!a)continue;
  const dx=a.x-b.x,dy=a.y-b.y;if(Math.abs(dx)+Math.abs(dy)<.5)continue;
  const duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?120:380;
  const anim=el.animate([{translate:`${dx}px ${dy}px`},{translate:'0px 0px'}],{duration,easing:'cubic-bezier(.22,.72,.24,1)'});
  handAnimations.set(c,anim);anim.onfinish=()=>{if(handAnimations.get(c)===anim)handAnimations.delete(c);};
 }
 handEl.classList.remove('sorting-layout');
}
const handEl=$('hand');
handEl.addEventListener('pointerdown',e=>{
 if(!e.isPrimary){handGesture=null;return;}
 if(e.button!==0||state.winner!==null)return;
 const card=e.target.closest('[data-card]');
 const point=gamePoint(e.clientX,e.clientY);
 handGesture={id:e.pointerId,x:point.x,y:point.y,card:card?Number(card.dataset.card):null,maxTravel:0,threshold:Math.max(32,Math.min(64,handEl.clientWidth*.10)),rev:revision};
 handEl.setPointerCapture(e.pointerId);
});
handEl.addEventListener('pointermove',e=>{
 const g=handGesture;if(!g||g.id!==e.pointerId)return;
 const point=gamePoint(e.clientX,e.clientY);g.maxTravel=Math.max(g.maxTravel,Math.hypot(point.x-g.x,point.y-g.y));
});
handEl.addEventListener('pointerup',e=>{
 const g=handGesture;if(!g||g.id!==e.pointerId)return;handGesture=null;
 if(g.rev!==revision||state.winner!==null)return;
 const point=gamePoint(e.clientX,e.clientY),dx=point.x-g.x,dy=point.y-g.y;
 if(dx>=g.threshold&&dx>=Math.abs(dy)*1.3){animateHandOrder();}
 else if(Math.max(g.maxTravel,Math.hypot(dx,dy))<=12&&g.card!==null)selectCard(g.card);
});
for(const event of ['pointercancel','lostpointercapture'])handEl.addEventListener(event,e=>{if(handGesture?.id===e.pointerId)handGesture=null;});
// Native pointer clicks are handled above; keyboard and assistive clicks still work.
handEl.addEventListener('click',e=>{if(e.detail>0){e.preventDefault();e.stopImmediatePropagation();}},true);
function renderSeats(){for(let p=0;p<4;p++){const el=$('seat'+p),n=state.hands[p].length,rec=state.recent[p];el.classList.toggle('active',motion?motion.p===p:state.winner===null&&state.turn===p);el.classList.toggle('is-acting',motion?.p===p);el.classList.toggle('last-play',!motion&&!!state.table&&state.lastPlayer===p);const name=document.createElement('span');name.className='seat-name';name.textContent=NAMES[p];const count=document.createElement('span');count.className='seat-count'+(n===1?' danger':'');count.textContent=n===1?'報單 · 1 張':`${n} 張`;const info=document.createElement('div');info.className='seat-info';info.append(name,count);el.replaceChildren(info);if(p!==0){const backs=document.createElement('div');backs.className='backs';backs.setAttribute('aria-hidden','true');backs.style.setProperty('--back-gaps',Math.max(1,n-1));for(let i=0;i<n;i++){const b=document.createElement('span');b.className='back';b.style.setProperty('--i',i);backs.append(b);}const action=document.createElement('span');action.className='seat-action';action.textContent=rec?.pass?'Pass':rec?.move?B.LABELS[rec.move.type]:'';el.append(backs,action);}}}
function renderHand(){
 const el=$('hand'),remaining=new Set(state.hands[0]),existing=new Map([...el.children].map(node=>[+node.dataset.card,node]));
 // Keep actual card elements stable while sorting and during asynchronous AI renders.
 for(const [c,node] of existing)if(!remaining.has(c)){handAnimations.get(c)?.cancel();handAnimations.delete(c);node.remove();existing.delete(c);}
 for(const [i,c] of state.hands[0].entries()){
  const node=existing.get(c)||makeCard(c,true);node.classList.toggle('selected',selected.has(c));node.setAttribute('aria-pressed',String(selected.has(c)));
  if(el.children[i]!==node)el.insertBefore(node,el.children[i]||null);
 }
 el.style.setProperty('--gaps',Math.max(1,state.hands[0].length-1));const m=B.classify([...selected],state.settings);$('selectedInfo').textContent=selected.size?`${selected.size} 張 · ${m?B.LABELS[m.type]:'未成牌型'}`:'';
}
function playError(){if(state.winner!==null)return '本局已結束';if(motion||state.turn!==0)return '尚未輪到您出牌';return B.validate([...selected],B.viewFor(state,0));}
function showToast(text){const el=$('toast');clearTimeout(toastTimer);el.textContent=text;el.hidden=false;toastTimer=setTimeout(()=>{el.hidden=true;},2200);}
function hideToast(){clearTimeout(toastTimer);$('toast').hidden=true;}
function renderControls(){const human=!motion&&state.winner===null&&state.turn===0;const view=B.viewFor(state,0);$('message').textContent=message;$('pass').disabled=!human||!B.canPass(view);const invalid=!!playError();$('play').classList.toggle('unavailable',invalid);$('play').setAttribute('aria-disabled',String(invalid));}
// Last played cards per seat, within the current trick. Passing does not overwrite them.
// Brightness follows the latest action, including a Pass. The valid target is separately labeled.
function tableDisplay(game){
 const piles=[null,null,null,null];let last=null;
 if(!game.table)return {piles,last};
 let passes=0,start=0;for(let i=0;i<game.history.length;i++){const a=game.history[i];passes=a.pass?passes+1:0;if(passes===3){start=i+1;passes=0;}}
 for(let i=start;i<game.history.length;i++){const a=game.history[i];if(a.move)piles[a.p]=a.move;last=a;}
 return {piles,last};
}
function renderPiles(){
 const t=$('tableCards');const display=motion?.pass&&!state.table?{...motion.oldDisplay,last:{p:motion.p,pass:true}}:tableDisplay(state);
 t.replaceChildren();for(let p=0;p<4;p++){
 const m=display.piles[p],slot=document.createElement('div');slot.className='play-slot play-slot-'+p;slot.dataset.player=String(p);
 const pile=document.createElement('div');pile.className='play-pile';pile.id='pile'+p;pile.style.setProperty('--pile-gaps',Math.max(1,(m?.cards.length||1)-1));
 const fresh=display.last?.p===p&&!display.last.pass;slot.classList.toggle('fresh',fresh);slot.classList.toggle('old',!!m&&!fresh);slot.classList.toggle('is-arriving',!!motion&&!motion.pass&&motion.p===p);
 if(m)for(const c of m.cards){const card=makeCard(c);if(p===1||p===3){const frame=document.createElement('div');frame.className='pile-card-frame';frame.append(card);pile.append(frame);}else pile.append(card);}const label=document.createElement('div');label.className='pile-label';label.textContent=m?`${NAMES[p]} · ${B.LABELS[m.type]}`:'';slot.append(label,pile);t.append(slot);
 }
}
function render(){
 renderSeats();renderPiles();
 const shownTable=motion?.pass?motion.oldTable:state.table;
 const shownPlayer=motion?.pass?motion.oldPlayer:state.lastPlayer;
 $('turnText').textContent=motion?(motion.pass?`${NAMES[motion.p]} Pass`:`${NAMES[motion.p]} 出牌`):state.winner!==null?`${NAMES[state.winner]}獲勝`:state.turn===0?'輪到您出牌':`${NAMES[state.turn]} 出牌中`;
 $('tableLabel').textContent=shownTable?`目前牌型：${NAMES[shownPlayer]} · ${B.LABELS[shownTable.type]}`:state.opening?'首手須包含梅花 3':'新一輪 · 自由出牌';
 renderHand();renderControls();
}
// Capture the real on-screen origins BEFORE changing the hand or the table.
function rect(el){if(!el)return null;const r=el.getBoundingClientRect(),b=document.body.getBoundingClientRect();return rotatedCanvas()?{x:r.top-b.top,y:b.right-r.right,w:r.height,h:r.width}:{x:r.left-b.left,y:r.top-b.top,w:r.width,h:r.height};}
function captureAction(p){const seat=$('seat'+p),backs=[...seat.querySelectorAll('.back')];return {p,oldTable:state.table,oldPlayer:state.lastPlayer,oldDisplay:tableDisplay(state),anchor:rect(seat.querySelector('.seat-info')),backs:backs.map(rect),hand:p===0?new Map([...$('hand').querySelectorAll('[data-card]')].map(el=>[+el.dataset.card,rect(el)])):null};}
function clearMotion(){clearTimeout(motionTimer);motionTimer=null;document.querySelector('.motion-layer')?.remove();motion=null;document.querySelectorAll('.play-slot.is-arriving').forEach(el=>el.classList.remove('is-arriving'));}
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
  const targets=[...$('pile'+p).querySelectorAll('.card')];const n=action.move.cards.length;
  duration=reduced?240:MOTION.flight+(n-1)*MOTION.stagger;
  action.move.cards.forEach((c,i)=>{
   const end=rect(targets[i]);if(!end)return;
   const start=(p===0?origin.hand?.get(c):origin.backs[Math.max(0,origin.backs.length-n)+i])||origin.anchor||end;
   const sideways=p===1||p===3,angle=p===1?-90:p===3?90:0;
   const sw=sideways?start.h:start.w,sh=sideways?start.w:start.h;
   const dx=start.x+start.w/2-end.x-end.w/2,dy=start.y+start.h/2-end.y-end.h/2;
   const ew=sideways?end.h:end.w,eh=sideways?end.w:end.h;
   const sx=sw/ew,sy=sh/eh;
   const ghost=makeCard(c);ghost.classList.add('flight-card');ghost.style.cssText=`left:${end.x+(end.w-ew)/2}px;top:${end.y+(end.h-eh)/2}px;width:${ew}px;height:${eh}px;`;layer.append(ghost);
   const transform=`translate(${dx}px,${dy}px) rotate(${angle}deg) scale(${sx},${sy})`;
   ghost.animate(reduced?[{opacity:0},{opacity:1}]:[{transform,opacity:1},{transform:`translate(0px,0px) rotate(${angle}deg) scale(1,1)`,opacity:1}],{duration:reduced?duration:MOTION.flight,delay:reduced?0:i*MOTION.stagger,easing:'cubic-bezier(.22,.72,.24,1)',fill:'both'});
  });
 }
 // No next action or winner dialog until the current motion has finished.
 motionTimer=setTimeout(()=>{if(rev!==revision)return;clearMotion();render();schedule();},duration+35);
}
function schedule(){clearTimeout(timer);if(motion)return;if(state.winner!==null){if(!winShown){winShown=true;const rev=revision;timer=setTimeout(()=>{if(rev!==revision)return;$('winTitle').textContent=state.winner===0?'您獲勝了！':`${NAMES[state.winner]} 獲勝`;$('winText').textContent='本局結束。';if(!document.querySelector('dialog[open]'))$('winDialog').showModal();},350);}return;}if(state.turn===0)return;const rev=revision,p=state.turn;timer=setTimeout(()=>{if(rev!==revision||state.turn!==p||state.winner!==null||motion)return;const origin=captureAction(p);const view=B.viewFor(state,p);const choice=B.chooseAI(view);const result=B.act(state,p,choice?choice.cards:null);if(result.error){const fallback=B.legalMoves(view)[0];const retry=B.act(state,p,fallback?fallback.cards:null);if(retry.error){message='AI 無法完成出牌';render();return;}}afterAction(origin);},MOTION.aiWait);}
function afterAction(origin){selected=new Set([...selected].filter(c=>state.hands[0].includes(c)));message='';persist();animateAction(origin,state.history.at(-1));}
function humanPlay(cards){if(motion||state.turn!==0||state.winner!==null)return;const origin=captureAction(0);const result=B.act(state,0,cards);if(result.error){showToast(result.error);return;}selected.clear();afterAction(origin);}
function newRound(){hideToast();revision++;clearTimeout(timer);clearMotion();cancelHandAnimations();state=newGameWithCheats(settings);handGesture=null;selected.clear();message='';winShown=false;for(const d of document.querySelectorAll('dialog[open]'))d.close();persist();render();schedule();}
$('play').addEventListener('click',()=>{const error=playError();if(error){showToast(error);return;}hideToast();humanPlay([...selected]);});$('pass').addEventListener('click',()=>{hideToast();humanPlay(null);});
$('restart').addEventListener('click',()=>{if(state.winner!==null)newRound();else $('restartDialog').showModal();});$('confirmRestart').addEventListener('click',newRound);$('newRound').addEventListener('click',newRound);
$('settingsBtn').addEventListener('click',()=>{$('lastCard').checked=settings.lastCard;$('twoPair').checked=settings.twoPair;for(const key of ['cheatSpade2','cheatFour','cheatStraightFlush'])$(key).checked=!!settings[key];$('cheatSettings').open=false;$('settingsDialog').showModal();});$('saveSettings').addEventListener('click',()=>{settings={lastCard:$('lastCard').checked,twoPair:$('twoPair').checked,cheatSpade2:$('cheatSpade2').checked,cheatFour:$('cheatFour').checked,cheatStraightFlush:$('cheatStraightFlush').checked};write(SETTINGS_KEY,settings);$('settingsDialog').close();});
$('historyBtn').addEventListener('click',()=>{const list=$('historyList');list.replaceChildren();if(!state.history.length){list.textContent='尚無出牌紀錄';}else for(const h of state.history.slice().reverse()){const row=document.createElement('div');row.className='history-row';const name=document.createElement('strong');name.textContent=NAMES[h.p];const text=document.createElement('span');if(h.pass)text.textContent='Pass';else{const label=document.createElement('span');label.textContent=B.LABELS[h.move.type]+'　';text.append(label);for(const c of h.move.cards){const i=document.createElement('i');i.className=[1,2].includes(B.suit(c))?'played-red':'played-black';i.textContent=cardName(c);text.append(i);}}row.append(name,text);list.append(row);}$('historyDialog').showModal();});
for(const el of document.querySelectorAll('[data-close]'))el.addEventListener('click',()=>$(el.dataset.close).close());
// Install offline shell; request persistent storage when supported. Browsers decide whether to grant it.
async function checkOffline(){const el=$('offlineStatus');if(!('serviceWorker' in navigator)){el.textContent='離線快取：需要 HTTPS 網址及支援 Service Worker 的瀏覽器';return;}try{await navigator.serviceWorker.register('./sw.js',{scope:'./'});await navigator.serviceWorker.ready;const controlled=!!navigator.serviceWorker.controller;const persistent=await navigator.storage?.persisted?.().catch(()=>false);el.textContent=controlled?'離線快取：已就緒'+(persistent?'（已取得持久儲存權限）':''):'離線快取：首次安裝中';}catch(e){el.textContent='離線快取：尚未完成，請連線後重新開啟';console.warn('Offline registration:',e);}}
checkOffline();navigator.serviceWorker?.addEventListener('controllerchange',checkOffline);
if(navigator.storage?.persist){const requestPersistence=()=>{navigator.storage.persist().then(checkOffline).catch(()=>{});};document.addEventListener('pointerdown',requestPersistence,{once:true});}
persist();render();schedule();

// The browser may rotate while playing. Finish any in-flight action safely and redraw.
let lastCanvasSize=`${window.innerWidth}x${window.innerHeight}`;
window.addEventListener('resize',()=>{const size=`${window.innerWidth}x${window.innerHeight}`;if(size===lastCanvasSize)return;lastCanvasSize=size;handGesture=null;cancelHandAnimations();if(motion){clearMotion();render();schedule();}});
