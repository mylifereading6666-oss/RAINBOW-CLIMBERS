import * as THREE from "three";

const $ = id => document.getElementById(id);
const STORE = "rainbow-climbers-save-v1";

// 最新版はSupabaseのrainbow-climbers行から取得する。
const APP_VERSION="4.0.27";
const DIFFS = ["EASY","NORMAL","HARD"];
const STEPS = [1,5,10,25,50,100,250,500,750,1000];
const CATS = [
 {id:"play",name:"プレイ",color:"#60A5FA",metric:"matches"},
 {id:"wins",name:"勝利",color:"#FACC15",metric:"wins"},
 {id:"survival",name:"生存・脱落",color:"#A78BFA",metric:"finishes"},
 {id:"actions",name:"アクション",color:"#34D399",metric:"jumps"},
 {id:"match",name:"難易度・マッチ",color:"#F87171",metric:"wins"}
];
const TITLES = {
 play:["参加者","常連","レース好き","挑戦者","ベテラン","熟練ランナー","エキスパート","トップランナー","レースマスター","伝説のランナー"],
 wins:["初勝利","勝利を重ねて","勝ち慣れた者","連勝街道","勝利の達人","強豪","チャンピオン","無敗の勢い","王者","伝説の王者"],
 survival:["完走者","安定した走り","粘り強い挑戦者","完走の常連","生存の達人","不屈のランナー","鉄壁","サバイバルマスター","最後まで立つ者","不落の伝説"],
 actions:["ジャンパー","軽快な跳躍","ジャンプ名人","空中の達人","跳躍のエキスパート","ジャンプマスター","華麗な空中戦","大ジャンパー","限界突破","天空の覇者"],
 match:["7人戦デビュー","10人戦デビュー","対戦経験者","マッチ常連","競争好き","マッチの達人","ベテラン対戦者","猛者","大会級","究極の挑戦者"]
};
const DESCS = {
 play:STEPS.map(n=>"この難易度で"+n+"回レースに参加する"),
 wins:STEPS.map(n=>"この難易度で"+n+"回勝利する"),
 survival:STEPS.map(n=>"この難易度で"+n+"回ゴールする"),
 actions:STEPS.map(n=>"この難易度で"+n+"回ジャンプする"),
 match:["7人マッチで勝利する","10人マッチで勝利する",...STEPS.slice(2).map(n=>"この難易度で"+n+"回勝利する")]
};
function defaultSaveData(){
 const stats={};
 for(const d of DIFFS)stats[d]={matches:0,wins:0,finishes:0,sevenWins:0,tenWins:0,jumps:0,falls:0};
 return {schema:2,stats,unlocked:{EASY:[],NORMAL:[],HARD:[]},trophies:{EASY:[],NORMAL:[],HARD:[]},onlineStats:JSON.parse(JSON.stringify(stats)),onlineUnlocked:{EASY:[],NORMAL:[],HARD:[]},onlineTrophies:{EASY:[],NORMAL:[],HARD:[]},tracked:{EASY:[],NORMAL:[],HARD:[]},savedAt:null};
}
function loadSaveData(){
 const base=defaultSaveData();
 try{
  const raw=localStorage.getItem(STORE);
  if(!raw)return base;
  const old=JSON.parse(raw);
  for(const d of DIFFS){
   if(old.stats?.[d])Object.assign(base.stats[d],old.stats[d]);
   if(old.onlineStats?.[d])Object.assign(base.onlineStats[d],old.onlineStats[d]);
   if(Array.isArray(old.onlineUnlocked?.[d]))base.onlineUnlocked[d]=old.onlineUnlocked[d].filter(x=>typeof x==="string");
   if(Array.isArray(old.onlineTrophies?.[d]))base.onlineTrophies[d]=old.onlineTrophies[d].filter(x=>typeof x==="string");
   if(Array.isArray(old.unlocked?.[d]))base.unlocked[d]=old.unlocked[d].filter(x=>typeof x==="string");
   if(Array.isArray(old.trophies?.[d]))base.trophies[d]=old.trophies[d].filter(x=>typeof x==="string");
   if(Array.isArray(old.tracked?.[d]))base.tracked[d]=old.tracked[d].filter(x=>typeof x==="string").slice(0,3);
  }
  base.savedAt=old.savedAt||null;
 }catch(error){console.warn("セーブデータを読み込めませんでした",error);}
 return base;
}
let saveData=loadSaveData();
let saveDbPromise=null,saveDbReady=false,saveWriteQueue=Promise.resolve();
function openSaveDatabase(){
 if(!("indexedDB" in window))return Promise.reject(new Error("IndexedDB is unavailable"));
 if(saveDbPromise)return saveDbPromise;
 saveDbPromise=new Promise((resolve,reject)=>{
  const request=indexedDB.open("rainbow-climbers-save",1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("saves"))db.createObjectStore("saves",{keyPath:"id"});};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error("IndexedDB open failed"));
 });
 return saveDbPromise;
}
function idbSaveRecord(db,record){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("saves","readwrite");
  tx.objectStore("saves").put(record);
  tx.oncomplete=()=>resolve(true);
  tx.onerror=()=>reject(tx.error||new Error("IndexedDB write failed"));
  tx.onabort=()=>reject(tx.error||new Error("IndexedDB write aborted"));
 });
}
function idbReadRecord(db){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("saves","readonly"),request=tx.objectStore("saves").get("primary");
  request.onsuccess=()=>resolve(request.result||null);
  request.onerror=()=>reject(request.error||new Error("IndexedDB read failed"));
 });
}
async function initializeIndexedDbSave(){
 try{
  const db=await openSaveDatabase(),record=await idbReadRecord(db);
  const localSnapshot=JSON.parse(localStorage.getItem(STORE)||"null");
  const localTime=Date.parse(localSnapshot?.savedAt||"")||0;
  const dbTime=Date.parse(record?.data?.savedAt||"")||0;
  if(record?.data&&dbTime>=localTime){
   saveData=normalizeBackupData(record.data);
   localStorage.setItem(STORE,JSON.stringify(saveData));
  }else{
   if(localSnapshot&&localTime>0)saveData=normalizeBackupData(localSnapshot);
   await idbSaveRecord(db,{id:"primary",data:saveData,updatedAt:new Date().toISOString(),schema:3});
  }
  saveDbReady=true;
  const status=$("saveStatus");
  if(status)status.textContent="IndexedDB保存を使用中："+new Date(saveData.savedAt||Date.now()).toLocaleString("ja-JP");
 }catch(error){
  saveDbReady=false;
  console.warn("IndexedDBを利用できないためlocalStorageへフォールバックします",error);
  const status=$("saveStatus");
  if(status)status.textContent="端末内保存（互換モード）："+(error?.message||"IndexedDB unavailable");
 }
}
void initializeIndexedDbSave();
let characterPreviewRenderer=null,characterPreviewScene=null,characterPreviewCamera=null,characterPreviewMesh=null,characterDecalPaths=[],characterPreviewRotation=0,characterPreviewPointer=null;
let characterPreviewAnimationFrame=0;
function startCharacterPreviewAnimation(){if(characterPreviewAnimationFrame)cancelAnimationFrame(characterPreviewAnimationFrame);const tick=()=>{const host=$("characterPreview");if(!host||!host.getClientRects().length||!characterPreviewRenderer||!characterPreviewMesh){characterPreviewAnimationFrame=0;return;}const time=performance.now()*.001;updateAccessoryRarityEffects(characterPreviewMesh,time);characterPreviewRenderer.render(characterPreviewScene,characterPreviewCamera);characterPreviewAnimationFrame=requestAnimationFrame(tick);};tick();}
function persist(){
 let localSaved=false,localError=null;
 try{
  saveData.schema=3;saveData.savedAt=new Date().toISOString();
  const snapshot=JSON.parse(JSON.stringify(saveData));
  try{localStorage.setItem(STORE,JSON.stringify(snapshot));localSaved=true;}catch(error){localError=error;}
  if("indexedDB" in window){
   saveWriteQueue=saveWriteQueue.catch(()=>{}).then(async()=>{
    const db=await openSaveDatabase();
    await idbSaveRecord(db,{id:"primary",data:snapshot,updatedAt:snapshot.savedAt,schema:3});
    saveDbReady=true;
    const status=$("saveStatus");
    if(status)status.textContent="保存済み："+new Date(snapshot.savedAt).toLocaleString("ja-JP")+"（IndexedDB）";
   }).catch(error=>{saveDbReady=false;console.warn("IndexedDB save failed",error);});
  }
  const status=$("saveStatus");
  if(status)status.textContent=localSaved?"保存済み："+new Date(saveData.savedAt).toLocaleString("ja-JP")+(saveDbReady?"（IndexedDB）":""):"IndexedDBへ保存しています…";
  return localSaved||("indexedDB" in window);
 }catch(error){
  const status=$("saveStatus");
  if(status)status.textContent="保存失敗："+(error?.message||localError?.message||"ストレージ容量・設定を確認してください");
  return false;
 }
}


