'use strict';
const E=Reversi,$=id=>document.getElementById(id),key='ouchi-othello-v1',saveVersion=2;
let cloudSync=null;
const activeSeries=id=>id==='fukashigi'?'yoshi':typeof id==='string'&&Object.hasOwn(SERIES,id)?id:'all';
let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
let owned=saved.owned&&typeof saved.owned==='object'?{...saved.owned}:{};
if(!saved.version&&owned.kirby){if(owned.kirby>1)owned.kirby--;else delete owned.kirby;}
let targetCard=ACTIVE_CARDS.some(c=>c.id===saved.targetCard&&!owned[c.id])?saved.targetCard:null;
let hint=saved.hint!==false,coach=saved.coach===true,localCoach=saved.localCoach!==false,screen='play',dexSeries='all',rewardSeries=activeSeries(saved.rewardSeries),timer=0,animate=[],modal=$('modal');
function fresh(mode='solo',level=0){return {mode,level,b:E.initial(),turn:1,last:-1,pass:0,done:false,rewards:[],pendingRewards:0,history:[]}}
let s=saved.game&&Array.isArray(saved.game.b)&&saved.game.b.length===64&&Array.isArray(saved.game.history)?saved.game:fresh();
// Older saves only retain the last match's rewards, not the full acquisition history.
const ownedIds=ids=>[...new Set(Array.isArray(ids)?ids:[])].filter(id=>owned[id]&&card(id));
let recent=ownedIds(saved.recent??(Array.isArray(s.rewards)?s.rewards.slice().reverse():[]));
let newCards=new Set(ownedIds(saved.newCards??recent));
let normalGame=null,practiceGame=null,normalOptions=null;
const practicing=()=>normalGame!==null;
function store(){if(practicing())return;try{localStorage.setItem(key,JSON.stringify({version:saveVersion,owned,recent,newCards:[...newCards],hint,coach,localCoach,rewardSeries,targetCard,game:s}));cloudSync?.changed()}catch{}}
function color(p){return p===1?'くろ':'しろ'}
function human(){return s.mode==='local'||s.turn===1}
function coordinate(i){return 'ABCDEFGH'[i%8]+((i>>3)+1)}
function card(id){return CARDS.find(c=>c.id===id)}
function remaining(series='all'){return ACTIVE_CARDS.filter(c=>!owned[c.id]&&(series==='all'||c.series===series))}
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
 const n=ACTIVE_CARDS.filter(c=>owned[c.id]).length;$('nav-count').textContent=n+'/'+ACTIVE_CARDS.length;$('dex-count').textContent=n+' / '+ACTIVE_CARDS.length;
 renderNewBadge();if(screen==='collection')renderDex();
}
function show(which){screen=which;$('dex-shortcuts').hidden=which!=='collection';document.body.classList.toggle('on-dex',which==='collection');$('game').hidden=which!=='play';$('collection').hidden=which!=='collection';for(const [k,id] of [['play','play-tab'],['collection','collect-tab']]){$(id).classList.toggle('active',k===screen);$(id).setAttribute('aria-pressed',k===screen)}render()}
// Show the art, not the photographed reference page or its printed copy.
const photoCrop = c => {
 if(c.id==='dkb-snake-form')return {view:'20 112 670 577',w:1280,h:720};
 if(c.id==='fukashigi-jelly')return {view:'37 63 70 41',w:240,h:133,
  outline:'M41 83 C40 78 42 77 49 76 L55 75 C58 73 58 70 62 69 C64 65 67 65 70 67 C73 65 78 66 80 70 C83 72 85 74 91 76 C99 77 103 79 103 85 L103 94 C103 98 98 100 92 100 L49 100 C43 99 39 97 39 93 Z'};
 if(c.pack==='fukashigi'&&c.mystery){
  const boxes={
   'trail-snail':'37 59 67 45',net:'35 53 70 48',goonie:'38 51 67 49','bird-family':'44 56 58 48',
   fish:'41 52 65 49',band:'39 53 67 48',mimic:'42 53 62 47',rollbug:'36 57 71 44',
   longworm:'34 48 72 53',stickkygoo:'42 39 59 59',dirtfish:'43 47 60 53',
   billeau:'37 52 67 50',boneburrow:'35 56 73 47',piranha:'40 51 63 55',seed:'33 58 75 43',
   'water-spout':'39 45 67 57',leaf:'35 49 70 53',spintop:'39 55 66 47',gobbobble:'37 52 70 48'
  };
  const view=boxes[c.id.slice('fukashigi-'.length)];
  if(view)return {view,w:240,h:134};
 }
 if(/^splat-coop-0[1-4]$/.test(c.id))return {view:'16 18 265 143',w:300,h:292};
 if(/^splat-\d{2}$/.test(c.id))return {view:'16 16 215 217',w:249,h:300};
 return null;
};
let pictureSerial=0;
function portraitSvg(c, cls, accessible=false){
 const crop=photoCrop(c);
 if(!crop)return '';
 const attrs=accessible?' role="img" aria-label="'+c.name+'"':' aria-hidden="true"';
 const id='photo-clip-'+(++pictureSerial);
 return '<svg class="'+cls+'" viewBox="'+crop.view+'"'+attrs+' xmlns="http://www.w3.org/2000/svg">'+
  (crop.outline?'<defs><clipPath id="'+id+'"><path d="'+crop.outline+'"/></clipPath></defs>':'')+
  '<image width="'+crop.w+'" height="'+crop.h+'" href="'+c.img+'"'+(crop.outline?' clip-path="url(#'+id+')"':'')+'/></svg>';
}
function cardPicture(c){
 const photo=portraitSvg(c,'pic');
 if(photo)return photo;
 if(c.pack==='fukashigi'&&c.mystery){
  return '<svg class="pic" viewBox="34 45 72 62" aria-hidden="true"><image width="240" height="134" href="'+c.img+'"/></svg>';
 }
 return '<img class="pic" loading="lazy" src="'+c.img+'" alt="">';
}
function detailPicture(c){
 const art=portraitSvg(c,'detail-photo',true);
 return '<div class="portrait-stage">'+(art||'<img class="detail-photo" src="'+c.img+'" alt="'+c.name+'">')+'</div>';
}
function cardHTML(c,revealed,showNew=false){
 const [name,a,t]=SERIES[c.series],isNew=revealed&&showNew&&newCards.has(c.id);
 return '<button class="card'+(revealed?(isNew?' is-new':''):' locked'+(targetCard===c.id?' targeted':''))+'" data-card="'+c.id+'" style="--accent:'+a+';--tint:'+t+'" '+(revealed?'':'aria-label="まだ あっていない カード"')+'><span class="rarity">'+name+'</span>'+(revealed?cardPicture(c):(c.mystery?'<span class="unknown" aria-hidden="true">?</span>':'<img class="pic silhouette'+(c.shadow?' custom':'')+'" loading="lazy" src="'+(c.shadow||c.img)+'" alt="">'))+(isNew?'<span class="card-new">NEW</span>':'')+'<span class="card-name">'+(revealed?c.name:targetCard===c.id?'★ ねらい中':'？？？')+'</span></button>';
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
const primary=['mario','poke','kirby','splat','forest','pikmin','yoshi'];
const shelfHeading=(label,list)=>'<h4>'+label+'　'+list.filter(c=>owned[c.id]).length+'/'+list.length+'</h4>';
const tiles=list=>'<div class="cards">'+list.map(c=>cardHTML(c,!!owned[c.id],true)).join('')+'</div>';
function deckTiles(id,list){
 if(id==='yoshi'){
   const book=list.filter(c=>c.pack==='fukashigi'),classic=list.filter(c=>c.pack==='classic-yoshi');
   return shelfHeading('ヨッシーとフカシギの図鑑',book)+'<p class="eyebrow">生き物の名前は、このカード用の よび名だよ。</p>'+tiles(book)+shelfHeading('歴代ヨッシー',classic)+tiles(classic);
 }
 if(id==='kirby'){
   return [['star','スターアライズ'],['discovery','ディスカバリー'],['past','ほかの カービィ作品']].map(([key,label])=>{
     const picks=list.filter(c=>(c.featuredGame||'past')===key);return picks.length?shelfHeading(label,picks)+tiles(picks):'';
   }).join('');
 }
 return tiles(list);
}

function renderDex(){
 const latest=recent.slice(0,6);
 $('recent-shelf').hidden=!latest.length;
 $('recent-cards').innerHTML=latest.map(id=>cardHTML(card(id),true,true)).join('');
 cardClicks($('recent-cards'));
 const tabs=[['all','すべて'],...primary.filter(k=>SERIES[k]).map(k=>[k,SERIES[k][3]||SERIES[k][0]])];
 const other=Object.entries(SERIES).filter(([k])=>!primary.includes(k)&&ACTIVE_CARDS.some(c=>c.series===k));
 $('series-nav').innerHTML='<div class="series-tabs">'+tabs.map(([k,n])=>'<button data-series="'+k+'" aria-pressed="'+(dexSeries===k)+'">'+n+'</button>').join('')+'</div>'+(other.length?'<label class="more-series"><span>もっとみる</span><select aria-label="ほかのシリーズ" id="other-series"><option value="all">ほかの シリーズ</option>'+other.map(([k,[n]])=>'<option value="'+k+'" '+(dexSeries===k?'selected':'')+'>'+n+'</option>').join('')+'</select></label>':'');
 $('series-nav').querySelectorAll('[data-series]').forEach(b=>b.onclick=()=>{dexSeries=b.dataset.series;renderDex();$('series-nav').querySelector('[data-series="'+dexSeries+'"]')?.focus()});
 if($('other-series'))$('other-series').onchange=e=>{dexSeries=e.target.value;renderDex();$('other-series')?.focus()};
 const shop=Object.entries(SERIES).filter(([id])=>dexSeries==='all'||id===dexSeries).map(([id,[name,a]])=>{
   const list=ACTIVE_CARDS.filter(c=>c.series===id);
   return list.length?'<div class="shelf" style="--accent:'+a+'"><h3>'+name+'　'+list.filter(c=>owned[c.id]).length+'/'+list.length+'</h3>'+deckTiles(id,list)+'</div>':'';
 }).join('');
 const kept=CARDS.filter(c=>c.retired&&owned[c.id]&&(dexSeries==='all'||c.series===dexSeries));
 $('dex').innerHTML=shop+(kept.length?'<div class="shelf" style="--accent:#6a536a"><h3>前のカード　'+kept.length+'枚</h3><p class="eyebrow">前に集めたカード。今の図鑑の枚数には 入らないよ。</p>'+tiles(kept)+'</div>':'');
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
   dialog('<div style="--accent:'+a+';--tint:'+t+'"><span class="eyebrow">'+name+'</span><h2>'+c.name+'</h2>'+detailPicture(c)+'<div class="detail-section">どんなキャラ？</div><p>'+c.about+'</p>'+(c.role?'<div class="detail-section">'+(c.series==='forest'&&c.id.startsWith('forest-v-')?'島での くらし':'ゲームでの 出番')+'</div><p>'+c.role+'</p>':'')+'<div class="detail-section">とうじょうソフト</div><p>'+c.game+'</p>'+(c.credit?'<a class="detail-link" target="_blank" rel="noopener noreferrer" href="'+c.credit+'">絵の出典</a> ':'')+(c.link?'<a class="detail-link" target="_blank" rel="noopener noreferrer" href="'+c.link+'">キャラの参考ページ</a>':'')+'</div><div class="dialog-actions"><button id="detail-back">'+(back?'けっかに もどる':'とじる')+'</button></div>');
 }
 $('detail-back').onclick=back||close;
}
function showResult(){
 if(!s.done)return;s.pendingRewards=Math.min(s.pendingRewards||0,remaining().length);const {black,white}=E.count(s.b);
 dialog('<span class="eyebrow">たいせん おしまい</span><h2>'+outcome()+'</h2><p>くろ <b>'+black+'</b> まい　しろ <b>'+white+'</b> まい</p>'+((s.rewards||[]).length?'<div class="prize-title">カード '+s.rewards.length+'まい ゲット！</div>':'')+'<div class="prizes">'+(s.rewards||[]).filter(id=>card(id)).map(id=>cardHTML(card(id),true)).join('')+'</div>'+(s.pendingRewards?'<div class="bonus"><label for="bonus-series">のこり '+s.pendingRewards+'まいの シリーズを えらぼう</label><div><select id="bonus-series">'+rewardOptions()+'</select><button class="primary" id="bonus-claim">もらう</button></div></div>':practicing()?'<p>おためしモードでは カードは もらえないよ。</p>':!s.rewards.length&&!remaining().length?'<p>ずかん コンプリート！</p>':'')+'<div class="dialog-actions"><button id="result-close">とじる</button><button id="result-dex">ずかん</button>'+(s.pendingRewards?'':'<button class="primary" id="again">もういっかい</button>')+'</div>');
 cardClicks($('modal-content'),showResult);$('result-close').onclick=close;$('result-dex').onclick=()=>{close();show('collection')};if($('again'))$('again').onclick=()=>{close();reset()};if($('bonus-claim'))$('bonus-claim').onclick=claimReward;
}

