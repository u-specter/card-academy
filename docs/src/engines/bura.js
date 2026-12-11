import {SUITS,RL,RED,cid,lb,sameC,inList,rmC,shuffleArr,buildDeck} from '../cards.js';
import {S,ENGINES,resetUI,newDeltas,coachSay,showEnd} from '../app.js';
import {esc,cardHTML,coachPanelHTML,gameTopHTML,handFan} from '../ui.js';
import {render} from '../render.js';

/* ═══════════════════════════ ДВИЖОК: БУРА ═══════════════════════════ */
ENGINES.bura=(()=>{
const RANKS=[6,7,8,9,10,11,12,13,14];
const ORD=[6,7,8,9,11,12,13,10,14]; // сила снизу вверх: 6..9, В, Д, К, 10, Т
const VAL={14:11,10:10,13:4,12:3,11:2};
const val=c=>VAL[c.r]||0;
const ord=c=>ORD.indexOf(c.r);
const beats=(a,d,t)=>d.s===a.s?ord(d)>ord(a):(d.s===t&&a.s!==t);
const ptsOf=pile=>pile.reduce((n,c)=>n+val(c),0);
const sortHand=(h,t)=>[...h].sort((a,b)=>{
  const at=a.s===t?1:0,bt=b.s===t?1:0;
  if(at!==bt)return at-bt;
  if(a.s!==b.s)return SUITS.indexOf(a.s)-SUITS.indexOf(b.s);
  return ord(a)-ord(b);
});
/* можно ли выбранным набором побить каждую карту атаки (1 к 1) */
function beatPlan(attack,sel,t){
  const atk=[...attack].sort((a,b)=>ord(b)-ord(a)||(b.s===t?1:0)-(a.s===t?1:0));
  const pool=[...sel];
  for(const a of atk){
    const opt=pool.filter(c=>beats(a,c,t))
      .sort((x,y)=>(x.s===t?1:0)-(y.s===t?1:0)||ord(x)-ord(y))[0];
    if(!opt)return false;
    rmC(pool,opt);
  }
  return true;
}
/* продолжается ли текущий матч (следующая сдача), а не начинается новый */
function continuesMatch(){
  const prev=S.game;
  return !!(prev&&prev.gid==='bura'&&prev._cont&&prev.match&&prev.match.p<prev.match.target&&prev.match.b<prev.match.target);
}
function start(){
  const prev=S.game;
  if(continuesMatch()){
    newDeal(prev.match,prev.dealer==='p'?'b':'p',prev.dealNo+1);
  }else{
    newDeal({p:0,b:0,target:5},'b',1);
  }
}
function newDeal(match,dealer,dealNo){
  const deck=buildDeck(RANKS);
  const trumpCard=deck[0];
  const trump=trumpCard.s;
  const first=dealer==='p'?'b':'p';
  const hands={p:[],b:[]};
  for(let i=0;i<3;i++){hands[first].push(deck.pop());hands[dealer].push(deck.pop());}
  S.game={
    gid:'bura',
    deck,trumpCard,trump,match,dealer,dealNo,
    p:hands.p,b:hands.b,
    pPile:[],bPile:[],
    lead:first,phase:'lead',
    level:S.settings.buraLevel||'normal',
    attack:[],
    over:null,
    coach:[{k:'info',pid:null,tag:'Сдача '+dealNo,tx:`Козырь ${trump}. Цель — 31 очко во взятках. ${first==='p'?'Твой заход.':'Заходит бот.'} Три козыря на руке — «бура», мгновенная победа.`}],
    deltas:newDeltas('bura'),
    quiz:{asked:0,correct:0,done:false},
    tricks:0,
    log:[],
    _cont:false,
  };
  resetUI();
  checkBura();
}
function isBotTurn(){
  const g=S.game;
  if(!g||g.over)return false;
  return (g.phase==='lead'&&g.lead==='b')||(g.phase==='respond'&&g.lead==='p');
}
function checkBura(){
  const g=S.game;
  if(g.over)return true;
  const pB=g.p.length===3&&g.p.every(c=>c.s===g.trump);
  const bB=g.b.length===3&&g.b.every(c=>c.s===g.trump);
  if(pB){
    coachSay(g,{k:'good',pid:'b2',tag:'Бура!',tx:`Три козыря на руке: ${sortHand(g.p,g.trump).map(lb).join(', ')} — мгновенная победа в сдаче.`});
    dealOver('p','бура');return true;
  }
  if(bB){
    coachSay(g,{k:'info',pid:'b2',tag:'Бура у бота',tx:`Бот показывает буру: ${sortHand(g.b,g.trump).map(lb).join(', ')}. Сдача его. Следи за его добором — буру ловят из колоды.`});
    dealOver('b','бура');return true;
  }
  return false;
}
function drawTo3(winner){
  const g=S.game;
  const order=winner==='p'?['p','b']:['b','p'];
  for(const w of order)while(g[w].length<3&&g.deck.length)g[w].push(g.deck.pop());
}
function resolveTrick(sel,covered){
  const g=S.game;
  const att=g.lead, def=att==='p'?'b':'p';
  const all=[...g.attack,...sel];
  const winner=covered?def:att;
  g[winner==='p'?'pPile':'bPile'].push(...all);
  g.tricks++;
  g.log.unshift(`${winner==='p'?'Ты взял':'Бот взял'} ${all.length} карт (${ptsOf(all)} очк.)`);
  g.attack=[];
  drawTo3(winner);
  g.lead=winner;g.phase='lead';
  S.ui.sel=[];
  // 31?
  const wPts=ptsOf(g[winner==='p'?'pPile':'bPile']);
  if(wPts>=31){
    if(winner==='p')coachSay(g,{k:'good',pid:'b1',tag:'31!',tx:`У тебя ${wPts} очков — объявляешь победу. В живой игре это надо заметить самому: считай каждую взятку.`});
    else coachSay(g,{k:'warn',pid:'b5',tag:'31 у бота',tx:`Бот объявил ${wPts}. Если бы ты считал его кучу — видел бы приближение и играл на перехват.`});
    dealOver(winner,wPts+' очков');return;
  }
  if(checkBura())return;
  // концовка без 31
  if(!g.deck.length&&!g.p.length&&!g.b.length){
    const pp=ptsOf(g.pPile),bp=ptsOf(g.bPile);
    if(pp===bp){dealOver(null,'поровну');return;}
    dealOver(pp>bp?'p':'b',`${pp}:${bp} по очкам`);return;
  }
  maybeQuiz();
}
function dealOver(winner,how){
  const g=S.game;
  g.over=true;
  let inc=1;
  if(winner){
    const loserPts=ptsOf(g[winner==='p'?'bPile':'pPile']);
    if(how==='бура'||loserPts===0)inc=2;
    g.match[winner]+=inc;
  }
  const mOver=g.match.p>=g.match.target||g.match.b>=g.match.target;
  if(mOver){
    S.stats.bura.games++;
    S.stats.bura[g.match.p>g.match.b?'w':'l']++;
  }else{
    g._cont=true;
  }
  const title=winner===null?'Поровну':winner==='p'?(mOver?'Матч твой!':'Сдача твоя'):(mOver?'Матч за ботом':'Сдача бота');
  showEnd({
    title,
    color:winner==='p'?'var(--gold-2)':winner==='b'?'var(--warn)':'var(--mut)',
    sub:`${how}${inc===2&&winner?' · двойное очко':''} · матч ${g.match.p}:${g.match.b} (до ${g.match.target})`,
    quizLine:g.quiz.asked?`Квизы: ${g.quiz.correct}/${g.quiz.asked}`:null,
    nextLabel:mOver?'Новый матч':'Следующая сдача',
  });
}
function maybeQuiz(){
  const g=S.game;
  if(!S.settings.quizzes||g.quiz.done||g.over)return;
  if(g.tricks<3)return;
  g.quiz.done=true;g.quiz.asked++;
  const which=Math.random()<0.5;
  const pts=which?ptsOf(g.bPile):ptsOf(g.pPile);
  const opts=shuffleArr([pts,pts+2,Math.max(0,pts-3),pts+5].filter((v,i,a)=>a.indexOf(v)===i).slice(0,4));
  S.ui.modal={type:'quiz',answered:null,q:{
    pid:which?'b5':'b1',
    q:which?'Сколько очков во взятках у бота?':'Сколько очков во взятках у тебя?',
    opts:opts.map(String),ans:String(pts),
    why:which?`У бота ${pts}. Его взятки уходят открытыми — складывай их в уме каждый раз.`:`У тебя ${pts}. До 31 осталось ${Math.max(0,31-pts)}.`,
  }};
}
/* ---- бот ---- */
function botRespond(){
  const g=S.game;
  const n=g.attack.length;
  const atkPts=ptsOf(g.attack);
  const oppPts=ptsOf(g.pPile);
  const myPts=ptsOf(g.bPile);
  // найти минимальный набор, который кроет
  function findCover(){
    const combos=combinations(g.b,n);
    let best=null,bestCost=1e9;
    for(const c of combos){
      if(!beatPlan(g.attack,c,g.trump))continue;
      const cost=c.reduce((s,x)=>s+(x.s===g.trump?50:0)+ord(x)+val(x),0);
      if(cost<bestCost){bestCost=cost;best=c;}
    }
    return best;
  }
  const cover=findCover();
  const trickPts=atkPts;
  if(g.level==='novice'&&cover&&Math.random()<0.4){
    const dumpN=[...g.b].sort(()=>Math.random()-.5).slice(0,n);
    for(const c of dumpN)rmC(g.b,c);
    resolveTrick(dumpN,false);
    return;
  }
  const wantTake=cover&&(g.level!=='novice'||Math.random()<0.7)&&(
    trickPts>=4||
    myPts+trickPts+ptsOf(cover)>=31||
    oppPts>=22||
    (!g.deck.length)
  );
  if(cover&&wantTake){
    for(const c of cover)rmC(g.b,c);
    resolveTrick(cover,true);
    return;
  }
  // отдать самые дешёвые
  const dump=[...g.b].sort((a,b)=>
    (a.s===g.trump?100:0)+val(a)*3+ord(a)-((b.s===g.trump?100:0)+val(b)*3+ord(b))
  ).slice(0,n);
  for(const c of dump)rmC(g.b,c);
  resolveTrick(dump,false);
}
function combinations(arr,k){
  const res=[];
  const rec=(start,acc)=>{
    if(acc.length===k){res.push([...acc]);return;}
    for(let i=start;i<arr.length;i++){acc.push(arr[i]);rec(i+1,acc);acc.pop();}
  };
  rec(0,[]);
  return res;
}
function botLead(){
  const g=S.game;
  if(g.level==='novice'){
    const c=g.b[(Math.random()*g.b.length)|0];
    playLead('b',[c]);
    return;
  }
  const oppPts=ptsOf(g.pPile),myPts=ptsOf(g.bPile);
  const bySuit={};
  g.b.forEach(c=>{(bySuit[c.s]=bySuit[c.s]||[]).push(c);});
  const maxN=Math.min(3,g.p.length,g.b.length);
  // группа мусора одной масти — давление
  let best=null;
  for(const s of Object.keys(bySuit)){
    const grp=bySuit[s].filter(c=>s!==g.trump||!g.deck.length);
    if(grp.length>=2&&grp.length<=maxN){
      const pts=ptsOf(grp);
      if(pts===0||(myPts+pts>=25&&!g.deck.length)){
        if(!best||grp.length>best.length)best=grp.slice(0,maxN);
      }
    }
  }
  if(best){playLead('b',best);return;}
  // одиночка: мусор, козыри в конце
  const pool=[...g.b].sort((a,b)=>
    (a.s===g.trump?100:0)+val(a)*3+ord(a)-((b.s===g.trump?100:0)+val(b)*3+ord(b))
  );
  playLead('b',[pool[0]]);
}
function playLead(who,cards){
  const g=S.game;
  g.attack=cards;
  for(const c of cards)rmC(g[who],c);
  g.phase='respond';
  g.log.unshift(`${who==='p'?'Ты пошёл':'Бот пошёл'}: ${cards.map(lb).join(' ')}`);
}
function botStep(){
  const g=S.game;
  if(g.phase==='lead'&&g.lead==='b')botLead();
  else if(g.phase==='respond'&&g.lead==='p')botRespond();
  if(!g.over)maybeQuiz();
  render();
}
/* ---- ходы игрока ---- */
function toggleSel(c){
  const g=S.game;
  const i=S.ui.sel.indexOf(cid(c));
  if(i>=0){S.ui.sel.splice(i,1);render();return;}
  if(g.phase==='lead'&&g.lead==='p'){
    // только одна масть, максимум min(3, у бота карт)
    const cur=S.ui.sel.map(id=>g.p.find(x=>cid(x)===id));
    if(cur.length&&cur[0].s!==c.s){S.ui.sel=[cid(c)];render();return;}
    const maxN=Math.min(3,g.b.length);
    if(cur.length>=maxN)return;
    S.ui.sel.push(cid(c));
  }else if(g.phase==='respond'&&g.lead==='b'){
    if(S.ui.sel.length>=g.attack.length)S.ui.sel=[...S.ui.sel.slice(1)];
    S.ui.sel.push(cid(c));
  }
  render();
}
function selCards(){
  const g=S.game;
  return S.ui.sel.map(id=>g.p.find(x=>cid(x)===id)).filter(Boolean);
}
function coachLead(cards){
  const g=S.game;
  const pts=ptsOf(cards);
  const trumps=g.p.filter(c=>c.s===g.trump);
  if(cards.some(c=>c.s===g.trump)&&trumps.length>=2&&g.deck.length>6&&pts<10)
    return{k:'warn',pid:'b2',tag:'Бура',tx:`У тебя ${trumps.length} козыря — не сливай их в атаку: третий может прийти из колоды.`};
  if(cards.length>=2)
    return{k:'good',pid:'b4',tag:'Давление',tx:`Ход в ${cards.length} карт${cards.length===3?'ы':'ы'}: боту придётся бить каждую — или отдать всё.`};
  if(pts>=10&&g.deck.length>18&&ptsOf(g.pPile)<15)
    return{k:'warn',pid:'b3',tag:'Очки в атаку',tx:`${cards.map(lb).join(' ')} — это ${pts} очков в раздачу. Ранняя атака — для мусора.`};
  if(pts===0)
    return{k:'good',pid:'b3',tag:'Мусор вперёд',tx:'Пустышка в атаку — правильно: очки береги для своих взяток.'};
  return{k:'good',pid:null,tag:'Ход',tx:'Принято.'};
}
function coachRespond(sel,covered){
  const g=S.game;
  const atkPts=ptsOf(g.attack);
  const selTr=sel.filter(c=>c.s===g.trump);
  const oppPts=ptsOf(g.bPile);
  if(covered){
    if(atkPts>=10&&selTr.length)
      return{k:'good',pid:'b6',tag:'Козырь в дело',tx:`Козырь за ${atkPts} очков — правильная трата: козыри и существуют ради очковых взяток.`};
    if(atkPts===0&&selTr.length&&g.deck.length>6)
      return{k:'warn',pid:'b6',tag:'Козырь впустую',tx:'Побил пустую взятку козырем. Ноль очков не стоит патрона — отдал бы мусор.'};
    if(oppPts>=25)
      return{k:'good',pid:'b5',tag:'Перехват',tx:`У бота уже ${oppPts} — правильно, что не отдал: каждая взятка сейчас может стать последней.`};
    return{k:'good',pid:null,tag:'Отбой',tx:'Взятка твоя.'};
  }
  // отдал
  const couldCover=combinations(g.p.concat(sel),g.attack.length).some(c=>beatPlan(g.attack,c,g.trump));
  if(atkPts>=10&&couldCover)
    return{k:'warn',pid:'b5',tag:'Подарок',tx:`Отдал ${atkPts} очков, хотя мог побить. Считай цену каждой взятки.`};
  const gavePts=ptsOf(sel);
  if(gavePts>=10)
    return{k:'warn',pid:'b1',tag:'Свои очки',tx:`В отдачу ушло ${gavePts} твоих очков (${sel.map(lb).join(' ')}). Отдавай пустышки.`};
  if(atkPts===0)
    return{k:'good',pid:'b6',tag:'Экономия',tx:'Пустую взятку отдал мусором — козыри целы. Так и надо.'};
  return{k:'good',pid:null,tag:'Отдал',tx:'Иногда отдать — дешевле.'};
}
function doLead(){
  const g=S.game;
  const cards=selCards();
  if(!cards.length)return;
  if(new Set(cards.map(c=>c.s)).size>1)return;
  coachSay(g,coachLead(cards));
  playLead('p',cards);
  S.ui.sel=[];
  render();
}
function doRespond(cover){
  const g=S.game;
  const sel=selCards();
  if(sel.length!==g.attack.length)return;
  if(cover&&!beatPlan(g.attack,sel,g.trump))return;
  for(const c of sel)rmC(g.p,c);
  coachSay(g,coachRespond(sel,cover));
  resolveTrick(sel,cover);
  render();
}
function askHint(){
  const g=S.game;
  if(g.over||isBotTurn())return;
  if(g.phase==='lead'){
    const trumps=g.p.filter(c=>c.s===g.trump);
    const junk=g.p.filter(c=>val(c)===0&&c.s!==g.trump).sort((a,b)=>ord(a)-ord(b));
    const bySuit={};
    g.p.forEach(c=>{(bySuit[c.s]=bySuit[c.s]||[]).push(c);});
    const grp=Object.values(bySuit).find(gr=>gr.length>=2&&ptsOf(gr)===0);
    if(trumps.length>=2&&g.deck.length)S.ui.hint=`Два козыря на руке — играй мусором и жди третьего из колоды: бура закрывает сдачу.`;
    else if(grp)S.ui.hint=`Сходи ${grp.slice(0,3).map(lb).join(' ')} — несколько карт одной масти давят сильнее.`;
    else if(junk.length)S.ui.hint=`Ходи ${lb(junk[0])} — пустышка, очков не отдаёт.`;
    else S.ui.hint='Одни очковые. Ходи самой дешёвой и готовься брать взятки.';
  }else{
    const combos=combinations(g.p,g.attack.length).filter(c=>beatPlan(g.attack,c,g.trump));
    const atkPts=ptsOf(g.attack);
    if(!combos.length)S.ui.hint=`Побить нечем — отдай самые пустые карты (без очков, без козырей).`;
    else if(atkPts>=4)S.ui.hint=`Взятка стоит ${atkPts} очков — бей: ${combos[0].map(lb).join(' ')}.`;
    else S.ui.hint=`Взятка пустая (${atkPts} очк.). Побить можно (${combos[0].map(lb).join(' ')}), но дешевле отдать мусор.`;
  }
  render();
}
/* ---- вид ---- */
function html(){
  const g=S.game;
  const botTurn=isBotTurn();
  const myPts=ptsOf(g.pPile);
  const sel=selCards();
  const canLead=g.phase==='lead'&&g.lead==='p'&&!botTurn&&!g.over;
  const canResp=g.phase==='respond'&&g.lead==='b'&&!botTurn&&!g.over;
  const respOk=canResp&&sel.length===g.attack.length;
  const coverOk=respOk&&beatPlan(g.attack,sel,g.trump);
  return `
  ${gameTopHTML('Бура',`сдача ${g.dealNo} · козырь ${g.trump}`,
    `<b>${g.match.p}</b> : <b>${g.match.b}</b>`)}

  <div class="bot-row">
    <div class="stack">${g.b.map(()=>'<div><div class="back sm"></div></div>').join('')}</div>
    <span class="inf">взял карт: ${g.bPile.length}</span>
    ${botTurn?'<span class="think fi">думает…</span>':''}
  </div>

  <div class="table-zone">
    <div class="tz-meta">
      <div class="m"><span class="k">КОЛОДА</span><span class="v">${g.deck.length||'—'}</span></div>
      <div class="m"><span class="k">ТВОИ ОЧКИ</span><span class="v" style="color:var(--gold)">${myPts}</span></div>
      <div class="m"><span class="k">ЦЕЛЬ</span><span class="v">31</span></div>
      <div class="deckview">
        ${g.deck.length?`<div class="tc">${cardHTML(g.trumpCard,{small:true,trump:true})}</div><div class="back" style="margin-left:-10px"></div>`:''}
      </div>
    </div>
    <div class="pairs" style="justify-content:center;align-items:center">
      ${!g.attack.length?`<div class="tz-empty">${g.over?'Сдача окончена':canLead?'Выбери 1–3 карты одной масти и жми «Ходить»':'Бот заходит…'}</div>`:''}
      ${g.attack.map(c=>`<div class="fi">${cardHTML(c,{trump:c.s===g.trump})}</div>`).join('')}
    </div>
    ${canResp?`<div class="tz-note">Выбери ${g.attack.length} карт${g.attack.length>1?'ы':'у'}: побить каждую — или отдать</div>`:''}
  </div>

  ${S.ui.hint?`<div class="hintbox fi">${esc(S.ui.hint)}</div>`:''}

  ${coachPanelHTML(g)}

  <div class="hand ns ${S.ui.justDealt?'deal':''} ${handFan(g.p.length)}">
    ${g.p.length?sortHand(g.p,g.trump).map(c=>{
      const isSel=S.ui.sel.includes(cid(c));
      const ok=(canLead||canResp);
      return cardHTML(c,{trump:c.s===g.trump,sel:isSel,click:ok?{act:'br:sel',arg:cid(c)}:null,dim:!ok&&!g.over});
    }).join(''):'<span class="hand-empty">рука пуста</span>'}
  </div>

  <div class="actions">
    ${canLead?`<button class="btn btn-gold" data-act="br:lead" ${sel.length?'':'disabled'}>Ходить${sel.length?` (${sel.length})`:''}</button>`:''}
    ${canResp?`<button class="btn btn-green" data-act="br:cover" ${coverOk?'':'disabled'}>Крыть</button>
      <button class="btn btn-red" data-act="br:give" ${respOk?'':'disabled'}>Отдать</button>`:''}
    ${!g.over&&!botTurn?'<button class="btn btn-ghost sq" data-act="br:hint">?</button>':''}
    ${(botTurn||g.over)?'<button class="btn btn-ghost" disabled>'+(g.over?'Сдача окончена':'Ход бота…')+'</button>':''}
  </div>`;
}
function onAction(act,arg){
  const g=S.game;
  switch(act){
    case 'br:sel':{
      const c=g.p.find(x=>cid(x)===arg);
      if(c)toggleSel(c);
      return true;
    }
    case 'br:lead':doLead();return true;
    case 'br:cover':doRespond(true);return true;
    case 'br:give':doRespond(false);return true;
    case 'br:hint':askHint();return true;
  }
  return false;
}
return {start,continuesMatch,html,onAction,isBotTurn,botStep,botDelay:620};
})();

