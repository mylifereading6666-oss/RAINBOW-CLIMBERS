import * as THREE from "three";

const $ = id => document.getElementById(id);
const STORE = "rainbow-climbers-save-v1";
const ADMIN_API = "https://urlkupivhliwzdgdkygr.supabase.co/functions/v1/player-auth";
const ADMIN_SESSION_KEY = "aevomikuji.admin.session.v1";
const PLAYER_SESSION_KEY = "aevomikuji.auth.session.v1";
const GAME_API = "https://urlkupivhliwzdgdkygr.supabase.co/functions/v1/rainbow-climbers-api";
let onlineRoomId = null, onlinePollTimer = null, onlineHeartbeatTimer = null, onlineRoomSnapshot = null;
let onlineSessionToken = "", onlineSessionKind = "";

const COLORS = [0xff8b38,0xff4e62,0x9b68ed,0x438cff,0xffdf45,0x58d66d,0x54ddeb];
const NAMES = ["かきちゃん","りんごちゃん","ぶどうちゃん","ぶるべりちゃん","れもんちゃん","めろんちゃん","そーだちゃん"];
const DIFFS = ["EASY","NORMAL","HARD"];
const CATS = [
  {id:"play",name:"プレイ",color:"#60A5FA",metric:"matches"},
  {id:"wins",name:"勝利",color:"#FACC15",metric:"wins"},
  {id:"survival",name:"生存・脱落",color:"#A78BFA",metric:"finishes"},
  {id:"actions",name:"アクション",color:"#34D399",metric:"jumps"},
  {id:"match",name:"難易度・マッチ",color:"#F87171",metric:"tenWins"}
];
const STEPS = [1,3,5,10,20,35,50,75,100,150];
const TITLES = {
 play:["レースデビュー","走り続ける","常連ランナー","レース好き","走者の道","レースマスター","挑戦者","止まらない","レジェンドランナー","無限の挑戦"],
 wins:["初勝利","勝利を重ねて","勝ち星5","勝ち星10","勝利の常連","勝利の達人","王者への道","勝利の連続","チャンピオン","伝説の王者"],
 survival:["ゴール到達","完走3回","完走5回","完走10回","完走20回","完走35回","完走50回","完走75回","完走100回","不屈のランナー"],
 actions:["ジャンプ！","ジャンプ名人","跳躍5回","跳躍10回","跳躍20回","跳躍35回","跳躍50回","跳躍75回","跳躍100回","空中の達人"],
 match:["7人マッチ勝利","10人マッチ勝利","マッチ勝利3回","マッチ勝利5回","マッチ勝利10回","マッチ勝利20回","マッチ勝利35回","マッチ勝利50回","マッチ勝利75回","マッチ勝利100回"]
};
const DESCS = {
 play:["レースを1回プレイ","3回プレイ","5回プレイ","10回プレイ","20回プレイ","35回プレイ","50回プレイ","75回プレイ","100回プレイ","150回プレイ"],
 wins:STEPS.map(n=>n+"勝する"),
 survival:STEPS.map(n=>n+"回ゴールする"),
 actions:STEPS.map(n=>n+"回ジャンプする"),
 match:["7人マッチで勝利","10人マッチで勝利","3回勝利","5回勝利","10回勝利","20回勝利","35回勝利","50回勝利","75回勝利","100回勝利"]
};
function fresh(){const data={stats:{},tracked:{},unlocked:{},trophies:{}};for(const d of DIFFS){data.stats[d]={matches:0,wins:0,finishes:0,jumps:0,sevenWins:0,tenWins:0};data.tracked[d]=[];data.unlocked[d]=[];data.trophies[d]=[];}return data;}
function load(){try{const raw=JSON.parse(localStorage.getItem(STORE)||"null");const base=fresh();if(!raw)return base;for(const d of DIFFS){base.stats[d]={...base.stats[d],...(raw.stats?.[d]||{})};base.tracked[d]=Array.isArray(raw.tracked?.[d])?raw.tracked[d].slice(0,3):[];base.unlocked[d]=Array.isArray(raw.unlocked?.[d])?raw.unlocked[d]:[];base.trophies[d]=Array.isArray(raw.trophies?.[d])?raw.trophies[d]:[];}return base;}catch{return fresh();}}
let saveData=load();let startCountdownTimer=null;let verifiedAdmin=false;async function verifyAdminSession(){const token=localStorage.getItem(ADMIN_SESSION_KEY)||"";if(!token){verifiedAdmin=false;return false;}try{const res=await fetch(ADMIN_API,{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+token},body:JSON.stringify({action:"admin-session"})});if(!res.ok)throw new Error("invalid admin session");const data=await res.json();verifiedAdmin=!!data.admin?.username;if(!verifiedAdmin)localStorage.removeItem(ADMIN_SESSION_KEY);}catch{verifiedAdmin=false;localStorage.removeItem(ADMIN_SESSION_KEY);}return verifiedAdmin;}function persist(){localStorage.setItem(STORE,JSON.stringify(saveData));}
function getOnlineSession(){
 const admin=localStorage.getItem(ADMIN_SESSION_KEY)||"";
 const player=localStorage.getItem(PLAYER_SESSION_KEY)||"";
 if(admin)return {token:admin,kind:"admin"};
 if(player)return {token:player,kind:"player"};
 return null;
}
async function gameApi(action,extra={}){
 if(!onlineSessionToken)throw new Error("AevOmikujiの匿名アカウントにログインしてください。");
 const res=await fetch(GAME_API,{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+onlineSessionToken},body:JSON.stringify({action,...extra})});
 let data={};try{data=await res.json();}catch{}
 if(!res.ok||data.error)throw new Error(data.error==="session_expired"?"ログイン期限が切れています。AevOmikujiで再ログインしてください。":(data.detail||data.error||"通信に失敗しました。"));
 return data;
}
function renderOnlineRoom(data){
 onlineRoomSnapshot=data;
 const room=data.room||{},players=data.players||[];
 $("onlineRoomCount").textContent=players.length+" / "+(room.capacity||matchSize);
 $("onlineRoster").innerHTML=players.map(p=>"<div>"+(p.slot+1)+". "+(p.is_bot?"🤖 ":"")+String(p.display_name||"プレイヤー").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))+(p.is_admin?" ★":"")+"</div>").join("")||"参加者はいません";
 if(room.status==="waiting"){
  const sec=Math.max(0,Math.ceil((new Date(room.waiting_until).getTime()-Date.now())/1000));
  $("onlineStatus").textContent="対戦相手を検索中… 同じ難易度・人数のルームに参加します。";
  $("onlineTimer").textContent="BOT補充まで："+sec+"秒";
  $("onlineJoin").disabled=true;
 }else if(room.status==="running"){
  $("onlineStatus").textContent="マッチ成立。3秒カウントダウンの準備ができました。";
  $("onlineTimer").textContent="ルームID："+room.id;
  $("onlineJoin").disabled=true;
 }else{
  $("onlineStatus").textContent="ルーム状態："+room.status;
 }
}
async function pollOnlineRoom(){
 if(!onlineRoomId)return;
 try{
  const data=await gameApi("room-poll",{room_id:onlineRoomId});
  renderOnlineRoom(data);
  if(data.room?.status==="running"){
   stopOnlinePolling();
   $("onlineStatus").textContent="マッチ成立。現在はルーム接続まで実装済みです。試合中の移動・ジャンプ同期は未実装のため、まだレースは開始しません。";
  }
 }catch(e){
  $("onlineStatus").textContent=e.message;
  if(/not_in_room|session_expired/.test(e.message))stopOnlinePolling();
 }
}
function stopOnlinePolling(){
 if(onlinePollTimer!==null){clearInterval(onlinePollTimer);onlinePollTimer=null;}
 if(onlineHeartbeatTimer!==null){clearInterval(onlineHeartbeatTimer);onlineHeartbeatTimer=null;}
}
async function openOnlineLobby(){
 const session=getOnlineSession();
 showScreen("onlineLobby");
 $("onlineStatus").textContent="認証状態を確認しています…";
 $("onlineJoin").disabled=false;
 $("onlineRoomCount").textContent="0 / "+$("players").value;
 $("onlineRoster").textContent="まだルームに参加していません。";
 $("onlineTimer").textContent="";
 if(!session){
  $("onlineStatus").textContent="AevOmikujiにログインしてから戻ってください。匿名ID・パスワードはこのゲームで新規作成しません。";
  $("onlineJoin").disabled=true;
  return;
 }
 onlineSessionToken=session.token;onlineSessionKind=session.kind;
 try{
  const stats=await gameApi("public-stats");
  $("onlineCount").textContent="オンライン："+(stats.online_count??"—")+"人";
  await gameApi("presence-heartbeat");
  onlineHeartbeatTimer=setInterval(()=>gameApi("presence-heartbeat").catch(()=>{}),30000);
  $("onlineStatus").textContent=(session.kind==="admin"?"管理者":"プレイヤー")+"として接続しました。参加人数と難易度を確認して参加してください。";
 }catch(e){
  $("onlineStatus").textContent=e.message;
  $("onlineJoin").disabled=true;
 }
}
async function joinOnlineRoom(){
 if(onlineRoomId)return;
 matchSize=Number($("players").value);activeDiff=$("difficulty").value;
 $("onlineJoin").disabled=true;
 $("onlineStatus").textContent="マッチング中…";
 try{
  const data=await gameApi("room-join",{difficulty:activeDiff,capacity:matchSize,display_name:"プレイヤー"});
  onlineRoomId=data.room?.id||null;
  if(!onlineRoomId)throw new Error("ルームIDを受信できませんでした。");
  renderOnlineRoom(data);
  onlinePollTimer=setInterval(pollOnlineRoom,1500);
  await pollOnlineRoom();
 }catch(e){
  $("onlineStatus").textContent=e.message;
  $("onlineJoin").disabled=false;
 }
}
async function leaveOnlineRoom(){
 stopOnlinePolling();
 if(onlineRoomId){try{await gameApi("room-leave",{room_id:onlineRoomId});}catch{}}
 onlineRoomId=null;onlineRoomSnapshot=null;
 $("onlineRoomCount").textContent="0 / "+$("players").value;
 $("onlineRoster").textContent="まだルームに参加していません。";
 $("onlineTimer").textContent="";
 $("onlineJoin").disabled=false;
 $("onlineStatus").textContent="ルームから退出しました。";
}

