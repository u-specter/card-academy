import {S,ENGINES,avgMastery,gameMastery,titleFor,nextTitleAt} from './app.js';
import {GAMES,GAME_IDS,findPrin} from './curriculum.js';
import {esc} from './ui.js';
import {cloud} from './cloud.js';
import {aiEnabled} from './ai.js';
import {isPremium,gateInfo,FREE_GAMES} from './billing.js';

const AI_QUICK=['Что мне сыграть сейчас?','Почему мой последний ход слабый?','Оцени мою руку'];

function premiumRowHTML(){
  if(isPremium())return '';
  return `
  <button class="panel fi" data-act="paywallOpen" style="display:flex;align-items:center;gap:12px;padding:12px 16px;margin-bottom:14px;width:100%;text-align:left;border-color:var(--accent-border)">
    <span style="font-size:20px">⭐</span>
    <span style="flex:1;font-size:13.5px;color:var(--text-soft)">Премиум: все игры без лимитов и усиленный ИИ-тренер</span>
    <span class="tag on">Смотреть</span>
  </button>`;
}

function accountRowHTML(){
  if(!cloud.enabled)return '';
  if(!cloud.user)return `
  <button class="panel fi" data-act="authOpen" style="display:flex;align-items:center;gap:12px;padding:12px 16px;margin-bottom:14px;width:100%;text-align:left">
    <span style="font-size:20px">☁</span>
    <span style="flex:1;font-size:13.5px;color:var(--mut)">Войди, чтобы прогресс сохранялся на всех устройствах</span>
    <span class="tag on">Войти</span>
  </button>`;
  const st={idle:'',saving:'сохраняем…',saved:'синхронизировано ✓',error:'ошибка синка — проверь сеть'}[cloud.syncState];
  return `
  <button class="panel fi" data-act="accountOpen" style="display:flex;align-items:center;gap:12px;padding:12px 16px;margin-bottom:14px;width:100%;text-align:left">
    <span style="font-size:20px">☁</span>
    <span style="flex:1;min-width:0">
      <span style="display:block;font-size:13.5px;overflow:hidden;text-overflow:ellipsis">${esc(cloud.user.email)}</span>
      ${st?`<span style="font-size:11px;color:${cloud.syncState==='error'?'var(--warn)':'var(--dim)'}">${st}</span>`:''}
    </span>
    <span class="tag">аккаунт</span>
  </button>`;
}

/* ---- нижние табы ---- */
function tabbarHTML(){
  const tabs=[['hub','\u{1F3B4}','Игры'],['academy','\u{1F393}','Академия'],['profile','\u{1F464}','Профиль']];
  return `<nav class="tabbar"><div class="tabbar-in">
    ${tabs.map(([id,ic,nm])=>`<button class="tab ${S.screen===id?'on':''}" data-act="tab" data-arg="${id}">
      <span class="t-ic">${ic}</span>${nm}</button>`).join('')}
  </div></nav>`;
}

/* ---- хаб ---- */
function hubHTML(){
  return `
  <div class="hub-hero fi">
    <div class="t h-display">Карточная <span class="g">академия</span></div>
    <div class="s">Не просто играй — становись профи</div>
  </div>
  ${premiumRowHTML()}
  <div class="tiles">
    ${GAME_IDS.map(gid=>{
      const G=GAMES[gid],m=Math.round(gameMastery(gid));
      let tag;
      if(FREE_GAMES.has(gid)||isPremium())tag='';
      else{const gate=gateInfo(gid);tag=gate.ok?'демо 1/день':'\u2B50 премиум';}
      return `
    <button class="gametile fi" data-act="openGame" data-arg="${gid}" style="background-image:url('assets/game-${gid}.jpg')">
      <div class="shade"></div>
      ${tag?`<span class="tl-tag">${tag}</span>`:''}
      <div class="tl-body">
        <div class="tl-name">${G.name}</div>
        <div class="tl-meta">${G.sub} · ${m}/100</div>
      </div>
    </button>`;}).join('')}
  </div>
  <button class="panel gamecard fi" data-act="openGame" data-arg="durakOnline">
    <div class="ico" style="background:linear-gradient(160deg,var(--green-1),var(--green-2));color:#fff">\u2694</div>
    <div style="flex:1">
      <div class="nm">Дурак с другом</div>
      <div class="ds">онлайн · комната по коду на двоих</div>
    </div>
    <span class="tag on">Играть</span>
  </button>`;
}

