'use strict';
const E=Reversi,$=id=>document.getElementById(id),key='ouchi-othello-v1',saveVersion=2;
let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
let owned=saved.owned&&typeof saved.owned==='object'?{...saved.owned}:{};
if(!saved.version&&owned.kirby){if(owned.kirby>1)owned.kirby--;else delete owned.kirby;}
let targetCard=CARDS.some(c=>c.id===saved.targetCard&&!owned[c.id])?saved.targetCard:null;
let hint=saved.hint!==false,coach=saved.coach===true,localCoach=saved.localCoach!==false,screen='play',dexSeries='all',rewardSeries=(SERIES[saved.rewardSeries]?saved.rewardSeries:'all'),timer=0,animate=[],modal=$('modal');
function fresh(mode='solo',level=0){return {mode,level,b:E.initial(),turn:1,last:-1,pass:0,done:false,rewards:[],pendingRewards:0,history:[]}}
let s=saved.game&&Array.isArray(saved.game.b)&&saved.game.b.length===64&&Array.isArray(saved.game.history)?saved.game:fresh();
// Older saves only retain the last match's rewards, not the full acquisition history.
const ownedIds=ids=>[...new Set(Array.isArray(ids)?ids:[])].filter(id=>owned[id]&&card(id));
let recent=ownedIds(saved.recent??(Array.isArray(s.rewards)?s.rewards.slice().reverse():[]));
let newCards=new Set(ownedIds(saved.newCards??recent));
let normalGame=null,practiceGame=null,normalOptions=null;
const practicing=()=>normalGame!==null;
function store(){if(practicing())return;try{localStorage.setItem(key,JSON.stringify({version:saveVersion,owned,recent,newCards:[...newCards],hint,coach,localCoach,rewardSeries,targetCard,game:s}))}catch{}}
function color(p){return p===1?'くろ':'しろ'}
function human(){return s.mode==='local'||s.turn===1}
function coordinate(i){return 'ABCDEFGH'[i%8]+((i>>3)+1)}
function card(id){return CARDS.find(c=>c.id===id)}
function remaining(series='all'){return CARDS.filter(c=>!owned[c.id]&&(series==='all'||c.series===series))}
function collect(id){
 owned[id]=1;recent=[id,...recent.filter(other=>other!==id)];newCards.add(id);
}
function renderNewBadge(){
 const badge=$('nav-new');badge.hidden=!newCards.size;
 badge.setAttribute('aria-label','新しいカード '+newCards.size+'枚');
}
function reward(series){const pool=remaining(series);const c=pool[Math.floor(Math.random()*pool.length)];if(!c)return null;collect(c.id);return c.id}
function rewardOptions(selected='all'){
 const choices=[['all','おまかせ'],...Object.entries(SERIES).map(([k,v])=>[k,v[0]])];
 return choices.map(([k,name])=>{const n=remaining(k).length;return '<option value="'+k+'" '+(selected===k?'selected ':'')+(n||k==='all'?'':'disabled')+'>'+name+(k==='all'?'':n?'（のこり '+n+'）':'（コンプリート）')+'</option>'}).join('');
}
function claimReward(){
 if(practicing()||!s.done||!s.pendingRewards)return;
 const picked=$('bonus-series').value,c=reward(picked);if(!c)return;
 s.rewards.push(c);s.pendingRewards=Math.min(s.pendingRewards-1,remaining().length);store();render();showResult();
}