function buildBackupPayload(){
 const payload={format:"RAINBOW-CLIMBERS-SAVE",formatVersion:1,exportedAt:new Date().toISOString(),data:saveData};
 return JSON.stringify(payload,null,2);
}
function exportGameBackup(){
 try{
  if(!persist())throw new Error("現在のゲームデータを保存できませんでした");
  const blob=new Blob([buildBackupPayload()],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="rainbow-climbers-backup-"+new Date().toISOString().slice(0,10)+".json";
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  $("backupStatus").textContent="バックアップを書き出しました。ファイルを安全な場所に保管してください。";
 }catch(error){$("backupStatus").textContent="書き出し失敗："+(error?.message||"不明なエラー");}
}
function normalizeBackupData(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("バックアップ形式が正しくありません");
 const source=raw.format==="RAINBOW-CLIMBERS-SAVE"?raw.data:raw;
 if(!source||typeof source!=="object"||Array.isArray(source))throw new Error("セーブデータが見つかりません");
 const base=defaultSaveData();
 const numericKeys=Object.keys(base.stats.EASY);
 for(const d of DIFFS){
  for(const group of ["stats","onlineStats"]){
   const row=source[group]?.[d];
   if(row&&typeof row==="object")for(const key of numericKeys){
    const n=Number(row[key]);if(Number.isFinite(n)&&n>=0)base[group][d][key]=Math.min(1000000000,Math.floor(n));
   }
  }
  for(const group of ["unlocked","onlineUnlocked","trophies","onlineTrophies","tracked"]){
   const allowed=group.includes("Trophies")||group==="trophies"?CATS.map(c=>c.id):ACH.map(a=>a.id);
   const values=source[group]?.[d];
   if(Array.isArray(values))base[group][d]=[...new Set(values.filter(x=>typeof x==="string"&&allowed.includes(x)))];
  }
  base.tracked[d]=base.tracked[d].slice(0,3);
 }
 base.savedAt=typeof source.savedAt==="string"?source.savedAt:null;
 return base;
}
async function importGameBackup(file){
 if(!file)return;
 const status=$("backupStatus");
 try{
  if(file.size>2*1024*1024)throw new Error("ファイルサイズが大きすぎます（上限2MB）");
  const raw=JSON.parse(await file.text());
  if(raw?.format!=="RAINBOW-CLIMBERS-SAVE"||raw?.formatVersion!==1)throw new Error("RAINBOW CLIMBERSの対応バックアップではありません");
  const restored=normalizeBackupData(raw);
  if(!confirm("この端末の現在のゲームデータを、バックアップの内容で置き換えます。先に現在のデータをバックアップしましたか？"))return;
  const previous=saveData;
  saveData=restored;
  if(!persist()){saveData=previous;throw new Error("復元データを端末に保存できませんでした");}
  renderTracked();
  if($("achievements")?.classList.contains("active"))renderAchievements();
  status.textContent="復元しました。実績・進捗・追跡設定を読み込みました。";
 }catch(error){status.textContent="復元失敗："+(error?.message||"ファイルを確認してください");}
 finally{$("backupFile").value="";}
}

const UPDATE_FEED_URL="https://urlkupivhliwzdgdkygr.supabase.co/rest/v1/aev_app_updates";
const UPDATE_FEED_API_KEY="sb_publishable_Hsa7Z6eelekaDsuCL1DAyQ_bDW3c-Bq";
const UPDATE_FEED_ANON_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVybGt1cGl2aGxpd3pkZ2RreWdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzNzM1MDgsImV4cCI6MjExMTk0OTUwOH0.q2OCGVqGkDsxZO3zQH52CQwcjPuQM80aliBCUgQ9EJk";
let gameVersionCheckBusy=false,gameVersionCheckPending=false,gameVersionRealtimeClient=null,gameVersionRealtimeChannel=null;
async function initializeVersionSystem({silent=false}={}){
 if(gameVersionCheckBusy){gameVersionCheckPending=true;return;}
 gameVersionCheckBusy=true;
 const current=$("appVersion");if(current)current.textContent="この端末の現在のバージョン：v"+APP_VERSION;
 const status=$("saveStatus");if(status)status.textContent=saveData.savedAt?"最終保存："+new Date(saveData.savedAt).toLocaleString("ja-JP"):"まだ保存されていません";
 try{
  const url=UPDATE_FEED_URL+"?select=app_id,version,title,message,is_published&app_id=eq.rainbow-climbers&is_published=eq.true&limit=1";
  const response=await fetch(url,{method:"GET",cache:"no-store",headers:{apikey:UPDATE_FEED_API_KEY,Authorization:"Bearer "+UPDATE_FEED_ANON_TOKEN}});
  if(!response.ok)throw new Error("Supabaseのバージョン情報を取得できません（HTTP "+response.status+"）");
  const rows=await response.json();
  if(!Array.isArray(rows)||!rows.length)throw new Error("Supabaseに公開中のRAINBOW CLIMBERSバージョンがありません");
  const remote=rows[0],latest=String(remote.version||"");
  if(!/^\d+\.\d+\.\d+$/.test(latest))throw new Error("公開バージョンの形式が正しくありません");
  if(latest!==APP_VERSION){
   $("versionMismatchText").textContent="この端末で読み込まれているバージョン：v"+APP_VERSION;
   $("versionLatest").textContent="Supabaseに登録された最新バージョン：v"+latest;
   const notice=$("versionUpdateNotice");if(notice)notice.textContent=(remote.title?remote.title+" — ":"")+(remote.message||"最新版が公開されています。");
   window.RAINBOW_LATEST_VERSION=latest;
   if(!$("versionMismatch").classList.contains("active"))showScreen("versionMismatch");
  }else{
   if(current)current.textContent="最新バージョン：v"+APP_VERSION;
   if($("versionMismatch").classList.contains("active"))showScreen("home");
  }
 }catch(error){
  if(current)current.textContent="バージョン確認不可（この端末：v"+APP_VERSION+"）";
  const latest=$("versionLatest");if(latest)latest.textContent="Supabase公開最新版：取得できませんでした";
  if(!silent)console.warn(error);
 }finally{
  gameVersionCheckBusy=false;
  if(gameVersionCheckPending){gameVersionCheckPending=false;queueMicrotask(()=>initializeVersionSystem({silent:true}));}
 }
}
function startGameVersionRealtime(){
 if(window.supabase?.createClient)try{
  gameVersionRealtimeClient=window.supabase.createClient("https://urlkupivhliwzdgdkygr.supabase.co",UPDATE_FEED_API_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  gameVersionRealtimeChannel=gameVersionRealtimeClient.channel("app-version-updates",{config:{private:false}});
  gameVersionRealtimeChannel.on("broadcast",{event:"version-changed"},message=>{
   const update=message?.payload||message||{};
   if(update.app_id==="rainbow-climbers")initializeVersionSystem({silent:true});
  }).subscribe(channelStatus=>{if(channelStatus==="SUBSCRIBED")initializeVersionSystem({silent:true});});
 }catch(error){console.warn("RAINBOW CLIMBERS version Realtime setup failed:",error);}
 const refresh=()=>initializeVersionSystem({silent:true});
 window.addEventListener("online",refresh);window.addEventListener("focus",refresh);
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refresh();});
 window.setInterval(refresh,300000);
}
async function saveAndReload(mode){
 const ok=persist();
 if(!ok){$("versionMismatchText").textContent="保存できませんでした。更新を中止しました。端末の空き容量やブラウザー設定を確認してください。";return;}
 try{
  await saveWriteQueue;
  const localCopy=!!localStorage.getItem(STORE);
  if(!localCopy&&!saveDbReady)throw new Error("端末内ストレージへの保存を確認できませんでした");
  if(mode==="bypass"){
   $("versionMismatchText").textContent="ゲームデータを保存しました。キャッシュを回避して再読み込みします…";
   const target=new URL("./",location.href);
   target.searchParams.set("nocache",String(Date.now()));
   location.replace(target.href);return;
  }
  $("versionMismatchText").textContent="ゲームデータを保存しました。ゲーム専用キャッシュを削除しています…";
  if(!("caches"in window))throw new Error("このブラウザーはCacheStorageに対応していません。キャッシュ削除を実行できませんでした。");
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith("rainbow-climbers-")).map(key=>caches.delete(key)));
  const target=new URL("./",location.href);
  target.searchParams.set("nocache",String(Date.now()));
  location.replace(target.href);
 }catch(error){$("versionMismatchText").textContent="保存またはキャッシュ削除に失敗したため、再読み込みを中止しました："+(error?.message||"不明なエラー");console.error(error);}
}
$("bypassReload").addEventListener("click",()=>saveAndReload("bypass"));
$("clearCacheReload").addEventListener("click",()=>saveAndReload("clear"));
function hashSeed(value){let h=2166136261;for(const c of String(value)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function seededRandom(seed){
 let a=seed>>>0;
 return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
}

const ADMIN_SESSION_KEY = "aevomikuji.admin.session.v1";
const PLAYER_SESSION_KEY = "aevomikuji.auth.session.v1";
const GAME_API = "https://urlkupivhliwzdgdkygr.supabase.co/functions/v1/rainbow-climbers-api";
const REALTIME_SUPABASE_URL="https://urlkupivhliwzdgdkygr.supabase.co";
const REALTIME_PUBLISHABLE_KEY="sb_publishable_Hsa7Z6eelekaDsuCL1DAyQ_bDW3c-Bq";
const COLORS = [0xff8a35,0xf04444,0x9255d9,0x397be8,0xffd83d,0x46c978,0x50d9e8];
let verifiedAdmin=false,startCountdownTimer=null;
async function verifyAdminSession(){
 const session=getOnlineSession();
 if(!session){verifiedAdmin=false;return false;}
 onlineSessionToken=session.token;onlineSessionKind=session.kind;
 try{const checked=await gameApi("session-check");verifiedAdmin=checked.role==="admin";return verifiedAdmin;}
 catch{verifiedAdmin=false;return false;}
}

let onlineMatchId=null,onlinePollTimer=null,onlineHeartbeatTimer=null,onlineMatchSnapshot=null,onlineRaceStarted=false,onlineRealtimeClient=null,onlineRealtimeChannel=null,onlineRealtimeConnected=false,onlineLastSnapshotAt=0;
let onlineSessionToken="",onlineSessionKind="",onlineNickname="",onlineActorKey="",onlineProfileReady=false,onlineStateTimer=null,remotePlayers=[],onlineResumeState=null,onlineFinished=false,onlineFinishedAt=null,onlineSyncBusy=false;
function getOnlineSession(){const admin=localStorage.getItem(ADMIN_SESSION_KEY)||"",player=localStorage.getItem(PLAYER_SESSION_KEY)||"";if(admin)return{token:admin,kind:"admin"};if(player)return{token:player,kind:"player"};return null;}
const PLAYER_AUTH_API="https://urlkupivhliwzdgdkygr.supabase.co/functions/v1/player-auth";
let selectedCharacterAppearance=null,selectedCharacterId="",accessoryCatalogCache=[],characterChoiceCache=[],characterSelectionPromise=Promise.resolve();
function getCharacterSessionToken(){return localStorage.getItem(ADMIN_SESSION_KEY)||localStorage.getItem(PLAYER_SESSION_KEY)||"";}
async function playerAuthRequest(payload){const token=getCharacterSessionToken();if(!token)throw new Error("AevOmikujiまたは管理者としてログインしてください。");const res=await fetch(PLAYER_AUTH_API,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify(payload)});let data={};try{data=await res.json()}catch{}if(!res.ok)throw new Error(data.error||"アカウントデータの取得に失敗しました。");return data;}
async function loadCharacterChoices(){
 const selects=[$("botCharacter"),$("onlineCharacter")].filter(Boolean);
 const token=getCharacterSessionToken();
 if(!token){characterChoiceCache=[];for(const select of selects){[...select.options].filter(option=>option.dataset.customCharacter==="1").forEach(option=>option.remove());if(select.value.startsWith("custom:"))select.value="0";}selectedCharacterId="";selectedCharacterAppearance=null;return[];}
 try{
  const data=await playerAuthRequest({action:"character-list"});
  characterChoiceCache=Array.isArray(data.characters)?data.characters:[];
  const active=characterChoiceCache.find(x=>x.is_selected)||null;
  for(const select of selects){
   const previous=select.value;
   [...select.options].filter(option=>option.dataset.customCharacter==="1").forEach(option=>option.remove());
   for(const character of characterChoiceCache){const option=new Option("★ "+String(character.character_name||"マイキャラクター"),"custom:"+character.id);option.dataset.customCharacter="1";select.add(option);}
   const previousExists=characterChoiceCache.some(x=>"custom:"+x.id===previous),previousStandardExists=[...select.options].some(option=>option.value===previous);
   select.value=previousExists?previous:(active?"custom:"+active.id:(previousStandardExists?previous:(select.querySelector('option[value="0"]')?"0":select.options[0]?.value||"")));
   select.onchange=()=>{
    const id=select.value.startsWith("custom:")?select.value.slice(7):"";
    const item=characterChoiceCache.find(x=>x.id===id)||null;
    characterSelectionPromise=(async()=>{
     try{
      await playerAuthRequest({action:"character-select",id});
      selectedCharacterId=item?.id||"";selectedCharacterAppearance=item?.appearance||null;
      characterChoiceCache=characterChoiceCache.map(x=>({...x,is_selected:x.id===selectedCharacterId}));
      for(const other of selects)if(other!==select)other.value=select.value;
      const status=$("characterStatus");if(status)status.textContent=item?"使用キャラクターを「"+item.character_name+"」に変更しました。":"標準キャラクターを使用します。";
     }catch(error){const status=$("characterStatus");if(status)status.textContent="キャラクター選択を保存できませんでした："+error.message;const fallback=characterChoiceCache.find(x=>x.is_selected);select.value=fallback?"custom:"+fallback.id:"0";}
    })();
   };
  }
  if(active){selectedCharacterId=active.id;selectedCharacterAppearance=active.appearance||null;}else{selectedCharacterId="";selectedCharacterAppearance=null;}
  return characterChoiceCache;
 }catch(e){console.warn("Custom character choices failed:",e);return characterChoiceCache;}
}
async function loadActiveCharacterAppearance(selectId){
 const token=getCharacterSessionToken();
 if(!token){selectedCharacterId="";selectedCharacterAppearance=null;return;}
 try{
  await loadCharacterChoices();
  const [catalog,characters]=await Promise.all([playerAuthRequest({action:"accessory-catalog"}),playerAuthRequest({action:"character-list"})]);
  accessoryCatalogCache=catalog.accessories||[];characterChoiceCache=Array.isArray(characters.characters)?characters.characters:[];
  const select=$(selectId||"botCharacter"),selectedId=select?.value?.startsWith("custom:")?select.value.slice(7):"";
  const chosen=characterChoiceCache.find(x=>x.id===selectedId)||null;
  await playerAuthRequest({action:"character-select",id:chosen?.id||""});
  selectedCharacterId=chosen?.id||"";selectedCharacterAppearance=chosen?.appearance||null;
  characterChoiceCache=characterChoiceCache.map(x=>({...x,is_selected:x.id===selectedCharacterId}));
 }catch(e){console.warn("Custom character load failed:",e);selectedCharacterId="";selectedCharacterAppearance=null;}
}
async function loadCharacterEditor(){
 const status=$("characterStatus"),choices=$("characterAccessoryChoices"),select=$("characterSelect");
 status.textContent="所持品とキャラクターを読み込んでいます…";
 try{
  const [catalog,inventory,characters]=await Promise.all([
   playerAuthRequest({action:"accessory-catalog"}),
   playerAuthRequest({action:"accessory-inventory"}),
   playerAuthRequest({action:"character-list"})
  ]);
  accessoryCatalogCache=Array.isArray(catalog.accessories)?catalog.accessories:[];
  const owned=new Set((inventory.inventory||[]).map(x=>x.accessory_id));
  const available=accessoryCatalogCache.filter(x=>owned.has(x.accessory_id));
  const categoryNames={hat:"帽子",horns:"角",ears:"耳",clothes:"服",shoes:"靴",hair:"髪",back:"背中",tail:"尻尾",face:"顔",neck:"首元"};
  const rarityNames={normal:"ノーマル",rare:"レア",super_rare:"スーパーレア",epic:"エピック",legendary:"レジェンダリー"};
  const categories=[...new Set(available.map(x=>x.category))];
  const colorHost=$("characterColorChoices");
  colorHost.replaceChildren();
  for(const category of categories){
   const first=available.find(x=>x.category===category);
   const label=document.createElement("label");
   label.className="field";
   label.append(document.createTextNode((categoryNames[category]||category)+"の色"));
   const input=document.createElement("input");
   input.type="color";input.className="characterPartColor";input.dataset.category=category;
   input.value=/^#[0-9a-fA-F]{6}$/.test(first?.default_color||"")?first.default_color:"#f4e27a";
   label.append(input);colorHost.append(label);
  }
  choices.replaceChildren();
  if(available.length){
   for(const item of available){
    const label=document.createElement("label");
    label.className="character-accessory-option";
    label.dataset.category=item.category;
    label.dataset.search=(String(item.display_name||"")+" "+String(item.accessory_id||"")).toLocaleLowerCase();
    const checkbox=document.createElement("input");
    checkbox.type="checkbox";checkbox.className="characterAccessory";
    checkbox.dataset.category=item.category;checkbox.value=item.accessory_id;
    const name=document.createElement("span");
    name.append(document.createTextNode(String(item.display_name||item.accessory_id)+" "));
    const rarity=document.createElement("small");
    rarity.textContent="("+(rarityNames[item.rarity]||"レアリティ不明")+")";
    name.append(rarity);label.append(checkbox,name);choices.append(label);
   }
  }else{
   const empty=document.createElement("p");empty.className="small";
   empty.textContent=localStorage.getItem(ADMIN_SESSION_KEY)?"管理者専用キャラクターは管理者アカウントに保存されます。プレイヤー用アカウントを紐づけていない場合、アクセサリーは装備できませんが、体色・デカール・自由描画で作成できます。":"所持アクセサリーがありません。AevOmikujiでおみくじ・クエストに挑戦して集めてください。";
   choices.append(empty);
  }
  const categoryFilter=$("characterAccessoryCategory");
  categoryFilter.replaceChildren(new Option("すべての種類","all"));
  for(const category of categories)categoryFilter.add(new Option(categoryNames[category]||category,category));
  const rarityFilter=$("characterAccessoryRarity");
  rarityFilter.replaceChildren(new Option("すべてのレアリティ","all"));
  const rarities=[...new Set(available.map(x=>x.rarity).filter(Boolean))];
  for(const rarity of ["normal","rare","super_rare","epic","legendary"].filter(x=>rarities.includes(x))){
   rarityFilter.add(new Option(rarityNames[rarity]||rarity,rarity));
  }
  const search=$("characterAccessorySearch");search.value="";categoryFilter.value="all";rarityFilter.value="all";
  const applyFilters=()=>{
   const query=search.value.trim().toLocaleLowerCase(),category=categoryFilter.value,rarity=rarityFilter.value;
   let visible=0;
   choices.querySelectorAll(".character-accessory-option").forEach(label=>{
    const item=available.find(x=>x.accessory_id===label.querySelector(".characterAccessory")?.value);
    const show=(category==="all"||label.dataset.category===category)&&
      (rarity==="all"||item?.rarity===rarity)&&(!query||label.dataset.search.includes(query));
    label.hidden=!show;if(show)visible++;
   });
   let empty=choices.querySelector(".accessory-filter-empty");
   if(!empty){empty=document.createElement("p");empty.className="small accessory-filter-empty";choices.append(empty);}
   empty.hidden=visible>0||available.length===0;
   empty.textContent="条件に一致するアクセサリーがありません。";
  };
  search.oninput=applyFilters;categoryFilter.onchange=applyFilters;rarityFilter.onchange=applyFilters;applyFilters();

  const savedCharacters=characters.characters||[];
  select.replaceChildren(new Option("新しいキャラクターを作成",""));
  for(const character of savedCharacters){
   select.add(new Option(String(character.character_name||"マイキャラクター")+(character.is_selected?"（使用中）":""),character.id));
  }
  const defaultPartColor=category=>available.find(x=>x.category===category)?.default_color||"#f4e27a";
  select.onchange=()=>{
   const item=savedCharacters.find(x=>x.id===select.value);
   selectedCharacterId=item?.id||"";
   selectedCharacterAppearance=item?.appearance||null;
   const appearance=item?.appearance||{},colors=appearance.colors||{};
   $("characterName").value=item?.character_name||"";
   $("characterBodyColor").value=colors.body||"#ff9b4a";
   $("characterAccessoryColor").value=colors.accessory||"#f4e27a";
   $("characterAccentColor").value=colors.accent||"#ffffff";
   document.querySelectorAll(".characterPartColor").forEach(el=>{
    el.value=colors[el.dataset.category]||colors.accessory||defaultPartColor(el.dataset.category);
   });
   $("characterDecal").value=appearance.decal?.text||"";
   $("characterDecalShape").value=appearance.decal?.shape||"star";
   $("characterDecalPattern").value=appearance.decal?.pattern||"none";
   $("characterDecalTarget").value=appearance.decal?.target||"both";
   $("characterDecalColor").value=appearance.decal?.color||"#ffffff";
   characterDecalPaths=Array.isArray(appearance.decal?.paths)?appearance.decal.paths:[];
   document.querySelectorAll(".characterAccessory").forEach(el=>el.checked=(appearance.accessoryIds||[]).includes(el.value));
   $("characterDelete").disabled=!item;
   renderDecalCanvas();renderCharacterPreview();
  };
  document.querySelectorAll(".characterAccessory").forEach(el=>el.addEventListener("change",()=>{
   if(el.checked){
    document.querySelectorAll(".characterAccessory").forEach(other=>{
     if(other!==el&&other.dataset.category===el.dataset.category)other.checked=false;
    });
    const item=available.find(x=>x.accessory_id===el.value);
    const colorInput=[...document.querySelectorAll(".characterPartColor")].find(input=>input.dataset.category===el.dataset.category);
    if(colorInput&&/^#[0-9a-fA-F]{6}$/.test(item?.default_color||""))colorInput.value=item.default_color;
   }
   renderCharacterPreview();
  }));
  document.querySelectorAll("#characterEditor input:not(#characterAccessorySearch),#characterEditor select:not(#characterSelect):not(#characterAccessoryCategory)").forEach(el=>el.addEventListener("input",renderCharacterPreview));
  $("characterAccessoryColor").onchange=()=>{
   document.querySelectorAll(".characterPartColor").forEach(el=>el.value=$("characterAccessoryColor").value);
   renderCharacterPreview();
  };
  if(savedCharacters.length){
   const active=savedCharacters.find(x=>x.is_selected)||savedCharacters[0];
   select.value=active.id;select.onchange();
  }else{
   select.value="";select.onchange();
  }
  setupDecalDrawing();
  status.textContent="所持アクセサリー "+available.length+"種類 ／ 装備中 "+document.querySelectorAll(".characterAccessory:checked").length+"個 ／ キャラクター "+savedCharacters.length+"/10体。各カテゴリー1点ずつ装備できます。";
 }catch(error){status.textContent=error.message;}
}
function renderDecalCanvas(){
 const canvas=$("characterDecalCanvas");if(!canvas)return;const ctx=canvas.getContext("2d");ctx.clearRect(0,0,canvas.width,canvas.height);
 const color=$("characterDecalColor")?.value||"#ffffff",pattern=$("characterDecalPattern")?.value||"none",shape=$("characterDecalShape")?.value||"star",glyph=({star:"★",heart:"♥",bolt:"ϟ",circle:"●",diamond:"◆",crown:"♛",none:""})[shape]||"";
 ctx.save();ctx.globalAlpha=.22;ctx.strokeStyle=color;ctx.fillStyle=color;if(pattern==="stripes"){for(let x=-256;x<768;x+=48){ctx.lineWidth=14;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+256,256);ctx.stroke();}}else if(pattern==="dots"){for(let y=18;y<256;y+=42)for(let x=18;x<512;x+=42){ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fill();}}else if(pattern==="checker"){for(let y=0;y<256;y+=48)for(let x=0;x<512;x+=48)if(((x+y)/48)%2===0)ctx.fillRect(x,y,48,48);}else if(pattern==="gradient"){const grad=ctx.createLinearGradient(0,0,512,256);grad.addColorStop(0,color);grad.addColorStop(1,"#4a75ff");ctx.fillStyle=grad;ctx.fillRect(0,0,512,256);}ctx.restore();if(glyph){ctx.fillStyle=color;ctx.font="bold 86px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(glyph,70,128);}
 for(const path of characterDecalPaths){if(!path.points?.length)continue;ctx.beginPath();ctx.strokeStyle=path.color;ctx.lineWidth=path.width;ctx.lineCap="round";ctx.lineJoin="round";path.points.forEach((p,i)=>{const x=p.x*canvas.width,y=p.y*canvas.height;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});ctx.stroke();}
 const text=$("characterDecal")?.value||"";if(text){ctx.fillStyle=color;ctx.font="bold 44px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(text.slice(0,24),320,128,300);}
}
function setupDecalDrawing(){
 const canvas=$("characterDecalCanvas");if(!canvas||canvas.dataset.bound)return;canvas.dataset.bound="1";let active=null;
 const point=e=>{const r=canvas.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};};
 canvas.addEventListener("pointerdown",e=>{e.preventDefault();if(characterDecalPaths.length>=80){const status=$("characterStatus");if(status)status.textContent="自由描画は最大80ストロークです。不要な線を消去してから描いてください。";return;}canvas.setPointerCapture(e.pointerId);active={color:$("characterDecalColor").value,width:Number($("characterDecalWidth").value),points:[point(e)]};characterDecalPaths.push(active);renderDecalCanvas();renderCharacterPreview();});
 canvas.addEventListener("pointermove",e=>{if(!active)return;active.points.push(point(e));if(active.points.length>80)active.points.shift();renderDecalCanvas();renderCharacterPreview();});
 const stop=()=>{active=null};canvas.addEventListener("pointerup",stop);canvas.addEventListener("pointercancel",stop);
 $("characterDecalClear").onclick=()=>{characterDecalPaths=[];renderDecalCanvas();renderCharacterPreview();};
 $("characterDecal").addEventListener("input",renderDecalCanvas);$("characterDecalShape").addEventListener("change",()=>{renderDecalCanvas();renderCharacterPreview();});$("characterDecalPattern").addEventListener("change",()=>{renderDecalCanvas();renderCharacterPreview();});$("characterDecalTarget").addEventListener("change",renderCharacterPreview);$("characterDecalColor").addEventListener("input",()=>{renderDecalCanvas();renderCharacterPreview();});
}
function renderCharacterPreview(){
 const host=$("characterPreview");if(!host)return;
 if(!characterPreviewRenderer){characterPreviewScene=new THREE.Scene();characterPreviewScene.background=new THREE.Color(0x222b50);characterPreviewCamera=new THREE.PerspectiveCamera(38,1,.1,30);characterPreviewCamera.position.set(0,1.6,5.4);characterPreviewCamera.lookAt(0,.85,0);characterPreviewRenderer=new THREE.WebGLRenderer({antialias:true,alpha:false});characterPreviewRenderer.setPixelRatio(Math.min(devicePixelRatio,1.5));characterPreviewRenderer.setSize(Math.max(240,host.clientWidth||300),260);host.innerHTML="";host.appendChild(characterPreviewRenderer.domElement);characterPreviewScene.add(new THREE.HemisphereLight(0xffffff,0x485080,2));const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(-3,5,5);characterPreviewScene.add(light);
  const canvas=characterPreviewRenderer.domElement;canvas.style.touchAction="none";canvas.style.cursor="grab";
  canvas.addEventListener("pointerdown",e=>{characterPreviewPointer={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);canvas.style.cursor="grabbing";});
  canvas.addEventListener("pointermove",e=>{if(!characterPreviewPointer)return;characterPreviewRotation+=(e.clientX-characterPreviewPointer.x)*.012;characterPreviewPointer={x:e.clientX,y:e.clientY};if(characterPreviewMesh)characterPreviewMesh.rotation.y=characterPreviewRotation;characterPreviewRenderer.render(characterPreviewScene,characterPreviewCamera);});
  const release=()=>{characterPreviewPointer=null;canvas.style.cursor="grab";};canvas.addEventListener("pointerup",release);canvas.addEventListener("pointercancel",release);
  canvas.addEventListener("wheel",e=>{e.preventDefault();characterPreviewCamera.position.z=Math.max(3.6,Math.min(7.2,characterPreviewCamera.position.z+e.deltaY*.004));characterPreviewRenderer.render(characterPreviewScene,characterPreviewCamera);},{passive:false});
 }
 const w=Math.max(240,host.clientWidth||300);characterPreviewRenderer.setSize(w,260,false);characterPreviewCamera.aspect=w/260;characterPreviewCamera.updateProjectionMatrix();
 if(characterPreviewMesh){characterPreviewScene.remove(characterPreviewMesh);characterPreviewMesh.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{if(m.map)m.map.dispose();m.dispose();});}});}
 const appearance={accessoryIds:[...document.querySelectorAll(".characterAccessory:checked")].map(x=>x.value),colors:{body:$("characterBodyColor").value,accessory:$("characterAccessoryColor").value,accent:$("characterAccentColor").value,...Object.fromEntries([...document.querySelectorAll(".characterPartColor")].map(el=>[el.dataset.category,el.value]))},decal:{text:$("characterDecal").value.trim(),shape:$("characterDecalShape").value,pattern:$("characterDecalPattern").value,target:$("characterDecalTarget").value,color:$("characterDecalColor").value,paths:characterDecalPaths}};
 characterPreviewMesh=makeBean(0xff9b4a,"",appearance);characterPreviewMesh.position.y=-.12;characterPreviewMesh.rotation.y=characterPreviewRotation;characterPreviewScene.add(characterPreviewMesh);startCharacterPreviewAnimation();characterPreviewRenderer.render(characterPreviewScene,characterPreviewCamera);
}
async function saveCharacterEditor(){
 const status=$("characterStatus"),button=$("characterSave");button.disabled=true;
 try{const appearance={accessoryIds:[...document.querySelectorAll(".characterAccessory:checked")].map(x=>x.value),colors:{body:$("characterBodyColor").value,accessory:$("characterAccessoryColor").value,accent:$("characterAccentColor").value,...Object.fromEntries([...document.querySelectorAll(".characterPartColor")].map(el=>[el.dataset.category,el.value]))},decal:{text:$("characterDecal").value.trim(),shape:$("characterDecalShape").value,pattern:$("characterDecalPattern").value,target:$("characterDecalTarget").value,color:$("characterDecalColor").value,paths:characterDecalPaths}};
 const data=await playerAuthRequest({action:"character-save",id:selectedCharacterId||undefined,character_name:$("characterName").value.trim()||"マイキャラクター",appearance,is_selected:true});selectedCharacterId=data.character.id;selectedCharacterAppearance=appearance;status.textContent="保存しました。このキャラクターを使用します。";await loadCharacterEditor();await loadCharacterChoices();
 }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
}
async function deleteCharacterEditor(){if(!selectedCharacterId)return;if(!confirm("このキャラクターを削除しますか？"))return;try{await playerAuthRequest({action:"character-delete",id:selectedCharacterId});selectedCharacterId="";selectedCharacterAppearance=null;await loadCharacterEditor();await loadCharacterChoices();}catch(e){$("characterStatus").textContent=e.message;}}