function achievementDefs(){const out=[];for(const c of CATS){for(let i=0;i<10;i++){let target=STEPS[i],metric=c.metric;if(c.id==="match"){metric=i===0?"sevenWins":i===1?"tenWins":"wins";target=i<2?1:STEPS[i];}out.push({id:c.id+"-"+i,cat:c.id,title:TITLES[c.id][i],desc:DESCS[c.id][i],metric,target});}}return out;}
const ACH=achievementDefs();
let activeDiff="NORMAL",matchSize=7,scene,camera,renderer,clock,player,bots=[],platforms=[],hazards=[],goal,animFrame=0,playing=false,ended=false,playerStartZ=-1.8,playerContactCooldown=0;
let velocity=new THREE.Vector3(),grounded=false,jumpQueued=false,keys={},padInput={x:0,y:0},padActive=false,playerJumps=0,matchResults=[],lastTime=0,noticeTimer=0,noticeQueue=[],playerEliminated=false,spectating=false;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function showScreen(id){document.querySelectorAll(".screen").forEach(x=>x.classList.remove("active"));$("game").classList.remove("active");if(id==="game")$("game").classList.add("active");else $(id).classList.add("active");}
function notify(msg){noticeQueue.push(msg);if(noticeQueue.length===1)showNextNotice();}
function showNextNotice(){if(!noticeQueue.length)return;const el=$("notice");el.textContent=noticeQueue[0];el.classList.add("show");clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{el.classList.remove("show");noticeQueue.shift();setTimeout(showNextNotice,250);},1700);}
function progressFor(d,a){return Math.min(1,(saveData.stats[d][a.metric]||0)/a.target);}
function updateAchievements(d){const stats=saveData.stats[d];for(const a of ACH){if((stats[a.metric]||0)>=a.target&&!saveData.unlocked[d].includes(a.id)){saveData.unlocked[d].push(a.id);notify("実績解除："+a.title);}}
for(const c of CATS){const ids=ACH.filter(a=>a.cat===c.id).map(a=>a.id);if(ids.every(id=>saveData.unlocked[d].includes(id))&&!saveData.trophies[d].includes(c.id)){saveData.trophies[d].push(c.id);notify(c.name+"カテゴリトロフィー獲得！");}}
persist();renderTracked();}
function renderTracked(){const ids=saveData.tracked[activeDiff]||[];$("trackedHud").innerHTML="<b>"+activeDiff+" 追跡中</b>"+(ids.length?ids.map(id=>{const a=ACH.find(x=>x.id===id);if(!a)return"";const p=progressFor(activeDiff,a);return '<div class="trackrow">'+a.title+' <span style="float:right">'+Math.floor(p*100)+'%</span><div class="bar"><i style="width:'+(p*100)+'%"></i></div></div>';}).join(""):"<div class='small'>実績画面で1〜3個設定できます</div>");}
function renderAchievements(){const d=$("achDifficulty").value,cat=$("achCategory").value,stats=saveData.stats[d];const list=ACH.filter(a=>cat==="all"||a.cat===cat);$("achievementList").innerHTML=list.map(a=>{const p=progressFor(d,a),un=saveData.unlocked[d].includes(a.id),sel=saveData.tracked[d].includes(a.id);return '<div class="achievement"><div class="achievement-head"><div><b>'+a.title+'</b> '+(un?'🏅':'')+'<div class="small">'+a.desc+'</div></div><div style="text-align:right;white-space:nowrap">'+(stats[a.metric]||0)+' / '+a.target+'<br><button class="'+(sel?'':'secondary')+'" data-track="'+a.id+'" style="padding:6px 9px;font-size:11px">'+(sel?'追跡中':'追跡する')+'</button></div></div><div class="bar"><i style="width:'+(p*100)+'%;background:'+CATS.find(c=>c.id===a.cat).color+'"></i></div></div>';}).join("");}
function toggleTrack(id){const d=$("achDifficulty").value,arr=saveData.tracked[d],i=arr.indexOf(id);if(i>=0)arr.splice(i,1);else if(arr.length<3)arr.push(id);else{notify("追跡できる実績は最大3個です");return;}persist();renderAchievements();if(d===activeDiff)renderTracked();}
function makeBean(color,name=""){const g=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.62,5,12),new THREE.MeshStandardMaterial({color,roughness:.48}));body.position.y=.58;g.add(body);const eyeMat=new THREE.MeshStandardMaterial({color:0x171a2e});for(const x of [-.16,.16]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),eyeMat);eye.position.set(x,.72,.42);g.add(eye);}if(name){const canvas=document.createElement("canvas");canvas.width=256;canvas.height=64;const ctx=canvas.getContext("2d");ctx.fillStyle="rgba(12,20,43,.62)";ctx.beginPath();ctx.roundRect(8,8,240,48,18);ctx.fill();ctx.font="bold 25px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineWidth=4;ctx.strokeStyle="rgba(0,0,0,.35)";ctx.strokeText(name,128,32,220);ctx.fillStyle="#fff";ctx.fillText(name,128,32,220);const texture=new THREE.CanvasTexture(canvas);texture.minFilter=THREE.LinearFilter;const tag=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false,opacity:.82}));tag.position.set(0,1.9,0);tag.scale.set(1.75,.44,1);g.add(tag);}return g;}
function box(w,h,d,color,x,y,z,matProps={}){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.7,...matProps}));m.position.set(x,y,z);scene.add(m);return m;}
function initScene(){const root=$("stage");root.innerHTML="";scene=new THREE.Scene();scene.background=new THREE.Color(0x91dfff);scene.fog=new THREE.Fog(0x91dfff,45,145);camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,250);renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;root.appendChild(renderer.domElement);scene.add(new THREE.HemisphereLight(0xc9f5ff,0x4c245d,2));const sun=new THREE.DirectionalLight(0xffffff,2.1);sun.position.set(-8,18,10);sun.castShadow=true;scene.add(sun);
const lava=new THREE.Mesh(new THREE.PlaneGeometry(180,180),new THREE.MeshStandardMaterial({color:0xff552c,emissive:0xb52212,emissiveIntensity:.7}));lava.rotation.x=-Math.PI/2;lava.position.set(0,-5.1,-45);scene.add(lava);
for(let i=0;i<13;i++){const z=-i*7.2-2,x=Math.sin(i*.95)*2.7,y=Math.max(0,i*.17),w=i===0?11:6.8;const p=box(w,1,6.4, i%2?0x4e79c9:0x6b61b8,x,y,z);p.userData={x,y,z,w,d:6.4};platforms.push(p);const edge=box(w+.15,.16,6.55,0x9af3f2,x,y+.56,z);edge.material.emissive=new THREE.Color(0x2c9bba);edge.material.emissiveIntensity=.22;}
for(let i=2;i<12;i+=2){const z=-i*7.2-2,x=Math.sin(i*.95)*2.7+(i%3-1)*1.8;const h=new THREE.Mesh(new THREE.SphereGeometry(.62,18,14),new THREE.MeshStandardMaterial({color:0xff6c36,emissive:0xd92a08,emissiveIntensity:.8}));h.position.set(x,platforms[i].position.y+1.25,z);scene.add(h);hazards.push({mesh:h,baseX:x,baseZ:z,phase:i});}
goal=new THREE.Group();for(let i=0;i<18;i++){const a=i/17*Math.PI,seg=new THREE.Mesh(new THREE.TorusGeometry(2.5,.22,8,12,Math.PI/17),new THREE.MeshStandardMaterial({color:new THREE.Color().setHSL(i/18,.9,.58),emissive:new THREE.Color().setHSL(i/18,.8,.2)}));seg.rotation.z=Math.PI-a;seg.position.y=1.8;goal.add(seg);}goal.position.set(0,2,-88);scene.add(goal);
const count=matchSize-1;bots=[];const racers=[{player:true,pace:.9+Math.random()*.18}];for(let i=0;i<count;i++)racers.push({player:false,index:i,pace:.9+Math.random()*.18});const formations=["横一列","ハンデ配置","2列グリッド"];const formation=formations[Math.floor(Math.random()*formations.length)];racers.sort((a,b)=>a.pace-b.pace);racers.forEach((r,rank)=>{let x,z;if(formation==="横一列"){x=-3.6+rank*(7.2/(matchSize-1));z=-1.8;}else if(formation==="ハンデ配置"){x=-3.6+rank*(7.2/(matchSize-1));z=-3.9+rank*(4.6/(matchSize-1));}else{const cols=Math.ceil(matchSize/2);x=-3.2+(rank%cols)*(6.4/Math.max(1,cols-1));z=rank<cols?-.65:.65;}if(r.player){player=makeBean(COLORS[Number($("character").value)],verifiedAdmin?"管理者":"あなた");player.position.set(x,1.1,z);playerStartZ=z;scene.add(player);}else{const botName=NAMES[(r.index+1)%NAMES.length];const b=makeBean(COLORS[(r.index+1)%COLORS.length],botName);b.position.set(x,1.1,z);scene.add(b);bots.push({mesh:b,progress:0,baseSpeed:r.pace,stun:0,finished:false,fallen:false,grounded:true,jumpTargetStage:null,lastJumpStage:-1,name:botName,startZ:z,startX:x,kvx:0,kvz:0,kvy:0});}});notify("スタート方式："+formation);
camera.position.set(0,8,12);camera.lookAt(0,1,-5);clock=new THREE.Clock();velocity.set(0,0,0);grounded=false;playerJumps=0;playerContactCooldown=0;hazards.forEach((h,i)=>h.mesh.position.x=h.baseX);window.addEventListener("resize",resizeScene,{passive:true});}
function resizeScene(){if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
async function startGame(){if(startCountdownTimer!==null)return;await verifyAdminSession();playerEliminated=false;spectating=false;$("eliminationChoice").classList.add("hidden");$("controls").classList.remove("hidden");$("trackedHud").classList.remove("hidden");$("quit").classList.add("hidden");$("startCountdown").classList.remove("hidden");$("countdownNumber").textContent="3";activeDiff=$("difficulty").value;matchSize=Number($("players").value);saveData.stats[activeDiff].matches++;persist();ended=false;playing=false;matchResults=[];keys={};padInput={x:0,y:0};jumpQueued=false;initScene();$("raceInfo").textContent=matchSize+"人マッチ ・ "+activeDiff+" ・ あなた "+saveData.trophies[activeDiff].map(id=>"🏆").join("");$("placeInfo").textContent="スタート準備中";renderTracked();showScreen("game");lastTime=0;cancelAnimationFrame(animFrame);let remaining=3;startCountdownTimer=setInterval(()=>{remaining--;if(remaining>0){$("countdownNumber").textContent=String(remaining);return;}clearInterval(startCountdownTimer);startCountdownTimer=null;$("startCountdown").classList.add("hidden");$("quit").classList.remove("hidden");$("placeInfo").textContent="順位計測中";playing=true;animate();},1000);}
function movePlayer(dt){let ix=0,iz=0;if(keys.KeyA||keys.ArrowLeft)ix--;if(keys.KeyD||keys.ArrowRight)ix++;if(keys.KeyW||keys.ArrowUp)iz--;if(keys.KeyS||keys.ArrowDown)iz++;ix+=padInput.x;iz+=padInput.y;const len=Math.hypot(ix,iz);if(len>1){ix/=len;iz/=len;}const speed=7.2;player.position.x=clamp(player.position.x+ix*speed*dt,-3.5,3.5);player.position.z+=iz*speed*dt;player.position.z=Math.min(2,player.position.z);
if(jumpQueued&&grounded){velocity.y=8.3;grounded=false;jumpQueued=false;playerJumps++;saveData.stats[activeDiff].jumps++;updateAchievements(activeDiff);}jumpQueued=false;velocity.y-=19*dt;player.position.y+=velocity.y*dt;grounded=false;
for(const p of platforms){const top=p.position.y+.5;if(Math.abs(player.position.z-p.position.z)<p.userData.d/2-.3&&Math.abs(player.position.x-p.position.x)<p.userData.w/2-.35&&velocity.y<=0&&player.position.y>=top-.15&&player.position.y<=top+.55){player.position.y=top+.48;velocity.y=0;grounded=true;}}
if(player.position.y< -4.5){eliminatePlayer();return;}if(player.position.z< -87){finishPlayer(true);return;}playerContactCooldown=Math.max(0,playerContactCooldown-dt);for(const b of bots){if(b.finished||b.fallen||b.stun>0||playerContactCooldown>0)continue;const dx=b.mesh.position.x-player.position.x,dz=b.mesh.position.z-player.position.z,dist=Math.hypot(dx,dz);if(dist<1.12&&Math.abs(b.mesh.position.y-player.position.y)<1.25){const nx=dx/(dist||1),nz=dz/(dist||1);const jumpAttack=!grounded&&velocity.y>0.4;if(jumpAttack){b.stun=1.05;b.kvx=nx*8.5;b.kvz=nz*8.5;b.kvy=4.2;velocity.y=Math.max(velocity.y,3.2);notify("ジャンプアタック成功！");}else{b.stun=.85;b.kvx=nx*9.5;b.kvz=nz*9.5;b.kvy=3.8;velocity.y=Math.max(velocity.y,1.4);notify("体当たりを受け流した！");}playerContactCooldown=.65;}}
player.rotation.z=THREE.MathUtils.lerp(player.rotation.z,-ix*.16,.16);player.rotation.x=THREE.MathUtils.lerp(player.rotation.x,iz*.1,.16);
for(const h of hazards){h.mesh.position.x=h.baseX+Math.sin(performance.now()*.0018+h.phase)*1.8;h.mesh.rotation.x+=dt*2;if(player.position.distanceTo(h.mesh.position)<.95&&player.position.y<h.mesh.position.y+1){velocity.x+=(player.position.x<h.mesh.position.x?-1:1)*2.8;player.position.x=clamp(player.position.x+velocity.x*dt,-3.5,3.5);velocity.y=Math.max(velocity.y,2.4);notify("火球に接触！");}}
}
function eliminateBot(b){if(b.fallen||b.finished)return;b.fallen=true;b.stun=0;matchResults.push({name:b.name,progress:clamp(b.progress/12.5*100,0,99),player:false,fallen:true});}
function updateBots(dt){
 const mult=activeDiff==="EASY"?.67:activeDiff==="NORMAL"?.88:1.04;
 for(const b of bots){
  if(b.finished||b.fallen)continue;
  b.stun=Math.max(0,b.stun-dt);
  const wasY=b.mesh.position.y;
  if(b.stun>0){
   b.kvx=(b.kvx||0)*Math.max(0,1-dt*1.8);
   b.kvz=(b.kvz||0)*Math.max(0,1-dt*1.8);
   b.kvy=(b.kvy||0)-19*dt;
   b.mesh.position.x+=b.kvx*dt;
   b.mesh.position.z+=b.kvz*dt;
   b.mesh.position.y+=b.kvy*dt;
  }else{
   const stage=Math.min(platforms.length-1,Math.floor(b.progress));
   const nextStage=Math.min(platforms.length-1,stage+1);
   const currentPlatform=platforms[stage];
   const nextPlatform=platforms[nextStage];
   if(b.grounded){
    const phase=clamp(b.progress-stage,0,1);
    const targetX=THREE.MathUtils.lerp(currentPlatform.userData.x,nextPlatform.userData.x,phase);
    b.mesh.position.x=THREE.MathUtils.lerp(b.mesh.position.x,targetX,Math.min(1,dt*2.8));
    const jumpEdge=currentPlatform.userData.z-currentPlatform.userData.d/2+.95;
    if(stage<platforms.length-1&&b.mesh.position.z<=jumpEdge){
     const missChance=activeDiff==="EASY"?.08:activeDiff==="NORMAL"?.16:.27;
     b.jumpMiss=Math.random()<missChance;
     b.kvy=b.jumpMiss?5.2:10.5;
     b.grounded=false;
     b.jumpTargetStage=nextStage;
     b.jumpMissOffset=b.jumpMiss?(Math.random()<.5?-2.4:2.4):0;
     b.lastJumpStage=stage;
    }
   }else if(b.jumpTargetStage!==undefined&&b.jumpTargetStage!==null){
    const landingPlatform=platforms[b.jumpTargetStage];
    b.mesh.position.x=THREE.MathUtils.lerp(b.mesh.position.x,landingPlatform.userData.x+(b.jumpMissOffset||0),Math.min(1,dt*3.2));
   }
   b.progress+=b.baseSpeed*mult*dt;
   b.mesh.position.z=b.startZ-b.progress*7.2;
   b.kvy=(b.kvy||0)-19*dt;
   b.mesh.position.y+=b.kvy*dt;
  }
  let supported=false;
  if((b.kvy||0)<=0){
   for(let i=0;i<platforms.length;i++){
    const p=platforms[i],top=p.position.y+.5;
    const withinX=Math.abs(b.mesh.position.x-p.userData.x)<p.userData.w/2-.35;
    const withinZ=Math.abs(b.mesh.position.z-p.userData.z)<p.userData.d/2-.25;
    if(withinX&&withinZ&&wasY>=top+.25&&b.mesh.position.y<=top+.65){
     b.mesh.position.y=top+.48;
     b.kvy=0;
     supported=true;
     b.grounded=true;
     b.jumpTargetStage=null;
     b.jumpMiss=false;
     b.jumpMissOffset=0;
     break;
    }
   }
  }
  if(!supported&&b.kvy===0&&b.grounded)supported=true;
  if(!supported)b.grounded=false;
  if(!supported&&b.mesh.position.y< -4.5){eliminateBot(b);continue;}
  if(b.mesh.position.x< -5.2||b.mesh.position.x>5.2){eliminateBot(b);continue;}
  for(const h of hazards){
   if(b.stun<=0&&b.mesh.position.distanceTo(h.mesh.position)<.95&&b.mesh.position.y<h.mesh.position.y+1){
    const dx=b.mesh.position.x-h.mesh.position.x,dz=b.mesh.position.z-h.mesh.position.z;
    const len=Math.hypot(dx,dz)||1;
    b.stun=.9;b.kvx=dx/len*7.5;b.kvz=dz/len*7.5;b.kvy=4.5;b.grounded=false;
   }
  }
  if(b.progress>12.5&&b.mesh.position.y>0&&!b.fallen){
   b.finished=true;
   matchResults.push({name:b.name,progress:100,player:false});
  }
 }
}
function updateHUD(){const progress=clamp((playerStartZ-player.position.z)/88,0,1)*100;const ahead=bots.filter(b=>!b.fallen&&((b.finished?100:b.progress/12.5*100)>progress)).length;$("placeInfo").textContent="進行 "+Math.round(progress)+"% ・ "+(ahead+1)+"/"+matchSize+"位";}
function currentPlayerProgress(){return clamp((playerStartZ-player.position.z)/88*100,0,99);}
function collectRemainingResults(){bots.filter(b=>!matchResults.some(r=>r.name===b.name)).forEach(b=>matchResults.push({name:b.name,progress:b.finished?100:clamp(b.progress/12.5*100,0,99),player:false,fallen:b.fallen}));matchResults.sort((a,b)=>b.progress-a.progress);}
function eliminatePlayer(){if(playerEliminated||ended)return;playerEliminated=true;matchResults.push({name:"あなた",progress:currentPlayerProgress(),player:true,fallen:true});$("placeInfo").textContent="脱落 ・ "+(bots.filter(b=>!b.fallen&&(b.finished?100:b.progress/12.5*100)>currentPlayerProgress()).length+1)+"/"+matchSize+"位";$("eliminationChoice").classList.remove("hidden");$("controls").classList.add("hidden");$("quit").classList.add("hidden");}
function finishAtElimination(){if(ended)return;ended=true;playing=false;spectating=false;cancelAnimationFrame(animFrame);collectRemainingResults();showResults(false,"脱落時点の順位です。");}
function beginSpectating(){if(!playerEliminated||ended)return;spectating=true;$("eliminationChoice").classList.add("hidden");$("trackedHud").classList.add("hidden");$("quit").classList.add("hidden");}
function finishPlayer(win){if(ended)return;ended=true;playing=false;const st=saveData.stats[activeDiff];if(win){st.finishes++;st.wins++;if(matchSize===7)st.sevenWins++;else st.tenWins++;notify("ゴール！");}else notify("レース終了");updateAchievements(activeDiff);matchResults.push({name:"あなた",progress:win?100:currentPlayerProgress(),player:true,win});collectRemainingResults();setTimeout(()=>showResults(win,win?"ゴール到達！レース完走おめでとう。":"レースを終了しました。"),400);}
function showResults(win,message){$("resultTitle").textContent=win?"RAINBOW FINISH!":"RACE RESULT";$("resultText").textContent=message||(win?"ゴール到達！レース完走おめでとう。":"レース結果です。");$("rankings").innerHTML=matchResults.map((r,i)=>'<div class="rankrow"><span>'+(i+1)+'. '+(r.player?"⭐ ":"")+r.name+(r.fallen?"（脱落）":"")+'</span><b>'+(r.progress>=100?"FINISH":Math.round(r.progress)+"%")+'</b></div>').join("");showScreen("result");}
function animate(){if(!playing)return;animFrame=requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.035);if(!playerEliminated)movePlayer(dt);updateBots(dt);if(playerEliminated&&bots.every(b=>b.finished||b.fallen)){ended=true;playing=false;cancelAnimationFrame(animFrame);collectRemainingResults();showResults(false,"観戦終了！最終順位です。");return;}updateHUD();for(const h of hazards)h.mesh.position.y=platforms[Math.max(0,Math.round((-h.baseZ-2)/7.2))]?.position.y+1.25+Math.sin(performance.now()*.004+h.phase)*.25||1.5;if(spectating){const target=bots.filter(b=>!b.fallen).sort((a,b)=>b.progress-a.progress)[0];const focus=target?target.mesh:player;camera.position.x=THREE.MathUtils.lerp(camera.position.x,focus.position.x,.045);camera.position.y=THREE.MathUtils.lerp(camera.position.y,focus.position.y+7,.045);camera.position.z=THREE.MathUtils.lerp(camera.position.z,focus.position.z+12,.045);camera.lookAt(focus.position.x,focus.position.y+1,focus.position.z-5);}else{camera.position.x=THREE.MathUtils.lerp(camera.position.x,player.position.x*.35,.06);camera.position.y=THREE.MathUtils.lerp(camera.position.y,player.position.y+7,.05);camera.position.z=THREE.MathUtils.lerp(camera.position.z,player.position.z+12,.06);camera.lookAt(player.position.x*.45,player.position.y+1,player.position.z-5);}goal.rotation.y=Math.sin(performance.now()*.001)*.12;renderer.render(scene,camera);}
function setupControls(){window.addEventListener("keydown",e=>{keys[e.code]=true;if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code))e.preventDefault();if(e.code==="Space")jumpQueued=true;});window.addEventListener("keyup",e=>keys[e.code]=false);$("jump").addEventListener("pointerdown",e=>{e.preventDefault();jumpQueued=true;});const pad=$("pad"),stick=$("stick");function setPad(e){const r=pad.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let x=(e.clientX-cx)/(r.width*.38),y=(e.clientY-cy)/(r.height*.38);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}padInput={x,y};stick.style.transform="translate("+x*30+"px,"+y*30+"px)";}pad.addEventListener("pointerdown",e=>{padActive=true;pad.setPointerCapture(e.pointerId);setPad(e);});pad.addEventListener("pointermove",e=>{if(padActive)setPad(e);});const reset=()=>{padActive=false;padInput={x:0,y:0};stick.style.transform="";};pad.addEventListener("pointerup",reset);pad.addEventListener("pointercancel",reset);}
function home(){if(startCountdownTimer!==null){clearInterval(startCountdownTimer);startCountdownTimer=null;}$("startCountdown").classList.add("hidden");playing=false;ended=true;cancelAnimationFrame(animFrame);showScreen("home");}
$("onlineBtn").addEventListener("click",openOnlineLobby);
$("onlineBack").addEventListener("click",async()=>{await leaveOnlineRoom();stopOnlinePolling();showScreen("home");});
$("onlineJoin").addEventListener("click",joinOnlineRoom);
$("onlineLeave").addEventListener("click",leaveOnlineRoom);
$("start").addEventListener("click",startGame);$("achievementsBtn").addEventListener("click",()=>{renderAchievements();showScreen("achievements");});$("backHome").addEventListener("click",()=>showScreen("home"));$("howBtn").addEventListener("click",()=>showScreen("how"));$("howBack").addEventListener("click",()=>showScreen("home"));$("achDifficulty").addEventListener("change",renderAchievements);$("achCategory").addEventListener("change",renderAchievements);$("achievementList").addEventListener("click",e=>{const b=e.target.closest("[data-track]");if(b)toggleTrack(b.dataset.track);});$("quit").addEventListener("click",()=>{if(confirm("レースを終了しますか？今回の順位を確定します。")){finishPlayer(false);}});$("watch").addEventListener("click",beginSpectating);$("eliminationAgain").addEventListener("click",finishAtElimination);$("eliminationHome").addEventListener("click",()=>{finishAtElimination();});$("again").addEventListener("click",startGame);$("resultHome").addEventListener("click",home);setupControls();renderTracked();
