import {S,ENGINES,resetUI,saveProfile,profileData,bumpMastery} from './app.js';
import {render} from './render.js';
import {cloud} from './cloud.js';
import {askAI} from './ai.js';
import {GAMES,findPrin} from './curriculum.js';
import {gateInfo,claimDemo,refreshDemoStatus,resetDemoStatus,isPremium,FREE_GAMES} from './billing.js';

function aiGo(modal,payload){
  modal.busy=true;modal.err=null;render();
  askAI(payload)
    .then(text=>{modal.busy=false;modal.answer=text;})
    .catch(e=>{modal.busy=false;modal.err=e.message;})
    .finally(()=>{if(S.ui.modal===modal)render();});
}
import './engines/durak.js';
import './engines/bura.js';
import './engines/kozel.js';
import './engines/tysiacha.js';
import './engines/durak-online.js';

const disposeActive=()=>{const e=S.activeGame&&ENGINES[S.activeGame];if(e&&e.dispose)e.dispose();};

const app=document.getElementById('app');

/* ═══ запуск партии: все старты (меню, «ещё партию», настройки) идут через startGame ═══ */
function launch(gid){
  disposeActive();
  S.activeGame=gid;resetUI();S.ui.openPrin=null;
  ENGINES[gid].start();
  S.ui.justDealt=true;
  S.screen='game';
}
/* нужна ли проверка демо: платная игра, не премиум и это новый матч, а не следующая сдача */
function needsDemoClaim(gid){
  if(FREE_GAMES.has(gid)||isPremium())return false;
  const eng=ENGINES[gid];
  return !(eng.continuesMatch&&eng.continuesMatch());
}
function startGame(gid,modal){
  if(!needsDemoClaim(gid)){launch(gid);render();return;}
  const m=modal||{};
  if(m.busy)return;
  m.busy=true;m.err=null;render();
  claimDemo(gid)
    .then(r=>{
      m.busy=false;
      if(r.ok)launch(gid);
      else S.ui.modal={type:'paywall',from:GAMES[gid]?GAMES[gid].name:''};
    })
    .catch(e=>{m.busy=false;m.err=e.message;})
    .finally(render);
}