function togglePractice(){
 clearTimeout(timer);animate=[];
 if(practicing()){
   practiceGame=s;s=normalGame;normalGame=null;
   ({hint,coach,localCoach}=normalOptions);normalOptions=null;cloudSync?.afterPractice();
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
 void cloudSync?.disable();clearTimeout(timer);saved={};normalGame=null;practiceGame=null;normalOptions=null;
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
const transferPrefix='OUCHI1:';
function transferCurrent(){
 const settings=practicing()?normalOptions:{hint,coach,localCoach};
 return {version:saveVersion,owned,recent,newCards:[...newCards],...settings,rewardSeries,targetCard,game:practicing()?normalGame:s};
}
function transferEncode(data){
 const bytes=new TextEncoder().encode(JSON.stringify(data));
 return transferPrefix+btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
}
function transferDecode(raw){
 const code=raw.trim().replace(/\s/g,'');
 if(!code.startsWith(transferPrefix)||code.length>65000)throw Error('format');
 const a=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(code.slice(transferPrefix.length)),b=>b.charCodeAt(0))));
 const own=o=>!!o&&Object.getPrototypeOf(o)===Object.prototype;
 const sign=n=>n===1||n===-1;
 const action=n=>n===0||sign(n);
 const position=x=>own(x)&&Array.isArray(x.b)&&x.b.length===64&&x.b.every(action)&&sign(x.turn)&&Number.isInteger(x.last)&&x.last>=-1&&x.last<64&&action(x.pass);
 const g=a?.game;
 if(!own(a)||a.version!==saveVersion||!own(a.owned)||!position(g)||!['local','solo'].includes(g.mode)||
    !Number.isInteger(g.level)||g.level<0||g.level>4||typeof g.done!=='boolean'||!Array.isArray(g.history)||g.history.length>60||!g.history.every(position)||
    !Array.isArray(g.rewards)||g.rewards.length>2||!Number.isInteger(g.pendingRewards)||g.pendingRewards<0||g.pendingRewards>2)throw Error('data');
 const imported={};
 for(const c of CARDS)if(Object.hasOwn(a.owned,c.id)&&Number.isSafeInteger(a.owned[c.id])&&a.owned[c.id]>0)imported[c.id]=a.owned[c.id];
 const ids=v=>[...new Set(Array.isArray(v)?v:[])].filter(id=>typeof id==='string'&&Object.hasOwn(imported,id));
 const kept=x=>({b:x.b,turn:x.turn,last:x.last,pass:x.pass});
 return {version:saveVersion,owned:imported,recent:ids(a.recent),newCards:ids(a.newCards),hint:a.hint!==false,
  coach:a.coach===true,localCoach:a.localCoach!==false,rewardSeries:activeSeries(a.rewardSeries),
  targetCard:typeof a.targetCard==='string'&&ACTIVE_CARDS.some(c=>c.id===a.targetCard)?a.targetCard:null,
  game:{...kept(g),mode:g.mode,level:g.level,done:g.done,history:g.history.map(kept),rewards:ids(g.rewards),pendingRewards:g.done?g.pendingRewards:0}};
}
function transferHasMatch(g){return g.done||g.history.length>0||g.last>=0;}
function transferMerge(current,incoming){
 const keepMatch=transferHasMatch(current.game),keepPrefs=keepMatch||Object.keys(current.owned).length>0;
 const milestone=keepPrefs?current:incoming,base=keepMatch?current.game:incoming.game,union={...current.owned};
 for(const [id,n] of Object.entries(incoming.owned))union[id]=Math.max(union[id]||0,n);
 const distinct=(a,b)=>[...new Set([...a,...b])].filter(id=>union[id]&&card(id));
 const incomingNew=incoming.newCards.filter(id=>!current.owned[id]);
 return {...milestone,owned:union,recent:distinct(current.recent,incoming.recent),newCards:distinct(current.newCards,incomingNew),
  targetCard:union[milestone.targetCard]?null:milestone.targetCard,game:base};
}
function transferMenu(){
 dialog('<h2>セーブの ひきつぎ</h2><p>もとの画面で コードを コピーして、あたらしい画面に はりつけてね。</p><label for="transfer-code">ひきつぎコード</label><textarea id="transfer-code" rows="3" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" style="box-sizing:border-box;width:100%;font-size:16px"></textarea><p id="transfer-status" role="status" aria-live="polite"></p><div class="dialog-actions"><button id="transfer-copy">コードを コピー</button><button class="primary" id="transfer-check">コードを よみこむ</button><button id="transfer-close">とじる</button></div>');
 const field=$('transfer-code'),status=$('transfer-status'),check=$('transfer-check');
 let pending=null;
 const clear=()=>{pending=null;check.textContent='コードを よみこむ';};
 field.oninput=()=>{clear();status.textContent='';};
 $('transfer-close').onclick=close;
 $('transfer-copy').onclick=async()=>{
  clear();
  field.value=transferEncode(transferCurrent());field.focus();field.select();field.setSelectionRange(0,field.value.length);
  let copied=false;try{await navigator.clipboard.writeText(field.value);copied=true;}catch{}
  status.textContent=copied?'コピーできたよ。':'せんたくしたコードを コピーしてね。';
 };
 check.onclick=()=>{
  if(practicing()){status.textContent='おためしモードを おわってから よみこんでね。';return;}
  const value=field.value;
  if(!pending||pending.value!==value){
   try{pending={value,save:transferDecode(value)};}catch{clear();status.textContent='コードを よめなかったよ。ぜんぶ コピーしたか みてね。';return;}
   const n=Object.keys(pending.save.owned).filter(id=>!owned[id]).length;
   status.textContent='ふえるカード：'+n+'まい。'+(transferHasMatch(s)?'いまの たいせんは そのまま。':'たいせんの つづきも ひきつぐよ。')+' よければ もういちど おしてね。';
   check.textContent='ひきつぐ';return;
  }
  const next=transferMerge(transferCurrent(),pending.save);
  try{localStorage.setItem(key,JSON.stringify(next));}
  catch{status.textContent='この画面では セーブできなかったよ。';return;}
  clearTimeout(timer);saved=next;owned=next.owned;recent=next.recent;newCards=new Set(next.newCards);
  ({hint,coach,localCoach,rewardSeries,targetCard}=next);
  s=next.game;practiceGame=null;animate=[];adviceCache=null;
  clear();field.value='';status.textContent='ひきつぎできたよ。カード '+Object.keys(owned).length+'まい。';
  render();scheduleCpu();cloudSync?.changed();
 };
}
function cloudMenu(){
 if(!cloudSync)return;
 dialog('<h2>ずかんを 同期</h2><p>２台で 同じGoogleアカウントを つかうと、カードが ひとつの ずかんに まとまるよ。たいせんの つづきは この端末だけ。</p><p id="cloud-status" role="status"></p><div class="dialog-actions"><button class="primary" id="cloud-on">Googleで 同期を はじめる</button><button id="cloud-off">この端末の 同期を やめる</button><button id="cloud-close">とじる</button></div>');
 $('cloud-status').textContent=cloudSync.status();
 const cloudOn=$('cloud-on');
 cloudOn.hidden=cloudSync.active();
 cloudOn.disabled=true;
 cloudSync.prepare().then(ready=>{if(cloudOn.isConnected)cloudOn.disabled=!ready;});
 $('cloud-off').hidden=!cloudSync.active();
 $('cloud-on').onclick=async()=>{await cloudSync.enable();if($('cloud-on')){$('cloud-on').hidden=cloudSync.active();$('cloud-off').hidden=!cloudSync.active();}};
 $('cloud-off').onclick=async()=>{await cloudSync.disable();if($('cloud-on')){$('cloud-on').hidden=false;$('cloud-off').hidden=true;}};
 $('cloud-close').onclick=close;
}
function applyCloudCards(ids){
 if(practicing())return;
 const add=ids.filter(id=>!Object.hasOwn(owned,id)&&card(id));
 if(!add.length)return;
 try{
  const next={...owned};for(const id of add)next[id]=1;
  const nextRecent=[...new Set([...add,...recent])],nextNew=new Set([...newCards,...add]);
  const nextTarget=next[targetCard]?null:targetCard;
  localStorage.setItem(key,JSON.stringify({...transferCurrent(),owned:next,recent:nextRecent,newCards:[...nextNew],targetCard:nextTarget}));
  owned=next;recent=nextRecent;newCards=nextNew;targetCard=nextTarget;render();
 }catch{}
}
cloudSync=window.OuchiCollectionSync?.connect({collectLocal:()=>Object.keys(owned).filter(id=>owned[id]&&card(id)),known:id=>!!card(id),mergeLocal:applyCloudCards})||null;
$('settings').onclick=()=>{
 dialog('<h2>せってい</h2><p>おうちオセロ '+$('version').textContent+'</p><p>ホーム画面で つづけるときは、ひきつぎを えらんでね。</p><div class="dialog-actions"><button class="primary" id="settings-transfer">セーブの ひきつぎ</button><button id="settings-close">とじる</button><button class="danger" id="settings-reset">セーブを リセット</button></div>');
 $('settings-close').onclick=close;$('settings-transfer').onclick=transferMenu;$('settings-reset').onclick=resetGate;
 if(cloudSync){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='ずかんを 同期';b.onclick=cloudMenu;$('settings-transfer').before(b);}
};
// Any other open tab on this URL drops its old in-memory game after a full reset.
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue===null){clearTimeout(timer);location.reload();}});
$('solo').onclick=()=>change('solo',s.level);$('local').onclick=()=>change('local',s.level);$('level').onchange=e=>change('solo',Number(e.target.value));
$('dex-play').onclick=()=>{
 show('play');
 window.scrollTo({top:0,behavior:'instant'});
 $('play-tab').focus({preventScroll:true});
};
$('dex-top').onclick=()=>{
 $('collect-tab').focus({preventScroll:true});
 document.querySelector('.top').scrollIntoView({block:'start',behavior:'instant'});
 requestAnimationFrame(()=>window.scrollTo(0,0));
};
$('play-tab').onclick=()=>show('play');$('collect-tab').onclick=()=>show('collection');$('undo').onclick=undo;$('result').onclick=showResult;
$('restart').onclick=()=>{if(s.done||!s.history.length){reset();return}dialog('<h2>はじめから やりなおす？</h2><p>いまの たいせんは リセットされるよ。ずかんは そのまま。</p><div class="dialog-actions"><button id="continue">つづける</button><button class="primary" id="try-again">やりなおす</button></div>');$('continue').onclick=close;$('try-again').onclick=()=>{close();reset()}};
$('clear-target').onclick=()=>{targetCard=null;store();render()};$('reward-series').onchange=e=>{rewardSeries=e.target.value;if(targetCard&&card(targetCard).series!==rewardSeries)targetCard=null;store();render()};$('hint').onchange=e=>{hint=e.target.checked;store();render()};$('coach').onchange=e=>{if(s.mode==='local')localCoach=e.target.checked;else coach=e.target.checked;store();render()};
$('help').onclick=()=>{dialog('<h2>あそびかた</h2><ul><li>くろから スタート。あいての いしを はさむと ひっくりかえるよ。</li><li>おける ばしょが なければ パス。ふたりとも おけなくなったら おしまい。</li><li>さいごに いしの かずが おおいほうの かち。</li><li>さいごまで あそぶと カード１まい。ふたり対戦は どちらが かっても ２まい。ひとり対戦は CPUに かつと ２まい。おためしは カードなし。</li><li>ずかんの シルエットから、ほしい カードを １まい ねらえるよ。</li><li>さいきん ゲットした カードは、ずかんの いちばん上。カードを 開くと NEW が 消えるよ。</li></ul><div class="dialog-actions"><button class="primary" id="help-close">わかった！</button></div>');$('help-close').onclick=close};
render();scheduleCpu();
if(saved.version!==saveVersion)store();

