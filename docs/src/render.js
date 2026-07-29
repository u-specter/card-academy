import {S,ENGINES} from './app.js';
import {hubHTML,academyHTML,modalHTML} from './screens.js';

const app=document.getElementById('app');

function render(){
  let html='';
  if(S.screen==='hub')html=hubHTML();
  else if(S.screen==='academy')html=academyHTML();
  else if(S.screen==='game')html=ENGINES[S.activeGame].html();
  app.innerHTML=html+modalHTML();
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
