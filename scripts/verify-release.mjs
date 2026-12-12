import fs from "node:fs";
import assert from "node:assert/strict";

const readJson = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), "utf8"));
const root = new URL("../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root), "utf8");

const pkg = readJson("../package.json");
const version = readJson("../version.json");
const game = read("game.js");
const html = read("index.html");
assert.ok(game.includes('channel.on("broadcast",{event:"version-changed"},message=>'), "game version changes must be monitored through Supabase Realtime");
assert.ok(game.includes("window.setInterval(refresh,300000)"), "version monitoring must retain a low-frequency recovery check");
assert.ok(html.includes("id=\"versionUpdateNotice\""), "version mismatch must show the published update notice");
assert.ok(game.includes('channel.on("broadcast",{event:"state"},applyRealtimeMatchState)'), "online matches must receive Supabase Realtime state broadcasts");
assert.ok(game.includes("snapshotInterval=onlineRealtimeConnected?1500:500"), "online state polling must be reduced when realtime is connected");
assert.ok(html.includes("@supabase/supabase-js@2.120.0"), "the realtime SDK must be pinned to a fixed version");
assert.ok(game.includes("matchEndWaitStartedAt>=120000"), "spectating matches must have a bounded end-wait fallback");
assert.ok(game.includes("Date.now()-seenAt<12000"), "stale remote participants without state must be treated as disconnected");

const appVersion = game.match(/APP_VERSION\s*=\s*["']([^"']+)["']/)?.[1];
assert.ok(appVersion, "APP_VERSION must be declared in game.js");
assert.equal(pkg.version, version.version, "package.json and version.json must match");
assert.equal(appVersion, version.version, "game.js and version.json must match");
assert.ok(game.includes('if(!/^\\d+\\.\\d+\\.\\d+$/.test(latest))'), "Supabase version validation must use a numeric semantic-version regex");
assert.ok(html.includes(".character-accessory-option[hidden]{display:none!important}"), "accessory filters must be able to hide options despite the flex display rule");
assert.ok(game.includes('const result=await gameApi("session-check")'), "admin achievements must validate the admin session through the game API");
assert.ok(game.includes('result.ok===true&&result.role==="admin"'), "admin achievements must require a verified admin role");
assert.ok(game.includes('adminAchievementsMode?ACH.map(a=>a.id):saveData.onlineUnlocked[d]'), "admin achievements must display every achievement as unlocked");
assert.ok(game.includes('adminAchievementsMode?CATS.map(c=>c.id):saveData.onlineTrophies[d]'), "admin achievements must display every category trophy as unlocked");
assert.ok(game.includes('adminAchievementsMode=false;adminAchievementVerified=true;adminAchievementCheckPromise=null;'), "admin achievement display mode must reset on logout and player login");
const forwardMove = game.slice(game.indexOf("function movePlayer(dt){"), game.indexOf("function eliminateBot"));
assert.ok(forwardMove.includes("const wasY=player.position.y;"), "forward course must capture previous player Y before landing collision checks");
assert.ok(forwardMove.includes("jumpBufferRemaining"), "forward course must preserve buffered jump input while moving");
assert.ok(game.includes("const railProps={roughness:.92,metalness:0"), "forward platforms must use separate solid high-grip edge rails");
assert.ok(game.includes("transparent:false,opacity:1,depthWrite:true,depthTest:true"), "forward platform materials must remain opaque and depth-writing");
assert.ok(game.includes('camera.position.y=THREE.MathUtils.lerp(camera.position.y,player.position.y+11,.07)'), "forward camera must follow player at a higher viewing angle");
assert.ok(game.includes("goal.position.set(platforms[12].userData.x,platforms[12].position.y,platforms[12].userData.z)"), "forward goal must align with the final generated platform");

assert.ok(game.includes("const z=-i*8-2"), "forward platform spacing must be widened to 8 units");
assert.ok(game.includes("w=i===0?11.5:7.6,d=7.4"), "forward platforms must have widened landing surfaces");
assert.ok(game.includes("const climbPlatformSize=3.6,climbPlatformGap=1.2"), "LAVA CLIMB platforms must keep a one-character-width gap");
assert.ok(game.includes("step=i===1?(7.4/2+climbPlatformSize/2+climbPlatformGap):(climbPlatformSize+climbPlatformGap)"), "LAVA CLIMB start and regular platform gaps must be calculated from platform widths");
assert.ok(game.includes("w=i===0?7.4:climbPlatformSize,d=3.6"), "LAVA CLIMB start platform must preserve the exact character-width gap");
assert.ok(game.includes("u.w/2-.12") && game.includes("u.d/2-.12"), "LAVA BOT landing hitboxes must cover more of each platform");
assert.ok(game.includes("function standardCharacterColor(select)"), "standard character selection must resolve the selected color");
assert.ok(game.includes("isCustomCharacter?") && game.includes(":standardCharacterColor(characterSelect)"), "standard colors must not be overwritten by saved custom appearance");
assert.ok(game.includes("function updateClimbCamera(focus,dt)"), "LAVA CLIMB must calculate a per-platform camera position");
assert.ok(game.includes("camera.quaternion.copy(current).slerp(desiredRotation"), "LAVA CLIMB camera rotation must transition smoothly");
assert.ok(game.includes("else if(activeCourse===\"lava\")updateClimbCamera(player,dt)"), "LAVA CLIMB camera must keep tracking the player");
assert.ok(game.includes("function cameraRelativeMove(ix,iz)"), "movement input must be transformed into camera-relative world directions");
assert.ok(game.includes("camera.getWorldDirection(forward)"), "movement direction must follow the live camera orientation");
assert.ok(game.includes("const move=cameraRelativeMove(ix,iz)") || game.includes("const move= cameraRelativeMove(ix,iz)"), "both courses must use camera-relative movement");
assert.ok(game.includes("function faceDirection(mesh,dx,dz,dt)"), "characters must face their movement direction");
assert.ok(game.includes("faceDirection(player,move.x,move.z,dt)"), "player facing must update in both courses");
assert.ok(game.includes("if(b.mesh){b.mesh.visible=false;if(scene)scene.remove(b.mesh);}"), "fallen BOT meshes must be removed from the scene");
assert.ok(game.includes("p.userData.w/2-.12") && game.includes("p.userData.d/2-.12"), "player and BOT landing hitboxes must cover more of each platform");
assert.ok(game.includes("function resolveBotCollisions(dt){"), "BOT-to-BOT collision handler must exist");
assert.ok(game.split("resolveBotCollisions(dt);").length - 1 >= 2, "BOT collisions must be resolved in both courses");
assert.ok(game.includes('playerAuthRequest({action:"character-select",id})'), "saved character selection must persist to the account");
assert.ok(game.includes('"custom:"+character.id'), "saved characters must be added to the in-game character selectors");

for (const marker of [
  "exportGameBackup",
  "importGameBackup",
  "syncFinalOnlineState",
  "matchmaking-resume",
  "const resumeState=resume?onlineResumeState:null",
  "onlineFinished=!!resumeState?.finished",
  "target:$(\"characterDecalTarget\").value",
  "state-update",
  "state-poll",
  "finishedAt=new Date().toISOString()",
  "finished_at:b.finishedAt||null",
  "openSaveDatabase",
  "initializeIndexedDbSave",
  "serverHost=onlineMatchSnapshot.host_actor_key",
  "serverResults=data.match?.state?.results",
  "characterAccessorySearch",
  "characterAccessoryCategory",
  "characterAccentColor",
  "accessory-filter-empty",
]) {
  assert.ok(game.includes(marker), `Required game feature missing: ${marker}`);
}


assert.ok(read("index.html").includes('id="characterAccessorySearch"'), "accessory search control must exist");
assert.ok(read("index.html").includes('id="characterAccessoryCategory"'), "accessory category filter must exist");
assert.ok(read("index.html").includes('id="characterAccentColor"'), "accessory accent color control must exist");
assert.ok(!game.includes("select.innerHTML="), "character names must not be interpolated into HTML");
const modelKeys = new Set([...game.matchAll(/key\s*===\s*["']([^"']+)["']/g)].map((match) => match[1]));
assert.equal(modelKeys.size, 45, "all 45 catalog accessory model keys must have dedicated model branches");
const motifBlock = game.slice(game.indexOf("const ACCESSORY_TEXTURE_MOTIFS={"), game.indexOf("function makeAccessoryTexture"));
const textureKeys = new Set([...motifBlock.matchAll(/([a-z_]+):\[/g)].map((match) => match[1]));
assert.equal(textureKeys.size, 45, "all 45 catalog accessories must have dedicated texture motifs");
assert.ok(game.includes("mat.map=texture"), "accessory texture maps must be applied to 3D materials");
assert.ok(game.includes("mat.roughnessMap=texture"), "high-detail accessory texture must drive roughness");
assert.ok(game.includes("accessory-rarity-effect"), "rarity-based accessory visual effects must exist");
assert.ok(game.includes("startCharacterPreviewAnimation"), "accessory rarity effects must animate in the character preview");
assert.ok(game.includes("canvas.width=512;canvas.height=512"), "accessory textures must be rendered at 512x512");


console.log(`RAINBOW CLIMBERS release checks passed: v${version.version}`);