function refreshLoginStatus(){const session=getOnlineSession();const message=session?(session.kind==="admin"?"管理者としてログイン中です。":"プレイヤーとしてログイン中です。オンライン対戦を利用できます。"):"未ログインです。AevOmikujiの匿名IDとパスワードでログインしてください。";for(const id of ["homeLoginStatus","lobbyLoginStatus"]){const el=$(id);if(el)el.textContent=message;}const fields=$("gameLoginFields");if(fields)fields.hidden=!!session;const logout=$("gameLogoutButton");if(logout)logout.hidden=!session;const submit=$("gameLoginButton");if(submit)submit.hidden=!!session;const lobbyLogin=$("lobbyLoginStatus");if(lobbyLogin)lobbyLogin.textContent=message;}
async function loginGameAccount(prefix="game"){const id=$("gameLoginId"),password=$("gameLoginPassword"),button=$("gameLoginButton"),status=$("homeLoginStatus");const anonymousId=(id?.value||"").trim().toUpperCase(),secret=password?.value||"";if(!anonymousId||!secret){if(status)status.textContent="匿名IDとパスワードを入力してください。";return;}button.disabled=true;if(status)status.textContent="ログインしています…";try{const response=await fetch(PLAYER_AUTH_API,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"login",anonymous_id:anonymousId,password:secret})});let data={};try{data=await response.json();}catch{}if(!response.ok||!data.session_token)throw new Error(data.error==="invalid_credentials"?"匿名IDまたはパスワードが違います。":data.error||"ログインに失敗しました。");localStorage.setItem(PLAYER_SESSION_KEY,data.session_token);localStorage.setItem("aevomikuji.auth.id.v1",anonymousId);onlineSessionToken=data.session_token;onlineSessionKind="player";adminAchievementsMode=false;adminAchievementVerified=true;adminAchievementCheckPromise=null;password.value="";const checked=await gameApi("session-check");if(!checked.ok)throw new Error("ログイン状態を確認できませんでした。");refreshLoginStatus();await loadOnlineProfile();await refreshDifficultyCounts();await sendPresence();if(status)status.textContent="ログインしました。";}catch(e){localStorage.removeItem(PLAYER_SESSION_KEY);localStorage.removeItem("aevomikuji.auth.id.v1");onlineSessionToken="";onlineSessionKind="";if(status)status.textContent=e.message;}finally{button.disabled=false;}}
async function logoutGameAccount(){selectedCharacterAppearance=null;selectedCharacterId="";const active=getOnlineSession();if(onlineMatchId)await leaveOnlineMatch();if(active?.kind==="admin")localStorage.removeItem(ADMIN_SESSION_KEY);else{localStorage.removeItem(PLAYER_SESSION_KEY);localStorage.removeItem("aevomikuji.auth.id.v1");}onlineSessionToken="";onlineSessionKind="";adminAchievementsMode=false;adminAchievementVerified=true;adminAchievementCheckPromise=null;onlineProfileReady=false;onlineNickname="";refreshLoginStatus();const home=$("homeLoginStatus");if(home)home.textContent="ログアウトしました。";}
async function gameApi(action,extra={},publicAccess=false){if(!onlineSessionToken&&!publicAccess)throw new Error("AevOmikujiのアカウントにログインしてください。");const headers={"content-type":"application/json"};if(onlineSessionToken)headers.authorization="Bearer "+onlineSessionToken;const res=await fetch(GAME_API,{method:"POST",headers,body:JSON.stringify({action,...extra})});let data={};try{data=await res.json();}catch{}if(!res.ok||data.error)throw new Error(data.error==="session_expired"?"ログイン期限が切れています。AevOmikujiで再ログインしてください。":(data.detail||data.error||"通信に失敗しました。"));return data;}
async function loadOnlineProfile(){const data=await gameApi("profile-get");onlineNickname=data.profile?.nickname||"";onlineProfileReady=!!onlineNickname;const input=$("nicknameInput");if(input)input.value=onlineNickname;$("nicknameStatus").textContent=onlineProfileReady?"現在のニックネーム："+onlineNickname:"初回ログインです。ゲーム内ニックネームを設定してください。";$("onlineJoin").disabled=!onlineProfileReady;}
async function saveOnlineNickname(){const value=$("nicknameInput").value.trim();$("nicknameSave").disabled=true;try{const data=await gameApi("profile-set",{nickname:value});onlineNickname=data.nickname;onlineProfileReady=true;$("nicknameStatus").textContent="ニックネームを保存しました："+onlineNickname;$("onlineJoin").disabled=false;}catch(e){$("nicknameStatus").textContent=e.message;}finally{$("nicknameSave").disabled=false;}}
function selectedOnlineDifficulty(){return $("onlineDifficulty").value||"NORMAL";}
function renderDifficultyCounts(counts={}){const host=$("difficultyOnlineCounts");if(host)host.innerHTML=DIFFS.map(d=>'<div class="online-difficulty-row"><b>'+d+'</b><strong>'+Number(counts[d]||0)+'人</strong></div>').join("");const total=DIFFS.reduce((s,d)=>s+Number(counts[d]||0),0);$("onlineCount").textContent="オンライン："+total+"人（EASY "+Number(counts.EASY||0)+"／NORMAL "+Number(counts.NORMAL||0)+"／HARD "+Number(counts.HARD||0)+"）";}
async function refreshDifficultyCounts(){const stats=await gameApi("public-stats");renderDifficultyCounts(stats.difficulty_counts||{});return stats.difficulty_counts||{};}
async function sendPresence(){if(onlineSessionToken)await gameApi("presence-heartbeat",{difficulty:selectedOnlineDifficulty()});}
function renderMatchmaking(data){onlineMatchSnapshot=data;const match=data.match||{},players=data.players||[];$("onlineRoomCount").textContent=players.length+" / "+(match.capacity||matchSize);$("onlineRoster").innerHTML=players.map(p=>"<div>"+(Number(p.slot)+1)+". "+(p.is_bot?"🤖 ":"")+String(p.display_name||"プレイヤー").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))+(p.is_admin?" ★":"")+(Array.isArray(p.trophy_ids)&&p.trophy_ids.length?" <span title=\"解除済みトロフィー\">"+("🏆".repeat(Math.min(p.trophy_ids.length,15)))+"</span>":"")+"</div>").join("")||"参加者を検索しています…";if(match.status==="waiting"){const sec=Math.max(0,Math.ceil((new Date(match.waiting_until).getTime()-Date.now())/1000));$("onlineStatus").textContent="同じ難易度のプレイヤーを自動検索中…";$("onlineTimer").textContent="BOT補充まで："+sec+"秒";$("onlineJoin").disabled=true;}else if(match.status==="countdown"){const sec=Math.max(0,Math.ceil((new Date(match.countdown_until).getTime()-Date.now())/1000));$("onlineStatus").textContent="マッチ成立！試合開始まで";$("onlineTimer").textContent=sec+"秒";$("onlineJoin").disabled=true;}else if(match.status==="running"){$("onlineStatus").textContent="マッチング完了。試合参加者を確認しました。";$("onlineTimer").textContent="参加者："+players.length+"人";$("onlineJoin").disabled=true;}}
async function pollOnlineMatch(){if(!onlineMatchId)return;try{const data=await gameApi("matchmaking-poll",{match_id:onlineMatchId});onlineActorKey=data.self_actor_key||onlineActorKey;renderMatchmaking(data);if(data.match?.status==="running"&&!onlineRaceStarted){onlineMatchSnapshot=data;onlineRaceStarted=true;if(onlinePollTimer!==null){clearInterval(onlinePollTimer);onlinePollTimer=null;}await startGame(true);}}catch(e){$("onlineStatus").textContent=e.message;if(/not_in_match|session_expired/.test(e.message))stopOnlinePolling();}}
function stopOnlinePolling(){if(onlinePollTimer!==null){clearInterval(onlinePollTimer);onlinePollTimer=null;}if(onlineStateTimer!==null){clearInterval(onlineStateTimer);onlineStateTimer=null;}if(onlineHeartbeatTimer!==null){clearInterval(onlineHeartbeatTimer);onlineHeartbeatTimer=null;}closeOnlineRealtime();}
async function openOnlineLobby(){const session=getOnlineSession();showScreen("onlineLobby");$("onlineStatus").textContent="AevOmikujiアカウントを確認しています…";$("onlineJoin").disabled=false;$("onlineRoomCount").textContent="0 / "+$("onlinePlayers").value;$("onlineRoster").textContent="マッチング待機者はいません。";$("onlineTimer").textContent="";const host=$("difficultyOnlineCounts");if(host)host.innerHTML='<div class="small">人数を取得しています…</div>';if(!session){$("onlineStatus").textContent="AevOmikujiにログインしてから戻ってください。ゲーム専用アカウントは作成しません。";$("onlineJoin").disabled=true;return;}onlineSessionToken=session.token;onlineSessionKind=session.kind;try{await loadCharacterChoices();const checked=await gameApi("session-check");if(!checked.ok)throw new Error("ログイン状態を確認できません。");await loadOnlineProfile();await refreshDifficultyCounts();await sendPresence();const resumed=await gameApi("matchmaking-resume");if(resumed.resumed&&resumed.match){onlineMatchId=resumed.match.id;onlineMatchSnapshot=resumed;onlineActorKey=resumed.self_actor_key||onlineActorKey;onlineResumeState=resumed.self_state||null;renderMatchmaking(resumed);if(resumed.match.status==="running"){onlineRaceStarted=true;await startGame(true,true);}else{onlinePollTimer=setInterval(pollOnlineMatch,1000);$("onlineStatus").textContent="前回のマッチへ再接続しました。";}}onlineHeartbeatTimer=setInterval(async()=>{try{await sendPresence();await refreshDifficultyCounts();}catch(e){$("onlineStatus").textContent=e.message;}},20000);$("onlineStatus").textContent=(checked.role==="admin"?"管理者":"プレイヤー")+"として接続しました。ニックネームを確認してください。";}catch(e){$("onlineStatus").textContent=e.message;$("onlineJoin").disabled=true;}}
async function joinOnlineMatch(){if(onlineMatchId)return;if(!onlineProfileReady){$("onlineStatus").textContent="先にゲーム内ニックネームを設定してください。";return;}matchSize=Number($("onlinePlayers").value);activeDiff=selectedOnlineDifficulty();$("onlineJoin").disabled=true;$("onlineStatus").textContent="自動マッチメイキングに参加しています…";try{await characterSelectionPromise;await sendPresence();const trophyIds=[...new Set(Object.values(saveData.onlineTrophies||{}).flat())];const data=await gameApi("matchmaking-join",{difficulty:activeDiff,capacity:matchSize,trophy_ids:trophyIds});onlineMatchId=data.match?.id||null;onlineActorKey=data.self_actor_key||"";onlineMatchSnapshot=data;if(!onlineMatchId)throw new Error("マッチング情報を受信できませんでした。");renderMatchmaking(data);onlinePollTimer=setInterval(pollOnlineMatch,1000);await pollOnlineMatch();}catch(e){$("onlineStatus").textContent=e.message;$("onlineJoin").disabled=false;}}
async function leaveOnlineMatch(){stopOnlinePolling();if(onlineMatchId){try{await gameApi("matchmaking-leave",{match_id:onlineMatchId});}catch{}}onlineMatchId=null;onlineMatchSnapshot=null;onlineRaceStarted=false;onlineActorKey="";$("onlineRoomCount").textContent="0 / "+$("onlinePlayers").value;$("onlineRoster").textContent="マッチングに参加していません。";$("onlineTimer").textContent="";$("onlineJoin").disabled=false;$("onlineStatus").textContent="マッチングを退出しました。";}

const GAME_SUPPORT_TICKETS_KEY="rainbow-climbers-support-tickets-v1";
function supportEsc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function openGameSupport(){
 const session=getOnlineSession();if(session){onlineSessionToken=session.token;onlineSessionKind=session.kind;try{await gameApi("session-check");}catch{onlineSessionToken="";onlineSessionKind="";}}
 showScreen("gameSupport");
 $("gameSupportAdmin").classList.toggle("hidden",onlineSessionKind!=="admin");
 $("gameSupportStatus").textContent="問い合わせを読み込んでいます…";
 await refreshGameSupport();
}
function localGameTickets(){try{return JSON.parse(localStorage.getItem(GAME_SUPPORT_TICKETS_KEY)||"[]");}catch{return[];}}
async function refreshGameSupport(){
 const tickets=onlineSessionToken?(await gameApi("support-list")).requests||[]:localGameTickets();
 const known=localGameTickets();
 for(const t of tickets){if(!known.some(x=>x.id===t.id))known.unshift({id:t.id,subject:t.subject});}
 localStorage.setItem(GAME_SUPPORT_TICKETS_KEY,JSON.stringify(known.slice(0,50)));
 $("gameSupportTickets").innerHTML=tickets.length?tickets.map(t=>'<article class="achievement"><b>'+supportEsc(t.subject)+'</b><div class="small">受付ID：'+supportEsc(t.id)+'</div><div class="small">状態：'+supportEsc(({pending:"受付済み",need_more_info:"追加情報待ち",resolved:"解決済み"})[t.status]||t.status)+'</div><button class="secondary" data-game-ticket="'+supportEsc(t.id)+'">内容・返信を確認</button></article>').join(""):"<p class='small'>問い合わせはありません。</p>";
 $("gameSupportStatus").textContent="問い合わせ一覧を更新しました。";
 if(onlineSessionKind==="admin")await refreshGameSupportAdmin();
}
async function showGameSupportThread(id,admin=false){
 const target=admin?$("gameSupportAdminThread"):$("gameSupportThread");
 target.innerHTML="<p class='small'>読み込み中…</p>";
 try{
  const ticket=localGameTickets().find(x=>x.id===id);const d=await gameApi("support-thread",{request_id:id,access_key:ticket?.accessKey||""},true),r=d.request,msgs=d.messages||[];
  const body=msgs.map(m=>'<div class="notice"><b>'+(m.sender_type==="admin"?"管理者からの返信":"あなたからの送信")+'</b><p>'+supportEsc(m.message).replace(/\n/g,"<br>")+'</p><small>'+supportEsc(new Date(m.created_at).toLocaleString("ja-JP"))+'</small></div>').join("");
  const add=admin?'<label>管理者返信<textarea id="gameSupportReply" maxlength="3000" rows="4"></textarea></label><label>返信後の状態<select id="gameSupportReplyStatus"><option value="pending">対応中</option><option value="need_more_info">追加情報待ち</option></select></label><button id="gameSupportSendReply">返信する</button><button class="secondary" id="gameSupportResolve">解決済みにする</button>':(r.status!=="resolved"?'<label>追加情報<textarea id="gameSupportAdditional" maxlength="3000" rows="4"></textarea></label><button id="gameSupportSendAdditional">追加情報を送信</button>':"<p class='small'>解決済みのため返信できません。</p>");
  target.innerHTML='<article class="achievement"><b>'+supportEsc(r.subject)+'</b><p class="small">受付ID：'+supportEsc(r.id)+'<br>状態：'+supportEsc(r.status)+'</p><div class="support-thread">'+body+'</div>'+add+'</article>';
  const send=$("#gameSupportSendAdditional");
  if(send)send.onclick=async()=>{const message=$("#gameSupportAdditional").value.trim();if(message.length<5){$("gameSupportStatus").textContent="5文字以上入力してください。";return;}send.disabled=true;try{await gameApi("support-additional",{request_id:id,message,access_key:ticket?.accessKey||""},true);await showGameSupportThread(id,false);await refreshGameSupport();}catch(e){$("gameSupportStatus").textContent=e.message;send.disabled=false;}};
  const reply=$("#gameSupportSendReply");
  if(reply)reply.onclick=async()=>{const message=$("#gameSupportReply").value.trim(),status=$("#gameSupportReplyStatus").value;if(message.length<2){$("gameSupportStatus").textContent="返信を2文字以上入力してください。";return;}reply.disabled=true;try{await gameApi("support-admin-reply",{request_id:id,message,status});await showGameSupportThread(id,true);await refreshGameSupportAdmin();}catch(e){$("gameSupportStatus").textContent=e.message;reply.disabled=false;}};
  const resolve=$("#gameSupportResolve");
  if(resolve)resolve.onclick=async()=>{if(!confirm("この問い合わせを解決済みにしますか？"))return;resolve.disabled=true;try{await gameApi("support-admin-resolve",{request_id:id});await showGameSupportThread(id,true);await refreshGameSupportAdmin();}catch(e){$("gameSupportStatus").textContent=e.message;resolve.disabled=false;}};
 }catch(e){target.innerHTML='<p class="small">'+supportEsc(e.message)+'</p>';}
}
async function refreshGameSupportAdmin(){
 const d=await gameApi("support-admin-list"),rows=d.requests||[];
 $("gameSupportAdminList").innerHTML=rows.length?rows.map(r=>'<article class="achievement"><b>'+supportEsc(r.subject)+'</b><div class="small">'+supportEsc(r.id)+' ・ '+supportEsc(r.status)+'</div><button class="secondary" data-game-admin-ticket="'+supportEsc(r.id)+'">管理・返信</button></article>').join(""):"<p class='small'>問い合わせはありません。</p>";
}
function initGameSupportHandlers(){
 $("gameSupportBack").onclick=()=>showScreen("home");$("supportHomeBtn").onclick=openGameSupport;
 $("gameSupportRefresh").onclick=()=>refreshGameSupport().catch(e=>$("gameSupportStatus").textContent=e.message);$("gameSupportLookup").onclick=()=>{const id=$("gameSupportLookupId").value.trim(),key=$("gameSupportLookupKey").value.trim();if(!/^[0-9a-f-]{36}$/i.test(id)||!/^[0-9a-f]{64}$/i.test(key)){$("gameSupportStatus").textContent="受付IDまたは照会キーの形式が正しくありません。";return;}const tickets=localGameTickets();tickets.unshift({id,accessKey:key});localStorage.setItem(GAME_SUPPORT_TICKETS_KEY,JSON.stringify(tickets.slice(0,50)));showGameSupportThread(id,false);};
 $("gameSupportTickets").addEventListener("click",e=>{const b=e.target.closest("[data-game-ticket]");if(b)showGameSupportThread(b.dataset.gameTicket,false);});
 $("gameSupportAdminList").addEventListener("click",e=>{const b=e.target.closest("[data-game-admin-ticket]");if(b)showGameSupportThread(b.dataset.gameAdminTicket,true);});
 $("gameSupportCreate").onclick=async()=>{const subject=$("gameSupportSubject").value.trim(),message=$("gameSupportMessage").value.trim(),b=$("gameSupportCreate");if(subject.length<2||message.length<5){$("gameSupportStatus").textContent="件名2文字以上、本文5文字以上で入力してください。";return;}b.disabled=true;try{const d=await gameApi("support-create",{subject,message},true);const tickets=localGameTickets();tickets.unshift({id:d.request.id,subject,accessKey:d.access_key});localStorage.setItem(GAME_SUPPORT_TICKETS_KEY,JSON.stringify(tickets.slice(0,50)));$("gameSupportSubject").value="";$("gameSupportMessage").value="";$("gameSupportStatus").textContent="送信しました。受付ID："+d.request.id+"／照会キー："+d.access_key+"。別端末から確認する場合は、この2つを安全な場所に控えてください。照会キーは再表示できません。";await refreshGameSupport();await showGameSupportThread(d.request.id,false);}catch(e){$("gameSupportStatus").textContent=e.message;}finally{b.disabled=false;}};
}