/* ---- профиль ---- */
function profileHTML(){
  const a=avgMastery(),t=titleFor(a),next=nextTitleAt(a);
  const circ=2*Math.PI*26;
  const totalGames=GAME_IDS.reduce((n,gid)=>n+S.stats[gid].games,0);
  const theme=document.documentElement.dataset.theme||'light';
  return `
  <div class="top">
    <div style="flex:1">
      <div class="tt">Профиль</div>
      <div class="sub">${t} · мастерство ${Math.round(a)}/100</div>
    </div>
  </div>
  <div class="panel rankcard fi">
    <div class="ring">
      <svg width="64" height="64"><circle class="bgc" cx="32" cy="32" r="26" fill="none" stroke-width="7"/>
      <circle cx="32" cy="32" r="26" fill="none" stroke="url(#gr)" stroke-width="7" stroke-linecap="round"
        stroke-dasharray="${circ}" stroke-dashoffset="${circ*(1-a/100)}"/>
      <defs><linearGradient id="gr"><stop offset="0" stop-color="#F59E0B"/><stop offset="1" stop-color="#FBBF24"/></linearGradient></defs></svg>
      <span class="pct">${Math.round(a)}</span>
    </div>
    <div style="flex:1">
      <div class="h-display" style="font-size:19px">${t}</div>
      <div style="font-size:12px;color:var(--mut);margin-top:3px">
        ${a>=100?'Максимум. Ты — профи.':`До звания «${titleFor(next)}» — ${Math.ceil(next-a)} п.`}</div>
      <div style="font-size:11.5px;color:var(--dim);margin-top:3px">Всего партий: ${totalGames}</div>
    </div>
  </div>
  ${accountRowHTML()}
  ${premiumRowHTML()}
  <div class="eyebrow" style="margin:12px 2px 8px">Тема оформления</div>
  <div class="themes fi">
    ${[['light','Светлая'],['dark','Тёмная'],['minimal','Минимал']].map(([id,nm])=>`
    <button class="themeopt ${theme===id?'on':''}" data-act="setTheme" data-arg="${id}">
      <div class="th-prev th-${id}"></div>
      <div class="th-name">${nm}</div>
    </button>`).join('')}
  </div>
  <div class="eyebrow" style="margin:16px 2px 8px">Настройки</div>
  <div class="panel" style="margin-bottom:10px">
    <button class="setrow" data-act="setQuiz" data-arg="${S.settings.quizzes?'0':'1'}">
      <span class="s-ic">\u{1F9E0}</span>
      <span class="s-t">Квизы на счёт карт<br><span class="s-d">проверки памяти посреди партии</span></span>
      <span class="tag ${S.settings.quizzes?'on':''}">${S.settings.quizzes?'вкл':'выкл'}</span>
    </button>
  </div>
  <div class="eyebrow" style="margin:12px 2px 8px">Статистика</div>
  <div class="panel" style="padding:6px 16px;margin-bottom:10px">
    ${GAME_IDS.map(gid=>{
      const G=GAMES[gid],st=S.stats[gid];
      return `<div class="delta"><span class="dn">${G.name}</span>
        <span style="font-size:12px;color:var(--mut)">${st.games?`${st.w}П ${st.l}Н · ${st.games} парт.`:'ещё не играл'}</span>
        <span class="dv" style="color:var(--gold)">${Math.round(gameMastery(gid))}</span></div>`;}).join('')}
  </div>
  <div style="font-size:11px;color:var(--dim);text-align:center;margin-top:10px;line-height:1.6">
    Карточная академия · обучение через игру<br>
    Программы собраны из разборов: durak.ru · beltion-game · playnet.club · zmax.work · lifehacker · gamerules · igrafan · kommersant
  </div>`;
}

