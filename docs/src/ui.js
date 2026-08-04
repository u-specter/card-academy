import {RED,RL} from './cards.js';
import {S,ENGINES} from './app.js';
import {aiEnabled} from './ai.js';

const esc=s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));

function cardHTML(c,{small=false,xs=false,click=null,dim=false,glow=false,trump=false,sel=false}={}){
  const cls=['card',small?'sm':'',xs?'xs':'',RED.has(c.s)?'red':'blk',
    trump?'trump':'',dim?'dis':'',glow?'glow':'',sel?'sel':''].filter(Boolean).join(' ');
  const inner=`<span class="cor">${RL[c.r]}<br>${c.s}</span><span class="rk">${RL[c.r]}</span><span class="st">${c.s}</span>`;
  if(click)return `<button class="${cls}" data-act="${click.act}" data-arg="${click.arg}">${inner}</button>`;
  return `<div class="${cls}">${inner}</div>`;
}

function coachPanelHTML(g){
  if(!S.settings.coachOn)return '';
  const last=g.coach[0];
  const hist=g.coach.slice(1,S.ui.coachOpen?6:1);
  return `
  <button class="coach" data-act="toggleCoach">
    ${last?`<div class="c-line">
      <span class="c-ic ${last.k}">${last.k==='good'?'✓':last.k==='warn'?'✕':'i'}</span>
      <span class="c-tx">${last.tag?`<b>${esc(last.tag)} · </b>`:''}${esc(last.tx)}</span>
    </div>`:''}
    ${S.ui.coachOpen?`<div class="hist">${hist.map(m=>`
      <div class="c-line"><span class="c-ic ${m.k}">${m.k==='good'?'✓':m.k==='warn'?'✕':'i'}</span>
      <span class="c-tx"><b>${esc(m.tag)} · </b>${esc(m.tx)}</span></div>`).join('')}</div>`:''}
    <div class="c-more" style="display:flex;justify-content:space-between;align-items:center">
      <span>${S.ui.coachOpen?'свернуть':'история разбора'}</span>
      ${aiEnabled()&&ENGINES[S.activeGame]&&ENGINES[S.activeGame].aiContext
        ?'<span data-act="aiAsk" style="color:var(--gold);font-size:11px;padding:4px 8px;border:1px solid var(--accent-border);border-radius:99px">✦ спросить ИИ</span>':''}
    </div>
  </button>`;
}
function gameTopHTML(title,sub,score){
  return `
  <div class="g-top">
    <button class="bk" data-act="confirmExit">←</button>
    <div class="mid">
      <div class="t1">${title}</div>
      <div class="t2">${sub}</div>
    </div>
    <span class="sc">${score}</span>
    ${['durak','kozel','tysiacha','bura'].includes(S.activeGame)?'<button class="bk" data-act="openSettings" style="font-size:15px">⚙</button>':''}
  </div>`;
}


const handFan=n=>n>12?'fan3':n>9?'fan2':n>7?'fan1':'';

export {esc,cardHTML,coachPanelHTML,gameTopHTML,handFan};
