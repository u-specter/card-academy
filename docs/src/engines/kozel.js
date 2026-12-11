import {SUITS,RL,RED,cid,lb,sameC,inList,rmC,shuffleArr,buildDeck} from '../cards.js';
import {S,ENGINES,resetUI,newDeltas,coachSay,showEnd} from '../app.js';
import {esc,cardHTML,coachPanelHTML,gameTopHTML,handFan} from '../ui.js';
import {render} from '../render.js';

/* ═══════════════════════════ ДВИЖОК: КОЗЁЛ ═══════════════════════════ */
ENGINES.kozel=(()=>{
const RANKS=[7,8,9,10,11,12,13,14]; // 32 карты
const VAL={14:11,10:10,13:4,12:3,11:2};
const val=c=>VAL[c.r]||0;
/* козыри: все трефы + валеты + дамы; лестница снизу вверх */
const TRUMP_ORDER=['8♣','9♣','13♣','10♣','14♣','11♦','11♥','11♠','11♣','12♦','12♥','12♠','12♣','7♣'];
const isTrump=c=>c.s==='♣'||c.r===11||c.r===12;
const tRank=c=>TRUMP_ORDER.indexOf(c.r+c.s);
const PLAIN_ORD=[7,8,9,13,10,14];
const pOrd=c=>PLAIN_ORD.indexOf(c.r);
const SEATS=['Ты','Сопер. слева','Партнёр','Сопер. справа'];
const teamOf=seat=>seat%2===0?'A':'B'; // A = ты+партнёр
const trumpLabel=c=>lb(c);
function cardBeats(cur,c,leadSuit){
  // cur — текущая старшая {card}, c — новая; leadSuit: 'T' если заход козырем, иначе масть
  const ct=isTrump(cur),nt=isTrump(c);
  if(nt&&!ct)return true;
  if(nt&&ct)return tRank(c)>tRank(cur);
  if(!nt&&!ct)return c.s===cur.s&&pOrd(c)>pOrd(cur);
  return false;
}
function legalMoves(g,seat){
  const hand=g.hands[seat];
  if(!g.trick.length)return [...hand];
  const leadC=g.trick[0].card;
  if(isTrump(leadC)){
    const tr=hand.filter(isTrump);
    return tr.length?tr:[...hand];
  }
  const suit=leadC.s;
  const plain=hand.filter(c=>c.s===suit&&!isTrump(c));
  return plain.length?plain:[...hand];
}
function trickWinner(trick){
  let best=trick[0];
  for(const t of trick.slice(1))if(cardBeats(best.card,t.card,null))best=t;
  return best.seat;
}
/* продолжается ли текущий матч (следующая сдача), а не начинается новый */
function continuesMatch(){
  const prev=S.game;
  return !!(prev&&prev.gid==='kozel'&&prev._cont&&prev.match&&prev.match.penA<12&&prev.match.penB<12);
}
function start(){
  const prev=S.game;
  if(continuesMatch()){
    newRound(prev.match,(prev.dealer+1)%4);
  }else{
    newRound({penA:0,penB:0,roundNo:0},0);
  }
}
function newRound(match,dealer){
  match.roundNo++;
  const deck=buildDeck(RANKS);
  const hands=[[],[],[],[]];
  for(let i=0;i<4;i++)for(let s=0;s<4;s++)hands[s].push(deck.pop());
  const leader=(dealer+1)%4;
  S.game={
    gid:'kozel',
    deck,hands,dealer,match,
    pileA:[],pileB:[],
    trick:[],leader,turn:leader,phase:'play',
    level:S.settings.kozelLevel||'normal',
    playedTrumps:[],
    over:null,
    coach:[{k:'info',pid:null,tag:'Раунд '+match.roundNo,tx:`Козыри постоянные: все ♣, валеты и дамы. Шамок 7♣ — король. Вам с партнёром (напротив) нужно 61 очко. ${leader===0?'Твой заход.':SEATS[leader]+' заходит.'}`}],
    deltas:newDeltas('kozel'),
    quiz:{asked:0,correct:0,done:false},
    tricks:0,
    log:[],
    _cont:false,
  };
  resetUI();
}
function isBotTurn(){
  const g=S.game;
  if(!g||g.over)return false;
  return g.phase==='collect'||g.turn!==0;
}
function currentBest(g){
  if(!g.trick.length)return null;
  let best=g.trick[0];
  for(const t of g.trick.slice(1))if(cardBeats(best.card,t.card,null))best=t;
  return best;
}
function playCard(g,seat,c){
  rmC(g.hands[seat],c);
  g.trick.push({seat,card:c});
  if(isTrump(c))g.playedTrumps.push(c);
  g.log.unshift(`${SEATS[seat]}: ${lb(c)}`);
  if(g.trick.length===4){g.phase='collect';}
  else g.turn=(g.turn+1)%4;
}
function resolveTrick(g){
  const w=trickWinner(g.trick);
  const cards=g.trick.map(t=>t.card);
  const pts=cards.reduce((n,c)=>n+val(c),0);
  (teamOf(w)==='A'?g.pileA:g.pileB).push(...cards);
  g.tricks++;
  g.log.unshift(`Взятка (${pts} очк.) — ${SEATS[w]}`);
  if(w===2&&pts>=10)coachSay(g,{k:'info',pid:'k2',tag:'Партнёр',tx:`Партнёр забрал ${pts} очков — они общие. Командная копилка растёт.`});
  g.trick=[];
  // добор: победитель первым, по часовой
  if(g.deck.length){
    for(let i=0;i<4;i++){
      const s=(w+i)%4;
      if(g.deck.length)g.hands[s].push(g.deck.pop());
    }
  }
  g.leader=w;g.turn=w;g.phase='play';
  if(g.hands.every(h=>!h.length)&&!g.deck.length){roundOver(g);return;}
  maybeQuiz(g);
}
function roundOver(g){
  g.over=true;
  const a=g.pileA.reduce((n,c)=>n+val(c),0);
  const b=g.pileB.reduce((n,c)=>n+val(c),0);
  let title,color,sub;
  if(a===b){
    title='60:60 — яйца';color='var(--mut)';
    sub='раунд аннулируется, штрафов нет';
  }else if(a>b){
    const pen=b<31?4:2;
    g.match.penB+=pen;
    title='Раунд ваш!';color='var(--gold-2)';
    sub=`${a}:${b} · соперникам +${pen} штрафа${b<31?' (меньше 31 — двойной)':''}`;
  }else{
    const pen=a<31?4:2;
    g.match.penA+=pen;
    title='Раунд соперников';color='var(--warn)';
    sub=`${a}:${b} · вам +${pen} штрафа${a<31?' (меньше 31 — двойной)':''}`;
  }
  const mOver=g.match.penA>=12||g.match.penB>=12;
  if(mOver){
    S.stats.kozel.games++;
    S.stats.kozel[g.match.penB>=12?'w':'l']++;
    title=g.match.penB>=12?'Соперники — козлы!':'Вы — козлы';
    color=g.match.penB>=12?'var(--gold-2)':'var(--warn)';
  }else{
    g._cont=true;
  }
  showEnd({
    title,color,
    sub:`${sub} · штрафы ${g.match.penA}:${g.match.penB} (до 12)`,
    quizLine:g.quiz.asked?`Квизы: ${g.quiz.correct}/${g.quiz.asked}`:null,
    nextLabel:mOver?'Новый матч':'Следующий раунд',
  });
}
function maybeQuiz(g){
  if(!S.settings.quizzes||g.quiz.done||g.over)return;
  if(g.tricks<4)return;
  g.quiz.done=true;g.quiz.asked++;
  if(Math.random()<0.5){
    const a=g.pileA.reduce((n,c)=>n+val(c),0);
    const opts=shuffleArr([a,a+3,Math.max(0,a-4),a+7].filter((v,i,x)=>x.indexOf(v)===i).slice(0,4));
    S.ui.modal={type:'quiz',answered:null,q:{pid:'k4',
      q:'Сколько очков у вашей команды во взятках?',
      opts:opts.map(String),ans:String(a),
      why:`У вас ${a} из 61 нужного. Считай каждую взятку: туз 11, десятка 10, король 4, дама 3, валет 2.`}};
  }else{
    const n=g.playedTrumps.length;
    const opts=shuffleArr([n,n+1,Math.max(0,n-1),n+2].filter((v,i,x)=>x.indexOf(v)===i).slice(0,4));
    S.ui.modal={type:'quiz',answered:null,q:{pid:'k6',
      q:'Сколько козырей из 14 уже вышло?',
      opts:opts.map(String),ans:String(n),
      why:`Вышло ${n} из 14. Трекер под столом показывает какие — профи помнит без трекера.`}};
  }
}
/* ---- бот ---- */
function botChoose(g,seat){
  const legal=legalMoves(g,seat);
  if(g.level==='novice')return legal[(Math.random()*legal.length)|0];
  const best=currentBest(g);
  const isLast=g.trick.length===3;
  const partner=(seat+2)%4;
  const partnerWinning=best&&best.seat===partner;
  const trickPts=g.trick.reduce((n,t)=>n+val(t.card),0);
  const winners=legal.filter(c=>!best||cardBeats(best.card,c,null));
  const junk=[...legal].sort((x,y)=>(isTrump(x)?100+tRank(x):val(x)*5+pOrd(x))-(isTrump(y)?100+tRank(y):val(y)*5+pOrd(y)));
  if(!g.trick.length){
    // заход
    const trumps=g.hands[seat].filter(isTrump);
    if(trumps.length>=3&&trumps.some(c=>tRank(c)>=9))
      return trumps.sort((a,b)=>tRank(b)-tRank(a))[0]; // прокачка сверху
    const plainJunk=legal.filter(c=>!isTrump(c)&&val(c)===0);
    if(plainJunk.length)return plainJunk.sort((a,b)=>pOrd(a)-pOrd(b))[0];
    return junk[0];
  }
  if(partnerWinning){
    const bestIsHigh=isTrump(best.card)&&tRank(best.card)>=5;
    if(isLast||bestIsHigh){
      // смазка: максимум очков без козыря
      const smear=legal.filter(c=>!isTrump(c)).sort((a,b)=>val(b)-val(a))[0];
      if(smear&&val(smear)>0)return smear;
      return junk[0];
    }
  }
  if(winners.length){
    const cheap=winners.sort((a,b)=>(isTrump(a)?100+tRank(a):pOrd(a))-(isTrump(b)?100+tRank(b):pOrd(b)))[0];
    const expensive=isTrump(cheap)&&tRank(cheap)>=9;
    if(trickPts+((isLast)?0:6)>=8||!expensive||!g.deck.length)
      return cheap;
  }
  // сброс: не дарить очки соперникам
  const safe=junk.filter(c=>val(c)===0);
  return (safe[0]||junk[0]);
}
function botStep(){
  const g=S.game;
  if(g.phase==='collect'){resolveTrick(g);render();return;}
  const seat=g.turn;
  const c=botChoose(g,seat);
  playCard(g,seat,c);
  render();
}
/* ---- игрок ---- */
function coachPlay(g,c){
  const best=currentBest(g);
  const isLast=g.trick.length===3;
  const partnerWinning=best&&best.seat===2;
  const trickPts=g.trick.reduce((n,t)=>n+val(t.card),0);
  const legal=legalMoves(g,0);
  const winners=legal.filter(x=>!best||cardBeats(best.card,x,null));
  const myTrumps=g.hands[0].filter(isTrump);
  if(!g.trick.length){
    if(isTrump(c)&&myTrumps.length>=3)
      return{k:'good',pid:'k5',tag:'Прокачка',tx:`Козырный заход при ${myTrumps.length} козырях — выбиваешь козыри соперников, концовка будет ваша.`};
    if(isTrump(c)&&myTrumps.length<=2&&g.deck.length)
      return{k:'warn',pid:'k3',tag:'Козыри',tx:'Козырный заход при слабом ряде — соперники перебьют, а козыря больше нет.'};
    if(val(c)>=10)
      return{k:'warn',pid:'k3',tag:'Очки в заход',tx:`${lb(c)} в заход — ${val(c)} очков под удар. Заходи мусором, очки — во взятки.`};
    return{k:'good',pid:null,tag:'Заход',tx:'Ход принят.'};
  }
  if(partnerWinning){
    if(cardBeats(best.card,c,null)&&isTrump(c))
      return{k:'warn',pid:'k2',tag:'Партнёр',tx:'Партнёр уже берёт взятку — ты перебил своего! Очки общие: смазывай, а не перебивай.'};
    if(val(c)>=10)
      return{k:'good',pid:'k2',tag:'Смазка',tx:`${lb(c)} под партнёра — ${val(c)} очков в командную копилку. Так играют пары.`};
    if(isLast&&val(c)===0&&legal.some(x=>val(x)>=10&&!cardBeats(best.card,x,null)))
      return{k:'warn',pid:'k2',tag:'Смазка',tx:'Партнёр берёт, а ты сбросил пустышку, держа очки. Смазывай туза или десятку — они бы доехали.'};
    return{k:'good',pid:null,tag:'Ход',tx:'Нормально.'};
  }
  if(cardBeats(best&&best.card,c,null)&&best){
    const cheaper=winners.filter(x=>isTrump(x)===isTrump(c))
      .sort((a,b)=>(isTrump(a)?tRank(a):pOrd(a))-(isTrump(b)?tRank(b):pOrd(b)))[0];
    if(isTrump(c)&&tRank(c)>=9&&trickPts<4&&g.deck.length)
      return{k:'warn',pid:'k3',tag:'Дорогой козырь',tx:`${lb(c)} за взятку в ${trickPts} очка? Дамы и шамок — для тузов и десяток.`};
    if(cheaper&&((isTrump(c)&&tRank(c)>tRank(cheaper))||(!isTrump(c)&&pOrd(c)>pOrd(cheaper))))
      return{k:'warn',pid:'k1',tag:'Иерархия',tx:`Хватило бы ${lb(cheaper)}. Бей минимально достаточным козырем — лестницу надо знать наизусть.`};
    if(trickPts>=10)
      return{k:'good',pid:'k3',tag:'По делу',tx:`Взятка на ${trickPts} очков взята минимальной картой. Чистая работа.`};
    return{k:'good',pid:'k1',tag:'Перехват',tx:'Взятка ваша — и ход твой: заходи мусором или качай козыри.'};
  }
  if(val(c)>=10&&!partnerWinning&&best)
    return{k:'warn',pid:'k4',tag:'Подарок',tx:`${val(c)} очков уезжают к соперникам вместе с ${lb(c)}. Сбрасывай пустое, очки береги.`};
  if(val(c)===0)
    return{k:'good',pid:'k4',tag:'Сброс',tx:'Пустышка соперникам — правильно, ни очка даром.'};
  return{k:'good',pid:null,tag:'Ход',tx:'Принято.'};
}
function tapCard(c){
  const g=S.game;
  if(g.over||isBotTurn())return;
  S.ui.hint=null;S.ui.flash=null;
  const legal=legalMoves(g,0);
  if(!inList(legal,c)){
    const leadC=g.trick.length?g.trick[0].card:null;
    if(leadC&&isTrump(leadC))
      S.ui.flash=`Так нельзя: заход козырный — обязан отвечать козырем (трефы, валеты или дамы). ${lb(c)} — не козырь.`;
    else if(leadC)
      S.ui.flash=`Так нельзя: обязан класть простую ${leadC.s} — она есть у тебя. Помни: валеты и дамы — козыри, а не масть!`;
    else
      S.ui.flash='Так нельзя.';
    render();return;
  }
  coachSay(g,coachPlay(g,c));
  playCard(g,0,c);
  render();
}
function askHint(){
  const g=S.game;
  if(g.over||isBotTurn())return;
  const legal=legalMoves(g,0);
  const best=currentBest(g);
  const partnerWinning=best&&best.seat===2;
  const trickPts=g.trick.reduce((n,t)=>n+val(t.card),0);
  if(!g.trick.length){
    const myTrumps=g.hands[0].filter(isTrump);
    const junk=legal.filter(c=>!isTrump(c)&&val(c)===0).sort((a,b)=>pOrd(a)-pOrd(b));
    if(myTrumps.length>=3)S.ui.hint=`Козырей ${myTrumps.length} — можно качать: заходи старшим козырем, выбивай их ряд.`;
    else if(junk.length)S.ui.hint=`Заходи ${lb(junk[0])} — мусор, очков не подставляешь.`;
    else S.ui.hint='Мусора нет. Заходи самой дешёвой картой.';
  }else if(partnerWinning){
    const smear=legal.filter(c=>!isTrump(c)).sort((a,b)=>val(b)-val(a))[0];
    S.ui.hint=smear&&val(smear)>0
      ?`Партнёр берёт — смажь ${lb(smear)}: ${val(smear)} очков в вашу копилку.`
      :'Партнёр берёт — сбрось пустышку, очков для смазки нет.';
  }else{
    const winners=legal.filter(c=>cardBeats(best.card,c,null))
      .sort((a,b)=>(isTrump(a)?100+tRank(a):pOrd(a))-(isTrump(b)?100+tRank(b):pOrd(b)));
    if(winners.length&&(trickPts>=4||!g.deck.length))S.ui.hint=`Бей ${lb(winners[0])} — во взятке ${trickPts} очков, минимально достаточной.`;
    else if(winners.length)S.ui.hint=`Взять можно (${lb(winners[0])}), но во взятке ${trickPts} очка — реши, стоит ли козыря.`;
    else S.ui.hint='Не побить. Сбрось пустышку — не дари очки.';
  }
  render();
}
/* ---- вид ---- */
function trackerHTML(g){
  if(!S.settings.trackerOn)return '';
  const played=new Set(g.playedTrumps.map(cid));
  const mine=new Set(g.hands[0].filter(isTrump).map(cid));
  const onTable=new Set(g.trick.map(t=>t.card).filter(isTrump).map(cid));
  return `
  <div class="tracker">
    <div class="tr-h">
      <span class="tr-t">ЛЕСТНИЦА КОЗЫРЕЙ — 14 ШТ, СЛАБЫЕ → ШАМОК</span>
      <span class="tr-n">вышло: ${g.playedTrumps.length}</span>
    </div>
    <div class="pips">${TRUMP_ORDER.map(id=>{
      const r=parseInt(id),s=id.slice(String(r).length);
      const st=onTable.has(id)?'table':(played.has(id)&&!onTable.has(id))?'out':mine.has(id)?'mine':'unk';
      return `<span class="pip sm ${st}">${RL[r]}<small style="font-size:8px">${s}</small></span>`;
    }).join('')}</div>
  </div>`;
}
function seatHTML(g,seat,pos){
  const active=!g.over&&g.turn===seat&&g.phase==='play';
  return `<div class="seat">
    <span class="sn ${active?'act':''}">${SEATS[seat]}${active?' ●':''}</span>
    <div class="stack" style="display:flex">${g.hands[seat].map(()=>'<div style="margin-left:-14px"><div class="back xs"></div></div>').join('')}</div>
  </div>`;
}
function html(){
  const g=S.game;
  const botTurn=isBotTurn();
  const a=g.pileA.reduce((n,c)=>n+val(c),0);
  const trickBySeat=Object.fromEntries(g.trick.map(t=>[t.seat,t.card]));
  const legal=g.turn===0&&!botTurn&&!g.over?legalMoves(g,0):[];
  return `
  ${gameTopHTML('Козёл',`раунд ${g.match.roundNo} · вы с партнёром против пары`,
    `штрафы <b>${g.match.penA}</b> : <b>${g.match.penB}</b>`)}

  <div style="display:flex;justify-content:center;padding:2px 0 6px">${seatHTML(g,2)}</div>

  <div class="table-zone" style="min-height:230px">
    <div class="tz-meta">
      <div class="m"><span class="k">КОЛОДА</span><span class="v">${g.deck.length||'—'}</span></div>
      <div class="m"><span class="k">ВАШИ ОЧКИ</span><span class="v" style="color:var(--gold)">${a}</span></div>
      <div class="m"><span class="k">ЦЕЛЬ</span><span class="v">61</span></div>
      <div class="m" style="margin-left:auto"><span class="k">ВЗЯТОК</span><span class="v">${g.tricks}/8</span></div>
    </div>
    <div class="trick-grid">
      <div class="tg-top">${trickBySeat[2]?cardHTML(trickBySeat[2],{small:true,trump:isTrump(trickBySeat[2])}):''}</div>
      <div class="tg-left">${trickBySeat[1]?cardHTML(trickBySeat[1],{small:true,trump:isTrump(trickBySeat[1])}):seatHTML(g,1)}</div>
      <div class="tg-right">${trickBySeat[3]?cardHTML(trickBySeat[3],{small:true,trump:isTrump(trickBySeat[3])}):seatHTML(g,3)}</div>
      <div class="tg-bottom">${trickBySeat[0]?cardHTML(trickBySeat[0],{small:true,trump:isTrump(trickBySeat[0])}):''}</div>
      <div class="tg-center" style="font-size:11px;color:var(--dim);text-align:center">
        ${g.over?'раунд окончен':g.phase==='collect'?'взятка…':g.turn===0?'твой ход':''}
      </div>
    </div>
    ${!g.trick.some(t=>t.seat===1)&&g.trick.length?`<div style="position:absolute;left:10px;top:44%">${''}</div>`:''}
  </div>

  ${trackerHTML(g)}

  ${S.ui.hint?`<div class="hintbox fi">${esc(S.ui.hint)}</div>`:''}
  ${S.ui.flash?`<div class="hintbox err fi">${esc(S.ui.flash)}</div>`:''}

  ${coachPanelHTML(g)}

  <div class="hand ns ${S.ui.justDealt?'deal':''} ${handFan(g.hands[0].length)}">
    ${g.hands[0].length?[...g.hands[0]].sort((x,y)=>{
      const xt=isTrump(x),yt=isTrump(y);
      if(xt!==yt)return xt?1:-1;
      if(xt)return tRank(x)-tRank(y);
      if(x.s!==y.s)return SUITS.indexOf(x.s)-SUITS.indexOf(y.s);
      return pOrd(x)-pOrd(y);
    }).map(c=>{
      const myTurn=g.turn===0&&!botTurn&&!g.over;
      return cardHTML(c,{trump:isTrump(c),click:myTurn?{act:'kz:tap',arg:cid(c)}:null,dim:!myTurn&&!g.over});
    }).join(''):'<span class="hand-empty">рука пуста</span>'}
  </div>

  <div class="actions">
    ${!g.over&&!botTurn?'<button class="btn btn-ghost sq" data-act="kz:hint">?</button>':''}
    ${(botTurn||g.over)?'<button class="btn btn-ghost" disabled>'+(g.over?'Раунд окончен':g.phase==='collect'?'Собираем взятку…':'Ходят соперники…')+'</button>':
      '<button class="btn btn-gold" disabled style="opacity:.7">Тапни карту для хода</button>'}
  </div>`;
}
function onAction(act,arg){
  const g=S.game;
  switch(act){
    case 'kz:tap':{
      const c=g.hands[0].find(x=>cid(x)===arg);
      if(c)tapCard(c);
      return true;
    }
    case 'kz:hint':askHint();return true;
  }
  return false;
}
return {start,continuesMatch,html,onAction,isBotTurn,botStep,botDelay:700};
})();