let cells=Array.from({length:64},(_,i)=>{const b=document.createElement('button');b.type='button';b.dataset.index=i;b.onclick=()=>place(i);b.onkeydown=e=>{const delta={ArrowUp:-8,ArrowDown:8,ArrowLeft:-1,ArrowRight:1}[e.key];if(delta===undefined)return;const target=i+delta;if(target>=0&&target<64&&!(delta===1&&i%8===7)&&!(delta===-1&&i%8===0)){e.preventDefault();cells[target].focus()}};$('board').append(b);return b});
function place(i){
 if(s.done||!human())return;
 const m=E.moves(s.b,s.turn).find(m=>m.i===i);if(m)apply(m);else{if(!s.b[i])$('status').textContent='あいての いしを はさめる ばしょに おいてね'}
}
function apply(m){
 const p=s.turn;s.history.push({b:s.b.slice(),turn:p,last:s.last,pass:s.pass});s.b=E.play(s.b,m,p);s.last=m.i;animate=m.f;Object.assign(s,E.after(s.b,p));
 if(s.done&&practicing()){render();if(screen==='play')showResult();return;}
 if(s.done){
   const c=E.count(s.b),goal=(s.mode==='local'?c.black!==c.white:c.black>c.white)?2:1;
   s.rewards=[];
   const intended=targetCard&&card(targetCard);if(intended&&!owned[intended.id]){collect(intended.id);s.rewards.push(intended.id);targetCard=null}
   while(s.rewards.length<goal){const id=reward(rewardSeries);if(!id)break;s.rewards.push(id)}
   s.pendingRewards=Math.min(goal-s.rewards.length,remaining().length);
   store();render();if(screen==='play')showResult();return;
 }
 store();render();scheduleCpu();
}
function scheduleCpu(){
 clearTimeout(timer);if(s.done||human())return;
 timer=setTimeout(()=>{if(s.done||human())return;const m=E.cpu(s.b,s.turn,s.level);if(m)apply(m)},s.pass?850:290);
}
function reset(mode=s.mode,level=s.level){
 if(s.done&&s.pendingRewards){showResult();return}if(!practicing()&&rewardSeries!=='all'&&!remaining(rewardSeries).length)rewardSeries='all';clearTimeout(timer);s=fresh(mode,level);animate=[];store();render();scheduleCpu();
}
function change(mode,level){
 if(mode===s.mode&&level===s.level){render();return}
 if(s.history.length&&!s.done){
   render();dialog('<h2>あたらしく はじめる？</h2><p>いまの たいせんは おわりになるよ。</p><div class="dialog-actions"><button id="cancel">つづける</button><button class="primary" id="yes">はじめる</button></div>');
   $('cancel').onclick=close;$('yes').onclick=()=>{close();reset(mode,level)};return;
 }
 reset(mode,level);
}
function undo(){
 if(s.done||!s.history.length)return;clearTimeout(timer);
 let previous=s.history.pop();while(s.mode==='solo'&&previous.turn!==1&&s.history.length)previous=s.history.pop();
 Object.assign(s,previous);animate=[];store();render();scheduleCpu();
}
function outcome(){
 const {black,white}=E.count(s.b);
 if(black===white)return 'ひきわけ！';
 if(s.mode==='local')return (black>white?'くろ':'しろ')+'の かち！';
 return black>white?'やった！ きみの かち！':'CPUの かち！';
}
const corners=new Set([0,7,56,63]);let adviceCache=null;
function suggest(opts){
 if(!opts.length)return null;
 if(adviceCache?.board===s.b)return adviceCache;
 const m=opts.find(m=>corners.has(m.i))||E.cpu(s.b,s.turn,3,Math.random,75);
 const next=E.moves(E.play(s.b,m,s.turn),-s.turn);
 const otherGivesCorner=opts.some(o=>o.i!==m.i&&E.moves(E.play(s.b,o,s.turn),-s.turn).some(k=>corners.has(k.i)));
 const reason=corners.has(m.i)?'角の 石は、もう ひっくり返されないよ。':
   !next.length?'ここに おくと、あいては パスになるよ。':
   !next.some(k=>corners.has(k.i))&&otherGivesCorner?'あいてに すぐ 角を とられない手だよ。':
   next.length<=3?'あいてが 次に おけるのは '+next.length+'かしょ。えらべる場所を へらす手だよ。':
   '何手か 先を よんで えらんだよ。ちがう手を ためしても OK！';
 adviceCache={board:s.b,i:m.i,reason};return adviceCache;
}
function render(){
 const c=E.count(s.b),myTurn=human(),opts=myTurn&&!s.done?E.moves(s.b,s.turn):[],legal=new Set(opts.map(m=>m.i));
 const localMode=s.mode==='local';
 const a=(localMode?localCoach&&s.turn===1:coach)?suggest(opts):null;
 $('lesson').hidden=!a;if(a)$('lesson').textContent=(localMode?'くろの おすすめ　':'')+'★ '+coordinate(a.i)+'　'+a.reason;
 $('coach').checked=localMode?localCoach:coach;$('coach-label').textContent=localMode?'くろの おすすめの手':'おすすめの手と そのわけ';
 $('black').textContent=c.black;$('white').textContent=c.white;
 $('black-label').textContent=s.mode==='solo'?'あなた':'くろ';$('white-label').textContent=s.mode==='solo'?'CPU':'しろ';
 $('score-black').classList.toggle('active',!s.done&&s.turn===1);$('score-white').classList.toggle('active',!s.done&&s.turn===-1);
 const turnLabel=s.mode==='solo'?(myTurn?'きみ（くろ）の ばん':'CPUが かんがえちゅう…'):color(s.turn)+'の ばん';
 $('status').textContent=s.done?outcome():(s.pass?color(s.pass)+'は パス。':'')+turnLabel;
 $('solo').setAttribute('aria-pressed',s.mode==='solo');$('local').setAttribute('aria-pressed',s.mode==='local');
 const practice=practicing();
 $('practice-toggle').setAttribute('aria-pressed',practice);
 $('practice-toggle').textContent=practice?'ふつうの対戦に もどる':'おためしモード';
 $('practice-note').hidden=!practice;
 $('reward-choice').hidden=practice;
 $('target-strip').hidden=practice||!targetCard||s.done;
 $('result').textContent=practice?'たいせんの けっか':'たいせんの けっか・カード';
 $('reward-series').innerHTML=rewardOptions(rewardSeries);$('reward-series').disabled=s.done||!remaining().length;
 $('level-wrap').hidden=s.mode!=='solo';$('level').value=s.level;$('hint').checked=hint;$('undo').disabled=s.done||!s.history.length;$('result').hidden=!s.done;
 cells.forEach((b,i)=>{
   const x=s.b[i],can=legal.has(i);
   b.className='cell'+(((i>>3)+i)%2?' shade':'')+(i===s.last?' last':'')+(hint&&can?' hint':'')+(animate.includes(i)?' flipped':'')+(a?.i===i?' suggest':'');
   b.setAttribute('aria-disabled',String(!can));
   b.setAttribute('aria-label',coordinate(i)+' '+(x?color(x):can?'おける':'あき')+(a?.i===i?' おすすめ':''));
   const want=x===1?'disc black':'disc white';
   if(x){if(!b.firstChild){const d=document.createElement('span');d.className=want;b.replaceChildren(d)}else b.firstChild.className=want}else if(b.firstChild)b.replaceChildren();
 });
 animate=[];
 const n=CARDS.filter(c=>owned[c.id]).length;$('nav-count').textContent=n+'/'+CARDS.length;$('dex-count').textContent=n+' / '+CARDS.length;
 renderNewBadge();if(screen==='collection')renderDex();
}
function show(which){screen=which;$('game').hidden=which!=='play';$('collection').hidden=which!=='collection';for(const [k,id] of [['play','play-tab'],['collection','collect-tab']]){$(id).classList.toggle('active',k===screen);$(id).setAttribute('aria-pressed',k===screen)}render()}
function cardHTML(c,revealed,showNew=false){
 const [name,a,t]=SERIES[c.series],isNew=revealed&&showNew&&newCards.has(c.id);
 return '<button class="card'+(revealed?(isNew?' is-new':''):' locked'+(targetCard===c.id?' targeted':''))+'" data-card="'+c.id+'" style="--accent:'+a+';--tint:'+t+'" '+(revealed?'':'aria-label="まだ あっていない カード"')+'><span class="rarity">'+name+'</span>'+(revealed?'<img class="pic" loading="lazy" src="'+c.img+'" alt="">':(c.mystery?'<span class="unknown" aria-hidden="true">?</span>':'<img class="pic silhouette'+(c.shadow?' custom':'')+'" loading="lazy" src="'+(c.shadow||c.img)+'" alt="">'))+(isNew?'<span class="card-new">NEW</span>':'')+'<span class="card-name">'+(revealed?c.name:targetCard===c.id?'★ ねらい中':'？？？')+'</span></button>';
}
function cardClicks(el,back){el.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{
 const id=b.dataset.card;detail(card(id),back);
 if(!back&&!practicing()&&newCards.delete(id)){
   store();renderNewBadge();
   // Update both cards in place so closing the dialog can restore keyboard focus.
   for(const tile of $('collection').querySelectorAll('[data-card="'+id+'"]')){
     tile.classList.remove('is-new');tile.querySelector('.card-new')?.remove();
   }
 }
})}
const primary=['mario','poke','kirby','splat','forest'];
function renderDex(){
 const latest=recent.slice(0,6);
 $('recent-shelf').hidden=!latest.length;
 $('recent-cards').innerHTML=latest.map(id=>cardHTML(card(id),true,true)).join('');
 cardClicks($('recent-cards'));
 const tabs=[['all','すべて'],...primary.filter(k=>SERIES[k]).map(k=>[k,SERIES[k][3]||SERIES[k][0]])];
 const other=Object.entries(SERIES).filter(([k])=>!primary.includes(k)&&CARDS.some(c=>c.series===k));
 $('series-nav').innerHTML='<div class="series-tabs">'+tabs.map(([k,n])=>'<button data-series="'+k+'" aria-pressed="'+(dexSeries===k)+'">'+n+'</button>').join('')+'</div>'+(other.length?'<label class="more-series"><span>もっとみる</span><select aria-label="ほかのシリーズ" id="other-series"><option value="all">ほかの シリーズ</option>'+other.map(([k,[n]])=>'<option value="'+k+'" '+(dexSeries===k?'selected':'')+'>'+n+'</option>').join('')+'</select></label>':'');
 $('series-nav').querySelectorAll('[data-series]').forEach(b=>b.onclick=()=>{dexSeries=b.dataset.series;renderDex();$('series-nav').querySelector('[data-series="'+dexSeries+'"]')?.focus()});
 if($('other-series'))$('other-series').onchange=e=>{dexSeries=e.target.value;renderDex();$('other-series')?.focus()};
 $('dex').innerHTML=Object.entries(SERIES).filter(([id])=>dexSeries==='all'||id===dexSeries).map(([id,[name,a]])=>{const list=CARDS.filter(c=>c.series===id);return list.length?'<div class="shelf" style="--accent:'+a+'"><h3>'+name+'　'+list.filter(c=>owned[c.id]).length+'/'+list.length+'</h3><div class="cards">'+list.map(c=>cardHTML(c,!!owned[c.id],true)).join('')+'</div></div>':''}).join('');
 cardClicks($('dex'));
}
function dialog(html){$('modal-content').innerHTML=html;if(!modal.open)modal.showModal()}
function close(){modal.close()}
function detail(c,back){
 if(!owned[c.id]){
   const [name,a,t]=SERIES[c.series];
   dialog('<div style="--accent:'+a+';--tint:'+t+'"><span class="eyebrow">'+name+'</span><h2>だれの シルエット？</h2><div class="shadow-panel">'+(c.mystery?'<span class="unknown">?</span>':'<img class="silhouette'+(c.shadow?' custom':'')+'" src="'+(c.shadow||c.img)+'" alt="">')+'</div><p>「ねらう」にすると、つぎに ふつうの対戦を さいごまで あそんだとき、このカードが もらえるよ。</p></div><div class="dialog-actions"><button id="detail-back">とじる</button><button class="primary" id="pick-target">'+(targetCard===c.id?'ねらいを はずす':'このカードを ねらう')+'</button></div>');
   $('pick-target').onclick=()=>{if(practicing())togglePractice();if(targetCard===c.id){targetCard=null}else{targetCard=c.id;rewardSeries=c.series}store();close();show('play')};
 }else{
   const [name,a,t]=SERIES[c.series];
   dialog('<div style="--accent:'+a+';--tint:'+t+'"><span class="eyebrow">'+name+'</span><h2>'+c.name+'</h2><img class="detail-art" src="'+c.img+'" alt="'+c.name+'"><div class="detail-section">どんなキャラ？</div><p>'+c.about+'</p>'+(c.role?'<div class="detail-section">'+(c.series==='forest'&&c.id.startsWith('forest-v-')?'島での くらし':'ゲームでの 出番')+'</div><p>'+c.role+'</p>':'')+'<div class="detail-section">とうじょうソフト</div><p>'+c.game+'</p>'+(c.link?'<a class="detail-link" target="_blank" rel="noopener noreferrer" href="'+c.link+'">キャラの参考ページ</a>':'')+'</div><div class="dialog-actions"><button id="detail-back">'+(back?'けっかに もどる':'とじる')+'</button></div>');
 }
 $('detail-back').onclick=back||close;
}
function showResult(){
 if(!s.done)return;const {black,white}=E.count(s.b);
 dialog('<span class="eyebrow">たいせん おしまい</span><h2>'+outcome()+'</h2><p>くろ <b>'+black+'</b> まい　しろ <b>'+white+'</b> まい</p>'+((s.rewards||[]).length?'<div class="prize-title">カード '+s.rewards.length+'まい ゲット！</div>':'')+'<div class="prizes">'+(s.rewards||[]).filter(id=>card(id)).map(id=>cardHTML(card(id),true)).join('')+'</div>'+(s.pendingRewards?'<div class="bonus"><label for="bonus-series">のこり '+s.pendingRewards+'まいの シリーズを えらぼう</label><div><select id="bonus-series">'+rewardOptions()+'</select><button class="primary" id="bonus-claim">もらう</button></div></div>':practicing()?'<p>おためしモードでは カードは もらえないよ。</p>':!s.rewards.length&&!remaining().length?'<p>ずかん コンプリート！</p>':'')+'<div class="dialog-actions"><button id="result-close">とじる</button><button id="result-dex">ずかん</button>'+(s.pendingRewards?'':'<button class="primary" id="again">もういっかい</button>')+'</div>');
 cardClicks($('modal-content'),showResult);$('result-close').onclick=close;$('result-dex').onclick=()=>{close();show('collection')};if($('again'))$('again').onclick=()=>{close();reset()};if($('bonus-claim'))$('bonus-claim').onclick=claimReward;
}