/* ═══════════════════════════ СОБЫТИЯ ═══════════════════════════ */
app.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');
  if(!el)return;
  const act=el.dataset.act,arg=el.dataset.arg;
  /* игровые действия — движку */
  if(act.includes(':')){
    const eng=ENGINES[S.activeGame];
    if(eng&&eng.onAction(act,arg))return;
  }
  switch(act){
    case 'openGame':{
      const gate=gateInfo(arg);
      if(!gate.ok){
        S.ui.modal={type:'paywall',from:GAMES[arg]?GAMES[arg].name:''};
        break;
      }
      if(arg!=='durakOnline'){
        S.ui.modal={type:'setup',gid:arg};
        break;
      }
      launch(arg);break;
    }
    case 'setupOpt':{
      const [key,val]=arg.split('|');
      if(key==='durakPlayers'){
        S.settings.durakPlayers=Number(val);
        if(S.settings.durakPlayers!==2)S.settings.perevod=false;
      }
      else if(key==='perevod')S.settings.perevod=val==='1';
      else S.settings[key]=val;
      saveProfile();
      break;
    }
    case 'setupStart':startGame(arg,S.ui.modal);return;
    case 'paywallOpen':S.ui.modal={type:'paywall',from:null};break;
    case 'openAcademy':S.screen='academy';break;
    case 'tab':S.screen=arg;break;
    case 'setTheme':
      document.documentElement.dataset.theme=arg;
      try{localStorage.setItem('academyTheme',arg);}catch(err){}
      break;
    case 'academyTab':S.ui.academyGame=arg;S.ui.openPrin=null;break;
    case 'goHub':S.screen='hub';break;
    case 'togglePrin':S.ui.openPrin=S.ui.openPrin===arg?null:arg;break;
    case 'toggleCoach':S.ui.coachOpen=!S.ui.coachOpen;break;
    case 'openSettings':S.ui.modal={type:'setup',gid:S.activeGame};break;
    case 'confirmExit':S.ui.modal={type:'exit'};break;
    case 'exitGame':disposeActive();S.game=null;S.ui.modal=null;S.screen='hub';break;
    case 'goAcademyFromGame':
      disposeActive();
      S.ui.academyGame=S.activeGame==='durakOnline'?'durak':S.activeGame;
      S.game=null;S.ui.modal=null;S.screen='academy';break;
    case 'restartGame':startGame(S.activeGame,S.ui.modal);return;
    case 'setQuiz':S.settings.quizzes=arg==='1';saveProfile();break;
    case 'quizAnswer':{
      const m=S.ui.modal;
      if(m.answered)break;
      m.answered=arg;
      const ok=arg===m.q.ans;
      if(S.game&&S.game.quiz&&ok)S.game.quiz.correct++;
      bumpMastery(m.q.pid,ok?8:-4);
      saveProfile();
      break;
    }
    case 'aiAsk':S.ui.modal={type:'ai',mode:'ask',question:'',answer:null,err:null,busy:false};break;
    case 'aiSend':{
      const m=S.ui.modal;
      if(m.busy)break;
      const q=arg||((document.getElementById('aiQ')||{}).value||'').trim();
      if(!q){m.err='Напиши вопрос или выбери готовый.';break;}
      m.question=arg?'':q;
      const eng=ENGINES[S.activeGame];
      aiGo(m,{kind:'ask',question:q,context:eng&&eng.aiContext?eng.aiContext():{}});
      return;
    }
    case 'aiReview':{
      const em=S.ui.modal; // модалка итога
      const gid=S.activeGame==='durakOnline'?'durak':S.activeGame;
      const context={
        game:GAMES[gid]?GAMES[gid].name:gid,
        result:em.title,
        details:em.sub||'',
        principles:(em.report||[]).map(r=>{
          const p=findPrin(r.pid);
          return {principle:p?p.name:r.pid,good:r.good,warn:r.warn};
        }),
        quiz:em.quizLine||'квизов не было',
      };
      const m={type:'ai',mode:'review',answer:null,err:null,busy:false,backTo:em};
      S.ui.modal=m;
      aiGo(m,{kind:'review',context});
      return;
    }
    case 'authOpen':S.ui.modal={type:'auth',mode:'in',err:null,info:null,busy:false};break;
    case 'accountOpen':S.ui.modal={type:'account'};break;
    case 'authMode':{
      const m=S.ui.modal;
      m.mode=arg;m.err=null;m.info=null;
      m.email=(document.getElementById('authEmail')||{}).value||m.email;
      break;
    }
    case 'authSubmit':{
      const m=S.ui.modal;
      if(m.busy)break;
      const email=((document.getElementById('authEmail')||{}).value||'').trim();
      const pass=(document.getElementById('authPass')||{}).value||'';
      m.email=email;m.err=null;m.info=null;
      if(!email||!pass){m.err='Заполни почту и пароль';break;}
      m.busy=true;render();
      (async()=>{
        try{
          if(m.mode==='up'){
            const r=await cloud.signUp(email,pass);
            if(r.needConfirm){
              m.info='Письмо отправлено — подтверди почту и войди.';
              m.mode='in';m.busy=false;render();return;
            }
          }else{
            await cloud.signIn(email,pass);
          }
          const merged=await cloud.pullMerge(profileData());
          await refreshDemoStatus();
          S.mastery=merged.mastery;S.stats=merged.stats;S.settings=merged.settings;
          saveProfile();
          await cloud.pushNow(profileData());
          S.ui.modal=null;
        }catch(e){
          m.err=e.message;m.busy=false;
        }
        render();
      })();
      return;
    }
    case 'authLogout':cloud.signOut();resetDemoStatus();S.ui.modal=null;break;
    case 'toggleSetting':S.settings[arg]=!S.settings[arg];saveProfile();break;
    case 'nameEdit':S.ui.modal={type:'name'};break;
    case 'nameSave':{
      const v=((document.getElementById('nameInput')||{}).value||'').trim();
      if(v)S.settings.playerName=v.slice(0,20);
      saveProfile();S.ui.modal=null;break;
    }
    case 'avatarPick':{
      const f=document.getElementById('avatarFile');
      if(f)f.click();
      return;
    }
    case 'avatarDel':
      try{localStorage.removeItem('academyAvatar');}catch(err){}
      break;
    case 'quizSkip':S.ui.modal=null;break;
    case 'closeModal':S.ui.modal=S.ui.modal&&S.ui.modal.backTo?S.ui.modal.backTo:null;break;
    case 'closeModalBg':
      if(e.target===el)S.ui.modal=S.ui.modal&&S.ui.modal.backTo?S.ui.modal.backTo:null;
      else return;
      break;
    default:return;
  }
  render();
});

/* фото профиля: выбор файла → сжатие до 128px → localStorage */
app.addEventListener('change',e=>{
  if(e.target&&e.target.id==='avatarFile'&&e.target.files&&e.target.files[0]){
    const file=e.target.files[0];
    const img=new Image();
    img.onload=()=>{
      const c=document.createElement('canvas');
      c.width=128;c.height=128;
      const x=c.getContext('2d');
      const m=Math.min(img.width,img.height);
      x.drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,128,128);
      try{localStorage.setItem('academyAvatar',c.toDataURL('image/jpeg',0.85));}catch(err){}
      URL.revokeObjectURL(img.src);
      render();
    };
    img.src=URL.createObjectURL(file);
  }
});

render();

/* отладочный хук для e2e-тестов — только локально (на проде через него можно было
   запустить любую платную игру одной строкой в консоли) */
if(location.hostname==='localhost'||location.hostname==='127.0.0.1')window.__academy={S,ENGINES,render};

/* облако: индикатор синка + подтяжка прогресса при старте */
const rerenderMenus=()=>{if(S.screen==='hub'||S.screen==='profile')render();};
cloud.setOnChange(rerenderMenus);
cloud.init().catch(()=>{});
if(cloud.enabled&&cloud.user){
  cloud.pullMerge(profileData())
    .then(merged=>{
      S.mastery=merged.mastery;S.stats=merged.stats;S.settings=merged.settings;
      saveProfile();
      return refreshDemoStatus();
    })
    .then(rerenderMenus)
    .catch(()=>{});
}

/* ═══════════════ PWA: офлайн-режим ═══════════════ */
if('serviceWorker' in navigator&&location.protocol==='https:'){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  });
}
