/* «Дурак с другом» — онлайн-режим. Логика на сервере, здесь только вид и действия. */
import {SUITS,RL,cid,lb} from '../cards.js';
import {S,ENGINES,resetUI} from '../app.js';
import {esc,cardHTML,gameTopHTML} from '../ui.js';
import {render} from '../render.js';
import {Net} from '../net.js';
import {SERVER_URL} from '../config.js';

const beats=(a,d,t)=>d.s===a.s?d.r>a.r:(d.s===t&&a.s!==t);
const sortHand=(h,t)=>[...h].sort((a,b)=>{
  const at=a.s===t?1:0,bt=b.s===t?1:0;
  if(at!==bt)return at-bt;
  if(a.s!==b.s)return SUITS.indexOf(a.s)-SUITS.indexOf(b.s);
  return a.r-b.r;
});

let net=null;

function closeNet(){
  if(net){net.close();net=null;}
}
function g(){return S.game;}

function start(){
  closeNet();
  S.game={mode:'lobby',code:'',view:null,err:null,note:null,againWait:false};
  resetUI();
}
function dispose(){closeNet();}

async function ensureNet(){
  if(net)return true;
  if(!SERVER_URL){
    g().err='Игровой сервер ещё не развёрнут. Локально: запусти server и открой localhost.';
    render();return false;
  }
  net=new Net(SERVER_URL);
  net.onMsg=onMsg;
  net.onClose=()=>{
    if(S.activeGame==='durakOnline'&&S.game){
      g().err='Соединение с сервером потеряно.';
      g().mode='lobby';g().view=null;
      net=null;
      render();
    }else{net=null;}
  };
  try{
    await net.connect();
    return true;
  }catch(e){
    net=null;
    g().err='Сервер недоступен. Проверь интернет и попробуй ещё раз.';
    render();return false;
  }
}
function onMsg(m){
  const s=g();
  if(!s)return;
  switch(m.t){
    case 'room':s.mode='wait';s.code=m.code;s.err=null;break;
    case 'start':s.mode='play';s.err=null;s.note='Соперник в игре! У кого младший козырь — тот атакует.';break;
    case 'state':
      s.view=m.view;s.mode='play';s.againWait=false;s.note=null;s.err=null;
      S.ui.target=null;
      break;
    case 'err':s.err=m.msg;break;
    case 'left':s.err='Соперник вышел из комнаты.';s.mode='lobby';s.view=null;break;
    case 'again_ask':s.note='Соперник предлагает реванш — жми «Ещё раз»!';break;
    case 'again_wait':s.againWait=true;break;
  }
  render();
}
function act(a){
  if(net)net.send({t:'act',a});
}

/* ---- действия игрока ---- */
function targetFor(v,c){
  const t=S.ui.target;
  if(t!==null&&v.table[t]&&!v.table[t].d&&beats(v.table[t].a,c,v.trump))return t;
  return v.table.findIndex(p=>!p.d&&beats(p.a,c,v.trump));
}
function playable(v,c){
  if(!v||v.over)return false;
  if(v.youAttack){
    if(v.table.length===0)return true;
    if(v.boutLimit-v.table.length<=0)return false;
    const rs=new Set();v.table.forEach(p=>{rs.add(p.a.r);if(p.d)rs.add(p.d.r);});
    return rs.has(c.r);
  }
  if(v.taking)return false;
  return targetFor(v,c)>=0||(v.transferRank!==null&&c.r===v.transferRank);
}
function tapCard(c){
  const s=g(),v=s.view;
  if(!v||v.over)return;
  s.err=null;
  if(v.youAttack){
    if(v.table.length){
      if(v.boutLimit-v.table.length<=0){s.err='Так нельзя: лимит подкидывания исчерпан.';render();return;}
      const rs=new Set();v.table.forEach(p=>{rs.add(p.a.r);if(p.d)rs.add(p.d.r);});
      if(!rs.has(c.r)){s.err=`Так нельзя: ${lb(c)} не подкинуть — такого ранга нет на столе.`;render();return;}
    }
    act({t:'lay',card:c});return;
  }
  if(v.taking)return;
  const canTr=v.transferRank!==null&&c.r===v.transferRank;
  const idx=targetFor(v,c);
  if(canTr&&idx>=0){S.ui.modal={type:'do:choice',card:c,idx};render();return;}
  if(canTr){act({t:'transfer',card:c});return;}
  if(idx>=0){act({t:'cover',card:c,idx});return;}
  s.err=`Так нельзя: ${lb(c)} не бьёт. Бить можно старшей той же масти или козырем.`;
  render();
}