function achievementDefs(){const out=[];for(const c of CATS){for(let i=0;i<10;i++){let target=STEPS[i],metric=c.metric;if(c.id==="match"){metric=i===0?"sevenWins":i===1?"tenWins":"wins";target=i<2?1:STEPS[i];}out.push({id:c.id+"-"+i,cat:c.id,title:TITLES[c.id][i],desc:DESCS[c.id][i],metric,target});}}return out;}
const ACH=achievementDefs();
let activeDiff="NORMAL",matchSize=7,activeMatchIsOnline=false,scene,camera,renderer,clock,player,bots=[],platforms=[],hazards=[],goal,animFrame=0,playing=false,ended=false,playerStartZ=-1.8,playerContactCooldown=0,activeCourse="forward",lavaMesh=null,lavaLevel=-6.2,climbElapsed=0,meteorEvents=[],meteorTimer=3.8,meteorSequence=0,onlineMeteorEvent=null;
let velocity=new THREE.Vector3(),grounded=false,jumpQueued=false,jumpBufferRemaining=0,keys={},padInput={x:0,y:0},padActive=false,playerJumps=0,matchResults=[],lastTime=0,noticeTimer=0,noticeQueue=[],playerEliminated=false,spectating=false,matchEndWaitStartedAt=0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function showScreen(id){document.querySelectorAll(".screen").forEach(x=>x.classList.remove("active"));$("game").classList.remove("active");if(id==="game")$("game").classList.add("active");else $(id).classList.add("active");}
function notify(msg){noticeQueue.push(msg);if(noticeQueue.length===1)showNextNotice();}
function showNextNotice(){if(!noticeQueue.length)return;const el=$("notice");el.textContent=noticeQueue[0];el.classList.add("show");clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{el.classList.remove("show");noticeQueue.shift();setTimeout(showNextNotice,250);},1700);}
function progressFor(d,a){return Math.min(1,(saveData.onlineStats[d][a.metric]||0)/a.target);}
function updateAchievements(d){if(!activeMatchIsOnline||adminAchievementsMode)return;const stats=saveData.onlineStats[d];for(const a of ACH){if((stats[a.metric]||0)>=a.target&&!saveData.onlineUnlocked[d].includes(a.id)){saveData.onlineUnlocked[d].push(a.id);notify("実績解除："+a.title);}}
for(const c of CATS){const ids=ACH.filter(a=>a.cat===c.id).map(a=>a.id);if(ids.every(id=>saveData.onlineUnlocked[d].includes(id))&&!saveData.onlineTrophies[d].includes(c.id)){saveData.onlineTrophies[d].push(c.id);notify(c.name+"カテゴリトロフィー獲得！");}}
persist();renderTracked();}
function renderTracked(){const ids=saveData.tracked[activeDiff]||[];$("trackedHud").innerHTML="<b>"+activeDiff+" 追跡中</b>"+(ids.length?ids.map(id=>{const a=ACH.find(x=>x.id===id);if(!a)return"";const p=progressFor(activeDiff,a);return '<div class="trackrow">'+a.title+' <span style="float:right">'+Math.floor(p*100)+'%</span><div class="bar"><i style="width:'+(p*100)+'%"></i></div></div>';}).join(""):"<div class='small'>実績画面で1〜3個設定できます</div>");}
let adminAchievementsMode=Boolean(localStorage.getItem(ADMIN_SESSION_KEY)),adminAchievementCheckPromise=null,adminAchievementVerified=false;
async function ensureAdminAchievementMode(){
 if(adminAchievementVerified)return adminAchievementsMode;
 if(adminAchievementCheckPromise)return adminAchievementCheckPromise;
 adminAchievementCheckPromise=(async()=>{
  const adminToken=localStorage.getItem(ADMIN_SESSION_KEY)||"";
  if(!adminToken){adminAchievementsMode=false;adminAchievementVerified=true;return false;}
  onlineSessionToken=adminToken;onlineSessionKind="admin";
  try{
   const result=await gameApi("session-check");
   adminAchievementsMode=result.ok===true&&result.role==="admin";
  }catch(error){adminAchievementsMode=false;console.warn("管理者実績モードの確認に失敗しました",error);}
  adminAchievementVerified=true;
  return adminAchievementsMode;
 })();
 return adminAchievementCheckPromise;
}
function renderAchievements(){const d=$("achDifficulty").value,cat=$("achCategory").value,stats=adminAchievementsMode?Object.fromEntries(ACH.map(a=>[a.metric,Math.max(a.target,...ACH.filter(x=>x.metric===a.metric).map(x=>x.target))])):saveData.onlineStats[d],unlocked=adminAchievementsMode?ACH.map(a=>a.id):saveData.onlineUnlocked[d],trophies=adminAchievementsMode?CATS.map(c=>c.id):saveData.onlineTrophies[d];$("trophySummary").innerHTML='<div class="achievement"><b>'+d+' 実績進捗</b>'+(adminAchievementsMode?'<div class="small"><b>管理者モード：全実績・全カテゴリートロフィー解除済み</b></div>':'')+'<div class="small">解除済み：'+unlocked.length+' / '+ACH.length+'　カテゴリートロフィー：'+trophies.length+' / '+CATS.length+'</div><div class="bar"><i style="width:'+(unlocked.length/ACH.length*100)+'%"></i></div><div class="small">'+CATS.map(c=>(trophies.includes(c.id)?'🏆 ':'🔒 ')+c.name).join("　")+"</div></div>";const list=ACH.filter(a=>cat==="all"||a.cat===cat);$("achievementList").innerHTML=list.map(a=>{const p=adminAchievementsMode?1:progressFor(d,a),un=unlocked.includes(a.id),sel=saveData.tracked[d].includes(a.id);return '<div class="achievement"><div class="achievement-head"><div><b>'+a.title+'</b> '+(un?'🏅':'')+'<div class="small">'+a.desc+'</div></div><div style="text-align:right;white-space:nowrap">'+(stats[a.metric]||0)+' / '+a.target+'<br><button class="'+(sel?'':'secondary')+'" data-track="'+a.id+'" style="padding:6px 9px;font-size:11px">'+(sel?'追跡中':'追跡する')+'</button></div></div><div class="bar"><i style="width:'+(p*100)+'%;background:'+CATS.find(c=>c.id===a.cat).color+'"></i></div></div>';}).join("");}
function toggleTrack(id){const d=$("achDifficulty").value,arr=saveData.tracked[d],i=arr.indexOf(id);if(i>=0)arr.splice(i,1);else if(arr.length<3)arr.push(id);else{notify("追跡できる実績は最大3個です");return;}persist();renderAchievements();if(d===activeDiff)renderTracked();}
function accessoryMaterial(color,metalness=0){
 return new THREE.MeshStandardMaterial({color,roughness:.42,metalness});
}
const ACCESSORY_TEXTURE_MOTIFS={
cap_baseball:["pinstripe","★"],hat_bucket:["dots","●"],hat_beanie:["knit","◆"],hat_crown_paper:["chevron","♛"],hat_rainbow:["rainbow","✦"],hat_moon:["starfield","☾"],hat_celestial:["orbit","✧"],
horn_small:["rings","▲"],horn_crystal:["crystal","◇"],horn_stardragon:["scales","✦"],horn_dragon:["scales","♢"],ears_round:["dots","●"],ears_wing:["feather","✧"],ears_cat:["chevron","◆"],ears_fox:["scales","✦"],
pants_shorts:["grid","▰"],shirt_tee:["pinstripe","✚"],shirt_hoodie:["knit","⌂"],shirt_nebula:["starfield","✦"],shirt_phoenix:["flame","▲"],shirt_cosmic:["circuit","✧"],shirt_star:["starfield","★"],
shoes_sneakers:["grid","＋"],shoes_high_top:["chevron","▲"],shoes_comet:["orbit","✦"],shoes_lightning:["circuit","ϟ"],shoes_starlight:["starfield","✧"],hair_twin:["wave","♥"],hair_prism:["diamond","◇"],hair_gradient:["wave","✦"],hair_short:["pinstripe","◆"],
back_jetpack:["circuit","✚"],back_halo:["orbit","☼"],back_constellation:["starfield","✧"],back_wings:["feather","❧"],tail_fox:["scales","◆"],tail_comet:["orbit","✦"],tail_ribbon:["wave","♥"],tail_basic:["dots","●"],tail_cat:["chevron","◆"],
glasses_round:["grid","○"],face_star:["starfield","★"],face_neon:["circuit","✧"],neck_galaxy:["starfield","✦"],scarf_warm:["knit","❖"]};
function makeAccessoryTexture(item){
 const key=item.model_key||item.accessory_id,[pattern,emblem]=ACCESSORY_TEXTURE_MOTIFS[key]||["grid","◆"];
 const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;const ctx=canvas.getContext("2d");if(!ctx)return null;
 const bg=ctx.createLinearGradient(0,0,512,512);bg.addColorStop(0,"#ffffff");bg.addColorStop(1,"#e8edf7");ctx.fillStyle=bg;ctx.fillRect(0,0,512,512);
 ctx.save();ctx.strokeStyle="rgba(25,35,65,.22)";ctx.fillStyle="rgba(35,48,78,.13)";ctx.lineWidth=9;
 if(["pinstripe","chevron","rainbow"].includes(pattern)){for(let x=-512;x<1024;x+=pattern==="rainbow"?54:42){ctx.beginPath();if(pattern==="chevron"){ctx.moveTo(x,0);ctx.lineTo(x+90,128);ctx.lineTo(x,256);ctx.lineTo(x+90,384);ctx.lineTo(x,512);}else{ctx.moveTo(x,0);ctx.lineTo(x+512,512);}ctx.stroke();}}
 else if(["dots","starfield"].includes(pattern)){for(let y=24;y<512;y+=58)for(let x=24;x<512;x+=58){ctx.beginPath();ctx.arc(x+((y/58)%2)*25,y,pattern==="starfield"&&((x+y)%3===0)?10:5,0,Math.PI*2);ctx.fill();}}
 else if(["grid","circuit"].includes(pattern)){for(let p=0;p<=512;p+=64){ctx.beginPath();ctx.moveTo(p,0);ctx.lineTo(p,512);ctx.moveTo(0,p);ctx.lineTo(512,p);ctx.stroke();}if(pattern==="circuit")for(let y=64;y<512;y+=128)for(let x=64;x<512;x+=128){ctx.beginPath();ctx.arc(x,y,17,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+38,y-38);ctx.stroke();}}
 else if(["knit","feather"].includes(pattern)){for(let y=-30;y<560;y+=34)for(let x=-30;x<560;x+=34){ctx.beginPath();ctx.ellipse(x+((y/34)%2)*17,y,pattern==="knit"?12:7,pattern==="knit"?20:15,.5,0,Math.PI*2);ctx.stroke();}}
 else if(["wave","flame"].includes(pattern)){for(let y=0;y<512;y+=52){ctx.beginPath();for(let x=0;x<=512;x+=8){const yy=y+Math.sin(x/28+y/45)*(pattern==="flame"?24:16);if(x===0)ctx.moveTo(x,yy);else ctx.lineTo(x,yy);}ctx.stroke();}}
 else if(["diamond","crystal","scales"].includes(pattern)){for(let y=-64;y<576;y+=64)for(let x=-64;x<576;x+=64){ctx.beginPath();if(pattern==="scales")ctx.arc(x+32,y+32,30,Math.PI,Math.PI*2);else{ctx.moveTo(x+32,y);ctx.lineTo(x+64,y+32);ctx.lineTo(x+32,y+64);ctx.lineTo(x,y+32);ctx.closePath();}ctx.stroke();}}
 else for(let ring=1;ring<7;ring++){ctx.beginPath();ctx.arc(256,256,ring*38,0,Math.PI*2);ctx.stroke();}
 ctx.restore();
 const seed=[...key].reduce((value,char)=>((value*33)+char.charCodeAt(0))>>>0,5381);
 // High-resolution micro-detail: deterministic stitch marks, grain and edge seams.
 ctx.save();ctx.globalAlpha=.22;ctx.strokeStyle="rgba(22,30,58,.55)";ctx.lineWidth=2;
 for(let i=0;i<96;i++){const x=(seed*(i+11)+i*97)%480+16,y=((seed>>>((i%4)*6))+i*61)%480+16;if(i%3===0){ctx.beginPath();ctx.arc(x,y,2+(i%4),0,Math.PI*2);ctx.stroke();}else{ctx.beginPath();ctx.moveTo(x-4,y-3);ctx.lineTo(x+4,y+3);ctx.stroke();}}
 ctx.globalAlpha=.34;ctx.lineWidth=4;ctx.strokeRect(8,8,496,496);ctx.strokeRect(17,17,478,478);ctx.restore();
 ctx.save();ctx.globalAlpha=.16;ctx.strokeStyle="rgba(28,39,70,.65)";ctx.lineWidth=5;
 for(let i=0;i<5+(seed%9);i++){const x=(seed*(i+3)+i*71)%512,y=((seed>>>((i%4)*5))+i*53)%512;ctx.beginPath();if(i%3===0){ctx.arc(x,y,10+(seed+i*7)%24,0,Math.PI*2);}else if(i%3===1){ctx.moveTo(x-18,y-12);ctx.lineTo(x+18,y+12);ctx.lineTo(x-8,y+22);}else{ctx.moveTo(x-16,y);ctx.lineTo(x+16,y);ctx.moveTo(x,y-16);ctx.lineTo(x,y+16);}ctx.stroke();}
 ctx.restore();
 ctx.save();ctx.fillStyle="rgba(255,255,255,.82)";ctx.beginPath();ctx.arc(256,256,94,0,Math.PI*2);ctx.fill();ctx.strokeStyle="rgba(24,34,62,.25)";ctx.lineWidth=8;ctx.beginPath();ctx.arc(256,256,94,0,Math.PI*2);ctx.stroke();ctx.fillStyle="rgba(27,39,69,.72)";ctx.font="bold 118px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(emblem,256,258);ctx.strokeStyle="rgba(255,255,255,.8)";ctx.lineWidth=5;ctx.strokeRect(12,12,488,488);ctx.strokeRect(25,25,462,462);ctx.restore();
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;texture.needsUpdate=true;return texture;
}
function makeAccessoryModel(item,appearance){
 const cat=item.category,key=item.model_key||item.accessory_id,color=appearance.colors?.[cat]||appearance.colors?.accessory||item.default_color||"#f4e27a";
 const mat=accessoryMaterial(color,["horn_crystal","horn_stardragon","hat_celestial","back_halo"].includes(key)?.45:0);
 const rarityFinish={normal:[0,.62,0],rare:[.12,.5,0],super_rare:[.25,.4,.035],epic:[.38,.34,.075],legendary:[.58,.28,.16]}[item.rarity]||[0,.48,0];
 mat.metalness=Math.max(mat.metalness,rarityFinish[0]);mat.roughness=rarityFinish[1];
 if(rarityFinish[2]){mat.emissive=new THREE.Color(color);mat.emissiveIntensity=rarityFinish[2];}
 const group=new THREE.Group();group.name="accessory-"+key;group.userData.accessoryId=item.accessory_id;const texture=makeAccessoryTexture(item);if(texture){mat.map=texture;mat.bumpMap=texture;mat.roughnessMap=texture;mat.bumpScale=.028;mat.needsUpdate=true;}const add=(geo,m=mat,x=0,y=0,z=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);group.add(o);return o;};
 const accent=accessoryMaterial(appearance.colors?.accent||"#ffffff",.25);
 if(cat==="hat"){
  if(key==="cap_baseball"){add(new THREE.SphereGeometry(.37,16,12,0,Math.PI*2,0,Math.PI/2),mat,0,1.03,0);add(new THREE.BoxGeometry(.48,.06,.34),mat,0,1.01,.31);}
  else if(key==="hat_bucket"){add(new THREE.CylinderGeometry(.31,.34,.22,20),mat,0,1.04,0);add(new THREE.CylinderGeometry(.49,.49,.055,24),mat,0,.94,0);}
  else if(key==="hat_beanie"){add(new THREE.SphereGeometry(.37,18,12),mat,0,1.04,0);add(new THREE.TorusGeometry(.31,.07,8,20),mat,0,.91,0);}
  else if(key==="hat_crown_paper"||key==="hat_rainbow"){add(new THREE.CylinderGeometry(.34,.34,.13,24),mat,0,.98,0);for(let i=0;i<5;i++){const a=i*Math.PI*2/5;add(new THREE.ConeGeometry(.09,.32,5),i%2?accent:mat,Math.cos(a)*.25,1.19,Math.sin(a)*.25);}}
  else if(key==="hat_moon"){add(new THREE.TorusGeometry(.25,.08,10,24),mat,0,1.08,0);add(new THREE.SphereGeometry(.17,16,12),accent,.18,1.18,0);}
  else if(key==="hat_celestial"){add(new THREE.CylinderGeometry(.32,.38,.35,12),mat,0,1.08,0);add(new THREE.TorusGeometry(.36,.035,8,24),accent,0,.9,0);add(new THREE.SphereGeometry(.1,12,8),accent,0,1.3,0);}
  else {add(new THREE.SphereGeometry(.36,16,12,0,Math.PI*2,0,Math.PI/2),mat,0,1.03,0);add(new THREE.TorusGeometry(.37,.035,8,24),accent,0,.99,0);}
 }else if(cat==="horns"){
  const h=key==="horn_small"?.32:key==="horn_crystal"?.48:key==="horn_stardragon"?.62:.52;
  for(const side of [-1,1]){const horn=add(new THREE.ConeGeometry(key==="horn_crystal"?.12:.15,h, key==="horn_crystal"?6:9),mat,side*.23,1.12,0);horn.rotation.z=side*-.32;if(key==="horn_crystal")add(new THREE.OctahedronGeometry(.13),accent,side*.23,1.12+h*.38,0);}
 }else if(cat==="ears"){
  for(const side of [-1,1]){const geo=key==="ears_round"?new THREE.SphereGeometry(.2,12,10):new THREE.ConeGeometry(key==="ears_wing"?.2:.17,.46,8);const ear=add(geo,mat,side*.36,1.12,-.015);ear.rotation.z=side*-.42;if(key==="ears_cat"||key==="ears_fox"){const inner=accessoryMaterial("#f3a6b9");add(new THREE.ConeGeometry(.075,.25,7),inner,side*.36,1.12,.11);}}
 }else if(cat==="clothes"){
  if(key==="pants_shorts"){add(new THREE.BoxGeometry(.72,.34,.52),mat,0,.22,.015);for(const side of [-1,1])add(new THREE.BoxGeometry(.24,.34,.54),accent,side*.22,.22,.025);}
  else{
   const cloth=add(new THREE.CapsuleGeometry(.505,.64,5,14),mat,0,.58,0);cloth.scale.set(1.04,1,1.04);
   if(key==="shirt_hoodie"||key==="shirt_nebula"){add(new THREE.TorusGeometry(.18,.075,8,18),mat,0,.93,-.08);}
   if(key==="shirt_phoenix"||key==="shirt_cosmic"){add(new THREE.BoxGeometry(.7,.12,.06),accent,0,.48,.49);}
   if(key==="shirt_star"){add(new THREE.OctahedronGeometry(.16),accent,0,.64,.51);}
  }
 }else if(cat==="shoes"){
  for(const side of [-1,1]){
   if(key==="shoes_sneakers"){
    const upper=add(new THREE.BoxGeometry(.36,.22,.5),mat,side*.22,.105,.1);upper.rotation.x=-.06;
    add(new THREE.BoxGeometry(.38,.065,.53),accent,side*.22,.025,.1);
    add(new THREE.SphereGeometry(.16,12,8),mat,side*.22,.12,.31);
    for(let lace=0;lace<3;lace++)add(new THREE.BoxGeometry(.19,.025,.035),accent,side*.22,.19,.02+lace*.09);
    add(new THREE.BoxGeometry(.32,.035,.05),accent,side*.22,.23,-.08);
   }else{
    add(new THREE.BoxGeometry(.34,.2,.48),mat,side*.22,.09,.1);
    add(new THREE.BoxGeometry(.34,.055,.49),accent,side*.22,.025,.1);
    if(key==="shoes_high_top"||key==="shoes_comet"||key==="shoes_lightning")add(new THREE.BoxGeometry(.28,.18,.08),accent,side*.22,.17,-.02);
   }
  }
 }else if(cat==="hair"){
  add(new THREE.SphereGeometry(.39,18,12,0,Math.PI*2,0,Math.PI/2),mat,0,1.02,-.02);
  if(key==="hair_twin"){for(const side of [-1,1])add(new THREE.SphereGeometry(.18,12,10),mat,side*.37,.98,-.02);}
  if(key==="hair_prism"||key==="hair_gradient")for(let i=0;i<3;i++)add(new THREE.SphereGeometry(.12,10,8),i===1?accent:mat,(i-1)*.2,1.2,-.02);
 }else if(cat==="back"){
  if(key==="back_jetpack"){for(const side of [-1,1]){add(new THREE.CylinderGeometry(.12,.15,.52,12),mat,side*.2,.53,-.48);add(new THREE.ConeGeometry(.1,.2,10),accent,side*.2,.2,-.48);}}
  else if(key==="back_halo"){const halo=add(new THREE.TorusGeometry(.52,.045,10,32),mat,0,1.1,-.6);halo.rotation.x=.25;}
  else if(key==="back_constellation"){const cape=add(new THREE.ConeGeometry(.58,.9,4,1,true),mat,0,.38,-.45);cape.rotation.x=Math.PI;}
  else for(const side of [-1,1]){const wing=add(new THREE.SphereGeometry(.32,12,10),mat,side*.42,.72,-.48);wing.scale.set(1.1,.55,1.45);wing.rotation.z=side*.4;if(key==="back_wings")for(let i=0;i<3;i++)add(new THREE.ConeGeometry(.09,.32,7),accent,side*(.35+i*.1),.85-i*.13,-.58);}
 }else if(cat==="tail"){
  const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(0,.38,-.35),new THREE.Vector3(0,.22,-.72),new THREE.Vector3(key==="tail_fox"?.3:.12,.4,-.95),new THREE.Vector3(key==="tail_comet"?.48:.18,.72,-1.12)]);
  add(new THREE.TubeGeometry(curve,18,key==="tail_fox"?.14:.105,8,false),mat);
  if(key==="tail_comet")add(new THREE.SphereGeometry(.17,12,10),accent,.48,.72,-1.12);
  if(key==="tail_ribbon"){const ribbon=add(new THREE.TorusGeometry(.17,.05,8,18),accent,.18,.7,-1.12);ribbon.rotation.x=Math.PI/2;}
 }else if(cat==="face"){
  if(key==="glasses_round"){for(const side of [-1,1]){const lens=add(new THREE.TorusGeometry(.13,.025,8,20),mat,side*.17,.72,.46);lens.scale.set(1,1,.45);}add(new THREE.BoxGeometry(.16,.025,.025),mat,0,.72,.46);}
  else {const star=add(new THREE.OctahedronGeometry(.13),mat,0,.72,.47);star.scale.set(1,1,.25);}
 }else if(cat==="neck"){
  const scarf=add(new THREE.TorusGeometry(.3,.09,8,24),mat,0,.9,0);scarf.rotation.x=Math.PI/2;
  if(key==="neck_galaxy"){for(let i=0;i<7;i++){const a=i*Math.PI*2/7;add(new THREE.SphereGeometry(.035,8,6),accent,Math.cos(a)*.3,.9,Math.sin(a)*.3);}add(new THREE.OctahedronGeometry(.12),accent,0,.72,.31);}
  else {const end=add(new THREE.BoxGeometry(.16,.42,.06),mat,.19,.58,.3);end.rotation.z=-.18;add(new THREE.SphereGeometry(.07,10,8),accent,.19,.36,.32);}
 }
 // Item-specific sculpting: distinct silhouettes, trims and ornaments per model key.
 const sphere=(x,y,z,sx,sy,sz,m=accent)=>{const o=add(new THREE.SphereGeometry(1,14,10),m,x,y,z);o.scale.set(sx,sy,sz);return o;};
 const star=(x,y,z,size=.1,m=accent)=>add(new THREE.OctahedronGeometry(size),m,x,y,z);
 const band=(x,y,z,r,t=.025,m=accent)=>add(new THREE.TorusGeometry(r,t,7,24),m,x,y,z);
 if(key==="cap_baseball"){const badge=star(0,1.04,.37,.085,accent);band(0,.99,0,.375,.018,accent);}
 if(key==="hat_bucket"){band(0,.93,0,.48,.025,accent);for(let k=0;k<8;k++){const a=k*Math.PI/4;sphere(Math.cos(a)*.31,1.05,Math.sin(a)*.31,.025,.035,.025,accent);}}
 if(key==="hat_beanie"){sphere(0,1.42,0,.09,.12,.09,accent);band(0,.93,0,.32,.035,accent);}
 if(key==="hat_crown_paper"||key==="hat_rainbow"){for(let k=0;k<5;k++){const a=k*Math.PI*2/5;star(Math.cos(a)*.27,1.27,Math.sin(a)*.27,.07,k%2?accent:mat);}band(0,1.02,0,.35,.035,accent);}
 if(key==="hat_moon"){const crescent=add(new THREE.TorusGeometry(.2,.055,8,24,Math.PI*1.45),accent,.18,1.22,0);crescent.rotation.z=.8;star(-.22,1.26,.04,.06);}
 if(key==="hat_celestial"){for(let k=0;k<3;k++)band(0,.98+k*.1,0,.36-k*.02,.018,accent);star(0,1.38,0,.12);}
 if(key==="horn_dragon"||key==="horn_stardragon"){for(const side of [-1,1]){const points=[new THREE.Vector3(side*.22,1.03,0),new THREE.Vector3(side*.32,1.24,.02),new THREE.Vector3(side*.25,1.48,.05),new THREE.Vector3(side*.12,1.63,.12)];const tube=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,key==="horn_stardragon"?.085:.105,10,false);add(tube,mat);if(key==="horn_stardragon"){band(side*.25,1.25,0,.12,.02,accent);star(side*.12,1.65,.12,.09,accent);}}}
 if(key==="horn_crystal"){for(const side of [-1,1]){const crystal=add(new THREE.OctahedronGeometry(.18,1),accent,side*.23,1.32,.02);crystal.scale.set(.7,1.8,.7);}}
 if(key==="horn_small"){for(const side of [-1,1])sphere(side*.23,1.15,0,.07,.09,.07,accent);}
 if(key==="ears_cat"||key==="ears_fox"){for(const side of [-1,1]){const inner=add(new THREE.ConeGeometry(.09,.28,7),accent,side*.36,1.12,.12);inner.scale.set(.8,1,.3);}}
 if(key==="ears_wing"){for(const side of [-1,1])for(let k=0;k<3;k++){const feather=add(new THREE.SphereGeometry(.11,10,8),k%2?accent:mat,side*(.32+k*.08),1.04-k*.1,-.04);feather.scale.set(.55,1.5,.5);feather.rotation.z=side*.45;}}
 if(key==="shirt_tee"){for(const side of [-1,1]){const sleeve=add(new THREE.CylinderGeometry(.14,.18,.28,12),mat,side*.49,.79,0);sleeve.rotation.z=side*.85;}add(new THREE.BoxGeometry(.34,.16,.025),accent,0,.57,.51);}
 if(key==="shirt_hoodie"){add(new THREE.BoxGeometry(.28,.22,.035),accent,0,.43,.51);for(const side of [-1,1]){const cord=add(new THREE.CylinderGeometry(.012,.012,.25,6),accent,side*.08,.82,.5);cord.rotation.z=side*.12;}}
 if(key==="shirt_nebula"){for(let k=0;k<5;k++){const x=(k-2)*.13;star(x,.58,.51,.045,k%2?accent:mat);}for(const side of [-1,1])band(side*.38,.68,0,.12,.025,accent);}
 if(key==="shirt_phoenix"){const wingL=add(new THREE.ConeGeometry(.12,.48,6),accent,-.18,.64,.53);wingL.rotation.z=-.7;const wingR=add(new THREE.ConeGeometry(.12,.48,6),accent,.18,.64,.53);wingR.rotation.z=.7;star(0,.68,.54,.12);}
 if(key==="shirt_cosmic"){for(const side of [-1,1]){const pauldron=sphere(side*.4,.88,0,.19,.18,.2,accent);pauldron.rotation.z=side*.2;}for(let k=0;k<4;k++)star((k-1.5)*.15,.56,.53,.045);}
 if(key==="shirt_star"){star(0,.62,.53,.15,accent);for(const side of [-1,1])star(side*.25,.52,.52,.055,accent);}
 if(key==="pants_shorts"){for(const side of [-1,1]){add(new THREE.BoxGeometry(.09,.24,.04),accent,side*.23,.22,.3);}}
 if(key.startsWith("shoes_")){for(const side of [-1,1]){for(let k=0;k<3;k++){const lace=add(new THREE.BoxGeometry(.18,.018,.035),accent,side*.22,.14+k*.035,.34);lace.rotation.z=side*.08;}band(side*.22,.035,.1,.15,.025,accent);}}
 if(key==="shoes_high_top"){for(const side of [-1,1]){add(new THREE.BoxGeometry(.32,.2,.18),mat,side*.22,.2,-.02);band(side*.22,.18,.1,.12,.02,accent);}}
 if(key==="shoes_comet"){for(const side of [-1,1]){star(side*.22,.22,.34,.1,accent);const streak=add(new THREE.ConeGeometry(.055,.35,7),accent,side*.22,.13,-.22);streak.rotation.x=Math.PI/2;}}
 if(key==="shoes_starlight"){for(const side of [-1,1]){star(side*.22,.2,.32,.12,accent);for(let k=0;k<4;k++)sphere(side*.22+(k-1.5)*.05,.1,.35,.018,.018,.018,accent);}}
 if(key==="shoes_lightning"){for(const side of [-1,1]){const bolt=add(new THREE.TorusKnotGeometry(.07,.018,40,6,2,3),accent,side*.22,.2,.28);bolt.scale.set(.8,1.2,.4);}}
 if(key==="hair_short"){for(let k=0;k<5;k++){const bang=add(new THREE.SphereGeometry(.12,10,8),mat,(k-2)*.13,.94,.27);bang.scale.set(1.1,.75,.65);}}
 if(key==="hair_twin"){for(const side of [-1,1]){for(let k=0;k<3;k++){const lock=add(new THREE.ConeGeometry(.09,.48,8),mat,side*(.35+k*.045),.76-k*.04,-.02);lock.rotation.z=side*.08;}}}
 if(key==="hair_gradient"||key==="hair_prism"){for(let k=0;k<7;k++){const spike=add(new THREE.ConeGeometry(.07,.26,7),k%2?accent:mat,(k-3)*.095,1.15+Math.sin(k)*.04,.04);spike.rotation.z=(k-3)*-.12;}}
 if(key==="back_wings"){for(const side of [-1,1])for(let k=0;k<5;k++){const feather=add(new THREE.SphereGeometry(.14,10,8),k%2?accent:mat,side*(.38+k*.08),.82-k*.1,-.55);feather.scale.set(.45,1.8,.55);feather.rotation.z=side*(.45+k*.08);}}
 if(key==="back_jetpack"){for(const side of [-1,1]){band(side*.2,.72,-.48,.14,.025,accent);add(new THREE.CylinderGeometry(.035,.06,.28,8),accent,side*.2,.25,-.48);}}
 if(key==="back_halo"){for(let k=0;k<8;k++){const a=k*Math.PI/4;star(Math.cos(a)*.52,1.1,Math.sin(a)*.52,.055,accent);}}
 if(key==="back_constellation"){for(let k=0;k<8;k++){const x=(k%4-1.5)*.2,y=.25+Math.floor(k/4)*.3;star(x,y,-.52,.05,accent);}}
 if(key==="tail_basic"||key==="tail_cat"||key==="tail_fox"){const tuft=add(new THREE.SphereGeometry(key==="tail_fox"?.2:.13,12,10),accent,key==="tail_fox"?.3:.18,.7,-1.08);tuft.scale.set(1.1,1.25,.9);if(key==="tail_fox")for(let k=0;k<3;k++){const tip=add(new THREE.ConeGeometry(.07,.24,7),accent,.3+(k-1)*.1,.82,-1.1);tip.rotation.z=(k-1)*.3;}}
 if(key==="tail_comet"){for(let k=0;k<3;k++){const ring=band(.48,.72,-1.12,.12+k*.04,.018,accent);ring.rotation.y=k*.35;}star(.48,.72,-1.12,.13,accent);}
 if(key==="tail_ribbon"){for(const side of [-1,1]){const ribbon=add(new THREE.BoxGeometry(.08,.38,.025),accent,.18+side*.09,.57,-1.1);ribbon.rotation.z=side*.35;}}
 if(key==="glasses_round"){for(const side of [-1,1]){band(side*.17,.72,.46,.14,.022,accent);}}
 if(key==="face_star"){star(0,.72,.49,.13,accent);for(const side of [-1,1])star(side*.27,.73,.47,.045,accent);}
 if(key==="face_neon"){const visor=add(new THREE.BoxGeometry(.58,.12,.045),mat,0,.72,.48);visor.material=accessoryMaterial(color,.55);band(0,.72,.48,.22,.018,accent);}
 if(key==="scarf_warm"){for(const side of [-1,1]){const tail=add(new THREE.BoxGeometry(.14,.42,.08),mat,side*.18,.58,.28);tail.rotation.z=side*.18;}}
 if(key==="neck_galaxy"){star(0,.72,.38,.12,accent);}
 // Align every hat model to the top surface of the bean character.
 if(cat==="hat"){
  group.updateMatrixWorld(true);
  const hatBounds=new THREE.Box3().setFromObject(group);
  if(Number.isFinite(hatBounds.min.y))group.position.y+=1.4-hatBounds.min.y;
 }
 // Rarity-specific visual effects: orbit ring and floating glints for high-tier items.
 const rarityFxStyle={
  rare:{color:0x63c9ff,ring:.34,count:3,speed:.55},
  super_rare:{color:0x9c7bff,ring:.42,count:5,speed:.8},
  epic:{color:0xff8bd7,ring:.5,count:7,speed:1.05},
  legendary:{color:0xffd76a,ring:.58,count:10,speed:1.35}
 }[item.rarity];
 if(rarityFxStyle){
  const fx=new THREE.Group();fx.name="accessory-rarity-effect";fx.userData.rarityEffect=true;fx.userData.effectSpeed=rarityFxStyle.speed;
  const glow=new THREE.MeshBasicMaterial({color:rarityFxStyle.color,transparent:true,opacity:item.rarity==="rare"?.28:.42,blending:THREE.AdditiveBlending,depthWrite:false});
  const orbit=new THREE.Mesh(new THREE.TorusGeometry(rarityFxStyle.ring,.012,6,48),glow);orbit.rotation.x=Math.PI/2.7;fx.add(orbit);
  const sparkMat=new THREE.MeshBasicMaterial({color:rarityFxStyle.color,transparent:true,opacity:.86,blending:THREE.AdditiveBlending,depthWrite:false});
  for(let i=0;i<rarityFxStyle.count;i++){
   const a=i*Math.PI*2/rarityFxStyle.count,rad=rarityFxStyle.ring+.06;
   const sparkle=new THREE.Mesh(new THREE.OctahedronGeometry(item.rarity==="legendary"?.045:.032,0),sparkMat);
   sparkle.position.set(Math.cos(a)*rad,.9+Math.sin(a*2)*.18,Math.sin(a)*rad);sparkle.userData.sparklePhase=a;fx.add(sparkle);
  }
  group.add(fx);
 }
 return group;
}
function updateAccessoryRarityEffects(root,time=performance.now()*.001){
 if(!root)return;
 root.traverse(node=>{
  if(!node.userData.rarityEffect)return;
  node.rotation.y=time*(node.userData.effectSpeed||.5);
  node.scale.setScalar(1+Math.sin(time*3)*.035);
  node.children.forEach(child=>{
   if(child.userData.sparklePhase!==undefined)child.position.y=.9+Math.sin(time*2.2+child.userData.sparklePhase)*.16;
  });
 });
}
function drawCharacterDecalCanvas(decal){
 const canvas=document.createElement("canvas");canvas.width=512;canvas.height=256;const ctx=canvas.getContext("2d");
 if(!ctx)return canvas;
 ctx.clearRect(0,0,512,256);
 const pattern=decal?.pattern||"none";ctx.save();ctx.globalAlpha=.22;ctx.strokeStyle=decal?.color||"#ffffff";ctx.fillStyle=decal?.color||"#ffffff";
 if(pattern==="stripes"){for(let x=-256;x<768;x+=48){ctx.lineWidth=14;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+256,256);ctx.stroke();}}
 else if(pattern==="dots"){for(let y=18;y<256;y+=42)for(let x=18;x<512;x+=42){ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fill();}}
 else if(pattern==="checker"){for(let y=0;y<256;y+=48)for(let x=0;x<512;x+=48)if(((x+y)/48)%2===0)ctx.fillRect(x,y,48,48);}
 else if(pattern==="gradient"){const grad=ctx.createLinearGradient(0,0,512,256);grad.addColorStop(0,decal?.color||"#ffffff");grad.addColorStop(1,"#4a75ff");ctx.fillStyle=grad;ctx.fillRect(0,0,512,256);}
 ctx.restore();
 const shapeGlyph=({star:"★",heart:"♥",bolt:"ϟ",circle:"●",diamond:"◆",crown:"♛",none:""})[decal?.shape]||"";
 if(shapeGlyph){ctx.fillStyle=decal?.color||"#ffffff";ctx.font="bold 100px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(shapeGlyph,92,128);}
 for(const path of decal?.paths||[]){if(!Array.isArray(path.points)||!path.points.length)continue;ctx.beginPath();ctx.strokeStyle=path.color||"#ffffff";ctx.lineWidth=Number(path.width)||8;ctx.lineCap="round";ctx.lineJoin="round";path.points.forEach((pt,i)=>{const x=pt.x*512,y=pt.y*256;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.stroke();}
 if(decal?.text){ctx.fillStyle=decal.color||"#ffffff";ctx.font="bold 58px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(decal.text).slice(0,24),310,128,310);}
 return canvas;
}
function makeBean(color,name="",appearance=null){
 const g=new THREE.Group(),bodyMat=new THREE.MeshStandardMaterial({color:appearance?.colors?.body||color,roughness:.48});
 const body=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.62,5,12),bodyMat);body.position.y=.58;g.add(body);
 const arms=[],legs=[];
 for(const side of [-1,1]){const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.14,.48,3,8),bodyMat);arm.position.set(side*.48,.62,0);g.add(arm);arms.push(arm);const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.17,.38,3,8),bodyMat);leg.position.set(side*.22,.08,0);g.add(leg);legs.push(leg);}
 if(appearance){
  for(const id of appearance.accessoryIds||[]){const item=accessoryCatalogCache.find(x=>x.accessory_id===id);if(item)g.add(makeAccessoryModel(item,appearance));}
  const decal=appearance.decal||{},canvas=drawCharacterDecalCanvas(decal),texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const decalMat=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:THREE.DoubleSide});
  if(decal.text||(decal.paths||[]).length||decal.shape&&decal.shape!=="none"||decal.pattern&&decal.pattern!=="none"){
   const target=decal.target||"both";
   if(target==="both"||target==="clothes"){const plane=new THREE.Mesh(new THREE.PlaneGeometry(.76,.38),decalMat);plane.position.set(0,.58,.505);g.add(plane);}
   const hasHat=(appearance.accessoryIds||[]).some(id=>accessoryCatalogCache.find(x=>x.accessory_id===id)?.category==="hat");
   if(hasHat&&(target==="both"||target==="hat")){const hatDecal=new THREE.Mesh(new THREE.PlaneGeometry(.44,.2),decalMat);hatDecal.position.set(0,1.06,.34);g.add(hatDecal);}
  }
 }
 const eyeMat=new THREE.MeshStandardMaterial({color:0x171a2e});for(const x of [-.16,.16]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),eyeMat);eye.position.set(x,.72,.42);g.add(eye);}
 if(name){const canvas=document.createElement("canvas");canvas.width=256;canvas.height=64;const ctx=canvas.getContext("2d");ctx.fillStyle="rgba(12,20,43,.62)";ctx.beginPath();ctx.roundRect(8,8,240,48,18);ctx.fill();ctx.font="bold 25px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineWidth=4;ctx.strokeStyle="rgba(0,0,0,.35)";ctx.strokeText(name,128,32,220);ctx.fillStyle="#fff";ctx.fillText(name,128,32,220);const texture=new THREE.CanvasTexture(canvas);texture.minFilter=THREE.LinearFilter;const tag=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false,opacity:.82}));tag.position.set(0,1.9,0);tag.scale.set(1.75,.44,1);g.add(tag);}
 g.userData.ragdollParts={arms,legs};return g;
}
function triggerRagdoll(mesh,duration=.85){mesh.userData.ragdollTimer=duration;mesh.userData.ragdollSpinZ=(Math.random()-.5)*10;mesh.userData.ragdollSpinX=(Math.random()-.5)*8;}
function updateRagdoll(mesh,dt){const u=mesh.userData;if(!u.ragdollTimer)return;u.ragdollTimer=Math.max(0,u.ragdollTimer-dt);mesh.rotation.z+=(u.ragdollSpinZ||0)*dt;mesh.rotation.x+=(u.ragdollSpinX||0)*dt;u.ragdollSpinZ*=Math.max(0,1-dt*3.4);u.ragdollSpinX*=Math.max(0,1-dt*3.4);const p=u.ragdollParts;if(p){p.arms.forEach((a,i)=>a.rotation.z=Math.sin((1-u.ragdollTimer)*18+i)*.85);p.legs.forEach((l,i)=>l.rotation.x=Math.sin((1-u.ragdollTimer)*15+i)*.7);}if(u.ragdollTimer<=0){mesh.rotation.set(0,0,0);if(p){p.arms.forEach(a=>a.rotation.set(0,0,0));p.legs.forEach(l=>l.rotation.set(0,0,0));}}}
function cameraRelativeMove(ix,iz){const forward=new THREE.Vector3();camera.getWorldDirection(forward);forward.y=0;if(forward.lengthSq()<1e-6)forward.set(0,0,-1);forward.normalize();const right=new THREE.Vector3().crossVectors(forward,new THREE.Vector3(0,1,0)).normalize();return {x:right.x*ix-forward.x*iz,z:right.z*ix-forward.z*iz};}
function faceDirection(mesh,dx,dz,dt){if(!mesh||Math.hypot(dx,dz)<.015)return;const target=Math.atan2(dx,dz);let delta=(target-mesh.rotation.y+Math.PI*3)%(Math.PI*2)-Math.PI;mesh.rotation.y+=delta*Math.min(1,dt*12);}
function standardCharacterColor(select){const raw=String(select?.value??"0"),parsed=/^\d+$/.test(raw)?Number(raw):Number(select?.selectedIndex??0),index=Number.isFinite(parsed)?clamp(parsed,0,COLORS.length-1):0;return COLORS[index]??COLORS[0];}
function updateClimbCamera(focus,dt){if(!camera||!focus||!platforms.length)return;const stage=clamp(Math.round(focus.position.y/2.35),0,12),next=platforms[Math.min(12,stage+1)]||platforms[stage],after=platforms[Math.min(12,stage+2)]||next;let dx=next.userData.x-focus.position.x,dz=next.userData.z-focus.position.z,len=Math.hypot(dx,dz);if(len<.05){dx=0;dz=1;len=1;}dx/=len;dz/=len;const ndx=after.userData.x-next.userData.x,ndz=after.userData.z-next.userData.z,turn=dx*ndz-dz*ndx,side=turn>=0?-1:1;const sideX=-dz*side,sideZ=dx*side;const desired=new THREE.Vector3(focus.position.x-dx*8.5+sideX*3.2,focus.position.y+6.4,focus.position.z-dz*8.5+sideZ*3.2);const alpha=1-Math.exp(-dt*2.7);camera.position.lerp(desired,alpha);const lookTarget=new THREE.Vector3(focus.position.x+dx*.85,focus.position.y+.62,focus.position.z+dz*.85);const current=camera.quaternion.clone();camera.lookAt(lookTarget);const desiredRotation=camera.quaternion.clone();camera.quaternion.copy(current).slerp(desiredRotation,1-Math.exp(-dt*3.4));}
function box(w,h,d,color,x,y,z,matProps={}){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.7,...matProps}));m.position.set(x,y,z);scene.add(m);return m;}
function initScene(){platforms=[];hazards=[];bots=[];remotePlayers=[];meteorEvents=[];const root=$("stage");root.innerHTML="";scene=new THREE.Scene();scene.background=new THREE.Color(0x91dfff);scene.fog=new THREE.Fog(0x91dfff,45,145);camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.1,250);renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;root.appendChild(renderer.domElement);scene.add(new THREE.HemisphereLight(0xc9f5ff,0x4c245d,2));const sun=new THREE.DirectionalLight(0xffffff,2.1);sun.position.set(-8,18,10);sun.castShadow=true;scene.add(sun);
lavaMesh=new THREE.Mesh(new THREE.PlaneGeometry(180,180),new THREE.MeshStandardMaterial({color:0xff552c,emissive:0xb52212,emissiveIntensity:.85}));lavaMesh.rotation.x=-Math.PI/2;scene.add(lavaMesh);
if(activeCourse==="lava"){
 lavaLevel=-6.2;climbElapsed=0;meteorEvents=[];meteorTimer=3.6;meteorSequence=0;onlineMeteorEvent=null;scene.background=new THREE.Color(0x24152f);scene.fog=new THREE.Fog(0x3a1b2d,34,105);lavaMesh.position.set(0,lavaLevel,-5);
 const climbPath=[{x:0,z:0},{x:6,z:0},{x:6,z:4},{x:2,z:4},{x:-2,z:4},{x:-6,z:4},{x:-6,z:0},{x:-6,z:-4},{x:-2,z:-4},{x:2,z:-4},{x:6,z:-4},{x:10,z:-4},{x:10,z:0}];const layoutRandom=onlineMatchId?seededRandom(hashSeed(onlineMatchId+"|lava-layout")):null,flipX=layoutRandom?layoutRandom()<.5:false,flipZ=layoutRandom?layoutRandom()<.5:false;const climbPlatformSize=3.6,climbPlatformGap=1.2,climbPathPlaced=[{x:0,z:0}];for(let i=1;i<climbPath.length;i++){const from=climbPath[i-1],to=climbPath[i],dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz),step=i===1?(7.4/2+climbPlatformSize/2+climbPlatformGap):(climbPlatformSize+climbPlatformGap);climbPathPlaced.push({x:climbPathPlaced[i-1].x+dx/length*step,z:climbPathPlaced[i-1].z+dz/length*step});}for(let i=0;i<climbPathPlaced.length;i++){const point=climbPathPlaced[i],x=flipX?-point.x:point.x,z=flipZ?-point.z:point.z,y=i*2.35,w=i===0?7.4:climbPlatformSize,d=3.6;const p=box(w,.72,d,i%2?0x5c78d5:0x7958b8,x,y-.36,z);p.userData={x,y,z,w,d};platforms.push(p);const edge=box(w+.12,.12,d+.12,0x9af3f2,x,y+.42,z);edge.material.emissive=new THREE.Color(0x2c9bba);edge.material.emissiveIntensity=.28;}
 goal=new THREE.Group();const ring=new THREE.Mesh(new THREE.TorusGeometry(2.2,.22,10,32),new THREE.MeshStandardMaterial({color:0x8effdc,emissive:0x2affb7,emissiveIntensity:1.1}));ring.position.y=1.9;goal.add(ring);goal.position.set(platforms[12].userData.x,platforms[12].userData.y+1,platforms[12].userData.z);scene.add(goal);
}else{
 lavaLevel=-5.1;lavaMesh.position.set(0,-5.1,-45);
 const mapRandom=onlineMatchId?seededRandom(hashSeed(onlineMatchId+"|forward-layout")):null;let prevX=0;for(let i=0;i<13;i++){const z=-i*8-2,x=i===0?0:(mapRandom?clamp(prevX+(mapRandom()-.5)*4.4,-3.2,3.2):Math.sin(i*.95)*2.7),y=Math.max(0,i*.17);prevX=x;const w=i===0?11.5:7.6,d=7.4;const platformColor=i%2?0x4e79c9:0x6b61b8;const p=box(w,1,d,platformColor,x,y,z,{roughness:.92,metalness:0,fog:false,transparent:false,opacity:1,depthWrite:true,depthTest:true});p.castShadow=true;p.receiveShadow=true;p.userData={x,y,z,w,d};platforms.push(p);const railProps={roughness:.92,metalness:0,emissive:0x2c9bba,emissiveIntensity:.24,fog:false,transparent:false,opacity:1,depthWrite:true,depthTest:true};const railY=y+.57;box(.16,.14,d-.16,0x9af3f2,x-w/2+.08,railY,z,railProps);box(.16,.14,d-.16,0x9af3f2,x+w/2-.08,railY,z,railProps);box(w-.16,.14,.16,0x9af3f2,x,railY,z-d/2+.08,railProps);box(w-.16,.14,.16,0x9af3f2,x,railY,z+d/2-.08,railProps);}
}if(activeCourse!=="lava"){
 for(let i=2;i<12;i+=2){const p=platforms[i],x=p.userData.x+(i%4===0?1.35:-1.35),z=p.userData.z;const h=new THREE.Mesh(new THREE.SphereGeometry(.62,18,14),new THREE.MeshStandardMaterial({color:0xff6c36,emissive:0xd92a08,emissiveIntensity:.8}));h.position.set(x,p.position.y+1.25,z);scene.add(h);hazards.push({mesh:h,baseX:x,baseZ:z,phase:i});}
 goal=new THREE.Group();for(let i=0;i<18;i++){const seg=new THREE.Mesh(new THREE.TorusGeometry(2.5,.22,8,12,Math.PI/17),new THREE.MeshStandardMaterial({color:new THREE.Color().setHSL(i/18,.9,.58),emissive:new THREE.Color().setHSL(i/18,.8,.2)}));seg.rotation.z=Math.PI-i/17*Math.PI;seg.position.y=1.8;goal.add(seg);}goal.position.set(platforms[12].userData.x,platforms[12].position.y,platforms[12].userData.z);scene.add(goal);
}
bots=[];remotePlayers=[];let racers,formation="横一列";
if(onlineMatchId&&onlineMatchSnapshot?.players){
 racers=onlineMatchSnapshot.players.map(p=>({player:!p.is_bot&&p.actor_key===onlineActorKey,remote:!p.is_bot&&p.actor_key!==onlineActorKey,is_bot:!!p.is_bot,index:Number(p.slot),slot:Number(p.slot),actor_key:p.actor_key,display_name:p.display_name||"プレイヤー",trophy_ids:p.trophy_ids||[],custom_appearance:p.custom_appearance||{},pace:.92+(Number(p.slot)%4)*.025}));
 matchSize=Number(onlineMatchSnapshot.match?.capacity||matchSize);
}else{racers=[{player:true,pace:.9+Math.random()*.18}];for(let i=0;i<matchSize-1;i++)racers.push({player:false,is_bot:true,index:i,slot:i+1,display_name:"BOT"+(i+1),pace:.9+Math.random()*.18});}
racers.sort((a,b)=>(a.slot??(a.player?-1:a.index+1))-(b.slot??(b.player?-1:b.index+1)));
racers.forEach((r,rank)=>{const x=activeCourse==="lava"?(-3.1+rank*(6.2/Math.max(1,matchSize-1))):(-3.6+rank*(7.2/Math.max(1,matchSize-1))),z=activeCourse==="lava"?0:-1.8;const trophyLabel=(r.trophy_ids||[]).length?" "+ "🏆".repeat(Math.min(r.trophy_ids.length,5)):"";if(r.player){const ownName=onlineMatchId?(verifiedAdmin?"管理者":onlineNickname):(verifiedAdmin?"管理者":"あなた");const characterSelect=$(activeMatchIsOnline?"onlineCharacter":"botCharacter"),characterSelectValue=String(characterSelect?.value??"0"),isCustomCharacter=characterSelectValue.startsWith("custom:"),playerAppearance=isCustomCharacter?(selectedCharacterAppearance||(activeMatchIsOnline&&r.custom_appearance&&Object.keys(r.custom_appearance).length?r.custom_appearance:null)):null,characterColor=isCustomCharacter?(playerAppearance?.colors?.body||COLORS[0]):standardCharacterColor(characterSelect);player=makeBean(characterColor,ownName+(saveData.onlineTrophies[activeDiff]||[]).map(()=> " 🏆").join(""),playerAppearance);player.position.set(x,activeCourse==="lava"?.48:1.1,z);playerStartZ=z;scene.add(player);}else if(r.remote){const mesh=makeBean(COLORS[(rank+1)%COLORS.length],r.display_name+trophyLabel,r.custom_appearance||null);mesh.position.set(x,activeCourse==="lava"?.85:1.1,z);scene.add(mesh);remotePlayers.push({actor_key:r.actor_key,display_name:r.display_name||"プレイヤー",mesh,slot:r.slot,targetPosition:mesh.position.clone()});}else{const botName=onlineMatchId?r.display_name:("BOT"+(r.index+1));const b=makeBean(COLORS[(rank+1)%COLORS.length],botName);b.position.set(x,1.1,z);scene.add(b);bots.push({mesh:b,progress:0,baseSpeed:r.pace,stun:0,finished:false,finishedAt:null,fallen:false,grounded:true,jumpTargetStage:null,lastJumpStage:-1,name:botName,startZ:z,startX:x,kvx:0,kvz:0,kvy:0,contactCooldown:0,targetPosition:b.position.clone()});}});
notify((activeCourse==="lava"?"LAVA CLIMB：溶岩から逃げろ！":"RAINBOW RUN")+(onlineMatchId?"・オンラインレース":"・"+formation));
camera.position.set(player.position.x,player.position.y+(activeCourse==="lava"?6.4:11),player.position.z+(activeCourse==="lava"?10:13));camera.lookAt(player.position.x,player.position.y+.62,player.position.z);clock=new THREE.Clock();velocity.set(0,0,0);grounded=true;playerJumps=0;playerContactCooldown=0;hazards.forEach((h,i)=>h.mesh.position.x=h.baseX);window.addEventListener("resize",resizeScene,{passive:true});}
function resizeScene(){if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
async function startGame(online=false,resume=false){if(startCountdownTimer!==null)return;await verifyAdminSession();activeMatchIsOnline=!!(online&&onlineMatchId);await characterSelectionPromise;await loadActiveCharacterAppearance(activeMatchIsOnline?"onlineCharacter":"botCharacter");activeCourse=activeMatchIsOnline?(seededRandom(hashSeed(onlineMatchId+"|course"))()<.5?"lava":"forward"):($("botCourse")?.value||"forward");const resumeState=resume?onlineResumeState:null;playerEliminated=!!resumeState?.eliminated;spectating=playerEliminated||!!resumeState?.finished;matchEndWaitStartedAt=spectating?Date.now():0;onlineFinished=!!resumeState?.finished;onlineFinishedAt=resumeState?.finished_at||null;$("eliminationChoice").classList.add("hidden");$("controls").classList.remove("hidden");if(activeMatchIsOnline){$("trackedHud").classList.remove("hidden");renderTracked();}else $("trackedHud").classList.add("hidden");$("quit").classList.add("hidden");$("startCountdown").classList.remove("hidden");$("countdownNumber").textContent="3";activeDiff=activeMatchIsOnline?selectedOnlineDifficulty():$("botDifficulty").value;matchSize=activeMatchIsOnline?Number($("onlinePlayers").value):Number($("botPlayers").value);if(activeMatchIsOnline&&onlineMatchSnapshot?.match){activeDiff=onlineMatchSnapshot.match.difficulty;matchSize=Number(onlineMatchSnapshot.match.capacity);}if(activeMatchIsOnline&&!resume){saveData.onlineStats[activeDiff].matches++;updateAchievements(activeDiff);}ended=false;playing=false;matchResults=[];keys={};padInput={x:0,y:0};jumpQueued=false;jumpBufferRemaining=0;try{initScene();}catch(error){console.error("Map initialization failed:",error);showScreen("game");$("quit").classList.remove("hidden");$("quit").textContent=onlineMatchId?"対戦終了":"ホームへ";$("raceInfo").textContent="マップを読み込めません";$("placeInfo").textContent="対戦を終了してロビーへ戻れます";notify("マップの読み込みに失敗しました。対戦終了ボタンから退出できます。");return;}if(activeMatchIsOnline){onlineLastSnapshotAt=0;await setupOnlineRealtime(onlineMatchId);}$("raceInfo").textContent=matchSize+"人マッチ ・ "+activeDiff+" ・ あなた "+saveData.onlineTrophies[activeDiff].map(id=>"🏆").join("");$("placeInfo").textContent="スタート準備中";renderTracked();showScreen("game");lastTime=0;cancelAnimationFrame(animFrame);let remaining=resume?0:3;const beginRace=()=>{$("startCountdown").classList.add("hidden");$("quit").classList.remove("hidden");$("quit").textContent=onlineMatchId?"対戦終了":"終了";$("controls").classList.toggle("hidden",spectating);$("trackedHud").classList.toggle("hidden",spectating);$("placeInfo").textContent=spectating?(onlineFinished?"ゴール済み・観戦中":"脱落・観戦中"):"順位計測中";playing=true;animate();if(online&&onlineMatchId){if(onlineStateTimer!==null)clearInterval(onlineStateTimer);onlineStateTimer=setInterval(syncOnlineState,200);}};if(resume){if(resumeState&&player){player.position.set(Number(resumeState.x)||0,Number(resumeState.y)||1.1,Number(resumeState.z)||-1.8);velocity.y=Number(resumeState.vy)||0;grounded=!!resumeState.grounded;playerEliminated=!!resumeState.eliminated;onlineFinished=!!resumeState.finished;onlineFinishedAt=resumeState.finished_at||null;spectating=playerEliminated||onlineFinished;}onlineResumeState=null;beginRace();}else startCountdownTimer=setInterval(()=>{remaining--;if(remaining>0){$("countdownNumber").textContent=String(remaining);return;}clearInterval(startCountdownTimer);startCountdownTimer=null;beginRace();},1000);}
function moveClimbPlayer(dt){
 climbElapsed+=dt;let ix=0,iz=0;if(keys.KeyA||keys.ArrowLeft)ix--;if(keys.KeyD||keys.ArrowRight)ix++;if(keys.KeyW||keys.ArrowUp)iz--;if(keys.KeyS||keys.ArrowDown)iz++;ix+=padInput.x;iz+=padInput.y;const len=Math.hypot(ix,iz);if(len>1){ix/=len;iz/=len;}const move=cameraRelativeMove(ix,iz);
 const wasY=player.position.y;player.position.x=clamp(player.position.x+move.x*6.8*dt,-11.5,11.5);player.position.z=clamp(player.position.z+move.z*6.8*dt,-5.8,5.8);faceDirection(player,move.x,move.z,dt);
 jumpBufferRemaining=Math.max(0,jumpBufferRemaining-dt);if(jumpBufferRemaining>0&&grounded){velocity.y=10.1;grounded=false;jumpBufferRemaining=0;jumpQueued=false;playerJumps++;if(activeMatchIsOnline){saveData.onlineStats[activeDiff].jumps++;updateAchievements(activeDiff);}}
 velocity.y-=18*dt;player.position.y+=velocity.y*dt;grounded=false;
 for(const p of platforms){const top=p.userData.y;if(Math.abs(player.position.x-p.userData.x)<p.userData.w/2-.12&&Math.abs(player.position.z-p.userData.z)<p.userData.d/2-.12&&velocity.y<=0&&wasY>=top-.15&&player.position.y<=top+.42){player.position.y=top+.48;velocity.y=0;grounded=true;}}
 if(player.position.y<lavaLevel+1.25||player.position.y< -4.5){eliminatePlayer();return;}
 if(player.position.y>platforms[12].userData.y+1.2){finishPlayer(true);return;}
 playerContactCooldown=Math.max(0,playerContactCooldown-dt);
 for(const b of bots){if(b.fallen||b.finished||b.stun>0||playerContactCooldown>0)continue;const dx=b.mesh.position.x-player.position.x,dz=b.mesh.position.z-player.position.z,dist=Math.hypot(dx,dz);if(dist<1.08&&Math.abs(b.mesh.position.y-player.position.y)<1.25){const nx=dx/(dist||1),nz=dz/(dist||1);b.stun=.7;b.kvx=nx*6;b.kvz=nz*6;b.kvy=2.8;velocity.y=Math.max(velocity.y,1.5);playerContactCooldown=.55;triggerRagdoll(b.mesh,.65);triggerRagdoll(player,.55);notify("接触！バランスを崩した！");}}
 player.rotation.z=THREE.MathUtils.lerp(player.rotation.z,-ix*.12,.16);player.rotation.x=THREE.MathUtils.lerp(player.rotation.x,iz*.1,.16);
}
function updateClimbHazards(dt){
 if(!onlineMatchId||isOnlineBotHost())meteorTimer-=dt;
 if((!onlineMatchId||isOnlineBotHost())&&meteorTimer<=0&&meteorEvents.length<2){
  const idx=2+Math.floor(Math.random()*9),p=platforms[idx],x=p.userData.x+(Math.random()-.5)*1.2,z=p.userData.z+(Math.random()-.5)*1.1,id=++meteorSequence;
  const marker=new THREE.Mesh(new THREE.RingGeometry(1,1.42,32),new THREE.MeshBasicMaterial({color:0xff3c35,side:THREE.DoubleSide,transparent:true,opacity:.8}));marker.rotation.x=-Math.PI/2;marker.position.set(x,p.userData.y+.04,z);scene.add(marker);
  const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.82,1),new THREE.MeshStandardMaterial({color:0x554b55,emissive:0xff3a12,emissiveIntensity:.7}));rock.position.set(x,p.userData.y+11,z);scene.add(rock);
  meteorEvents.push({id,x,z,level:p.userData.y,marker,rock,phase:"warning",timer:1.25});meteorTimer=activeDiff==="EASY"?6.2:activeDiff==="NORMAL"?4.8:3.8;
  onlineMeteorEvent={id,x,z,level:p.userData.y,started_at:Date.now(),impact_at:Date.now()+1250};
 }
 for(let i=meteorEvents.length-1;i>=0;i--){const m=meteorEvents[i];m.timer-=dt;
  if(m.phase==="warning"){m.marker.material.opacity=.55+.35*Math.sin(performance.now()*.025);if(m.timer<=0){m.phase="fall";m.timer=.42;}}
  else if(m.phase==="fall"){m.rock.position.y-=28*dt;if(m.timer<=0||m.rock.position.y<=m.level+.8){m.rock.position.y=m.level+.8;m.phase="impact";m.timer=.18;
   const dx=player.position.x-m.x,dz=player.position.z-m.z,dist=Math.hypot(dx,dz);
   if(!playerEliminated&&dist<2.15&&Math.abs(player.position.y-(m.level+.8))<2.8){const nx=dx/(dist||1),nz=dz/(dist||1);player.position.x=clamp(player.position.x+nx*.85,-4.5,4.5);player.position.z=clamp(player.position.z+nz*.85,-4.5,4.5);velocity.y=-3.4;grounded=false;triggerRagdoll(player,1);notify("隕石直撃！ノックバック！");}
   for(const b of bots){const bx=b.mesh.position.x-m.x,bz=b.mesh.position.z-m.z,db=Math.hypot(bx,bz);if(!b.fallen&&!b.finished&&db<2.15&&Math.abs(b.mesh.position.y-(m.level+.8))<2.8){b.stun=1;b.grounded=false;b.kvx=bx/(db||1)*7;b.kvz=bz/(db||1)*7;b.kvy=-2.5;triggerRagdoll(b.mesh,.9);}}
  }}else if(m.phase==="impact"&&m.timer<=0){scene.remove(m.marker,m.rock);meteorEvents.splice(i,1);}
 }
}
function resolveBotCollisions(dt){
 // BOT同士は物理衝突させない。狭い足場で押し合い、全員が落下する問題を防ぐ。
 // レース上の順位・進行は各BOTのAIで管理し、BOT同士の接触で速度やジャンプ状態を変更しない。
 for(const bot of bots)bot.contactCooldown=0;
}
function updateClimbBots(dt){
 const difficulty=activeDiff==="EASY"?{steer:3.8,jump:10.4}:{NORMAL:{steer:3.2,jump:10.2},HARD:{steer:2.7,jump:10.0}}[activeDiff]||{steer:3.2,jump:10.2};
 for(const b of bots){
  if(b.fallen||b.finished)continue;
  b.stun=Math.max(0,(b.stun||0)-dt);
  const oldX=b.mesh.position.x,oldZ=b.mesh.position.z;
  const wasY=b.mesh.position.y;
  if(b.stun>0){
   b.mesh.position.x+=(b.kvx||0)*dt;
   b.mesh.position.z+=(b.kvz||0)*dt;
   b.kvy=(b.kvy||0)-18*dt;
   b.mesh.position.y+=b.kvy*dt;
  }else{
   if(b.grounded){
    const current=Math.max(0,Math.min(12,Math.floor(b.progress+0.001)));
    const target=Math.min(12,current+1);
    if(target>current){
     b.jumpTargetStage=target;
     b.kvy=difficulty.jump;
     b.grounded=false;
    }
   }
   if(!b.grounded&&b.jumpTargetStage!==null&&b.jumpTargetStage!==undefined){
    const target=platforms[b.jumpTargetStage];
    if(target){
     const steer=Math.min(1,dt*difficulty.steer*(0.85+(b.baseSpeed||1)*0.3));
     b.mesh.position.x=THREE.MathUtils.lerp(b.mesh.position.x,target.userData.x,steer);
     b.mesh.position.z=THREE.MathUtils.lerp(b.mesh.position.z,target.userData.z,steer);
    }
   }
   b.kvy=(b.kvy||0)-18*dt;
   b.mesh.position.y+=b.kvy*dt;
  }
  let landed=-1;
  if((b.kvy||0)<=0){
   for(let i=0;i<platforms.length;i++){
    const p=platforms[i],u=p.userData,top=u.y;
    const withinX=Math.abs(b.mesh.position.x-u.x)<u.w/2-.12;
    const withinZ=Math.abs(b.mesh.position.z-u.z)<u.d/2-.12;
    if(withinX&&withinZ&&wasY>=top-.05&&b.mesh.position.y<=top+.22){
     landed=i;break;
    }
   }
  }
  if(landed>=0){
   const p=platforms[landed];
   b.mesh.position.y=p.userData.y+.48;
   b.kvy=0;b.grounded=true;
   b.progress=Math.max(b.progress,landed);
   b.jumpTargetStage=null;
   b.kvx=0;b.kvz=0;
  }else if(b.mesh.position.y<lavaLevel+1.1){
   eliminateBot(b);continue;
  }else if(b.mesh.position.y< -8){
   eliminateBot(b);continue;
  }
  faceDirection(b.mesh,b.mesh.position.x-oldX,b.mesh.position.z-oldZ,dt);
  if(b.progress>=12&&b.grounded&&!b.fallen&&!b.finished){
   b.finished=true;b.finishedAt=new Date().toISOString();
   matchResults.push({name:b.name,progress:100,player:false});
  }
 }
 resolveBotCollisions(dt);
}
function movePlayer(dt){if(activeCourse==="lava"){moveClimbPlayer(dt);return;}const wasY=player.position.y;let ix=0,iz=0;if(keys.KeyA||keys.ArrowLeft)ix--;if(keys.KeyD||keys.ArrowRight)ix++;if(keys.KeyW||keys.ArrowUp)iz--;if(keys.KeyS||keys.ArrowDown)iz++;ix+=padInput.x;iz+=padInput.y;const len=Math.hypot(ix,iz);if(len>1){ix/=len;iz/=len;}const move=cameraRelativeMove(ix,iz);const speed=7.2;player.position.x=clamp(player.position.x+move.x*speed*dt,-3.5,3.5);player.position.z+=move.z*speed*dt;player.position.z=Math.min(2,player.position.z);faceDirection(player,move.x,move.z,dt);
jumpBufferRemaining=Math.max(0,jumpBufferRemaining-dt);if(jumpBufferRemaining>0&&grounded){velocity.y=8.3;grounded=false;jumpBufferRemaining=0;jumpQueued=false;playerJumps++;if(activeMatchIsOnline){saveData.onlineStats[activeDiff].jumps++;updateAchievements(activeDiff);}}velocity.y-=19*dt;player.position.y+=velocity.y*dt;grounded=false;
for(const p of platforms){const top=p.position.y+.5,landingY=top+.48;const overlapX=Math.abs(player.position.x-p.position.x)<p.userData.w/2-.12;const overlapZ=Math.abs(player.position.z-p.position.z)<p.userData.d/2-.12;const crossed=wasY>=landingY-.03&&player.position.y<=landingY;if(overlapX&&overlapZ&&velocity.y<=0&&crossed){player.position.y=landingY;velocity.y=0;grounded=true;}}
if(player.position.y< -4.5){eliminatePlayer();return;}const finalPlatform=platforms[12];if(finalPlatform&&grounded&&player.position.z<finalPlatform.userData.z+.6&&Math.abs(player.position.x-finalPlatform.userData.x)<2.35){finishPlayer(true);return;}playerContactCooldown=Math.max(0,playerContactCooldown-dt);for(const b of bots){if(b.finished||b.fallen||b.stun>0||playerContactCooldown>0)continue;const dx=b.mesh.position.x-player.position.x,dz=b.mesh.position.z-player.position.z,dist=Math.hypot(dx,dz);if(dist<1.12&&Math.abs(b.mesh.position.y-player.position.y)<1.25){const nx=dx/(dist||1),nz=dz/(dist||1);const jumpAttack=!grounded&&velocity.y>0.4;if(jumpAttack){b.stun=1.05;b.kvx=nx*8.5;b.kvz=nz*8.5;b.kvy=4.2;velocity.y=Math.max(velocity.y,3.2);notify("ジャンプアタック成功！");}else{b.stun=.85;b.kvx=nx*9.5;b.kvz=nz*9.5;b.kvy=3.8;velocity.y=Math.max(velocity.y,1.4);notify("体当たりを受け流した！");}playerContactCooldown=.65;}}if(onlineMatchId&&playerContactCooldown<=0){for(const r of remotePlayers){const dx=player.position.x-r.mesh.position.x,dz=player.position.z-r.mesh.position.z,dist=Math.hypot(dx,dz);if(r.mesh.visible&&dist<1.05&&Math.abs(player.position.y-r.mesh.position.y)<1.2){const nx=dx/(dist||1),nz=dz/(dist||1);player.position.x=clamp(player.position.x+nx*.55,-3.5,3.5);player.position.z+=nz*.55;velocity.y=Math.max(velocity.y,1.5);playerContactCooldown=.5;notify("プレイヤーと接触！");break;}}}
player.rotation.z=THREE.MathUtils.lerp(player.rotation.z,-ix*.16,.16);player.rotation.x=THREE.MathUtils.lerp(player.rotation.x,iz*.1,.16);
for(const h of hazards){h.mesh.position.x=h.baseX+Math.sin(performance.now()*.0018+h.phase)*1.8;h.mesh.rotation.x+=dt*2;if(player.position.distanceTo(h.mesh.position)<.95&&player.position.y<h.mesh.position.y+1){velocity.x+=(player.position.x<h.mesh.position.x?-1:1)*2.8;player.position.x=clamp(player.position.x+velocity.x*dt,-3.5,3.5);velocity.y=Math.max(velocity.y,2.4);notify("火球に接触！");}}
}
function eliminateBot(b){if(b.fallen||b.finished)return;b.fallen=true;b.stun=0;if(b.mesh){b.mesh.visible=false;if(scene)scene.remove(b.mesh);}matchResults.push({name:b.name,progress:clamp(activeCourse==="lava"?b.progress/12*100:b.progress/12.5*100,0,99),player:false,fallen:true});}
function updateBots(dt){
 if(activeCourse==="lava"){updateClimbBots(dt);return;}
 const mult=activeDiff==="EASY"?.67:activeDiff==="NORMAL"?.88:1.04;
 for(const b of bots){
  if(b.finished||b.fallen)continue;
  const oldX=b.mesh.position.x,oldZ=b.mesh.position.z;
  b.stun=Math.max(0,(b.stun||0)-dt);
  const wasY=b.mesh.position.y;
  if(b.stun>0){
   b.kvx=(b.kvx||0)*Math.max(0,1-dt*1.8);b.kvz=(b.kvz||0)*Math.max(0,1-dt*1.8);
   b.kvy=(b.kvy||0)-19*dt;b.mesh.position.x+=(b.kvx||0)*dt;b.mesh.position.z+=(b.kvz||0)*dt;b.mesh.position.y+=b.kvy*dt;
  }else{
   const stage=Math.min(platforms.length-1,Math.floor(b.progress)),nextStage=Math.min(platforms.length-1,stage+1);
   const currentPlatform=platforms[stage],nextPlatform=platforms[nextStage];
   if(b.grounded&&currentPlatform&&nextPlatform){
    const phase=clamp(b.progress-stage,0,1),targetX=THREE.MathUtils.lerp(currentPlatform.userData.x,nextPlatform.userData.x,phase);
    b.mesh.position.x=THREE.MathUtils.lerp(b.mesh.position.x,targetX,Math.min(1,dt*2.8));
    const jumpEdge=currentPlatform.userData.z-currentPlatform.userData.d/2+1.25;
    if(stage<platforms.length-1&&b.mesh.position.z<=jumpEdge){
     const missChance=activeDiff==="EASY"?.08:activeDiff==="NORMAL"?.16:.27;
     b.jumpMiss=Math.random()<missChance;b.kvy=b.jumpMiss?5.2:10.5;b.grounded=false;b.jumpTargetStage=nextStage;
     b.jumpMissOffset=b.jumpMiss?(Math.random()<.5?-2.4:2.4):0;b.lastJumpStage=stage;
    }
   }else if(!b.grounded&&b.jumpTargetStage!==undefined&&b.jumpTargetStage!==null){
    const landingPlatform=platforms[b.jumpTargetStage];
    if(landingPlatform)b.mesh.position.x=THREE.MathUtils.lerp(b.mesh.position.x,landingPlatform.userData.x+(b.jumpMissOffset||0),Math.min(1,dt*3.2));
   }
   b.progress+=b.baseSpeed*mult*dt;b.mesh.position.z=b.startZ-b.progress*8;
   b.kvy=(b.kvy||0)-19*dt;b.mesh.position.y+=b.kvy*dt;
  }
  let supported=false;
  if((b.kvy||0)<=0){
   for(let i=0;i<platforms.length;i++){
    const p=platforms[i],top=p.position.y+.5,landingY=top+.48;
    const withinX=Math.abs(b.mesh.position.x-p.userData.x)<p.userData.w/2-.12;
    const withinZ=Math.abs(b.mesh.position.z-p.userData.z)<p.userData.d/2-.12;
    const crossed=wasY>=landingY-.03&&b.mesh.position.y<=landingY;
    const standing=Math.abs(b.mesh.position.y-landingY)<=.16;
    if(withinX&&withinZ&&(crossed||standing)){
     b.mesh.position.y=landingY;b.kvy=0;b.grounded=true;b.jumpTargetStage=null;b.jumpMiss=false;b.jumpMissOffset=0;b.kvx=0;b.kvz=0;supported=true;break;
    }
   }
  }
  faceDirection(b.mesh,b.mesh.position.x-oldX,b.mesh.position.z-oldZ,dt);
  if(!supported)b.grounded=false;
  if(!supported&&b.mesh.position.y< -4.5){eliminateBot(b);continue;}
  if(b.mesh.position.x< -5.2||b.mesh.position.x>5.2){eliminateBot(b);continue;}
  for(const h of hazards){
   if(b.stun<=0&&b.mesh.position.distanceTo(h.mesh.position)<.95&&b.mesh.position.y<h.mesh.position.y+1){
    const dx=b.mesh.position.x-h.mesh.position.x,dz=b.mesh.position.z-h.mesh.position.z,len=Math.hypot(dx,dz)||1;
    b.stun=.9;b.kvx=dx/len*7.5;b.kvz=dz/len*7.5;b.kvy=4.5;b.grounded=false;
   }
  }
  if(b.progress>12.5&&b.mesh.position.y>0&&!b.fallen&&!b.finished){b.finished=true;b.finishedAt=new Date().toISOString();matchResults.push({name:b.name,progress:100,player:false});}
 }
 resolveBotCollisions(dt);
}
function isOnlineBotHost(){if(!onlineMatchId||!onlineMatchSnapshot?.players)return false;const serverHost=onlineMatchSnapshot.host_actor_key||onlineMatchSnapshot.match?.host_actor_key;if(serverHost)return serverHost===onlineActorKey;const humans=onlineMatchSnapshot.players.filter(p=>!p.is_bot).sort((a,b)=>Number(a.slot)-Number(b.slot));return humans[0]?.actor_key===onlineActorKey;}
function getLiveRaceEntries(){
 const entries=[];
 for(const b of bots)entries.push({name:b.name,progress:b.finished?100:clamp(activeCourse==="lava"?b.progress/12*100:b.progress/12.5*100,0,99),finished:!!b.finished,finishedAt:b.finishedAt||null,eliminated:!!b.fallen,self:false});
 for(const r of remotePlayers){const u=r.mesh.userData||{};entries.push({name:r.display_name||r.name||"プレイヤー",progress:clamp(Number(u.progress)||0,0,99),finished:!!u.finished,finishedAt:u.finishedAt||null,eliminated:!!u.eliminated||!r.mesh.visible,self:false});}
 entries.push({name:"あなた",progress:onlineFinished?100:currentPlayerProgress(),finished:!!onlineFinished,finishedAt:onlineFinishedAt,eliminated:!!playerEliminated,self:true});
 entries.sort((a,b)=>{if(a.finished!==b.finished)return a.finished?-1:1;if(a.finished)return String(a.finishedAt||"").localeCompare(String(b.finishedAt||""));if(a.eliminated!==b.eliminated)return a.eliminated?1:-1;return b.progress-a.progress;});
 return entries;
}
function allRacersDone(){return bots.every(b=>b.finished||b.fallen)&&remotePlayers.every(r=>r.mesh.userData.finished||r.mesh.userData.eliminated||!r.mesh.visible);}
function updateHUD(){
 const progress=onlineFinished?100:currentPlayerProgress(),entries=getLiveRaceEntries(),rank=entries.findIndex(x=>x.self)+1;
 if(spectating){const remaining=entries.filter(x=>!x.self&&!x.finished&&!x.eliminated).length;$("placeInfo").textContent=(onlineFinished?"ゴール済み":"脱落")+"・観戦中 "+rank+"/"+matchSize+"位 ／ 残り"+remaining+"人";return;}
 $("placeInfo").textContent="進行 "+Math.round(progress)+"% ・ "+rank+"/"+matchSize+"位";
}
function currentPlayerProgress(){return activeCourse==="lava"?clamp(player.position.y/28.2*100,0,99):clamp((playerStartZ-player.position.z)/96*100,0,99);}
function collectRemainingResults(){bots.filter(b=>!matchResults.some(r=>r.name===b.name)).forEach(b=>matchResults.push({name:b.name,progress:b.finished?100:clamp(activeCourse==="lava"?b.progress/12*100:b.progress/12.5*100,0,99),player:false,fallen:b.fallen}));matchResults.sort((a,b)=>b.progress-a.progress);}
function eliminatePlayer(){if(playerEliminated||ended)return;playerEliminated=true;matchResults.push({name:"あなた",progress:currentPlayerProgress(),player:true,fallen:true});$("placeInfo").textContent="脱落 ・ "+(bots.filter(b=>!b.fallen&&(b.finished?100:(activeCourse==="lava"?b.progress/12*100:b.progress/12.5*100))>currentPlayerProgress()).length+1)+"/"+matchSize+"位";$("eliminationChoice").classList.remove("hidden");$("controls").classList.add("hidden");$("quit").classList.add("hidden");}
async function syncFinalOnlineState(){if(!onlineMatchId)return;for(let i=0;i<20&&onlineSyncBusy;i++)await new Promise(resolve=>setTimeout(resolve,50));await syncOnlineState();}
 async function finishAtElimination(){if(ended)return;beginSpectating();if(onlineMatchId)await syncFinalOnlineState();updateHUD();notify("観戦中です。全員のレース終了後に最終順位を表示します。");}
