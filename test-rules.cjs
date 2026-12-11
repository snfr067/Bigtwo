const assert=require('node:assert/strict'),B=require('./rules.js');
const c=(r,s=0)=>B.RANKS.indexOf(r)*4+s;
const seq=(ranks,suits=[0,1,2,3,0])=>ranks.map((r,i)=>c(r,suits[i]));
const classify=(a,settings)=>B.classify(a,settings);
const weak=classify(seq(['2','3','4','5','6'])),next=classify(seq(['A','2','3','4','5'])),strong=classify(seq(['10','J','Q','K','A']));
assert(B.beats(next,weak));assert(B.beats(strong,next));assert(!classify(seq(['J','Q','K','A','2'])));assert(!classify([0,1,2]));assert(!classify([0,8,20,32,48]));
const pair=classify([50,51]),four=classify([4,5,6,7,12]),sf=classify([0,4,8,12,16]);assert(B.beats(four,pair));assert(B.beats(sf,four));assert(!B.beats(four,sf));
const full=classify([4,5,6,8,9]);assert(!B.beats(full,weak));assert(!B.beats(strong,full));
assert(!classify([4,5,8,9,12]));const tp=classify([4,5,8,9,12],{twoPair:true});assert.equal(tp.type,'twoPair');assert(!B.beats(tp,full));assert(B.beats(four,tp));assert(B.beats(classify([0,1,16,17,51],{twoPair:true}),tp));
let view={hand:[0,4,51],opening:true,table:null,settings:{},nextCount:4};assert(B.validate([4],view));assert(!B.validate([0],view));assert(!B.canPass(view));
view={...view,opening:false,settings:{lastCard:true},nextCount:1};assert(B.validate([4],view));assert(!B.validate([51],view));
let s={hands:[[0,12],[4,16],[8,20],[24,28]],turn:0,opening:true,table:null,lastPlayer:null,passes:0,winner:null,played:[],history:[],recent:[null,null,null,null],settings:{}};
function act(p,cards){assert(B.act(s,p,cards).ok);}
act(0,[0]);act(1,null);act(2,[8]);act(3,null);act(0,null);assert.equal(s.turn,1);act(1,[16]);assert.equal(s.winner,null);act(2,null);act(3,null);act(0,null);assert.equal(s.turn,1);assert.equal(s.table,null);act(1,[4]);assert.equal(s.winner,1);assert(B.act(s,2,[20]).error);
let wins=[0,0,0,0];for(let i=0;i<120;i++){s=B.newGame({lastCard:!!(i&1),twoPair:!!(i&2)});assert.equal(new Set(s.hands.flat()).size,52);let turns=0;while(s.winner===null){const p=s.turn,v=B.viewFor(s,p),m=B.chooseAI(v);assert(B.act(s,p,m?m.cards:null).ok);assert.equal(new Set([...s.hands.flat(),...s.played]).size,52);assert(++turns<300);}wins[s.winner]++;}console.log('規則測試及 120 局模擬通過',wins);