/* ---- вид ---- */
function lobbyHTML(s){
  return `
  ${gameTopHTML('Дурак с другом','онлайн · комната на двоих','')}
  <div class="panel fi" style="padding:18px;margin-top:8px">
    <div class="h-display" style="font-size:19px;margin-bottom:6px">Сыграй с живым человеком</div>
    <div style="font-size:13.5px;color:var(--mut);line-height:1.5;margin-bottom:14px">
      Создай комнату и отправь код другу — или введи код, который прислали тебе. Правила: переводной дурак, судья — сервер.
    </div>
    <button class="btn btn-gold" style="width:100%" data-act="do:create">Создать комнату</button>
    <div style="display:flex;align-items:center;gap:10px;margin:14px 0">
      <div style="flex:1;height:1px;background:var(--line)"></div>
      <span style="font-size:11px;color:var(--dim)">или</span>
      <div style="flex:1;height:1px;background:var(--line)"></div>
    </div>
    <div style="display:flex;gap:8px">
      <input id="joinCode" inputmode="latin" autocapitalize="characters" maxlength="4" placeholder="КОД"
        style="flex:1;min-width:0;background:#0a241a;border:1.5px solid var(--line-2);border-radius:12px;color:var(--ink);font-family:var(--fd);font-size:22px;letter-spacing:.3em;text-align:center;padding:12px"
        value="${esc(s.code||'')}">
      <button class="btn btn-green" style="flex:1" data-act="do:join">Войти</button>
    </div>
  </div>
  ${s.err?`<div class="hintbox fi" style="border-color:rgba(224,112,92,.5);background:rgba(224,112,92,.12);color:#f0c9c0">${esc(s.err)}</div>`:''}
  <div style="font-size:11.5px;color:var(--dim);line-height:1.5;margin-top:12px;text-align:center">
    Тренер в онлайн-партиях появится в следующем обновлении —<br>пока счёт карт только в твоей голове, как у профи.
  </div>`;
}
function waitHTML(s){
  return `
  ${gameTopHTML('Дурак с другом','ждём соперника','')}
  <div class="panel fi" style="padding:24px;margin-top:8px;text-align:center">
    <div class="eyebrow" style="margin-bottom:10px">Код комнаты</div>
    <div class="h-display" style="font-size:52px;letter-spacing:.25em;color:var(--gold-2)">${esc(s.code)}</div>
    <div style="font-size:13px;color:var(--mut);margin-top:12px;line-height:1.5">
      Отправь код другу.<br>Он: «Дурак с другом» → ввести код → «Войти».
    </div>
    <div class="think" style="margin-top:14px">ждём соперника…</div>
  </div>
  ${s.err?`<div class="hintbox fi">${esc(s.err)}</div>`:''}`;
}
function playHTML(s){
  const v=s.view;
  if(!v)return lobbyHTML(s);
  const open=v.table.filter(p=>!p.d);
  let acts='';
  if(!v.over){
    if(v.youAttack){
      if(v.taking)acts+=`<button class="btn btn-red" data-act="do:bito">Забирай</button>`;
      else if(v.table.length&&!open.length)acts+=`<button class="btn btn-gold" data-act="do:bito">Бито</button>`;
    }else{
      if(open.length&&!v.taking)acts+=`<button class="btn btn-red" data-act="do:take">Взять</button>`;
    }
  }
  const st=v.over
    ?(v.over==='win'?'Ты вышел первым!':v.over==='lose'?'Ты дурак':'Ничья')
    :v.youAttack
      ?(v.taking?'Соперник берёт — подкидывай!':v.table.length?(open.length?'Ждём отбоя…':'Подкинь или жми «Бито»'):'Твоя атака — тапни карту')
      :(v.taking?'Ты берёшь — соперник подкидывает…':open.length?'Отбивайся или бери':'Ждём соперника…');
  return `
  ${gameTopHTML('Дурак с другом',`комната ${esc(s.code)} · переводной`,'')}
  <div class="bot-row">
    <div class="stack">${Array.from({length:v.oppCount}).map(()=>'<div><div class="back sm"></div></div>').join('')}</div>
    <span class="inf">${v.oppCount}</span>
    ${!v.over&&((v.youAttack&&open.length)||(!v.youAttack&&!open.length&&!v.taking))?'<span class="think fi">ходит соперник…</span>':''}
  </div>
  <div class="table-zone">
    <div class="tz-meta">
      <div class="m"><span class="k">КОЛОДА</span><span class="v">${v.deckCount||'—'}</span></div>
      <div class="m"><span class="k">ОТБОЙ</span><span class="v">${v.discardCount}</span></div>
      <div class="m"><span class="k">КОЗЫРЬ</span><span class="v" style="color:var(--gold-2)">${v.trump}</span></div>
      <div class="deckview">
        ${v.trumpCard?`<div class="tc">${cardHTML(v.trumpCard,{small:true,trump:true})}</div><div class="back" style="margin-left:-10px"></div>`:''}
      </div>
    </div>
    <div class="pairs">
      ${!v.table.length?`<div class="tz-empty">${esc(st)}</div>`:''}
      ${v.table.map((pr,i)=>{
        const pick=!pr.d&&!v.youAttack&&!v.taking&&!v.over;
        return `<div class="pair fi">
          <div class="a">${cardHTML(pr.a,{trump:pr.a.s===v.trump,click:pick?{act:'do:pick',arg:i}:null,glow:pick&&(S.ui.target===null||S.ui.target===i)})}</div>
          ${pr.d?`<div class="d">${cardHTML(pr.d,{trump:pr.d.s===v.trump})}</div>`:''}
        </div>`;}).join('')}
    </div>
    ${v.table.length?`<div class="tz-note">${esc(st)}</div>`:''}
  </div>
  ${s.err?`<div class="hintbox fi" style="border-color:rgba(224,112,92,.5);background:rgba(224,112,92,.12);color:#f0c9c0">${esc(s.err)}</div>`:''}
  ${s.note?`<div class="hintbox fi">${esc(s.note)}</div>`:''}
  <div class="hand ns">
    ${v.hand.length?sortHand(v.hand,v.trump).map(c=>{
      const myTurn=!v.over&&(v.youAttack||!v.taking);
      return cardHTML(c,{trump:c.s===v.trump,click:myTurn?{act:'do:tap',arg:cid(c)}:null,dim:!myTurn&&!v.over});
    }).join(''):'<span class="hand-empty">рука пуста</span>'}
  </div>
  <div class="actions">
    ${v.over?`
      <button class="btn btn-gold" data-act="do:again">${s.againWait?'Ждём соперника…':'Ещё раз'}</button>
      <button class="btn btn-ghost" data-act="exitGame">В меню</button>`
    :acts||'<button class="btn btn-ghost" disabled>Ходит соперник…</button>'}
  </div>`;
}
function html(){
  const s=g();
  if(s.mode==='lobby')return lobbyHTML(s);
  if(s.mode==='wait')return waitHTML(s);
  return playHTML(s);
}
function modalHTML(m){
  if(m.type==='do:choice'){
    return `<div class="ovl center"><div class="sheet pop">
      <div class="sh-t">${lb(m.card)} — что делаем?</div>
      <div class="sh-s">Эта карта может и побить, и перевести стол на соперника.</div>
      <button class="btn btn-green" style="width:100%;margin-bottom:8px" data-act="do:choiceTransfer">Перевести</button>
      <button class="btn btn-gold" style="width:100%;margin-bottom:8px" data-act="do:choiceCover">Побить</button>
      <button class="btn btn-ghost" style="width:100%" data-act="closeModal">Отмена</button>
    </div></div>`;
  }
  return '';
}
function onAction(act_,arg){
  const s=g();
  switch(act_){
    case 'do:create':
      s.err=null;
      ensureNet().then(ok=>{if(ok)net.send({t:'create'});});
      render();return true;
    case 'do:join':{
      s.err=null;
      const inp=document.getElementById('joinCode');
      const code=(inp?inp.value:'').trim().toUpperCase();
      s.code=code;
      if(code.length!==4){s.err='Код — 4 символа';render();return true;}
      ensureNet().then(ok=>{if(ok)net.send({t:'join',code});});
      render();return true;
    }
    case 'do:tap':{
      const v=s.view;
      const c=v&&v.hand.find(x=>cid(x)===arg);
      if(c)tapCard(c);
      return true;
    }
    case 'do:pick':S.ui.target=Number(arg);render();return true;
    case 'do:bito':s.err=null;act({t:'bito'});return true;
    case 'do:take':s.err=null;act({t:'take'});return true;
    case 'do:again':net&&net.send({t:'again'});s.againWait=true;render();return true;
    case 'do:choiceTransfer':{
      const c=S.ui.modal.card;S.ui.modal=null;act({t:'transfer',card:c});render();return true;
    }
    case 'do:choiceCover':{
      const {card,idx}=S.ui.modal;S.ui.modal=null;act({t:'cover',card,idx});render();return true;
    }
  }
  return false;
}
ENGINES.durakOnline={start,html,modalHTML,onAction,dispose,isBotTurn:()=>false,botStep(){},botDelay:0};
