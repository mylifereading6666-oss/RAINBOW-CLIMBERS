import fs from "node:fs";
import assert from "node:assert/strict";

const readJson = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), "utf8"));
const root = new URL("../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root), "utf8");

const pkg = readJson("../package.json");
const version = readJson("../version.json");
const integration = readJson("../integration.json");
const game = read("game.js");

const appVersion = game.match(/APP_VERSION\s*=\s*["']([^"']+)["']/)?.[1];
assert.ok(appVersion, "APP_VERSION must be declared in game.js");
assert.equal(pkg.version, version.version, "package.json and version.json must match");
assert.equal(appVersion, version.version, "game.js and version.json must match");
assert.equal(integration.app_version, version.version, "integration.json app_version must match the release");
assert.ok(integration.integration_version, "integration_version must be present");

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
]) {
  assert.ok(game.includes(marker), `Required game feature missing: ${marker}`);
}

console.log(`RAINBOW CLIMBERS release checks passed: v${version.version}`);
