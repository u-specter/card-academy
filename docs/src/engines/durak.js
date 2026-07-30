import {SUITS,RL,RED,cid,lb,sameC,inList,rmC,shuffleArr,buildDeck} from '../cards.js';
import {S,ENGINES,resetUI,newDeltas,coachSay,showEnd} from '../app.js';
import {esc,cardHTML,coachPanelHTML,gameTopHTML} from '../ui.js';
import {render} from '../render.js';

/* ═══════════════════════════ ДВИЖОК: ДУРАК ═══════════════════════════ */
ENGINES.durak=(()=>{
const HAND=6;
const RANKS=[6,7,8,9,10,11,12,13,14];
const beats=(a,d,t)=>d.s===a.s?d.r>a.r:(d.s===t&&a.s!==t);
const sortHand=(h,t)=>[...h].sort((a,b)=>{
  const at=a.s===t?1:0,bt=b.s===t?1:0;
  if(at!==bt)return at-bt;
  if(a.s!==b.s)return SUITS.indexOf(a.s)-SUITS.indexOf(b.s);
  return a.r-b.r;
});
const openPairs=t=>t.filter(p=>!p.d);
const ranksOn=t=>{const s=new Set();t.forEach(p=>{s.add(p.a.r);if(p.d)s.add(p.d.r);});return s;};

function start(){
  const deck=buildDeck(RANKS);
  const trumpCard=deck[0];
  const trump=trumpCard.s;
  const p=deck.splice(deck.length-HAND,HAND);
  const b=deck.splice(deck.length-HAND,HAND);
  const low=h=>{const t=h.filter(c=>c.s===trump);return t.length?Math.min(...t.map(c=>c.r)):99;};
  const attacker=low(p)<=low(b)?'p':'b';
  S.game={
    deck,trumpCard,trump,
    level:S.settings.level,perevod:S.settings.perevod,
    p,b,table:[],discard:[],
    attacker,phase:'lay',taking:false,
    boutLimit:HAND,
    knownB:[],knownP:[],
    weakB:new Set(),weakP:new Set(),
    over:null,
    coach:[{k:'info',pid:null,tag:'Старт',tx:attacker==='p'
      ?'У тебя младший козырь — ходишь первым. Колода полная: начинай сливать мусор.'
      :'У бота младший козырь — он первый. Смотри, чем открывается: первый ход многое говорит о руке.'}],
    deltas:newDeltas('durak'),
    quiz:{mid:false,end:false,asked:0,correct:0},
    endgameShown:false,
    log:[],
  };
  resetUI();
}
const defKey=g=>g.attacker==='p'?'b':'p';
const slots=g=>Math.max(0,g.boutLimit-g.table.length);
function canLay(g,c){
  if(g.table.length===0)return true;
  if(slots(g)<=0)return false;
  return ranksOn(g.table).has(c.r);
}
function startBout(g){g.boutLimit=Math.min(HAND,g[defKey(g)].length);}
function transferRank(g){
  if(!g.perevod||!g.table.length)return null;
  if(g.table.some(p=>p.d))return null;
  const r=g.table[0].a.r;
  if(g.table.some(p=>p.a.r!==r))return null;
  return r;
}
function transferOpts(g,hand,newDefHand){
  const r=transferRank(g);
  if(r===null)return [];
  if(g.table.length+1>Math.min(HAND,newDefHand.length))return [];
  return hand.filter(c=>c.r===r)
    .sort((a,b)=>(a.s===g.trump?1:0)-(b.s===g.trump?1:0));
}
function coverAll(g,hand){
  const pool=[...hand],used=[];
  for(const pr of openPairs(g.table)){
    const opt=pool.filter(c=>beats(pr.a,c,g.trump))
      .sort((a,b)=>(a.s===g.trump?1:0)-(b.s===g.trump?1:0)||a.r-b.r)[0];
    if(!opt)return null;
    rmC(pool,opt);used.push(opt);
  }
  return used;
}
function drawUp(g){
  const order=g.attacker==='p'?['p','b']:['b','p'];
  for(const w of order)while(g[w].length<HAND&&g.deck.length)g[w].push(g.deck.pop());
}
function markPlayed(g,who,c){rmC(who==='b'?g.knownB:g.knownP,c);}
function endBout(g,took){
  const cards=[];
  g.table.forEach(p=>{cards.push(p.a);if(p.d)cards.push(p.d);});
  const def=defKey(g);
  if(took){
    g[def].push(...cards);
    if(def==='b'){g.knownB.push(...cards);openPairs(g.table).forEach(p=>g.weakB.add(p.a.s));}
    else{g.knownP.push(...cards);openPairs(g.table).forEach(p=>g.weakP.add(p.a.s));}
    g.log.unshift(def==='p'?`Ты забрал ${cards.length}`:`Бот забрал ${cards.length}`);
  }else{
    g.discard.push(...cards);
    g.log.unshift('Бито');
  }
  g.table=[];g.taking=false;
  drawUp(g);
  if(!took)g.attacker=def;
  g.phase='lay';
  startBout(g);
  S.ui.target=null;
  if(!g.deck.length){
    const po=!g.p.length,bo=!g.b.length;
    if(po&&bo)g.over='draw';
    else if(po)g.over='win';
    else if(bo)g.over='lose';
  }
}
/* ---- бот ---- */
function botKnownPlayerHand(g){
  if(!g.deck.length){
    const seen=new Set([...g.discard,...g.b].map(cid));
    g.table.forEach(p=>{seen.add(cid(p.a));if(p.d)seen.add(cid(p.d));});
    const rest=[];
    for(const s of SUITS)for(const r of RANKS){const c={r,s};if(!seen.has(cid(c)))rest.push(c);}
    return rest;
  }
  return g.knownP;
}
function botDefend(g){
  const lvl=g.level,deck=g.deck.length;
  const open=openPairs(g.table);
  const first=open[0];
  const trs=transferOpts(g,g.b,g.p);
  if(trs.length){
    const t=trs[0];
    const wantTr=lvl==='novice'?Math.random()<0.4:true;
    const precious=t.s===g.trump&&t.r>=11&&deck>4;
    if(wantTr&&!precious)return{transfer:t};
  }
  if(lvl==='novice'){
    const opts=g.b.filter(c=>beats(first.a,c,g.trump))
      .sort((a,b)=>(a.s===g.trump?1:0)-(b.s===g.trump?1:0)||a.r-b.r);
    if(!opts.length)return{take:true};
    const pick=Math.random()<0.3?opts[(Math.random()*opts.length)|0]:opts[0];
    return{cover:pick};
  }
  const plan=coverAll(g,g.b);
  if(!plan)return{take:true};
  const cost=plan.filter(c=>c.s===g.trump&&c.r>=(lvl==='pro'?11:12)).length;
  const cheapAtt=open.every(p=>p.a.s!==g.trump&&p.a.r<=10);
  if(deck>6&&cost>0&&cheapAtt&&g.b.length<=7)return{take:true};
  return{cover:plan[0]};
}
function botAttack(g){
  const lvl=g.level,deck=g.deck.length,hand=g.b;
  if(g.table.length>0){
    if(slots(g)<=0)return null;
    const rs=ranksOn(g.table);
    let cand=hand.filter(c=>rs.has(c.r));
    if(g.taking)cand=cand.filter(c=>c.s!==g.trump&&c.r<=10);
    cand.sort((a,b)=>(a.s===g.trump?1:0)-(b.s===g.trump?1:0)||a.r-b.r);
    if(!cand.length)return null;
    if(cand[0].s===g.trump&&deck>4)return null;
    if(lvl==='novice'&&Math.random()<0.3)return null;
    return cand[0];
  }
  const nonT=hand.filter(c=>c.s!==g.trump).sort((a,b)=>a.r-b.r);
  const trumps=hand.filter(c=>c.s===g.trump).sort((a,b)=>a.r-b.r);
  if(lvl==='novice'){
    const pool=nonT.length?nonT:trumps;
    return pool[(Math.random()*Math.min(3,pool.length))|0]||null;
  }
  const cnt={};hand.forEach(c=>cnt[c.r]=(cnt[c.r]||0)+1);
  const pairRanks=Object.keys(cnt).filter(r=>cnt[r]>=2).map(Number).sort((a,b)=>a-b);
  if(lvl==='pro'){
    const known=botKnownPlayerHand(g);
    if(!deck&&known.length){
      const unbeatable=hand.filter(c=>!known.some(k=>beats(c,k,g.trump)))
        .sort((a,b)=>(a.s===g.trump?1:0)-(b.s===g.trump?1:0)||a.r-b.r);
      if(unbeatable.length)return unbeatable[0];
      if(pairRanks.length)return hand.filter(c=>c.r===pairRanks[0])
        .sort((a,b)=>(a.s===g.trump?1:0)-(b.s===g.trump?1:0))[0];
      return nonT[0]||trumps[0]||null;
    }
    if(g.weakP.size&&nonT.length){
      const weak=nonT.filter(c=>g.weakP.has(c.s));
      if(weak.length)return weak[0];
    }
  }
  if(deck<=8&&pairRanks.length){
    const nonTrumpPair=pairRanks.find(r=>hand.filter(c=>c.r===r&&c.s!==g.trump).length>=2);
    const r=nonTrumpPair??pairRanks[0];
    return hand.filter(c=>c.r===r).sort((a,b)=>(a.s===g.trump?1:0)-(b.s===g.trump?1:0))[0];
  }
  if(!deck&&g.p.length===1)return trumps[trumps.length-1]||nonT[nonT.length-1]||null;
  return nonT[0]||trumps[0]||null;
}
function isBotTurn(){
  const g=S.game;
  return g&&!g.over&&((g.phase==='lay'&&g.attacker==='b')||(g.phase==='cover'&&g.attacker==='p'));
}
function botStep(){
  const g=S.game;
  if(g.phase==='cover'&&g.attacker==='p'){
    const mv=botDefend(g);
    if(mv.transfer){
      rmC(g.b,mv.transfer);markPlayed(g,'b',mv.transfer);
      g.table.push({a:mv.transfer,d:null});
      g.attacker='b';startBout(g);g.phase='cover';
      S.ui.target=null;
      g.log.unshift(`Бот перевёл ${lb(mv.transfer)}`);
      coachSay(g,{k:'info',pid:'p9',tag:'Перевод',tx:`Бот перевёл ${lb(mv.transfer)} — теперь отбиваешься ты. Перевод почти всегда выгоден: запомни этот приём.`});
    }else if(mv.take){
      g.taking=true;g.phase='lay';
      g.log.unshift('Бот берёт');
    }else{
      rmC(g.b,mv.cover);markPlayed(g,'b',mv.cover);
      const pr=g.table.find(p=>!p.d);
      pr.d=mv.cover;
      g.log.unshift(`Бот отбил ${lb(mv.cover)}`);
      if(!openPairs(g.table).length)g.phase='lay';
    }
  }else if(g.phase==='lay'&&g.attacker==='b'){
    const c=botAttack(g);
    if(c){
      rmC(g.b,c);markPlayed(g,'b',c);
      g.table.push({a:c,d:null});
      g.log.unshift(`Бот пошёл ${lb(c)}`);
    }else if(g.taking){
      endBout(g,true);
    }else if(openPairs(g.table).length){
      g.phase='cover';
    }else if(g.table.length){
      endBout(g,false);
    }
  }
  afterMove();
}
/* ---- тренер ---- */
function coachAttack(g,c){
  const hand=g.p,deck=g.deck.length;
  const nonT=hand.filter(x=>x.s!==g.trump);
  const cnt={};hand.forEach(x=>cnt[x.r]=(cnt[x.r]||0)+1);
  const pairs=Object.keys(cnt).filter(r=>cnt[r]>=2).map(Number);
  if(g.table.length>0){
    if(c.s===g.trump&&deck>6)
      return{k:'warn',pid:'p2',tag:'Козыри',tx:'Козырь в подкидку при живой колоде — растрата валюты. Подкидывай мусор, козыри — для отбоя.'};
    if(g.taking&&(c.s===g.trump||c.r>=12))
      return{k:'warn',pid:'p10',tag:'Подарок',tx:`Соперник берёт — а ты даришь ему ${lb(c)}! В кучу берущему подкидывают только мусор.`};
    return{k:'good',pid:'p1',tag:'Подкидка',tx:'Верно: каждая подкинутая карта уходит с руки бесплатно.'};
  }
  if(g.weakB.has(c.s)&&c.s!==g.trump)
    return{k:'good',pid:'p8',tag:'Слабая масть',tx:`Бот уже брал на ${c.s} — дави эту масть, пока он не потратит козыри.`};
  if(cnt[c.r]>=2&&deck<=8)
    return{k:'good',pid:'p7',tag:'Пары',tx:`Атака парой ${RL[c.r]} — отбиваться придётся дважды. К концу колоды это таран.`};
  if(pairs.length&&!pairs.includes(c.r)&&deck<=8)
    return{k:'warn',pid:'p7',tag:'Пары',tx:`У тебя пара ${RL[pairs[0]]}, а ты пошёл одиночкой. Пара давит вдвое сильнее.`};
  if(c.s===g.trump&&nonT.length&&deck>6)
    return{k:'warn',pid:'p2',tag:'Козыри',tx:`Козырь в атаку при колоде из ${deck} карт — рано: некозырные ещё есть.`};
  if(c.s===g.trump&&!deck&&g.b.length<=3)
    return{k:'good',pid:'p12',tag:'Эндшпиль',tx:'Козырь-таран: крыть трудно, а ход останется у тебя. Классика концовки.'};
  if(deck>10&&c.r>=12&&nonT.some(x=>x.r<=9))
    return{k:'warn',pid:'p1',tag:'Ранняя игра',tx:'Колода полная — сливай мусор, картинки береги для отбоя.'};
  if(c.r<=9&&c.s!==g.trump&&deck>8)
    return{k:'good',pid:'p1',tag:'Ранняя игра',tx:'Точно: мелочь в атаку, из колоды придёт замена — возможно, лучше.'};
  return{k:'good',pid:null,tag:'Атака',tx:'Ход нормальный.'};
}
function coachCover(g,c,att){
  const hand=g.p,deck=g.deck.length;
  const inSuit=hand.filter(x=>x.s===att.s&&x.r>att.r).sort((a,b)=>a.r-b.r);
  const trs=transferOpts(g,g.p,g.b);
  if(trs.length&&c.s===g.trump&&trs[0].s!==g.trump)
    return{k:'warn',pid:'p9',tag:'Перевод',tx:`Был перевод ${lb(trs[0])}: карта ушла бы даром, а отбивался бы он. Ты же потратил козырь.`};
  if(c.s===g.trump&&att.s!==g.trump&&inSuit.length)
    return{k:'warn',pid:'p2',tag:'Козыри',tx:`Была ${lb(inSuit[0])} в масть — козырь тратить рано.`};
  if(c.s===att.s&&inSuit.length&&c.r>inSuit[0].r){
    const keepsPair=hand.some(x=>x.s===c.s&&x.r<c.r&&x.r>att.r&&hand.filter(y=>y.r===x.r).length>=2);
    if(!keepsPair)
      return{k:'warn',pid:'p3',tag:'Размен',tx:`Хватило бы ${lb(inSuit[0])}. Бей минимально достаточной — разница остаётся сопернику.`};
  }
  if(c.s===g.trump&&c.r>=12&&deck>6&&att.r<=10&&att.s!==g.trump)
    return{k:'warn',pid:'p10',tag:'Цена',tx:`${lb(c)} за ${lb(att)} при живой колоде — дорого. Дешевле было взять.`};
  if(c.s===g.trump&&c.r<=8&&!inSuit.length)
    return{k:'good',pid:'p2',tag:'Козыри',tx:'Мелкий козырь — расходник. Именно для этого он и есть.'};
  if(!deck&&c.s===g.trump)
    return{k:'good',pid:'p12',tag:'Эндшпиль',tx:'Колода пуста — беречь козыри больше не для чего. Отбился и держи темп.'};
  if(c.s===att.s&&(!inSuit.length||c.r===inSuit[0].r))
    return{k:'good',pid:'p3',tag:'Размен',tx:'Масть в масть, минимально достаточной. Чистый размен.'};
  return{k:'good',pid:null,tag:'Отбой',tx:'Принято.'};
}
function coachTake(g){
  const deck=g.deck.length;
  const trs=transferOpts(g,g.p,g.b);
  if(trs.length)
    return{k:'warn',pid:'p9',tag:'Перевод',tx:`Был перевод ${lb(trs[0])} — стол уехал бы к боту. Взял зря.`};
  const plan=coverAll(g,g.p);
  if(!plan)
    return{k:'good',pid:'p10',tag:'Защита',tx:'Отбить всё было нечем — взять пришлось. Это не ошибка, это сделка.'};
  const trumps=plan.filter(c=>c.s===g.trump);
  const big=trumps.filter(c=>c.r>=12);
  if(!trumps.length)
    return{k:'warn',pid:'p10',tag:'Размен',tx:`Отбивалось без козырей: ${plan.map(lb).join(', ')}. Брать не стоило.`};
  if(!deck)
    return{k:'warn',pid:'p12',tag:'Эндшпиль',tx:'Колода пуста: козыри беречь не для чего, а взяв, ты отдал темп.'};
  if(deck<=12&&trumps.every(c=>c.r<=9))
    return{k:'warn',pid:'p11',tag:'Рука растёт',tx:`Отбивалось мелкими козырями (${trumps.map(lb).join(', ')}). После середины колоды каждая взятая карта — груз.`};
  if(trumps.every(c=>c.r<=8))
    return{k:'warn',pid:'p2',tag:'Козыри',tx:`Хватило бы расходников: ${trumps.map(lb).join(', ')}.`};
  if(big.length&&deck>6)
    return{k:'good',pid:'p10',tag:'Цена',tx:`Правильно: ${big.map(lb).join(', ')} дороже пары лишних карт при живой колоде.`};
  return{k:'good',pid:'p10',tag:'Защита',tx:'Взял осознанно. При живой колоде это допустимо.'};
}
function coachTransfer(g,c){
  const plan=coverAll(g,g.p);
  const cheap=plan&&plan.every(x=>x.s!==g.trump);
  if(c.s===g.trump&&transferOpts(g,g.p,g.b).some(x=>x.s!==g.trump))
    return{k:'warn',pid:'p9',tag:'Перевод',tx:'Переводить можно было некозырной — козырь ушёл зря.'};
  if(cheap&&c.s===g.trump)
    return{k:'warn',pid:'p9',tag:'Перевод',tx:'Отбой был дешёвым, а ты отдал козырь за перевод. Перевод хорош, но не любой ценой.'};
  return{k:'good',pid:'p9',tag:'Перевод',tx:'Лучшая сделка в игре: одна карта — и весь стол переехал к боту.'};
}
function endgameReveal(g){
  if(g.deck.length||g.endgameShown||g.over)return;
  g.endgameShown=true;
  const seen=new Set([...g.discard,...g.p].map(cid));
  g.table.forEach(p=>{seen.add(cid(p.a));if(p.d)seen.add(cid(p.d));});
  const rest=[];
  for(const s of SUITS)for(const r of RANKS){const c={r,s};if(!seen.has(cid(c)))rest.push(c);}
  coachSay(g,{k:'info',pid:'p12',tag:'Метод исключения',
    tx:`Колода пуста — тумана нет. Отбой + твоя рука = у бота точно: ${sortHand(rest,g.trump).map(lb).join(', ')}. Профи делает этот расчёт в уме — сверяйся с трекером.`});
}
/* ---- квизы ---- */
function makeQuiz(g){
  const qs=[];
  const discT=g.discard.filter(c=>c.s===g.trump).length;
  if(g.discard.length>=4){
    const opts=shuffleArr([discT,discT+1,Math.max(0,discT-1),discT+2]
      .filter((v,i,a)=>a.indexOf(v)===i).slice(0,4));
    qs.push({pid:'p4',q:'Сколько козырей уже ушло в бито?',opts:opts.map(String),ans:String(discT),
      why:`В отбое ${discT} козыр${discT===1?'ь':discT<5?'я':'ей'}. Следи за трекером — профи держит это в голове.`});
  }
  if(g.knownB.length>=2){
    const kt=g.knownB.filter(c=>c.s===g.trump).length;
    const opts=shuffleArr([kt,kt+1,Math.max(0,kt-1),kt+2].filter((v,i,a)=>a.indexOf(v)===i).slice(0,4));
    qs.push({pid:'p6',q:'Сколько козырей ты видел у бота (он забирал их со стола)?',opts:opts.map(String),ans:String(kt),
      why:kt?`Бот забрал ${kt} козыр${kt===1?'ь':kt<5?'я':'ей'} у тебя на глазах — красные пипсы в трекере.`:'Ни одного: всё, что он брал — не козыри.'});
  }
  if(g.discard.length>=6){
    const suit=SUITS[(Math.random()*4)|0];
    const gone=new Set(g.discard.filter(c=>c.s===suit).map(c=>c.r));
    const mine=new Set(g.p.filter(c=>c.s===suit).map(c=>c.r));
    const alive=RANKS.filter(r=>!gone.has(r)&&!mine.has(r));
    if(alive.length){
      const top=Math.max(...alive);
      const wrong=RANKS.filter(r=>r!==top).sort(()=>Math.random()-.5).slice(0,3);
      qs.push({pid:'p5',q:`Старшая ${suit} не в отбое и не у тебя — какая?`,
        opts:shuffleArr([top,...wrong]).map(r=>RL[r]+suit),ans:RL[top]+suit,
        why:`${RL[top]}${suit} — либо в колоде, либо у бота. Метод исключения: отбой + рука = знание.`});
    }
  }
  if(!qs.length)return null;
  return qs[(Math.random()*qs.length)|0];
}
function maybeQuiz(g){
  if(!S.settings.quizzes||g.over)return;
  if(!g.quiz.mid&&g.deck.length>0&&g.deck.length<=8&&g.discard.length>=4){
    const q=makeQuiz(g);
    if(q){g.quiz.mid=true;g.quiz.asked++;S.ui.modal={type:'quiz',q,answered:null};}
    return;
  }
  if(!g.quiz.end&&!g.deck.length&&g.discard.length>=8){
    const q=makeQuiz(g);
    if(q){g.quiz.end=true;g.quiz.asked++;S.ui.modal={type:'quiz',q,answered:null};}
  }
}
/* ---- ходы игрока ---- */
function targetFor(g,c){
  const t=S.ui.target;
  if(t!==null&&g.table[t]&&!g.table[t].d&&beats(g.table[t].a,c,g.trump))return t;
  return g.table.findIndex(p=>!p.d&&beats(p.a,c,g.trump));
}
function playable(g,c){
  if(g.over||isBotTurn())return false;
  if(g.attacker==='p'&&g.phase==='lay')return canLay(g,c);
  if(g.attacker==='b'&&g.phase==='cover')
    return targetFor(g,c)>=0||transferOpts(g,g.p,g.b).some(x=>sameC(x,c));
  return false;
}
function doLay(c){
  const g=S.game;
  if(!canLay(g,c))return;
  if(g.table.length===0)startBout(g);
  coachSay(g,coachAttack(g,c));
  rmC(g.p,c);markPlayed(g,'p',c);
  g.table.push({a:c,d:null});
  g.log.unshift(`Ты пошёл ${lb(c)}`);
  if(g.taking&&slots(g)<=0)endBout(g,true);
  afterMove();
}
function doCover(c,idx){
  const g=S.game;
  coachSay(g,coachCover(g,c,g.table[idx].a));
  rmC(g.p,c);markPlayed(g,'p',c);
  g.table[idx].d=c;
  g.log.unshift(`Ты отбил: ${lb(g.table[idx].a)} → ${lb(c)}`);
  S.ui.target=null;
  if(!openPairs(g.table).length)g.phase='lay';
  afterMove();
}
function doTransfer(c){
  const g=S.game;
  S.ui.flash=null;
  coachSay(g,coachTransfer(g,c));
  rmC(g.p,c);markPlayed(g,'p',c);
  g.table.push({a:c,d:null});
  g.attacker='p';startBout(g);g.phase='cover';
  S.ui.target=null;
  g.log.unshift(`Ты перевёл ${lb(c)}`);
  afterMove();
}
function tapHandCard(c){
  const g=S.game;
  if(g.over||isBotTurn())return;
  S.ui.hint=null;S.ui.flash=null;
  if(g.attacker==='p'&&g.phase==='lay'){
    if(!canLay(g,c)){
      S.ui.flash=g.table.length&&slots(g)<=0
        ?'Так нельзя: лимит подкидывания исчерпан.'
        :`Так нельзя: ${lb(c)} не подкинуть — на столе нет карт ранга ${RL[c.r]}.`;
      render();return;
    }
    doLay(c);return;
  }
  if(g.attacker==='b'&&g.phase==='cover'){
    const canTr=transferOpts(g,g.p,g.b).some(x=>sameC(x,c));
    const idx=targetFor(g,c);
    if(canTr&&idx>=0){S.ui.modal={type:'dk:choice',card:c,idx};render();return;}
    if(canTr){doTransfer(c);return;}
    if(idx>=0){doCover(c,idx);return;}
    const t=S.ui.target;
    S.ui.flash=(t!==null&&g.table[t]&&!g.table[t].d)
      ?`Так нельзя: ${lb(c)} не бьёт ${lb(g.table[t].a)}. Бить можно старшей картой той же масти или козырем.`
      :`Так нельзя: ${lb(c)} не бьёт ни одну карту на столе. Бить можно старшей той же масти или козырем.`;
    render();return;
  }
}
function primaryAction(){
  const g=S.game;
  S.ui.hint=null;S.ui.flash=null;
  if(g.attacker==='p'&&g.phase==='lay'){
    if(g.taking)endBout(g,true);
    else if(openPairs(g.table).length)g.phase='cover';
    else if(g.table.length){
      coachSay(g,{k:'good',pid:null,tag:'Темп',tx:'Бито. Ход переходит к боту — но отбиваться теперь ему легче не станет.'});
      endBout(g,false);
    }
  }else if(g.attacker==='b'&&g.phase==='cover'){
    coachSay(g,coachTake(g));
    g.taking=true;g.phase='lay';
    g.log.unshift('Ты берёшь');
    if(slots(g)<=0)endBout(g,true);
  }
  afterMove();
}
function askHint(){
  const g=S.game;
  if(g.over||isBotTurn())return;
  if(g.attacker==='b'&&g.phase==='cover'){
    const open=openPairs(g.table);
    const trs=transferOpts(g,g.p,g.b);
    const plan=coverAll(g,g.p);
    if(trs.length&&trs.some(x=>x.s!==g.trump)){
      const t=trs.find(x=>x.s!==g.trump);
      S.ui.hint=`Переведи ${lb(t)} — карта уйдёт даром, а стол уедет к боту.`;
    }else if(open.length>1){
      S.ui.hint=plan
        ?`Отбивается всё: ${open.map((p,i)=>`${lb(p.a)} → ${lb(plan[i])}`).join(', ')}.`
        :'Всё не покрыть — бери, пока подкинули немного.';
    }else{
      const att=open[0].a;
      const inS=g.p.filter(c=>c.s===att.s&&c.r>att.r).sort((a,b)=>a.r-b.r);
      const tr=g.p.filter(c=>c.s===g.trump&&(att.s!==g.trump||c.r>att.r)).sort((a,b)=>a.r-b.r);
      if(inS.length)S.ui.hint=`Бей ${lb(inS[0])} — масть в масть, минимально.`;
      else if(tr.length&&(tr[0].r<=9||!g.deck.length))S.ui.hint=`Крой ${lb(tr[0])}. ${g.deck.length?'Мелкий козырь — расходник.':'Колода пуста — беречь нечего.'}`;
      else if(tr.length)S.ui.hint=`Крыть можно только ${lb(tr[0])} — дорого при живой колоде. Возможно, дешевле взять.`;
      else S.ui.hint='Крыть нечем — бери.';
    }
  }else if(g.attacker==='p'&&g.phase==='lay'){
    const sim={...g,p:g.b,b:g.p,knownP:g.knownB,knownB:g.knownP,weakP:g.weakB,weakB:g.weakP};
    const c=botAttack(sim);
    if(!c)S.ui.hint=g.taking?'Подкинуть больше нечего — жми «Забирай».':'Класть нечего — жми «Бито».';
    else S.ui.hint=`Разумный ход: ${lb(c)}.${g.weakB.size?` Слабые масти бота: ${[...g.weakB].join(' ')}.`:''}`;
  }
  render();
}
function afterMove(){
  const g=S.game;
  endgameReveal(g);
  if(g.over){
    S.stats.durak.games++;
    S.stats.durak[g.over==='win'?'w':g.over==='lose'?'l':'d']++;
    const t={win:'Ты вышел первым!',lose:'Ты дурак',draw:'Ничья'}[g.over];
    showEnd({
      title:t,
      color:g.over==='win'?'var(--gold-2)':g.over==='lose'?'var(--warn)':'var(--mut)',
      sub:`счёт ${S.stats.durak.w}:${S.stats.durak.l}${S.stats.durak.d?' ('+S.stats.durak.d+' ничьих)':''}`,
      quizLine:g.quiz.asked?`Квизы: ${g.quiz.correct}/${g.quiz.asked}`:null,
      nextLabel:'Ещё партию',
    });
  }
  else maybeQuiz(g);
  render();
}
/* ---- вид ---- */
function trumpState(g,r){
  const c={r,s:g.trump};
  if(inList(g.discard,c))return 'out';
  if(inList(g.p,c))return 'mine';
  for(const p of g.table){if(sameC(p.a,c)||(p.d&&sameC(p.d,c)))return 'table';}
  if(inList(g.knownB,c))return 'bot';
  if(g.deck.length&&sameC(g.trumpCard,c))return 'open';
  return 'unk';
}
function trackerHTML(g){
  const states=RANKS.map(r=>({r,st:trumpState(g,r)}));
  const fog=states.filter(x=>x.st==='unk').length;
  return `
  <button class="tracker" data-act="dk:trackerInfo" style="width:100%;text-align:left">
    <div class="tr-h">
      <span class="tr-t">КОЗЫРИ ${g.trump} — ВСЕ ДЕВЯТЬ</span>
      <span class="tr-n">в тумане: ${fog}</span>
    </div>
    <div class="pips">${states.map(x=>`<span class="pip ${x.st}">${RL[x.r]}</span>`).join('')}</div>
  </button>`;
}
function html(){
  const g=S.game;
  const botTurn=isBotTurn();
  const open=openPairs(g.table);
  const lvlName={novice:'новичок',normal:'норма',pro:'профи'}[g.level];
  const trAvail=!g.over&&!botTurn&&g.attacker==='b'&&g.phase==='cover'?transferOpts(g,g.p,g.b):[];
  let pLabel=null,pClass='btn-gold';
  if(!g.over&&!botTurn){
    if(g.attacker==='p'&&g.phase==='lay'){
      if(g.taking){pLabel='Забирай';pClass='btn-red';}
      else if(open.length){pLabel='Пусть бьёт';}
      else if(g.table.length){pLabel='Бито';}
    }else if(g.attacker==='b'&&g.phase==='cover'){pLabel='Взять';pClass='btn-red';}
  }
  return `
  ${gameTopHTML('Дурак',`${lvlName}${g.perevod?' · переводной':' · подкидной'}`,
    `<b>${S.stats.durak.w}</b> : <b>${S.stats.durak.l}</b>`)}

  <div class="bot-row">
    <div class="stack">${g.b.map(()=>'<div><div class="back sm"></div></div>').join('')}</div>
    <span class="inf">${g.b.length}</span>
    ${botTurn?'<span class="think fi">думает…</span>':''}
    ${g.taking&&g.attacker==='p'?'<span class="think">берёт — подкинь мусор!</span>':''}
  </div>

  <div class="table-zone">
    <div class="tz-meta">
      <div class="m"><span class="k">КОЛОДА</span><span class="v">${g.deck.length||'—'}</span></div>
      <div class="m"><span class="k">ОТБОЙ</span><span class="v">${g.discard.length}</span></div>
      <div class="m"><span class="k">КОЗЫРЬ</span><span class="v" style="color:var(--gold-2)">${g.trump}</span></div>
      <div class="deckview">
        ${g.deck.length?`<div class="tc">${cardHTML(g.trumpCard,{small:true,trump:true})}</div><div class="back" style="margin-left:-10px"></div>`:''}
      </div>
    </div>
    <div class="pairs">
      ${!g.table.length?`<div class="tz-empty">${g.over?'Партия окончена':g.attacker==='p'?'Твой ход — тапни карту в руке':'Бот заходит…'}</div>`:''}
      ${g.table.map((pr,i)=>{
        const pick=!pr.d&&g.attacker==='b'&&g.phase==='cover'&&!botTurn&&!g.over;
        return `<div class="pair fi">
          <div class="a">${cardHTML(pr.a,{trump:pr.a.s===g.trump,click:pick?{act:'dk:pickTarget',arg:i}:null,glow:pick&&(S.ui.target===null||S.ui.target===i)})}</div>
          ${pr.d?`<div class="d">${cardHTML(pr.d,{trump:pr.d.s===g.trump})}</div>`:''}
        </div>`;}).join('')}
    </div>
    ${open.length>1&&g.attacker==='b'&&g.phase==='cover'&&!botTurn&&!g.over
      ?'<div class="tz-note">Карт несколько: тапни на столе ту, которую бьёшь</div>':''}
  </div>

  ${trackerHTML(g)}

  ${S.ui.hint?`<div class="hintbox fi">${esc(S.ui.hint)}</div>`:''}
  ${S.ui.flash?`<div class="hintbox fi" style="border-color:rgba(224,112,92,.5);background:rgba(224,112,92,.12);color:#f0c9c0">${esc(S.ui.flash)}</div>`:''}

  ${coachPanelHTML(g)}

  <div class="hand ns">
    ${g.p.length?sortHand(g.p,g.trump).map(c=>{
      const myTurn=!g.over&&!botTurn&&((g.attacker==='p'&&g.phase==='lay')||(g.attacker==='b'&&g.phase==='cover'));
      return cardHTML(c,{trump:c.s===g.trump,click:myTurn?{act:'dk:tapCard',arg:cid(c)}:null,dim:!myTurn&&!g.over});
    }).join(''):'<span class="hand-empty">рука пуста</span>'}
  </div>

  <div class="actions">
    ${trAvail.length?`<button class="btn btn-green" data-act="dk:transferBtn">Перевести ${lb(trAvail[0])}</button>`:''}
    ${pLabel?`<button class="btn ${pClass}" data-act="dk:primary">${pLabel}</button>`:''}
    ${!g.over&&!botTurn?'<button class="btn btn-ghost sq" data-act="dk:hint">?</button>':''}
    ${!pLabel&&!trAvail.length&&(botTurn||g.over)?'<button class="btn btn-ghost" disabled>'+(g.over?'Партия окончена':'Ход бота…')+'</button>':''}
  </div>`;
}
function modalHTML(m){
  if(m.type==='dk:choice'){
    return `<div class="ovl center"><div class="sheet pop">
      <div class="sh-t">${lb(m.card)} — что делаем?</div>
      <div class="sh-s">Эта карта может и побить, и перевести стол на бота.</div>
      <button class="btn btn-green" style="width:100%;margin-bottom:8px" data-act="dk:choiceTransfer">Перевести — пусть отбивается он</button>
      <button class="btn btn-gold" style="width:100%;margin-bottom:8px" data-act="dk:choiceCover">Побить</button>
      <button class="btn btn-ghost" style="width:100%" data-act="closeModal">Отмена</button>
    </div></div>`;
  }
  if(m.type==='dk:tracker'){
    return `<div class="ovl" data-act="closeModalBg"><div class="sheet pop">
      <div class="sh-t">Трекер козырей</div>
      <div class="sh-s">Всего козырей — 9. Профи всегда знает, где каждый. Трекер показывает только то, что ты и так видел — учись держать это в голове (принципы 4–6).</div>
      <div class="leg">
        <span class="li"><span class="sw" style="background:linear-gradient(180deg,var(--gold-2),var(--gold))"></span> у тебя</span>
        <span class="li"><span class="sw" style="border-color:#c05a63;background:rgba(176,30,46,.18)"></span> видел у бота</span>
        <span class="li"><span class="sw" style="background:#071a11"></span> в отбое</span>
        <span class="li"><span class="sw" style="border-color:var(--gold)"></span> ★ открытый под колодой</span>
        <span class="li"><span class="sw" style="border-style:dashed"></span> в тумане (колода или бот)</span>
        <span class="li"><span class="sw" style="border-color:var(--line-2);background:rgba(255,255,255,.06)"></span> на столе</span>
      </div>
      <button class="btn btn-gold" style="width:100%;margin-top:16px" data-act="closeModal">Понятно</button>
    </div></div>`;
  }
  return '';
}
function onAction(act,arg){
  const g=S.game;
  switch(act){
    case 'dk:tapCard':{
      const c=g.p.find(x=>cid(x)===arg);
      if(c)tapHandCard(c);
      return true;
    }
    case 'dk:pickTarget':S.ui.target=Number(arg);render();return true;
    case 'dk:primary':primaryAction();return true;
    case 'dk:hint':askHint();return true;
    case 'dk:transferBtn':{
      const trs=transferOpts(g,g.p,g.b);
      if(trs.length)doTransfer(trs[0]);
      return true;
    }
    case 'dk:trackerInfo':S.ui.modal={type:'dk:tracker'};render();return true;
    case 'dk:choiceTransfer':{
      const c=S.ui.modal.card;S.ui.modal=null;doTransfer(c);return true;
    }
    case 'dk:choiceCover':{
      const {card,idx}=S.ui.modal;S.ui.modal=null;doCover(card,idx);return true;
    }
  }
  return false;
}
/* контекст текущей партии для ИИ-тренера */
function aiContext(){
  const g=S.game;
  return {
    game:'дурак '+(g.perevod?'переводной':'подкидной'),
    trump:g.trump,
    deckLeft:g.deck.length,
    discardCount:g.discard.length,
    myHand:sortHand(g.p,g.trump).map(lb),
    oppCardCount:g.b.length,
    table:g.table.map(p=>({attack:lb(p.a),cover:p.d?lb(p.d):null})),
    iAmAttacker:g.attacker==='p',
    oppIsTaking:g.taking,
    knownOpp:g.knownB.map(lb),
    oppWeakSuits:[...g.weakB],
    trumpCardOpen:g.deck.length?lb(g.trumpCard):null,
    recentCoach:g.coach.slice(0,3).map(m=>`${m.k==='warn'?'ошибка':m.k==='good'?'верно':'инфо'} (${m.tag}): ${m.tx}`),
  };
}
return {start,html,modalHTML,onAction,isBotTurn,botStep,botDelay:560,aiContext};
})();

