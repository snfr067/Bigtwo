/* Pure rules and AI. No browser dependencies. Cards: rank index * 4 + suit index. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BigTwo=api;})(globalThis,function(){
'use strict';
const RANKS=['3','4','5','6','7','8','9','10','J','Q','K','A','2'];
const SUITS=['♣','♦','♥','♠'];
const LABELS={single:'單張',pair:'對子',straight:'順子',twoPair:'兩對',fullHouse:'葫蘆',four:'鐵支',straightFlush:'同花順'};
// Weakest to strongest. Last card is the straight's suit tiebreaker.
const STRAIGHTS=[[12,0,1,2,3],[11,12,0,1,2],[0,1,2,3,4],[1,2,3,4,5],[2,3,4,5,6],[3,4,5,6,7],[4,5,6,7,8],[5,6,7,8,9],[6,7,8,9,10],[7,8,9,10,11]];
const rank=c=>Math.floor(c/4), suit=c=>c%4;
const sortCards=cards=>cards.slice().sort((a,b)=>a-b);
function classify(cards,settings={}){
 if(!Array.isArray(cards)||new Set(cards).size!==cards.length||cards.some(c=>!Number.isInteger(c)||c<0||c>51))return null;
 const a=sortCards(cards), n=a.length, groups=new Map();
 for(const c of a){const r=rank(c);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(c);}
 const out=(type,priority,key)=>({type,priority,key,cards:a});
 if(n===1)return out('single',1,[a[0]]);
 if(n===2&&groups.size===1)return out('pair',1,[a[1]]);
 if(n!==5)return null;
 const entries=[...groups.entries()];
 if(groups.size===5){const idx=STRAIGHTS.findIndex(seq=>seq.every(r=>groups.has(r)));if(idx>=0){const end=groups.get(STRAIGHTS[idx][4])[0];const flush=a.every(c=>suit(c)===suit(a[0]));return out(flush?'straightFlush':'straight',flush?3:1,[idx,suit(end)]);}}
 const four=entries.find(([,cs])=>cs.length===4);if(four)return out('four',2,[four[0]]);
 const triple=entries.find(([,cs])=>cs.length===3), pairs=entries.filter(([,cs])=>cs.length===2);
 if(triple&&pairs.length===1)return out('fullHouse',1,[triple[0]]);
 if(settings.twoPair&&pairs.length===2){const high=pairs[pairs.length-1][1];return out('twoPair',1,[high[high.length-1]]);}
 return null;
}
function beats(move,table){if(!move)return false;if(!table)return true;if(move.priority!==table.priority)return move.priority>table.priority;if(move.type!==table.type)return false;for(let i=0;i<move.key.length;i++){if(move.key[i]!==table.key[i])return move.key[i]>table.key[i];}return false;}
function validate(cards,view){const {hand,table,opening,nextCount,settings={}}=view;if(!cards.length)return '請先選擇要出的牌';if(cards.some(c=>!hand.includes(c)))return '選擇的牌不在手牌中';const move=classify(cards,settings);if(!move)return '不符合合法牌型';if(opening&&!cards.includes(0))return '第一手必須包含梅花 3';if(!beats(move,table))return '無法壓過桌面牌型';if(settings.lastCard&&nextCount===1&&move.type==='single'&&cards[0]!==Math.max(...hand))return '下家報單，出單張時必須出最大的牌';return '';}
function allMoves(hand,settings={}){const moves=[];const h=sortCards(hand);function add(cs){const m=classify(cs,settings);if(m)moves.push(m);}for(let i=0;i<h.length;i++){add([h[i]]);for(let j=i+1;j<h.length&&rank(h[j])===rank(h[i]);j++)add([h[i],h[j]]);}const sel=[];function comb(start){if(sel.length===5){add(sel.slice());return;}for(let i=start;i<=h.length-(5-sel.length);i++){sel.push(h[i]);comb(i+1);sel.pop();}}if(h.length>=5)comb(0);return moves;}
function legalMoves(view,moves=allMoves(view.hand,view.settings)){return moves.filter(m=>!validate(m.cards,view));}
function canPass(view){return !!view.table&&!view.opening;}
function chooseAI(view){
 // Only public information and this AI's own hand are accepted. Never receives opponent cards.
 const hand=sortCards(view.hand), moves=allMoves(hand,view.settings), legal=legalMoves(view,moves);if(!legal.length)return null;
 const win=legal.find(m=>m.cards.length===hand.length);if(win)return win;
 const bits=new Map(hand.map((c,i)=>[c,1<<i])), mask=m=>m.cards.reduce((s,c)=>s|bits.get(c),0), full=(1<<hand.length)-1;
 const byBit=hand.map(()=>[]);for(const m of moves){const b=mask(m);for(let i=0;i<hand.length;i++)if(b&(1<<i))byBit[i].push(b);}
 const memo=new Map([[0,0]]);function minTurns(b){if(memo.has(b))return memo.get(b);const low=b&-b, i=31-Math.clz32(low);let best=hand.length;for(const sub of byBit[i])if((sub&b)===sub){best=Math.min(best,1+minTurns(b^sub));if(best===1)break;}memo.set(b,best);return best;}
 const base=minTurns(full), danger=Math.min(...view.opponentCounts), nextDanger=view.nextCount===1;
 const seen=new Set([...(view.played||[]),...hand]);const unknown=Array.from({length:52},(_,i)=>i).filter(c=>!seen.has(c));
 function score(m){const left=full^mask(m), turns=minTurns(left), high=m.cards[m.cards.length-1], strength=m.type==='single'||m.type==='pair'?m.key[0]/51:m.key[0]/12;
 let s=-turns*8+m.cards.length*1.4-strength*1.2;
 if(m.priority>1)s-=view.table?(danger<=2?1:5):4;
 if(m.type==='single'&&nextDanger){s+=high/51*10;if(!unknown.some(c=>c>high))s+=9;}
 if(m.type==='single'&&danger===1&&!view.table)s-=9;
 if(turns===1)s+=4;
 if(view.table&&m.type==='single'&&high>=48&&danger>2&&turns>1)s-=2;
 return s;
 }
 legal.sort((a,b)=>score(b)-score(a)||a.priority-b.priority||a.key[0]-b.key[0]);const best=legal[0];
 // Preserve coherent combinations or a bomb if opponents are not close to winning.
 if(canPass(view)&&danger>3&&hand.length>3){const after=minTurns(full^mask(best));if(after>=base&&best.priority===1&&best.cards.length<5)return null;if(best.priority>1&&after>1&&view.table.priority===1&&after>=base-1)return null;}
 return best;
}
function shuffledDeck(random=Math.random){const deck=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){const j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}return deck;}
function newGame(settings={},random=Math.random){const deck=shuffledDeck(random),hands=Array.from({length:4},(_,i)=>deck.slice(i*13,i*13+13));return {version:1,hands,turn:hands.findIndex(h=>h.includes(0)),opening:true,table:null,lastPlayer:null,passes:0,winner:null,played:[],history:[],recent:[null,null,null,null],settings:{lastCard:!!settings.lastCard,twoPair:!!settings.twoPair}};}
function viewFor(state,p){return {hand:state.hands[p].slice(),table:state.table,opening:state.opening,nextCount:state.hands[(p+1)%4].length,opponentCounts:state.hands.map(h=>h.length).filter((_,i)=>i!==p),settings:{...state.settings},played:state.played.slice()};}
function act(state,p,cards){if(state.winner!==null||state.turn!==p)return {error:'尚未輪到此玩家'};const view=viewFor(state,p);if(cards===null){if(!canPass(view))return {error:'取得出牌權時不能跳過'};state.passes++;state.recent[p]={pass:true};state.history.push({p,pass:true});if(state.passes===3){state.turn=state.lastPlayer;state.table=null;state.passes=0;state.recent=[null,null,null,null];}else state.turn=(p+1)%4;return {ok:true};}
 const error=validate(cards,view);if(error)return {error};const move=classify(cards,state.settings);state.hands[p]=state.hands[p].filter(c=>!cards.includes(c));state.table=move;state.lastPlayer=p;state.opening=false;state.passes=0;state.played.push(...cards);state.recent[p]={move};state.history.push({p,move});if(state.hands[p].length===0){state.winner=p;return {ok:true};}state.turn=(p+1)%4;return {ok:true};}
return {RANKS,SUITS,LABELS,STRAIGHTS,rank,suit,sortCards,classify,beats,validate,allMoves,legalMoves,canPass,chooseAI,newGame,viewFor,act};
});
