import {S,ENGINES} from './app.js';
import {hubHTML,academyHTML,profileHTML,tabbarHTML,modalHTML} from './screens.js';
import {fireConfetti} from './confetti.js';

const app=document.getElementById('app');
const TAB_SCREENS=['hub','academy','profile'];

function render(){
  let html='';
  if(S.screen==='hub')html=hubHTML();
  else if(S.screen==='academy')html=academyHTML();
  else if(S.screen==='profile')html=profileHTML();
  else if(S.screen==='game')html=ENGINES[S.activeGame].html();
  const tabs=TAB_SCREENS.includes(S.screen);
  app.className=tabs?'has-tabbar':'';
  app.innerHTML=html+(tabs?tabbarHTML():'')+modalHTML();
  S.ui.justDealt=false;
  /* салют на победном итоге — один раз на модалку */
  const m=S.ui.modal;
  if(m&&m.type==='end'&&!m._confetti&&String(m.color||'').includes('gold')){
    m._confetti=true;
    fireConfetti();
  }
  scheduleBot();
}

/* ═══ цикл ботов ═══ */
let botTimer=null;
function scheduleBot(){
  clearTimeout(botTimer);
  if(S.screen!=='game'||!S.game||S.ui.modal)return;
  const eng=ENGINES[S.activeGame];
  if(!eng.isBotTurn())return;
  botTimer=setTimeout(()=>{
    if(S.screen!=='game'||!S.game||S.ui.modal)return;
    if(!eng.isBotTurn())return;
    eng.botStep();
  },eng.botDelay||560);
}

export {render,scheduleBot};
