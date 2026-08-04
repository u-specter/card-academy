import {GAMES,GAME_IDS,ALL_PIDS} from './curriculum.js';
import {cloud} from './cloud.js';

/* ═══════════════════════ ХРАНИЛИЩЕ / ПРОФИЛЬ ═══════════════════════ */
const DEFAULTS={
  mastery:Object.fromEntries(ALL_PIDS.map(id=>[id,0])),
  stats:Object.fromEntries(GAME_IDS.map(gid=>[gid,{w:0,l:0,d:0,games:0}])),
  settings:{level:'normal',perevod:true,quizzes:true,coachOn:true,trackerOn:true,playerName:'Игрок',durakPlayers:2,kozelLevel:'normal',tysiachaLevel:'normal',buraLevel:'normal'},
};
function loadProfile(){
  try{
    const v2=localStorage.getItem('cardAcademyV2');
    if(v2){
      const d=JSON.parse(v2);
      return {
        mastery:{...structuredClone(DEFAULTS.mastery),...(d.mastery||{})},
        stats:{...structuredClone(DEFAULTS.stats),...(d.stats||{})},
        settings:{...structuredClone(DEFAULTS.settings),...(d.settings||{})},
      };
    }
    const v1=localStorage.getItem('cardAcademyV1');
    if(v1){
      const d=JSON.parse(v1);
      const out=structuredClone(DEFAULTS);
      Object.assign(out.mastery,d.mastery||{});
      if(d.stats)out.stats.durak={...out.stats.durak,...d.stats};
      Object.assign(out.settings,d.settings||{});
      return out;
    }
  }catch(e){}
  return structuredClone(DEFAULTS);
}
function profileData(){return {mastery:S.mastery,stats:S.stats,settings:S.settings};}
function saveProfile(){
  try{localStorage.setItem('cardAcademyV2',JSON.stringify(profileData()));}catch(e){}
  cloud.schedulePush(profileData());
}
function avgOf(pids){const v=pids.map(id=>S.mastery[id]);return v.reduce((a,b)=>a+b,0)/v.length;}
function avgMastery(){return avgOf(ALL_PIDS);}
function gameMastery(gid){return avgOf(GAMES[gid].principles.map(p=>p.id));}
function titleFor(a){
  if(a>=80)return 'Профи';
  if(a>=60)return 'Мастер';
  if(a>=40)return 'Игрок';
  if(a>=20)return 'Любитель';
  return 'Новичок';
}
function nextTitleAt(a){return a>=80?100:a>=60?80:a>=40?60:a>=20?40:20;}
function bumpMastery(pid,delta){
  S.mastery[pid]=Math.max(0,Math.min(100,S.mastery[pid]+delta));
}

/* ═══════════════════════ СОСТОЯНИЕ ПРИЛОЖЕНИЯ ═══════════════════════ */
const S={
  screen:'hub', // hub | academy | game
  activeGame:null,
  ...loadProfile(),
  game:null,
  ui:{target:null,hint:null,flash:null,coachOpen:false,modal:null,openPrin:null,academyGame:'durak',sel:[]},
};
function resetUI(){S.ui={...S.ui,target:null,hint:null,flash:null,coachOpen:false,modal:null,sel:[]};}

/* ═══════════════════ ОБЩИЕ МЕХАНИКИ ОБУЧЕНИЯ ═══════════════════ */
function newDeltas(gid){return Object.fromEntries(GAMES[gid].principles.map(p=>[p.id,{good:0,warn:0}]));}
function coachSay(g,m){
  g.coach.unshift(m);
  g.coach=g.coach.slice(0,10);
  if(m.pid&&g.deltas[m.pid]){
    if(m.k==='good')g.deltas[m.pid].good++;
    if(m.k==='warn')g.deltas[m.pid].warn++;
  }
}
function applyDeltasReport(g){
  const report=[];
  for(const pid of Object.keys(g.deltas)){
    const d=g.deltas[pid];
    const delta=d.good*3-d.warn*5;
    if(delta!==0){bumpMastery(pid,delta);report.push({pid,delta,good:d.good,warn:d.warn});}
  }
  g.deltas=newDeltas(S.activeGame);
  saveProfile();
  return report.sort((a,b)=>a.delta-b.delta);
}
/* единый экран итога: сдача или матч */
function showEnd(opts){
  const report=applyDeltasReport(S.game);
  S.ui.modal={type:'end',report,...opts};
}
/* ═══════════════════════════ РЕЕСТР ДВИЖКОВ ═══════════════════════════ */
const ENGINES={};


export {S,ENGINES,saveProfile,profileData,avgMastery,gameMastery,titleFor,nextTitleAt,bumpMastery,resetUI,newDeltas,coachSay,applyDeltasReport,showEnd};
