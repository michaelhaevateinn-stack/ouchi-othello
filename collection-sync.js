'use strict';
(function(g){
 const MAX=1500, KEY='ouchi-othello-v1:sync-owner', SDK='https://www.gstatic.com/firebasejs/13.5.1/';
 function ids(value,known){
  if(!Array.isArray(value))return [];
  return [...new Set(value.filter(id=>typeof id==='string'&&id.length>0&&id.length<101&&known(id)))].slice(0,MAX);
 }
 function missing(from,against,known){
  const found=new Set(ids(against,known));
  return ids(from,known).filter(id=>!found.has(id));
 }
 function newIds(first,second,known){return ids([...ids(first,known),...ids(second,known)],known);}
 if(typeof module==='object'&&module.exports)module.exports={ids,missing,newIds,MAX};
 if(!g.document)return;
 function connect({collectLocal,known,mergeLocal}){
  const config=g.OuchiFirebaseConfig;
  if(!config?.apiKey||!config?.authDomain||!config?.projectId||!config?.appId)return null;
  let components,opening,unlisten,unwatch,docRef,remote=[],queued=false,connected=false,epoch=0,syncing=false,connectedUid='';
  let status='この端末だけで ほぞん中';
  const update=x=>{status=x;g.document.querySelector('#cloud-status')?.replaceChildren(x);};
  const lock=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{return {};}};
  const bind=(uid,on)=>localStorage.setItem(KEY,JSON.stringify({uid,on}));
  async function load(){
   if(components)return components;
   if(opening)return opening;
   opening=Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-auth.js'),import(SDK+'firebase-firestore.js')]).then(([app,auth,db])=>{
    const inst=app.getApps().find(p=>p.name==='ouchi-othello')??app.initializeApp(config,'ouchi-othello');
    return components={auth,db,login:auth.getAuth(inst),store:db.getFirestore(inst)};
   }).finally(()=>opening=null);
   return opening;
  }
  function stop(){epoch++;unlisten?.();unlisten=null;connected=false;docRef=null;remote=[];queued=false;syncing=false;connectedUid='';}
  async function send(){
   if(!connected||!docRef||syncing||!queued)return;
   queued=false;
   const add=missing(collectLocal(),remote,known);
   if(!add.length)return;
   update('カードを ほぞん中…');
   syncing=true;const version=epoch; const {db}=components;
   try{
    await db.setDoc(docRef,{cards:db.arrayUnion(...add)},{merge:true});
    if(epoch===version){
     remote=newIds(remote,add,known);
     if(!missing(collectLocal(),remote,known).length)update('ずかんを 同期中・ほぞん済み');
    }
   }catch(e){
    if(epoch===version){update('同期できなかったよ。この端末のカードは そのまま。');return;}
   }finally{if(epoch===version)syncing=false;}
   if(epoch===version&&queued)void send();
  }
  const changed=()=>{queued=true;void send();};
  function watch(user){
   if(!user||!lock().on||lock().uid!==user.uid){stop();update('この端末だけで ほぞん中');return;}
   if(connectedUid===user.uid)return;
   stop();connectedUid=user.uid;
   const v=epoch,{db,store}=components;
   docRef=db.doc(store,'othelloCollections',user.uid);
   unlisten=db.onSnapshot(docRef,{includeMetadataChanges:true},snap=>{
    if(epoch!==v)return;
    if(snap.metadata.hasPendingWrites)return; // An optimistic local echo is not a server acknowledgement.
    remote=ids(snap.data()?.cards,known);
    mergeLocal(remote);
    if(snap.metadata.fromCache){update('オフライン。この端末では ほぞん中');return;}
    connected=true;
    if(!missing(collectLocal(),remote,known).length)update('ずかんを 同期中・ほぞん済み');
    changed();
   },()=>{if(epoch===v){stop();update('同期できなかったよ。この端末のカードは そのまま。');}});
  }
  function watchAuth(){if(!unwatch)unwatch=components.auth.onAuthStateChanged(components.login,watch);}
  async function enable(){
   update('Googleで ログイン中…');
   try{
    const c=components;if(!c){update('準備中。少し待ってから もういちど おしてね。');return;}
    const user=(await c.auth.signInWithPopup(c.login,new c.auth.GoogleAuthProvider())).user;
    const old=lock();
    if(old.uid&&old.uid!==user.uid){await c.auth.signOut(c.login);update('前と同じ Googleアカウントで ログインしてね。');return;}
    bind(user.uid,true);watchAuth();watch(user);
   }catch(e){update(e?.code==='auth/popup-blocked'?'ログイン画面が開けなかったよ。ブラウザで開き直してね。':'ログインできなかったよ。この端末のカードは そのまま。');}
  }
  async function disable(){
   const old=lock();if(old.uid)bind(old.uid,false);
   stop();if(components)await components.auth.signOut(components.login).catch(()=>{});
   update('この端末だけで ほぞん中');
  }
  if(lock().on)void load().then(watchAuth).catch(()=>update('同期できなかったよ。この端末のカードは そのまま。'));
  g.addEventListener('online',()=>{if(lock().on&&components?.login.currentUser&&!connectedUid)watch(components.login.currentUser);changed();});
  return {enable,disable,prepare:async()=>{try{await load();return true;}catch{update('同期の準備が できなかったよ。この端末のカードは そのまま。');return false;}},changed,afterPractice:()=>{mergeLocal(remote);changed();},active:()=>lock().on===true,status:()=>status};
 }
 g.OuchiCollectionSync={connect};
})(typeof window==='undefined'?globalThis:window);
