(function(G){
'use strict';
const DIR=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const RAYS=Array.from({length:64},(_,i)=>DIR.map(([dr,dc])=>{let r=(i>>3)+dr,c=i%8+dc,a=[];while(r>=0&&r<8&&c>=0&&c<8){a.push(r*8+c);r+=dr;c+=dc}return a}).filter(a=>a.length>=2));
const CORNERS=new Set([0,7,56,63]);
const W=[120,-28,12,5,5,12,-28,120,-28,-48,-5,-4,-4,-5,-48,-28,12,-5,7,3,3,7,-5,12,5,-4,3,1,1,3,-4,5,5,-4,3,1,1,3,-4,5,12,-5,7,3,3,7,-5,12,-28,-48,-5,-4,-4,-5,-48,-28,120,-28,12,5,5,12,-28,120];
function initial(){let b=Array(64).fill(0);b[27]=b[36]=-1;b[28]=b[35]=1;return b}
function flips(b,i,p){if(b[i]!==0)return [];let out=[];for(const ray of RAYS[i]){let k=0;while(k<ray.length&&b[ray[k]]===-p)k++;if(k>0&&k<ray.length&&b[ray[k]]===p)for(let j=0;j<k;j++)out.push(ray[j])}return out}
function moves(b,p){const out=[];for(let i=0;i<64;i++)if(!b[i]){const f=flips(b,i,p);if(f.length)out.push({i,f})}return out}
function play(b,m,p){const n=b.slice();n[m.i]=p;for(const i of m.f)n[i]=p;return n}
function count(b){let black=0,white=0;for(const x of b){if(x===1)black++;if(x===-1)white++}return {black,white}}
function after(b,p){if(moves(b,-p).length)return {turn:-p,pass:0,done:false};if(moves(b,p).length)return {turn:p,pass:-p,done:false};return {turn:p,pass:0,done:true}}
function random(xs,rng){return xs[Math.floor(rng()*xs.length)]}
function cpu(b,p,level,rng=Math.random,budget=280){
 let ms=moves(b,p);if(!ms.length)return null;if(ms.length===1)return random(ms,rng);
 if(level===0){
   // Give beginners opportunities to learn why corners matter.
   const nonCorners=ms.filter(m=>!CORNERS.has(m.i));
   if(!nonCorners.length)return random(ms,rng);
   const opensCorner=nonCorners.filter(m=>moves(play(b,m,p),-p).some(next=>CORNERS.has(next.i)));
   if(opensCorner.length&&rng()<2/3)return random(opensCorner,rng);
   return random(nonCorners,rng);
 }
 if(level===1){const best=Math.max(...ms.map(m=>m.f.length));return random(ms.filter(m=>m.f.length===best),rng)}
 function immediate(m){const next=play(b,m,p);return W[m.i]*2-6*moves(next,-p).length+(m.f.length*.35)}
 ms.sort((a,z)=>immediate(z)-immediate(a));if(level===2)return ms[0];
 let answer=ms[0],nodes=0,expired=false;const end=Date.now()+budget,empty=b.filter(x=>!x).length;
 function search(board,side,depth,lo,hi){
   if((++nodes&63)===0&&Date.now()>end){expired=true;return 0}
   const opts=moves(board,side);if(!opts.length){
     if(moves(board,-side).length)return -search(board,-side,depth,-hi,-lo);
     const raw=board.reduce((sum,x)=>sum+x,0)*side;return Math.sign(raw)*100000+raw;
   }
   if(!depth){let raw=0,ps=0;for(let i=0;i<64;i++){raw+=board[i];ps+=board[i]*W[i]}const filled=board.filter(Boolean).length;return side*(ps+raw*(filled>52?4:-.6))+7*(opts.length-moves(board,-side).length)}
   opts.sort((a,z)=>W[z.i]-W[a.i]);let val=-Infinity;
   for(const m of opts){const v=-search(play(board,m,side),-side,depth-1,-hi,-lo);if(expired)return 0;if(v>val)val=v;if(v>lo)lo=v;if(lo>=hi)break}return val;
 }
 const max=level===3?3:(empty<=11?empty:6);
 for(let d=2;d<=max;d++){
   if(Date.now()>end)break;
   let best=-Infinity,candidate=answer;
   const ordered=[answer,...ms.filter(m=>m!==answer)];
   for(const m of ordered){
     const val=-search(play(b,m,p),-p,d-1,-Infinity,-best);
     if(expired)break;
     if(val>best){best=val;candidate=m}
   }
   if(expired)break;answer=candidate;
 }
 return answer;
}
G.Reversi={initial,flips,moves,play,count,after,cpu};
})(globalThis);
