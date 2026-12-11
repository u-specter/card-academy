import {SUITS,RL,RED,cid,lb,sameC,inList,rmC,shuffleArr,buildDeck} from '../cards.js';
import {S,ENGINES,resetUI,newDeltas,coachSay,showEnd} from '../app.js';
import {esc,cardHTML,coachPanelHTML,gameTopHTML,handFan} from '../ui.js';
import {render} from '../render.js';

/* ═══════════════════════════ ДВИЖОК: ТЫСЯЧА ═══════════════════════════ */
ENGINES.tysiacha=(()=>{
const RANKS=[9,10,11,12,13,14]; // 24 карты
const VAL={14:11,10:10,13:4,12:3,11:2,9:0};
const val=c=>VAL[c.r];
const ORD=[9,11,12,13,10,14]; // сила: 9 < В < Д < К < 10 < Т
const ord=c=>ORD.indexOf(c.r);
const M={'♠':40,'♣':60,'♦':80,'♥':100};
const SEATS=['Ты','Бот слева','Бот справа'];
const round5=x=>Math.round(x/5)*5;
const sortHand=(h,t)=>[...h].sort((a,b)=>{
  const at=a.s===t?1:0,bt=b.s===t?1:0;
  if(at!==bt)return at-bt;
  if(a.s!==b.s)return SUITS.indexOf(a.s)-SUITS.indexOf(b.s);
  return ord(a)-ord(b);
});
function marriagesIn(hand){
  return SUITS.filter(s=>hand.some(c=>c.r===13&&c.s===s)&&hand.some(c=>c.r===12&&c.s===s));
}
function evalHand(hand){
  const base=hand.reduce((n,c)=>n+val(c),0);
  const mar=marriagesIn(hand).reduce((n,s)=>n+M[s],0);
  const aces=hand.filter(c=>c.r===14).length;
  let e=round5(base+mar*0.9+aces*7);
  if(!mar)e=Math.min(e,120);
  return Math.max(100,e);
}
/* продолжается ли текущий матч (следующая сдача), а не начинается новый */
function continuesMatch(){
  const prev=S.game;
  return !!(prev&&prev.gid==='tysiacha'&&prev._cont&&prev.match&&Math.max(...prev.match.scores)<1000);
}
function start(){
  const prev=S.game;
  if(continuesMatch()){
    newDeal(prev.match,(prev.dealer+1)%3);
  }else{
    newDeal({scores:[0,0,0],dealNo:0},0);
  }
}
function newDeal(match,dealer){
  match.dealNo++;
  const deck=buildDeck(RANKS);
  const hands=[[],[],[]];
  for(let i=0;i<7;i++)for(let s=0;s<3;s++)hands[s].push(deck.pop());
  const prikup=[deck.pop(),deck.pop(),deck.pop()];
  const first=(dealer+1)%3;
  S.game={
    gid:'tysiacha',
    dealer,match,hands,prikup,
    phase:'bid',
    bid:{cur:100,holder:first,turn:(first+1)%3,passed:[false,false,false]},
    trump:null,bidWinner:null,bidVal:null,
    trick:[],leader:null,turn:null,
    trickPts:[0,0,0],marPts:[0,0,0],marriages:[[],[],[]],
    wonTrick:[false,false,false],
    tricks:0,
    level:S.settings.tysiachaLevel||'normal',
    handEval:evalHand(hands[0]),
    over:null,
    coach:[{k:'info',pid:'t1',tag:'Сдача '+match.dealNo,tx:`Торговля от 100. Твоя рука тянет примерно на ${evalHand(hands[0])}${marriagesIn(hands[0]).length?` (марьяж: ${marriagesIn(hands[0]).map(s=>s+M[s]).join(', ')})`:' — марьяжа нет, выше 120 нельзя'}. Заявляй от руки, не от мечты о прикупе.`}],
    deltas:newDeltas('tysiacha'),
    quiz:{asked:0,correct:0,done:false},
    log:[],
    _cont:false,
  };
  resetUI();
}
function isBotTurn(){
  const g=S.game;
  if(!g||g.over)return false;
  if(g.phase==='bid')return g.bid.turn!==0;
  if(g.phase==='prikupShow')return g.bidWinner!==0;
  if(g.phase==='collect')return true;
  if(g.phase==='play')return g.turn!==0;
  return false; // discard — игрок
}
/* ---- торговля ---- */
function bidFinish(g){
  g.bidWinner=g.bid.holder;
  g.bidVal=g.bid.cur;
  g.phase='prikupShow';
  g.log.unshift(`Торг: ${SEATS[g.bidWinner]} — ${g.bidVal}`);
  coachSay(g,{k:'info',pid:null,tag:'Прикуп',tx:`Прикуп вскрыт: ${g.prikup.map(lb).join(', ')}. Его забирает ${SEATS[g.bidWinner]} (заявка ${g.bidVal}).`});
  if(g.bidWinner===0){
    const diff=g.bidVal-g.handEval;
    if(diff>45)coachSay(g,{k:'warn',pid:'t3',tag:'Прикуп-лотерея',tx:`Заявка ${g.bidVal} при руке на ${g.handEval} — ты купил лотерейный билет. Недобор снимет всю заявку.`});
    else if(diff>25)coachSay(g,{k:'warn',pid:'t1',tag:'Перебор',tx:`Заявка ${g.bidVal} выше оценки руки (${g.handEval}). Придётся идеально разыграть.`});
    else coachSay(g,{k:'good',pid:'t1',tag:'Торговля',tx:`Заявка ${g.bidVal} по руке (${g.handEval}) — здоровая торговля.`});
  }else if(g.bid.passed[0]&&g.handEval>=g.bidVal+25){
    coachSay(g,{k:'warn',pid:'t1',tag:'Сдал руку',tx:`Ты спасовал на ${g.bidVal}, а рука тянула на ${g.handEval}. Сильную руку надо забирать.`});
  }
}
function botBidStep(g){
  const seat=g.bid.turn;
  const hand=g.hands[seat];
  const lvlAdj=g.level==='novice'?-20:g.level==='pro'?5:0;
  const maxBid=evalHand(hand)+lvlAdj+((seat*7+g.match.dealNo*3)%2?5:0);
  const nxt=g.bid.cur+5;
  const canRaise=nxt<=maxBid&&(marriagesIn(hand).length||nxt<=120);
  if(canRaise){
    g.bid.cur=nxt;g.bid.holder=seat;
    g.log.unshift(`${SEATS[seat]}: ${nxt}`);
  }else{
    g.bid.passed[seat]=true;
    g.log.unshift(`${SEATS[seat]}: пас`);
  }
  advanceBid(g);
}
function advanceBid(g){
  if(g.bid.passed.filter(Boolean).length>=2){bidFinish(g);return;}
  let t=(g.bid.turn+1)%3;
  while(g.bid.passed[t]||t===g.bid.holder&&g.bid.passed.filter(Boolean).length===2)t=(t+1)%3;
  // ход не возвращается к держателю, если остальные ещё в игре — держатель ждёт
  if(t===g.bid.holder){
    t=(t+1)%3;
    while(g.bid.passed[t])t=(t+1)%3;
    if(t===g.bid.holder){bidFinish(g);return;}
  }
  g.bid.turn=t;
}
function playerBid(action){
  const g=S.game;
  if(g.phase!=='bid'||g.bid.turn!==0)return;
  if(action==='pass'){
    g.bid.passed[0]=true;
    g.log.unshift('Ты: пас');
  }else{
    const inc=action==='p10'?10:5;
    const nxt=g.bid.cur+inc;
    if(!marriagesIn(g.hands[0]).length&&nxt>120){
      coachSay(g,{k:'warn',pid:'t2',tag:'Правило 120',tx:'Без марьяжа нельзя заявлять больше 120 — не хватит очков без хвалы.'});
      render();return;
    }
    g.bid.cur=nxt;g.bid.holder=0;
    g.log.unshift(`Ты: ${nxt}`);
  }
  advanceBid(g);
  render();
}
/* ---- прикуп и сброс ---- */
function botTakePrikup(g){
  const seat=g.bidWinner;
  g.hands[seat].push(...g.prikup);
  g.prikup=[];
  const hand=g.hands[seat];
  const marSuits=marriagesIn(hand);
  const cost=c=>{
    let x=val(c)*4+ord(c);
    if((c.r===13||c.r===12)&&marSuits.includes(c.s))x+=60;
    if(c.r===14)x+=40;
    return x;
  };
  const sorted=[...hand].sort((a,b)=>cost(a)-cost(b));
  const give=[sorted[0],sorted[1]];
  const others=[0,1,2].filter(s=>s!==seat);
  rmC(hand,give[0]);g.hands[others[0]].push(give[0]);
  rmC(hand,give[1]);g.hands[others[1]].push(give[1]);
  const toMe=others[0]===0?give[0]:others[1]===0?give[1]:null;
  if(toMe)coachSay(g,{k:'info',pid:null,tag:'Сброс',tx:`${SEATS[seat]} отдал тебе ${lb(toMe)}. Запомни: его сброс говорит о его руке.`});
  startPlay(g);
}
function playerTakePrikup(){
  const g=S.game;
  g.hands[0].push(...g.prikup);
  g.prikup=[];
  g.phase='discard';
  S.ui.sel=[];
  coachSay(g,{k:'info',pid:'t4',tag:'Сброс',tx:'Выбери 2 карты соперникам. Отдавай пустое — девятки и валеты без марьяжа. Никаких тузов и десяток.'});
  render();
}
function playerDiscard(){
  const g=S.game;
  const sel=S.ui.sel.map(id=>g.hands[0].find(c=>cid(c)===id)).filter(Boolean);
  if(sel.length!==2)return;
  const marSuits=marriagesIn(g.hands[0]);
  for(const c of sel){
    if(val(c)>=10)coachSay(g,{k:'warn',pid:'t4',tag:'Подарок',tx:`Отдал ${lb(c)} — ${val(c)} очков сопернику в руку. Отдают пустышки.`});
    else if((c.r===13||c.r===12)&&marSuits.includes(c.s))coachSay(g,{k:'warn',pid:'t2',tag:'Марьяж',tx:`Ты разбил марьяж ${c.s}, отдав ${lb(c)} — потерял ${M[c.s]} очков хвалы.`});
    else coachSay(g,{k:'good',pid:'t4',tag:'Сброс',tx:`${lb(c)} — правильный сброс: ни очков, ни марьяжей не подарил.`});
  }
  rmC(g.hands[0],sel[0]);g.hands[1].push(sel[0]);
  rmC(g.hands[0],sel[1]);g.hands[2].push(sel[1]);
  S.ui.sel=[];
  startPlay(g);
  render();
}
function startPlay(g){
  g.phase='play';
  g.leader=g.bidWinner;g.turn=g.bidWinner;
}
/* ---- розыгрыш ---- */
function legalMoves(g,seat){
  const hand=g.hands[seat];
  if(!g.trick.length)return [...hand];
  const suit=g.trick[0].card.s;
  const inSuit=hand.filter(c=>c.s===suit);
  if(inSuit.length)return inSuit;
  if(g.trump){
    const tr=hand.filter(c=>c.s===g.trump);
    if(tr.length)return tr;
  }
  return [...hand];
}
function trickWinner(g){
  const suit=g.trick[0].card.s;
  let best=g.trick[0];
  for(const t of g.trick.slice(1)){
    const b=best.card,c=t.card;
    const bt=g.trump&&b.s===g.trump,ct=g.trump&&c.s===g.trump;
    if(ct&&!bt)best=t;
    else if(ct===bt&&c.s===b.s&&ord(c)>ord(b))best=t;
  }
  return best.seat;
}
function announceMarriage(g,seat,suitM){
  g.trump=suitM;
  g.marPts[seat]+=M[suitM];
  g.marriages[seat].push(suitM);
  g.log.unshift(`${SEATS[seat]}: марьяж ${suitM} ${M[suitM]}!`);
  if(seat===0)coachSay(g,{k:'good',pid:'t2',tag:'Хвала',tx:`Марьяж ${suitM} — ${M[suitM]} очков и козырь твой. Сила пары в действии.`});
  else coachSay(g,{k:'info',pid:'t5',tag:'Хвала бота',tx:`${SEATS[seat]} объявил ${suitM} ${M[suitM]} — козырь сменился. Выбивай его королей и дам раньше, чем он хвалит.`});
}
function playCard(g,seat,c){
  rmC(g.hands[seat],c);
  g.trick.push({seat,card:c});
  g.log.unshift(`${SEATS[seat]}: ${lb(c)}`);
  if(g.trick.length===3)g.phase='collect';
  else g.turn=(g.turn+1)%3;
}
function resolveTrick(g){
  const w=trickWinner(g);
  const pts=g.trick.reduce((n,t)=>n+val(t.card),0);
  g.trickPts[w]+=pts;
  g.wonTrick[w]=true;
  g.tricks++;
  g.log.unshift(`Взятка (${pts}) — ${SEATS[w]}`);
  if(w!==0&&g.bidWinner!==0&&w===g.bidWinner&&pts>=10)
    coachSay(g,{k:'info',pid:'t5',tag:'Оборона',tx:`Торговавший унёс ${pts} очков. Каждая его жирная взятка приближает заявку — перехватывай.`});
  g.trick=[];
  g.leader=w;g.turn=w;g.phase='play';
  if(g.hands.every(h=>!h.length)){dealEnd(g);return;}
  maybeQuiz(g);
}
function dealEnd(g){
  g.over=true;
  const raw=[0,1,2].map(s=>g.trickPts[s]+g.marPts[s]);
  const bw=g.bidWinner;
  const lines=[];
  for(const s of [0,1,2]){
    let add;
    if(s===bw){
      add=raw[s]>=g.bidVal?g.bidVal:-g.bidVal;
      if(s===0){
        if(add>0)coachSay(g,{k:'good',pid:'t6',tag:'Заявка сошлась',tx:`Набрал ${raw[s]} при заявке ${g.bidVal} — +${g.bidVal}. Точный расчёт.`});
        else coachSay(g,{k:'warn',pid:'t6',tag:'Недобор',tx:`Набрал ${raw[s]} из ${g.bidVal} — минус вся заявка. ${g.bidVal-raw[s]<=15?'Не хватило чуть-чуть: считай очки взяток по ходу.':'Заявка была не по руке.'}`});
      }
    }else{
      add=round5(raw[s]);
    }
    g.match.scores[s]+=add;
    lines.push(`${SEATS[s]}: ${add>0?'+':''}${add} → ${g.match.scores[s]}`);
  }
  const maxScore=Math.max(...g.match.scores);
  const mOver=maxScore>=1000;
  let title,color;
  if(mOver){
    const winner=g.match.scores.indexOf(maxScore);
    title=winner===0?'1000! Матч твой':'Матч за ботом';
    color=winner===0?'var(--gold-2)':'var(--warn)';
    S.stats.tysiacha.games++;
    S.stats.tysiacha[winner===0?'w':'l']++;
  }else{
    title=bw===0?(raw[0]>=g.bidVal?'Заявка сыграна':'Недобор'):'Сдача окончена';
    color=bw===0?(raw[0]>=g.bidVal?'var(--gold-2)':'var(--warn)'):'var(--mut)';
    g._cont=true;
  }
  showEnd({
    title,color,
    sub:lines.join(' · '),
    quizLine:g.quiz.asked?`Квизы: ${g.quiz.correct}/${g.quiz.asked}`:null,
    nextLabel:mOver?'Новый матч':'Следующая сдача',
  });
}
function maybeQuiz(g){
  if(!S.settings.quizzes||g.quiz.done||g.over)return;
  if(g.tricks<4)return;
  g.quiz.done=true;g.quiz.asked++;
  const pts=g.trickPts[0];
  const opts=shuffleArr([pts,pts+4,Math.max(0,pts-5),pts+9].filter((v,i,a)=>a.indexOf(v)===i).slice(0,4));
  S.ui.modal={type:'quiz',answered:null,q:{pid:'t6',
    q:'Сколько очков ты набрал во взятках (без марьяжей)?',
    opts:opts.map(String),ans:String(pts),
    why:`У тебя ${pts} во взятках${g.marPts[0]?` (+${g.marPts[0]} за марьяжи)`:''}. ${g.bidWinner===0?`До заявки ${g.bidVal} осталось ${Math.max(0,g.bidVal-pts-g.marPts[0])}.`:'Считай по ходу — так решают, дожимать или страховаться.'}`}};
}
/* ---- бот ---- */
function botPlay(g,seat){
  const hand=g.hands[seat];
  const legal=legalMoves(g,seat);
  if(g.level==='novice'&&Math.random()<0.5)return legal[(Math.random()*legal.length)|0];
  if(!g.trick.length){
    // заход: хвала?
    if(g.wonTrick[seat]){
      const ms=marriagesIn(hand);
      if(ms.length){
        const bestS=ms.sort((a,b)=>M[b]-M[a])[0];
        announceMarriage(g,seat,bestS);
        return hand.find(c=>c.r===12&&c.s===bestS);
      }
    }
    if(seat===g.bidWinner){
      const aces=legal.filter(c=>c.r===14);
      if(aces.length)return aces[0];
      if(g.trump){
        const tr=legal.filter(c=>c.s===g.trump).sort((a,b)=>ord(b)-ord(a));
        if(tr.length)return tr[0];
      }
    }
    const marSuits=marriagesIn(hand);
    const junk=[...legal].sort((a,b)=>{
      const ma=(a.r===13||a.r===12)&&marSuits.includes(a.s)?100:0;
      const mb=(b.r===13||b.r===12)&&marSuits.includes(b.s)?100:0;
      return (val(a)*4+ord(a)+ma)-(val(b)*4+ord(b)+mb);
    });
    return junk[0];
  }
  // ответ
  const cur=(()=>{let best=g.trick[0];
    for(const t of g.trick.slice(1)){
      const b=best.card,c=t.card;
      const bt=g.trump&&b.s===g.trump,ct=g.trump&&c.s===g.trump;
      if(ct&&!bt)best=t;
      else if(ct===bt&&c.s===b.s&&ord(c)>ord(b))best=t;
    }return best;})();
  const trickPts=g.trick.reduce((n,t)=>n+val(t.card),0);
  const winners=legal.filter(c=>{
    const b=cur.card;
    const bt=g.trump&&b.s===g.trump,ct=g.trump&&c.s===g.trump;
    if(ct&&!bt)return true;
    if(ct===bt&&c.s===b.s&&ord(c)>ord(b))return true;
    return false;
  }).sort((a,b)=>ord(a)-ord(b));
  const bidderWinning=cur.seat===g.bidWinner&&seat!==g.bidWinner;
  if(winners.length&&(trickPts>=8||bidderWinning||g.trick.length===2&&trickPts>=4))
    return winners[0];
  const marSuits=marriagesIn(hand);
  const dump=[...legal].sort((a,b)=>{
    const ma=(a.r===13||a.r===12)&&marSuits.includes(a.s)?100:0;
    const mb=(b.r===13||b.r===12)&&marSuits.includes(b.s)?100:0;
    return (val(a)*4+ord(a)+ma)-(val(b)*4+ord(b)+mb);
  });
  return dump[0];
}
function botStep(){
  const g=S.game;
  if(g.phase==='bid'){botBidStep(g);render();return;}
  if(g.phase==='prikupShow'){botTakePrikup(g);render();return;}
  if(g.phase==='collect'){resolveTrick(g);render();return;}
  if(g.phase==='play'){
    const seat=g.turn;
    const c=botPlay(g,seat);
    playCard(g,seat,c);
    render();
  }
}
/* ---- игрок: розыгрыш ---- */
function coachPlayCard(g,c){
  const legal=legalMoves(g,0);
  if(!g.trick.length){
    if(val(c)>=10&&g.bidWinner!==0&&g.trump&&g.hands[0].some(x=>x.s!==g.trump&&val(x)===0))
      return{k:'warn',pid:'t5',tag:'Очки в заход',tx:`${lb(c)} в заход — соперник может забрать ${val(c)} очков козырем. В обороне заходи пустышками.`};
    return{k:'good',pid:null,tag:'Заход',tx:'Ход принят.'};
  }
  const cur=(()=>{let best=g.trick[0];
    for(const t of g.trick.slice(1)){
      const b=best.card,cc=t.card;
      const bt=g.trump&&b.s===g.trump,ct=g.trump&&cc.s===g.trump;
      if(ct&&!bt)best=t;
      else if(ct===bt&&cc.s===b.s&&ord(cc)>ord(b))best=t;
    }return best;})();
  const trickPts=g.trick.reduce((n,t)=>n+val(t.card),0);
  const beatsCur=(x)=>{
    const b=cur.card;
    const bt=g.trump&&b.s===g.trump,ct=g.trump&&x.s===g.trump;
    if(ct&&!bt)return true;
    return ct===bt&&x.s===b.s&&ord(x)>ord(b);
  };
  const winners=legal.filter(beatsCur).sort((a,b)=>ord(a)-ord(b));
  const bidderWinning=cur.seat===g.bidWinner&&g.bidWinner!==0;
  if(beatsCur(c)){
    if(bidderWinning&&trickPts>=10)
      return{k:'good',pid:'t5',tag:'Перехват',tx:`Отнял у торговавшего взятку на ${trickPts} — его заявка трещит.`};
    if(winners.length&&ord(c)>ord(winners[0])&&winners[0].s===c.s)
      return{k:'warn',pid:'t6',tag:'Размен',tx:`Хватило бы ${lb(winners[0])} — бери взятки минимально достаточной.`};
    return{k:'good',pid:null,tag:'Взятка',tx:'Взял — и ход твой.'};
  }
  if(val(c)>=10&&winners.length)
    return{k:'warn',pid:'t6',tag:'Подарок',tx:`Мог побить (${lb(winners[0])}), а отдал ${val(c)} очков (${lb(c)}).`};
  if(val(c)>=10&&bidderWinning)
    return{k:'warn',pid:'t5',tag:'Кормишь заявку',tx:`${val(c)} очков уехали торговавшему. В обороне сбрасывай пустое.`};
  if(val(c)===0)
    return{k:'good',pid:'t5',tag:'Сброс',tx:'Пустышка — ни очка соперникам.'};
  return{k:'good',pid:null,tag:'Ход',tx:'Принято.'};
}
function tapCard(c){
  const g=S.game;
  if(g.over||isBotTurn())return;
  if(g.phase==='discard'){
    const i=S.ui.sel.indexOf(cid(c));
    if(i>=0)S.ui.sel.splice(i,1);
    else{if(S.ui.sel.length>=2)S.ui.sel.shift();S.ui.sel.push(cid(c));}
    render();return;
  }
  if(g.phase!=='play'||g.turn!==0)return;
  S.ui.hint=null;S.ui.flash=null;
  const legal=legalMoves(g,0);
  if(!inList(legal,c)){
    const suit=g.trick.length?g.trick[0].card.s:null;
    if(suit&&g.hands[0].some(x=>x.s===suit))
      S.ui.flash=`Так нельзя: обязан класть ${suit} — эта масть есть у тебя на руке.`;
    else if(suit&&g.trump&&g.hands[0].some(x=>x.s===g.trump))
      S.ui.flash=`Так нельзя: масти ${suit} нет — обязан класть козырь ${g.trump}.`;
    else
      S.ui.flash='Так нельзя.';
    render();return;
  }
  // марьяж?
  if(!g.trick.length&&g.wonTrick[0]&&(c.r===13||c.r===12)){
    const pairMate=g.hands[0].find(x=>x.s===c.s&&(x.r===(c.r===13?12:13)));
    if(pairMate&&!g.marriages[0].includes(c.s)){
      S.ui.modal={type:'ts:marriage',card:cid(c),suit:c.s};
      render();return;
    }
  }
  coachSay(g,coachPlayCard(g,c));
  playCard(g,0,c);
  render();
}
function askHint(){
  const g=S.game;
  if(g.over||isBotTurn())return;
  if(g.phase==='bid'){
    S.ui.hint=`Рука тянет на ${g.handEval}. Текущая заявка ${g.bid.cur}. ${g.handEval>=g.bid.cur+10?'Можно поднимать.':'Дальше поднимать рискованно — пасуй.'}`;
  }else if(g.phase==='discard'){
    const marSuits=marriagesIn(g.hands[0]);
    const junk=[...g.hands[0]].sort((a,b)=>{
      const ma=(a.r===13||a.r===12)&&marSuits.includes(a.s)?100:0;
      const mb=(b.r===13||b.r===12)&&marSuits.includes(b.s)?100:0;
      return (val(a)*4+ord(a)+ma)-(val(b)*4+ord(b)+mb);
    });
    S.ui.hint=`Отдай ${lb(junk[0])} и ${lb(junk[1])} — минимум очков, марьяжи целы.`;
  }else if(g.phase==='play'&&g.turn===0){
    if(!g.trick.length){
      const ms=marriagesIn(g.hands[0]).filter(s=>!g.marriages[0].includes(s));
      if(ms.length&&g.wonTrick[0]){
        const bs=ms.sort((a,b)=>M[b]-M[a])[0];
        S.ui.hint=`Объяви марьяж ${bs} (+${M[bs]}): зайди дамой или королём ${bs} — козырь станет твоим.`;
      }else if(g.bidWinner===0){
        const aces=g.hands[0].filter(c=>c.r===14);
        S.ui.hint=aces.length?`Заходи ${lb(aces[0])} — тузы берут взятки, заявку надо добирать.`:'Тузов нет — заходи от силы: старшие карты длинной масти.';
      }else{
        S.ui.hint='Ты в обороне: заходи пустышкой, а очки придерживай для перехвата заявки.';
      }
    }else{
      const legal=legalMoves(g,0);
      const trickPts=g.trick.reduce((n,t)=>n+val(t.card),0);
      S.ui.hint=`Во взятке ${trickPts} очков. ${trickPts>=8?'Стоит бороться за неё.':'Малоценная — можно сбросить пустышку.'} Разрешено: ${legal.map(lb).join(' ')}.`;
    }
  }
  render();
}
/* ---- вид ---- */
function seatInfo(g,seat){
  const active=!g.over&&((g.phase==='play'&&g.turn===seat)||(g.phase==='bid'&&g.bid.turn===seat));
  const bidTxt=g.phase==='bid'?(g.bid.passed[seat]?'пас':g.bid.holder===seat?g.bid.cur:'…'):'';
  return `<div class="seat">
    <span class="sn ${active?'act':''}">${SEATS[seat]}${active?' ●':''}</span>
    <div class="stack" style="display:flex">${g.hands[seat].map(()=>'<div style="margin-left:-14px"><div class="back xs"></div></div>').join('')}</div>
    <span class="pts">${g.phase==='bid'?bidTxt:`взяток: ${g.wonTrick[seat]?'есть':'нет'}${g.marriages[seat].length?' · хвала '+g.marriages[seat].join(''):''}`}</span>
  </div>`;
}
function html(){
  const g=S.game;
  const botTurn=isBotTurn();
  const trickBySeat=Object.fromEntries(g.trick.map(t=>[t.seat,t.card]));
  const legal=g.phase==='play'&&g.turn===0&&!botTurn&&!g.over?legalMoves(g,0):[];
  const inBid=g.phase==='bid';
  const inDiscard=g.phase==='discard';
  const inPrikup=g.phase==='prikupShow';
  const myPts=g.trickPts[0]+g.marPts[0];
  return `
  ${gameTopHTML('Тысяча',`сдача ${g.match.dealNo}${g.trump?' · козырь '+g.trump:' · козыря нет'}${g.bidVal?` · заявка ${SEATS[g.bidWinner]} ${g.bidVal}`:''}`,
    `<b>${g.match.scores[0]}</b>`)}

  <div style="display:flex;justify-content:space-between;padding:2px 8px 6px">
    ${seatInfo(g,1)}
    <div class="seat"><span class="sn">Счёт до 1000</span>
      <span style="font-family:var(--fd);font-size:13px;color:var(--mut)">Л ${g.match.scores[1]} · П ${g.match.scores[2]}</span></div>
    ${seatInfo(g,2)}
  </div>

  <div class="table-zone" style="min-height:200px">
    <div class="tz-meta">
      <div class="m"><span class="k">МОИ ОЧКИ СДАЧИ</span><span class="v" style="color:var(--gold)">${myPts}</span></div>
      ${g.bidWinner===0?`<div class="m"><span class="k">НУЖНО</span><span class="v">${g.bidVal}</span></div>`:''}
      <div class="m"><span class="k">ВЗЯТОК</span><span class="v">${g.tricks}/8</span></div>
      ${g.marPts[0]?`<div class="m"><span class="k">ХВАЛА</span><span class="v">${g.marPts[0]}</span></div>`:''}
    </div>
    ${inPrikup?`
      <div style="text-align:center;margin:auto">
        <div style="font-size:12px;color:var(--mut);margin-bottom:8px">Прикуп — виден всем</div>
        <div class="cardrow">${g.prikup.map(c=>cardHTML(c,{})).join('')}</div>
        ${g.bidWinner===0?'<button class="btn btn-gold" style="margin:8px auto 0" data-act="ts:takePrikup">Забрать в руку</button>'
          :'<div style="font-size:12px;color:var(--dim)">забирает '+SEATS[g.bidWinner]+'…</div>'}
      </div>`:`
    <div class="trick-grid">
      <div class="tg-left">${trickBySeat[1]?cardHTML(trickBySeat[1],{small:true,trump:g.trump&&trickBySeat[1].s===g.trump}):''}</div>
      <div class="tg-right">${trickBySeat[2]?cardHTML(trickBySeat[2],{small:true,trump:g.trump&&trickBySeat[2].s===g.trump}):''}</div>
      <div class="tg-bottom">${trickBySeat[0]?cardHTML(trickBySeat[0],{small:true,trump:g.trump&&trickBySeat[0].s===g.trump}):''}</div>
      <div class="tg-center" style="font-size:11.5px;color:var(--dim);text-align:center;line-height:1.4">
        ${g.over?'сдача окончена':inBid?`торговля<br><b style="color:var(--gold);font-size:15px">${g.bid.cur}</b><br>${SEATS[g.bid.holder]}`
          :inDiscard?'выбери 2 карты на сброс':g.phase==='collect'?'взятка…':g.turn===0?'твой ход':''}
      </div>
    </div>`}
  </div>

  ${S.ui.hint?`<div class="hintbox fi">${esc(S.ui.hint)}</div>`:''}
  ${S.ui.flash?`<div class="hintbox err fi">${esc(S.ui.flash)}</div>`:''}

  ${coachPanelHTML(g)}

  <div class="hand ns ${S.ui.justDealt?'deal':''} ${handFan(g.hands[0].length)}">
    ${g.hands[0].length?sortHand(g.hands[0],g.trump).map(c=>{
      const isSel=S.ui.sel.includes(cid(c));
      const myPlay=g.phase==='play'&&g.turn===0&&!botTurn&&!g.over;
      const ok=inDiscard||myPlay;
      return cardHTML(c,{trump:g.trump&&c.s===g.trump,sel:isSel,click:ok?{act:'ts:tap',arg:cid(c)}:null,dim:!ok&&!g.over&&!inBid&&!inPrikup});
    }).join(''):'<span class="hand-empty">рука пуста</span>'}
  </div>

  <div class="actions">
    ${inBid&&g.bid.turn===0&&!g.over?`
      <button class="btn btn-red" data-act="ts:pass">Пас</button>
      <button class="btn btn-gold" data-act="ts:p5">${g.bid.cur+5}</button>
      <button class="btn btn-gold" data-act="ts:p10">${g.bid.cur+10}</button>`:''}
    ${inDiscard?`<button class="btn btn-gold" data-act="ts:discard" ${S.ui.sel.length===2?'':'disabled'}>Отдать 2 карты</button>`:''}
    ${!g.over&&!botTurn&&!inPrikup?'<button class="btn btn-ghost sq" data-act="ts:hint">?</button>':''}
    ${(botTurn||g.over)?'<button class="btn btn-ghost" disabled>'+(g.over?'Сдача окончена':inBid?'Соперники торгуются…':g.phase==='collect'?'Взятка…':inPrikup?'Прикуп…':'Ходят боты…')+'</button>':''}
    ${g.phase==='play'&&g.turn===0&&!botTurn&&!g.over?'<button class="btn btn-gold" disabled style="opacity:.7">Тапни карту</button>':''}
  </div>`;
}
function modalHTML(m){
  if(m.type==='ts:marriage'){
    const s=m.suit;
    return `<div class="ovl center"><div class="sheet pop">
      <div class="sh-t">Марьяж ${s} — объявить?</div>
      <div class="sh-s">Хвала даст ${M[s]} очков и назначит козырем ${s}. Объявляют, заходя королём или дамой пары.</div>
      <button class="btn btn-gold" style="width:100%;margin-bottom:8px" data-act="ts:marYes">Объявить ${s} ${M[s]} и сходить</button>
      <button class="btn btn-ghost" style="width:100%" data-act="ts:marNo">Сходить без объявления</button>
    </div></div>`;
  }
  return '';
}
function onAction(act,arg){
  const g=S.game;
  switch(act){
    case 'ts:tap':{
      const c=g.hands[0].find(x=>cid(x)===arg);
      if(c)tapCard(c);
      return true;
    }
    case 'ts:pass':playerBid('pass');return true;
    case 'ts:p5':playerBid('p5');return true;
    case 'ts:p10':playerBid('p10');return true;
    case 'ts:takePrikup':playerTakePrikup();return true;
    case 'ts:discard':playerDiscard();return true;
    case 'ts:hint':askHint();return true;
    case 'ts:marYes':{
      const c=g.hands[0].find(x=>cid(x)===S.ui.modal.card);
      S.ui.modal=null;
      if(c){announceMarriage(g,0,c.s);playCard(g,0,c);}
      render();return true;
    }
    case 'ts:marNo':{
      const c=g.hands[0].find(x=>cid(x)===S.ui.modal.card);
      S.ui.modal=null;
      if(c){
        coachSay(g,{k:'warn',pid:'t2',tag:'Хвала',tx:`Мог объявить марьяж ${c.s} (+${M[c.s]}) — а сходил молча. Очки хвалы не возвращаются.`});
        playCard(g,0,c);
      }
      render();return true;
    }
  }
  return false;
}
return {start,continuesMatch,html,modalHTML,onAction,isBotTurn,botStep,botDelay:640};
})();