function togglePractice(){
 clearTimeout(timer);animate=[];
 if(practicing()){
   practiceGame=s;s=normalGame;normalGame=null;
   ({hint,coach,localCoach}=normalOptions);normalOptions=null;
 }else{
   normalOptions={hint,coach,localCoach};normalGame=s;s=practiceGame||fresh(s.mode,s.level);
 }
 render();scheduleCpu();
}
$('practice-toggle').onclick=togglePractice;
function resetAll(){
 // Delete only this game's data on this browser and URL, never all localStorage.
 try{localStorage.removeItem(key)}catch{
   const msg=$('reset-error');msg.textContent='このブラウザでは セーブを 消せなかったよ。';return;
 }
 clearTimeout(timer);saved={};normalGame=null;practiceGame=null;normalOptions=null;
 owned={};recent=[];newCards.clear();targetCard=null;rewardSeries='all';hint=true;coach=false;localCoach=true;dexSeries='all';
 animate=[];s=fresh();close();show('play');
}
function confirmReset(){
 dialog('<h2>本当に ぜんぶ 消す？</h2><p>集めたカード、対戦のつづき、ねらい中のカード、設定を消します。もとには もどせません。</p><p role="alert" id="reset-error"></p><div class="dialog-actions"><button id="reset-cancel" autofocus>やめる</button><button class="danger" id="reset-confirm">ぜんぶ消す</button></div>');
 $('reset-cancel').onclick=close;$('reset-confirm').onclick=resetAll;
}
function resetGate(){
 dialog('<h2>リセットの 合言葉</h2><p>このブラウザのおうちオセロのセーブだけが対象です。</p><form id="reset-gate"><label for="reset-pass">合言葉</label><input id="reset-pass" type="password" autocapitalize="off" autocomplete="off" spellcheck="false" required><p role="alert" id="reset-error"></p><div class="dialog-actions"><button id="reset-cancel" type="button">やめる</button><button class="danger" type="submit">つぎへ</button></div></form>');
 $('reset-cancel').onclick=close;$('reset-pass').focus();
 $('reset-gate').onsubmit=async e=>{
   e.preventDefault();const gate=e.currentTarget,input=$('reset-pass'),value=input.value.trim();
   // This is a local safeguard against accidental resets, not authentication.
   let hash='';try{hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('')}catch{}
   if(!gate.isConnected||!modal.open)return;
   if(hash!=='7779fb010b5335419ec027a650141e239e414153f36b2cef6abc9fe40c42afcc'){$('reset-error').textContent='合言葉が ちがうよ。';input.select();return;}
   confirmReset();
 };
}
$('settings').onclick=()=>{
 dialog('<h2>せってい</h2><p>おうちオセロ '+$('version').textContent+'</p><p>カードや対戦を最初からやり直したいときだけ使ってね。</p><div class="dialog-actions"><button id="settings-close">とじる</button><button class="danger" id="settings-reset">セーブを リセット</button></div>');
 $('settings-close').onclick=close;$('settings-reset').onclick=resetGate;
};
// Any other open tab on this URL drops its old in-memory game after a full reset.
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue===null){clearTimeout(timer);location.reload();}});
$('solo').onclick=()=>change('solo',s.level);$('local').onclick=()=>change('local',s.level);$('level').onchange=e=>change('solo',Number(e.target.value));
$('play-tab').onclick=()=>show('play');$('collect-tab').onclick=()=>show('collection');$('undo').onclick=undo;$('result').onclick=showResult;
$('restart').onclick=()=>{if(s.done||!s.history.length){reset();return}dialog('<h2>はじめから やりなおす？</h2><p>いまの たいせんは リセットされるよ。ずかんは そのまま。</p><div class="dialog-actions"><button id="continue">つづける</button><button class="primary" id="try-again">やりなおす</button></div>');$('continue').onclick=close;$('try-again').onclick=()=>{close();reset()}};
$('clear-target').onclick=()=>{targetCard=null;store();render()};$('reward-series').onchange=e=>{rewardSeries=e.target.value;if(targetCard&&card(targetCard).series!==rewardSeries)targetCard=null;store();render()};$('hint').onchange=e=>{hint=e.target.checked;store();render()};$('coach').onchange=e=>{if(s.mode==='local')localCoach=e.target.checked;else coach=e.target.checked;store();render()};
$('help').onclick=()=>{dialog('<h2>あそびかた</h2><ul><li>くろから スタート。あいての いしを はさむと ひっくりかえるよ。</li><li>おける ばしょが なければ パス。ふたりとも おけなくなったら おしまい。</li><li>さいごに いしの かずが おおいほうの かち。</li><li>さいごまで あそぶと カード１まい。ふたり対戦は どちらが かっても ２まい。ひとり対戦は CPUに かつと ２まい。おためしは カードなし。</li><li>ずかんの シルエットから、ほしい カードを １まい ねらえるよ。</li><li>さいきん ゲットした カードは、ずかんの いちばん上。カードを 開くと NEW が 消えるよ。</li></ul><div class="dialog-actions"><button class="primary" id="help-close">わかった！</button></div>');$('help-close').onclick=close};
render();scheduleCpu();
if(saved.version!==saveVersion)store();