/* ---- академия ---- */
function academyHTML(){
  const gid=S.ui.academyGame,G=GAMES[gid];
  return `
  <div class="top">
    <button class="bk" data-act="goHub">←</button>
    <div style="flex:1">
      <div class="tt">Академия</div>
      <div class="sub">общее звание: ${titleFor(avgMastery())} · ${Math.round(avgMastery())}/100</div>
    </div>
  </div>
  <div class="chips ns">
    ${GAME_IDS.map(g2=>`<button class="chip ${g2===gid?'on':''}" data-act="academyTab" data-arg="${g2}">${GAMES[g2].name} · ${Math.round(gameMastery(g2))}</button>`).join('')}
  </div>
  <div style="font-size:13px;color:var(--mut);line-height:1.5;margin-bottom:4px">
    ${G.name}: ${G.principles.length} принципов, найденных в разборах сильных игроков. Тренер отслеживает каждый в игре. Тапни принцип — прочитай урок.
  </div>
  ${G.modules.map(m=>`
    <div class="mod-h">
      <div class="n">Модуль ${m.id} · ${m.name}</div>
      <div class="d">${m.desc}</div>
    </div>
    ${G.principles.filter(p=>p.mod===m.id).map(p=>{
      const v=Math.round(S.mastery[p.id]);
      const open=S.ui.openPrin===p.id;
      return `
      <button class="panel prin ${open?'open':''}" data-act="togglePrin" data-arg="${p.id}">
        <div class="row1">
          <span class="nm">${p.name}</span>
          <span class="lvl">${v}/100</span>
        </div>
        <div class="bar ${v<30?'low':''}"><i style="width:${Math.max(2,v)}%"></i></div>
        <div class="lesson">${p.lesson}</div>
        <div class="src">${p.src}</div>
      </button>`;}).join('')}`).join('')}
  <button class="btn btn-gold" style="margin-top:14px" data-act="openGame" data-arg="${gid}">Играть в «${G.name}»</button>`;
}

