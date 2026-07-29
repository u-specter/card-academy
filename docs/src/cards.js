/* ═══════════════════════════ ОБЩЕЕ: КАРТЫ ═══════════════════════════ */
const SUITS=['♠','♥','♦','♣'];
const RL={6:'6',7:'7',8:'8',9:'9',10:'10',11:'В',12:'Д',13:'К',14:'Т'};
const RED=new Set(['♥','♦']);
const cid=c=>c.r+c.s;
const lb=c=>RL[c.r]+c.s;
const sameC=(a,b)=>a.r===b.r&&a.s===b.s;
const inList=(arr,c)=>arr.some(x=>sameC(x,c));
const rmC=(arr,c)=>{const i=arr.findIndex(x=>sameC(x,c));if(i>=0)arr.splice(i,1);};
function shuffleArr(a){for(let i=a.length-1;i>0;i--){const j=(Math.random()*(i+1))|0;[a[i],a[j]]=[a[j],a[i]];}return a;}
function buildDeck(ranks){
  const d=[];
  for(const s of SUITS)for(const r of ranks)d.push({r,s});
  return shuffleArr(d);
}


export {SUITS,RL,RED,cid,lb,sameC,inList,rmC,shuffleArr,buildDeck};