function beginSpectating(){if(!playerEliminated||ended)return;if(!matchEndWaitStartedAt)matchEndWaitStartedAt=Date.now();spectating=true;$("eliminationChoice").classList.add("hidden");$("controls").classList.add("hidden");$("trackedHud").classList.add("hidden");$("quit").classList.add("hidden");updateHUD();}
async function finishPlayer(win){if(ended||onlineFinished)return;onlineFinished=!!win;matchEndWaitStartedAt=Date.now();onlineFinishedAt=win?new Date().toISOString():null;if(!win)playerEliminated=true;spectating=true;playing=true;$("controls").classList.add("hidden");$("trackedHud").classList.add("hidden");$("quit").classList.remove("hidden");$("quit").textContent=onlineMatchId?"対戦終了":"終了";if(onlineMatchId)await syncFinalOnlineState();if(activeMatchIsOnline){const st=saveData.onlineStats[activeDiff];if(win){st.finishes++;st.wins++;if(matchSize===7)st.sevenWins++;else st.tenWins++;}updateAchievements(activeDiff);}if(win)notify("ゴール！現在の順位を表示し、全員のレース終了まで観戦します。");else notify("レースを終了しました。全員のレース終了まで観戦します。");updateHUD();if(!playing)animate();}
function showResults(win,message){$("resultTitle").textContent=win?"RAINBOW FINISH!":"RACE RESULT";$("resultText").textContent=message||(win?"ゴール到達！レース完走おめでとう。":"レース結果です。");$("rankings").innerHTML=matchResults.map((r,i)=>'<div class="rankrow"><span>'+(i+1)+'. '+(r.player?"⭐ ":"")+r.name+(r.fallen?"（脱落）":"")+'</span><b>'+(r.progress>=100?"FINISH":Math.round(r.progress)+"%")+'</b></div>').join("");showScreen("result");}
function animate(){if(!playing)return;animFrame=requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.035);const accessoryFxTime=performance.now()*.001;updateAccessoryRarityEffects(player,accessoryFxTime);for(const bot of bots)updateAccessoryRarityEffects(bot.mesh,accessoryFxTime);for(const remote of remotePlayers)updateAccessoryRarityEffects(remote.mesh,accessoryFxTime);if(!playerEliminated&&!onlineFinished)movePlayer(dt);if(activeCourse==="lava"){lavaLevel+=(activeDiff==="EASY"?.42:activeDiff==="NORMAL"?.55:.72)*dt;if(lavaMesh)lavaMesh.position.y=lavaLevel;updateClimbHazards(dt);if(player)updateRagdoll(player,dt);}if(!onlineMatchId||isOnlineBotHost())updateBots(dt);if(activeCourse==="lava")bots.forEach(b=>updateRagdoll(b.mesh,dt));if(onlineMatchId){const blend=Math.min(1,dt*12);for(const r of remotePlayers)if(r.targetPosition){const ox=r.mesh.position.x,oz=r.mesh.position.z;r.mesh.position.lerp(r.targetPosition,blend);faceDirection(r.mesh,r.mesh.position.x-ox,r.mesh.position.z-oz,dt);}if(!isOnlineBotHost())for(const b of bots)if(b.targetPosition){const ox=b.mesh.position.x,oz=b.mesh.position.z;b.mesh.position.lerp(b.targetPosition,blend);faceDirection(b.mesh,b.mesh.position.x-ox,b.mesh.position.z-oz,dt);}}if((playerEliminated||onlineFinished)&&(allRacersDone()||(matchEndWaitStartedAt&&Date.now()-matchEndWaitStartedAt>=120000))){if(!allRacersDone()){for(const b of bots){if(!b.finished&&!b.fallen){b.fallen=true;b.mesh.visible=false;}}for(const r of remotePlayers){if(!r.mesh.userData.finished&&!r.mesh.userData.eliminated){r.mesh.userData.eliminated=true;r.mesh.visible=false;}}}ended=true;playing=false;cancelAnimationFrame(animFrame);matchResults=getLiveRaceEntries().map(r=>({name:r.name,progress:r.progress,player:!!r.self,fallen:!!r.eliminated,win:!!r.finished}));showResults(!!onlineFinished,allRacersDone()?"全員のレースが終了しました。最終順位です。":"終了待ちが長時間続いたため、確認できた進行状況で最終順位を確定しました。");return;}updateHUD();if(activeCourse!=="lava")for(const h of hazards)h.mesh.position.y=platforms[Math.max(0,Math.round((-h.baseZ-2)/8))]?.position.y+1.25+Math.sin(performance.now()*.004+h.phase)*.25||1.5;if(spectating){const target=[...bots.filter(b=>!b.fallen&&!b.finished).map(b=>({mesh:b.mesh,progress:b.progress/12.5*100})),...remotePlayers.filter(r=>r.mesh.visible&&!r.mesh.userData.finished).map(r=>({mesh:r.mesh,progress:r.mesh.userData.progress||0}))].sort((a,b)=>b.progress-a.progress)[0];const focus=target?target.mesh:player;if(activeCourse==="lava")updateClimbCamera(focus,dt);else{camera.position.x=THREE.MathUtils.lerp(camera.position.x,focus.position.x,.045);camera.position.y=THREE.MathUtils.lerp(camera.position.y,focus.position.y+10.5,.06);camera.position.z=THREE.MathUtils.lerp(camera.position.z,focus.position.z+13,.06);camera.lookAt(focus.position.x,focus.position.y+.8,focus.position.z-4.5);}}else if(activeCourse==="lava")updateClimbCamera(player,dt);else{camera.position.x=THREE.MathUtils.lerp(camera.position.x,player.position.x*.65,.08);camera.position.y=THREE.MathUtils.lerp(camera.position.y,player.position.y+11,.07);camera.position.z=THREE.MathUtils.lerp(camera.position.z,player.position.z+13,.07);camera.lookAt(player.position.x,player.position.y+.8,player.position.z-4.5);}goal.rotation.y=Math.sin(performance.now()*.001)*.12;renderer.render(scene,camera);}
async function syncOnlineState(){if(!onlineMatchId||(!playing&&!ended)||!player||onlineSyncBusy)return;onlineSyncBusy=true;try{const state={x:player.position.x,y:player.position.y,z:player.position.z,vy:velocity.y,grounded,progress:onlineFinished?100:currentPlayerProgress(),eliminated:playerEliminated,finished:onlineFinished,finished_at:onlineFinishedAt,ragdoll:{timer:player.userData.ragdollTimer||0,rx:player.rotation.x,rz:player.rotation.z}};if(activeCourse==="lava"&&isOnlineBotHost()&&onlineMeteorEvent)state.meteor=onlineMeteorEvent;if(isOnlineBotHost())state.bots=bots.map(b=>({x:b.mesh.position.x,y:b.mesh.position.y,z:b.mesh.position.z,progress:b.progress,fallen:b.fallen,finished:b.finished,finished_at:b.finishedAt||null,ragdoll:{timer:b.mesh.userData.ragdollTimer||0,rx:b.mesh.rotation.x,rz:b.mesh.rotation.z}}));await gameApi("state-update",{match_id:onlineMatchId,state});let data={players:[]};const snapshotInterval=onlineRealtimeConnected?1500:500;if(Date.now()-onlineLastSnapshotAt>=snapshotInterval){onlineLastSnapshotAt=Date.now();data=await gameApi("state-poll",{match_id:onlineMatchId});}if(data.host_actor_key)onlineMatchSnapshot={...(onlineMatchSnapshot||{}),host_actor_key:data.host_actor_key,match:data.match||onlineMatchSnapshot?.match,players:data.players||onlineMatchSnapshot?.players||[]};for(const p of data.players||[]){if(activeCourse==="lava"&&p.state?.meteor&&Number(p.state.meteor.id)>meteorSequence){const m=p.state.meteor;onlineMeteorEvent=m;meteorSequence=Number(m.id);const marker=new THREE.Mesh(new THREE.RingGeometry(1,1.42,32),new THREE.MeshBasicMaterial({color:0xff3c35,side:THREE.DoubleSide,transparent:true,opacity:.8}));marker.rotation.x=-Math.PI/2;marker.position.set(m.x,m.level+.04,m.z);scene.add(marker);const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.82,1),new THREE.MeshStandardMaterial({color:0x554b55,emissive:0xff3a12,emissiveIntensity:.7}));rock.position.set(m.x,m.level+11,m.z);scene.add(rock);meteorEvents.push({id:m.id,x:m.x,z:m.z,level:m.level,marker,rock,phase:"warning",timer:Math.max(.1,(m.impact_at-Date.now())/1000)});}if(p.is_bot||p.actor_key===onlineActorKey)continue;const target=remotePlayers.find(x=>x.actor_key===p.actor_key);if(target){const s=p.state||null,seenAt=Date.parse(p.last_seen_at||s?.updated_at||""),connected=Number.isFinite(seenAt)&&Date.now()-seenAt<12000;if(!s){if(!connected){target.mesh.visible=false;target.mesh.userData.eliminated=true;}continue;}if(Number.isFinite(Number(s.x))&&Number.isFinite(Number(s.y))&&Number.isFinite(Number(s.z))){target.targetPosition.set(Number(s.x),Number(s.y),Number(s.z));target.mesh.visible=!s.eliminated&&connected;target.mesh.userData.grounded=!!s.grounded;target.mesh.userData.finished=!!s.finished;target.mesh.userData.finishedAt=s.finished_at||null;target.mesh.userData.eliminated=!!s.eliminated||!connected;target.mesh.userData.progress=Number(s.progress)||0;if(s.ragdoll){target.mesh.rotation.x=Number(s.ragdoll.rx)||0;target.mesh.rotation.z=Number(s.ragdoll.rz)||0;}}}if(!isOnlineBotHost()&&Array.isArray(p.state.bots)){p.state.bots.forEach((b,i)=>{const local=bots[i];if(!local)return;local.targetPosition.set(Number(b.x)||0,Number(b.y)||0,Number(b.z)||0);local.progress=Number(b.progress)||0;local.fallen=!!b.fallen;local.finished=!!b.finished;local.finishedAt=b.finished_at||null;local.mesh.visible=!local.fallen;if(local.fallen)scene.remove(local.mesh);local.mesh.userData.progress=Number(b.progress)||0;if(b.ragdoll){local.mesh.rotation.x=Number(b.ragdoll.rx)||0;local.mesh.rotation.z=Number(b.ragdoll.rz)||0;}if(b.ragdoll){local.mesh.rotation.x=Number(b.ragdoll.rx)||0;local.mesh.rotation.z=Number(b.ragdoll.rz)||0;}});}}const all=data.players||[];const host=all.filter(p=>!p.is_bot&&Array.isArray(p.state?.bots)).sort((a,b)=>String(b.state?.updated_at||"").localeCompare(String(a.state?.updated_at||"")))[0];const botStates=host?.state?.bots||[];const entries=[];for(const p of all.filter(x=>!x.is_bot)){const s=p.state||{};entries.push({name:p.display_name||"プレイヤー",progress:Number(s.progress)||0,finished:!!s.finished,finished_at:s.finished_at||null,eliminated:!!s.eliminated,self:p.actor_key===onlineActorKey});}for(let i=0;i<botStates.length;i++){const b=botStates[i]||{};entries.push({name:"BOT"+(i+1),progress:b.finished?100:(activeCourse==="lava"?(Number(b.progress)||0)/12*100:(Number(b.progress)||0)/12.5*100),finished:!!b.finished,finished_at:b.finished_at||null,eliminated:!!b.fallen,self:false});}entries.sort((a,b)=>{if(a.finished!==b.finished)return a.finished?-1:1;if(a.finished&&b.finished)return String(a.finished_at||"").localeCompare(String(b.finished_at||""));if(a.eliminated!==b.eliminated)return a.eliminated?1:-1;return b.progress-a.progress;});const serverResults=data.match?.state?.results;if(Array.isArray(serverResults)&&serverResults.length){entries.length=0;for(const r of serverResults)entries.push({name:r.name||"プレイヤー",progress:Number(r.progress)||0,finished:!!r.finished,finished_at:r.finished_at||null,eliminated:!!r.eliminated,self:r.actor_key===onlineActorKey});onlineMatchSnapshot={...(onlineMatchSnapshot||{}),match:data.match};}const ownRank=entries.findIndex(x=>x.self)+1;if(ownRank>0)$("placeInfo").textContent=(playerEliminated?"脱落 ・ ":"")+Math.round(currentPlayerProgress())+"% ・ "+ownRank+"/"+matchSize+"位";if(ended){matchResults=entries.map(x=>({name:x.name,progress:x.progress,player:!!x.self,fallen:x.eliminated,win:x.finished}));if($("rankings")&&$("result").classList.contains("active"))$("rankings").innerHTML=matchResults.map((r,i)=>'<div class="rankrow"><span>'+(i+1)+'. '+(r.player?"⭐ ":"")+supportEsc(r.name)+(r.fallen?"（脱落）":"")+"</span><b>"+(r.progress>=100?"FINISH":Math.round(r.progress)+"%")+"</b></div>").join("");}}catch(e){$("placeInfo").textContent="通信再試行中";}finally{onlineSyncBusy=false;}}
function closeOnlineRealtime(){onlineRealtimeConnected=false;if(onlineRealtimeChannel&&onlineRealtimeClient){const old=onlineRealtimeChannel;onlineRealtimeChannel=null;onlineRealtimeClient.removeChannel(old).catch(()=>{});}}
function applyRealtimeMatchState(message){const row=message?.payload||message||{},s=row.state;if(!row.actor_key||!s)return;if(row.actor_key!==onlineActorKey){const target=remotePlayers.find(x=>x.actor_key===row.actor_key);if(target){const seenAt=Date.parse(row.last_seen_at||s.updated_at||""),connected=Number.isFinite(seenAt)&&Date.now()-seenAt<12000;if(Number.isFinite(Number(s.x))&&Number.isFinite(Number(s.y))&&Number.isFinite(Number(s.z))){target.targetPosition.set(Number(s.x),Number(s.y),Number(s.z));target.mesh.visible=!s.eliminated&&connected;target.mesh.userData.grounded=!!s.grounded;target.mesh.userData.finished=!!s.finished;target.mesh.userData.finishedAt=s.finished_at||null;target.mesh.userData.eliminated=!!s.eliminated||!connected;target.mesh.userData.progress=Number(s.progress)||0;if(s.ragdoll){target.mesh.rotation.x=Number(s.ragdoll.rx)||0;target.mesh.rotation.z=Number(s.ragdoll.rz)||0;}}}}if(Array.isArray(s.bots)&&!isOnlineBotHost()){s.bots.forEach((b,i)=>{const local=bots[i];if(!local)return;local.targetPosition.set(Number(b.x)||0,Number(b.y)||0,Number(b.z)||0);local.progress=Number(b.progress)||0;local.fallen=!!b.fallen;local.finished=!!b.finished;local.finishedAt=b.finished_at||null;local.mesh.visible=!local.fallen;if(local.fallen)scene.remove(local.mesh);local.mesh.userData.progress=Number(b.progress)||0;if(b.ragdoll){local.mesh.rotation.x=Number(b.ragdoll.rx)||0;local.mesh.rotation.z=Number(b.ragdoll.rz)||0;}});}}
async function setupOnlineRealtime(matchId){closeOnlineRealtime();if(!window.supabase?.createClient)return false;try{if(!onlineRealtimeClient)onlineRealtimeClient=window.supabase.createClient(REALTIME_SUPABASE_URL,REALTIME_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});const channel=onlineRealtimeClient.channel("race:"+matchId,{config:{private:false,broadcast:{self:false}}});onlineRealtimeChannel=channel;channel.on("broadcast",{event:"state"},applyRealtimeMatchState);channel.subscribe(status=>{onlineRealtimeConnected=status==="SUBSCRIBED";if(["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(status))console.warn("Realtime channel status:",status);});await new Promise(resolve=>setTimeout(resolve,350));return onlineRealtimeConnected;}catch(error){onlineRealtimeConnected=false;console.warn("Realtime setup failed:",error);return false;}}
function setupControls(){window.addEventListener("keydown",e=>{keys[e.code]=true;if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code))e.preventDefault();if(e.code==="Space"){jumpQueued=true;jumpBufferRemaining=.28;}});window.addEventListener("keyup",e=>keys[e.code]=false);$("jump").addEventListener("pointerdown",e=>{e.preventDefault();jumpQueued=true;jumpBufferRemaining=.28;});const pad=$("pad"),stick=$("stick");function setPad(e){const r=pad.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let x=(e.clientX-cx)/(r.width*.38),y=(e.clientY-cy)/(r.height*.38);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}padInput={x,y};stick.style.transform="translate("+x*30+"px,"+y*30+"px)";}pad.addEventListener("pointerdown",e=>{padActive=true;pad.setPointerCapture(e.pointerId);setPad(e);});pad.addEventListener("pointermove",e=>{if(padActive)setPad(e);});const reset=()=>{padActive=false;padInput={x:0,y:0};stick.style.transform="";};pad.addEventListener("pointerup",reset);pad.addEventListener("pointercancel",reset);}
window.addEventListener("focus",refreshLoginStatus);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshLoginStatus();});
window.addEventListener("online",()=>{if(onlineMatchId){pollOnlineMatch();syncOnlineState();}});document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&onlineMatchId){pollOnlineMatch();syncOnlineState();}});
function home(){stopOnlinePolling();if(onlineMatchId){const leaving=onlineMatchId;gameApi("matchmaking-leave",{match_id:leaving}).catch(()=>{});onlineMatchId=null;onlineMatchSnapshot=null;onlineRaceStarted=false;}if(startCountdownTimer!==null){clearInterval(startCountdownTimer);startCountdownTimer=null;}$("startCountdown").classList.add("hidden");playing=false;ended=true;cancelAnimationFrame(animFrame);showScreen("home");}
$("gameAccountLoginForm").addEventListener("submit",e=>{e.preventDefault();loginGameAccount();});$("gameLogoutButton").addEventListener("click",async()=>{await logoutGameAccount();await loadCharacterChoices();});$("lobbyGoLogin").addEventListener("click",()=>{showScreen("home");$("gameLoginId")?.focus();});$("adminLoginOpen").addEventListener("click",()=>{location.href=new URL("admin-login.html",location.href).href;});
$("onlineBtn").addEventListener("click",openOnlineLobby);
$("onlineBack").addEventListener("click",async()=>{await leaveOnlineMatch();stopOnlinePolling();showScreen("home");});
$("onlineJoin").addEventListener("click",joinOnlineMatch);$("nicknameSave").addEventListener("click",saveOnlineNickname);$("gameSupportBtn").addEventListener("click",openGameSupport);initGameSupportHandlers();
$("onlineLeave").addEventListener("click",leaveOnlineMatch);
$("characterEditorBtn").addEventListener("click",()=>{showScreen("characterEditor");loadCharacterEditor();});$("characterBack").addEventListener("click",()=>showScreen("home"));$("characterSave").addEventListener("click",saveCharacterEditor);$("characterDelete").addEventListener("click",deleteCharacterEditor);$("botBtn").addEventListener("click",()=>{showScreen("botLobby");loadCharacterChoices();});$("botBack").addEventListener("click",()=>showScreen("home"));$("botStart").addEventListener("click",()=>startGame(false));$("achievementsBtn").addEventListener("click",async()=>{await ensureAdminAchievementMode();renderAchievements();showScreen("achievements");});$("backHome").addEventListener("click",()=>showScreen("home"));$("howBtn").addEventListener("click",()=>showScreen("how"));$("howBack").addEventListener("click",()=>showScreen("home"));$("achDifficulty").addEventListener("change",renderAchievements);$("achCategory").addEventListener("change",renderAchievements);$("achievementList").addEventListener("click",e=>{const b=e.target.closest("[data-track]");if(b)toggleTrack(b.dataset.track);});$("quit").addEventListener("click",async()=>{if(onlineMatchId){if(!confirm("オンライン対戦を終了してロビーに戻りますか？"))return;await leaveOnlineMatch();playing=false;ended=true;cancelAnimationFrame(animFrame);showScreen("onlineLobby");return;}if(confirm("レースを終了しますか？今回の順位を確定します。")){finishPlayer(false);}});$("watch").addEventListener("click",beginSpectating);$("eliminationAgain").addEventListener("click",finishAtElimination);$("eliminationHome").addEventListener("click",async()=>{await finishAtElimination();home();});$("again").addEventListener("click",async()=>{if(activeMatchIsOnline){await leaveOnlineMatch();showScreen("onlineLobby");}else showScreen("botLobby");});$("resultHome").addEventListener("click",home);setupControls();renderTracked();
$("backupExportBtn").addEventListener("click",exportGameBackup);$("backupImportBtn").addEventListener("click",()=>$("backupFile").click());$("backupFile").addEventListener("change",e=>importGameBackup(e.target.files?.[0]));
$("saveGameBtn").addEventListener("click",()=>{const ok=persist();$("saveStatus").textContent=ok?"保存完了："+new Date(saveData.savedAt).toLocaleString("ja-JP"):"保存に失敗しました。端末の空き容量・ブラウザー設定を確認してください。";});
ensureAdminAchievementMode();refreshLoginStatus();refreshLoginStatus();startGameVersionRealtime();initializeVersionSystem();