/* ---- модалки (общие) ---- */
function modalHTML(){
  const m=S.ui.modal;
  if(!m)return '';
  if(m.type.includes(':')){
    const eng=ENGINES[S.activeGame];
    return eng&&eng.modalHTML?eng.modalHTML(m):'';
  }
  if(m.type==='quiz'){
    const q=m.q;
    const prin=findPrin(q.pid);
    return `<div class="ovl center"><div class="sheet pop">
      <div class="eyebrow" style="margin-bottom:6px">Проверка памяти · ${prin?prin.name:''}</div>
      <div class="sh-t" style="font-size:18px">${esc(q.q)}</div>
      <div style="height:10px"></div>
      ${q.opts.map(o=>{
        let cls='';
        if(m.answered){if(o===q.ans)cls='ok';else if(o===m.answered)cls='no';}
        return `<button class="qopt ${cls}" data-act="quizAnswer" data-arg="${esc(o)}" ${m.answered?'disabled':''}>${esc(o)}</button>`;
      }).join('')}
      ${m.answered?`
        <div style="font-size:13.5px;line-height:1.5;color:var(--text-soft);margin:6px 0 12px">${esc(q.why)}</div>
        <button class="btn btn-gold" style="width:100%" data-act="closeModal">Дальше</button>`
        :`<button class="btn btn-ghost btn-sm" style="width:100%" data-act="quizSkip">Пропустить</button>`}
    </div></div>`;
  }
  if(m.type==='settings'){
    const s=S.settings;
    return `<div class="ovl" data-act="closeModalBg"><div class="sheet pop">
      <div class="sh-t">Настройки дурака</div>
      <div class="sh-s">Применятся к следующей партии — текущая доигрывается как начата.</div>
      <div class="eyebrow" style="margin-bottom:6px">Уровень бота</div>
      <div class="settrow">
        ${[['novice','Новичок'],['normal','Норма'],['pro','Профи']].map(([k,n])=>
          `<button class="opt ${s.level===k?'on':''}" data-act="setLevel" data-arg="${k}">${n}</button>`).join('')}
      </div>
      <div class="eyebrow" style="margin-bottom:6px">Правила</div>
      <div class="settrow">
        <button class="opt ${s.perevod?'on':''}" data-act="setPerevod" data-arg="1">Переводной</button>
        <button class="opt ${!s.perevod?'on':''}" data-act="setPerevod" data-arg="0">Подкидной</button>
      </div>
      <div class="eyebrow" style="margin-bottom:6px">Квизы на счёт карт (все игры)</div>
      <div class="settrow">
        <button class="opt ${s.quizzes?'on':''}" data-act="setQuiz" data-arg="1">Включены</button>
        <button class="opt ${!s.quizzes?'on':''}" data-act="setQuiz" data-arg="0">Выключены</button>
      </div>
      <button class="btn btn-red" style="width:100%;margin-top:6px" data-act="restartGame">Новая партия сейчас</button>
      <button class="btn btn-ghost" style="width:100%;margin-top:8px" data-act="closeModal">Закрыть</button>
    </div></div>`;
  }
  if(m.type==='paywall'){
    return `<div class="ovl" data-act="closeModalBg"><div class="sheet pop">
      <div class="eyebrow" style="margin-bottom:6px">Карточная академия</div>
      <div class="sh-t">⭐ Премиум</div>
      <div class="sh-s">${m.from?`«${esc(m.from)}» в бесплатной версии — одна партия в день. `:''}Дурак и игра с другом — бесплатны навсегда.</div>
      ${[
        ['♣','Козёл, тысяча и бура','без дневных лимитов'],
        ['✦','ИИ-тренер ×10','30 запросов в день вместо 3 — и заметно умнее модель'],
        ['🎓','Все квизы и разборы','полная программа академии до звания «Профи»'],
        ['🚀','Новые игры и функции','первыми, без ожидания'],
      ].map(([i,t,d])=>`
      <div style="display:flex;gap:12px;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--line)">
        <span style="font-size:18px;width:24px;text-align:center">${i}</span>
        <span style="flex:1"><b style="font-size:14.5px">${t}</b><br><span style="font-size:12.5px;color:var(--mut)">${d}</span></span>
      </div>`).join('')}
      <div style="display:flex;gap:8px;margin-top:14px">
        <div class="panel" style="flex:1;padding:12px;text-align:center">
          <div class="h-display" style="font-size:18px;color:var(--gold)">199 ₽</div>
          <div style="font-size:11px;color:var(--mut)">в месяц</div>
        </div>
        <div class="panel" style="flex:1;padding:12px;text-align:center;border-color:var(--gold)">
          <div class="h-display" style="font-size:18px;color:var(--gold)">1 490 ₽</div>
          <div style="font-size:11px;color:var(--mut)">в год · −38%</div>
        </div>
      </div>
      <button class="btn btn-gold" style="width:100%;margin-top:12px" disabled>Оплата появится с релизом в Play Market</button>
      <div style="font-size:11.5px;color:var(--dim);text-align:center;margin-top:8px;line-height:1.5">
        Мы готовим оплату через магазин приложений.<br>Пока премиум выдаётся вручную бета-тестерам.
      </div>
      <button class="btn btn-ghost btn-sm" style="width:100%;margin-top:10px" data-act="closeModal">Позже</button>
    </div></div>`;
  }
  if(m.type==='ai'){
    return `<div class="ovl" data-act="closeModalBg"><div class="sheet pop">
      <div class="sh-t">✦ ИИ-тренер</div>
      <div class="sh-s">${m.mode==='review'?'Разбор завершённой партии.':'Видит твою партию. Спроси о ходе, руке или ошибке.'}</div>
      ${m.mode==='ask'?`
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
          ${AI_QUICK.map(q=>`<button class="chip" data-act="aiSend" data-arg="${esc(q)}" ${m.busy?'disabled':''}>${esc(q)}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;margin-bottom:10px">
          <input id="aiQ" maxlength="300" placeholder="свой вопрос…" value="${esc(m.question||'')}"
            style="flex:1;min-width:0;background:var(--field);border:1.5px solid var(--line-2);border-radius:12px;color:var(--ink);font-size:14px;padding:12px">
          <button class="btn btn-gold btn-sm" style="min-height:46px" data-act="aiSend" ${m.busy?'disabled':''}>→</button>
        </div>`:''}
      ${m.busy?'<div class="think" style="text-align:center;padding:16px 0">тренер думает…</div>':''}
      ${m.err?`<div style="font-size:13px;color:var(--warn);line-height:1.45;margin-bottom:8px">${esc(m.err)}</div>`:''}
      ${m.answer?`<div style="font-size:14px;line-height:1.55;color:var(--text-soft);white-space:pre-wrap;background:var(--accent-soft);border:1px solid var(--accent-border);border-radius:12px;padding:12px 14px">${esc(m.answer)}</div>`:''}
      <button class="btn btn-ghost" style="width:100%;margin-top:12px" data-act="closeModal">Закрыть</button>
    </div></div>`;
  }
  if(m.type==='auth'){
    const isUp=m.mode==='up';
    return `<div class="ovl" data-act="closeModalBg"><div class="sheet pop">
      <div class="sh-t">${isUp?'Регистрация':'Вход'}</div>
      <div class="sh-s">Прогресс академии привяжется к аккаунту и будет на всех твоих устройствах.</div>
      <div class="settrow">
        <button class="opt ${!isUp?'on':''}" data-act="authMode" data-arg="in">Вход</button>
        <button class="opt ${isUp?'on':''}" data-act="authMode" data-arg="up">Регистрация</button>
      </div>
      <input id="authEmail" type="email" inputmode="email" autocomplete="email" placeholder="почта"
        value="${esc(m.email||'')}"
        style="width:100%;background:var(--field);border:1.5px solid var(--line-2);border-radius:12px;color:var(--ink);font-size:15px;padding:13px 14px;margin-bottom:8px">
      <input id="authPass" type="password" autocomplete="${isUp?'new-password':'current-password'}" placeholder="пароль (от 6 символов)"
        style="width:100%;background:var(--field);border:1.5px solid var(--line-2);border-radius:12px;color:var(--ink);font-size:15px;padding:13px 14px;margin-bottom:10px">
      ${m.err?`<div style="font-size:13px;color:var(--warn);margin-bottom:10px;line-height:1.4">${esc(m.err)}</div>`:''}
      ${m.info?`<div style="font-size:13px;color:var(--good);margin-bottom:10px;line-height:1.4">${esc(m.info)}</div>`:''}
      <button class="btn btn-gold" style="width:100%" data-act="authSubmit" ${m.busy?'disabled':''}>${m.busy?'Секунду…':isUp?'Создать аккаунт':'Войти'}</button>
      <button class="btn btn-ghost btn-sm" style="width:100%;margin-top:8px" data-act="closeModal">Позже</button>
    </div></div>`;
  }
  if(m.type==='account'){
    return `<div class="ovl" data-act="closeModalBg"><div class="sheet pop">
      <div class="sh-t">Аккаунт</div>
      <div class="sh-s">${esc(cloud.user?cloud.user.email:'')} · тариф: ${isPremium()?'⭐ Премиум':'бесплатный'}</div>
      <div style="font-size:13px;color:var(--mut);line-height:1.5;margin-bottom:14px">
        Прогресс синхронизируется автоматически после каждой партии. При входе на новом устройстве академия сольёт лучшее из локального и облачного прогресса.
      </div>
      <button class="btn btn-red" style="width:100%" data-act="authLogout">Выйти из аккаунта</button>
      <button class="btn btn-ghost" style="width:100%;margin-top:8px" data-act="closeModal">Закрыть</button>
    </div></div>`;
  }
  if(m.type==='exit'){
    return `<div class="ovl center"><div class="sheet pop">
      <div class="sh-t">Выйти из партии?</div>
      <div class="sh-s">Партия не сохранится, прогресс мастерства за неё не начислится.</div>
      <button class="btn btn-red" style="width:100%;margin-bottom:8px" data-act="exitGame">Выйти</button>
      <button class="btn btn-ghost" style="width:100%" data-act="closeModal">Доиграть</button>
    </div></div>`;
  }
  if(m.type==='end'){
    const rep=m.report;
    const worst=rep.filter(r=>r.delta<0).slice(0,2);
    return `<div class="ovl center"><div class="sheet pop">
      <div class="res-title" style="color:${m.color}">${m.title}</div>
      <div class="res-sub">${titleFor(avgMastery())} · мастерство ${Math.round(avgMastery())}/100${m.sub?' · '+m.sub:''}</div>
      ${m.quizLine?`<div class="res-sub">${m.quizLine}</div>`:''}
      <div style="height:12px"></div>
      ${rep.length?rep.map(r=>{
        const p=findPrin(r.pid);
        return `<div class="delta">
          <span class="dn">${p.name}</span>
          <span style="font-size:11px;color:var(--dim)">${r.good?'✓'+r.good:''} ${r.warn?'✕'+r.warn:''}</span>
          <span class="dv ${r.delta>0?'up':r.delta<0?'dn2':'z'}">${r.delta>0?'+':''}${r.delta}</span>
        </div>`;}).join('')
        :'<div style="text-align:center;color:var(--mut);font-size:13px">Ни одного отмеченного решения — сыграй активнее.</div>'}
      ${worst.length?`<div style="font-size:13px;line-height:1.5;color:var(--text-soft);margin-top:12px">
        <b style="color:var(--gold)">Что подтянуть:</b> ${worst.map(r=>findPrin(r.pid).name.toLowerCase()).join(', ')}. Открой урок в академии.</div>`:''}
      <button class="btn btn-gold" style="width:100%;margin-top:16px" data-act="restartGame">${m.nextLabel||'Ещё партию'}</button>
      ${aiEnabled()?'<button class="btn btn-green btn-sm" style="width:100%;margin-top:8px" data-act="aiReview">✦ Разбор партии от ИИ-тренера</button>':''}
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn btn-ghost btn-sm" style="flex:1" data-act="goAcademyFromGame">Академия</button>
        <button class="btn btn-ghost btn-sm" style="flex:1" data-act="exitGame">Меню</button>
      </div>
    </div></div>`;
  }
  return '';
}


export {hubHTML,academyHTML,profileHTML,tabbarHTML,modalHTML};
