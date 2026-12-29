// Apply after copying the public web game. Do not modify web/ or the iOS payload.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const target = 'android/app/src/main/assets/public/';
const replace = (name, match, replacement) => {
  const body = readFileSync(target + name, 'utf8');
  if (body.split(match).length !== 2) throw Error('Review Play Games integration in ' + name);
  writeFileSync(target + name, body.replace(match, () => replacement));
};
copyFileSync(new URL('./mars-play.js', import.meta.url), target + 'mars-play.js');
replace("index.html", "</head>", "<script defer src=\"mars-play.js\" data-game=\"pixelidlefarm\"></script></head>");
replace("index.html", "<button class=\"btn\" id=\"settingsOk\"", "<button type=\"button\" data-mars-play translate=\"no\" style=\"min-height:46px;min-width:140px;padding:8px 16px;border-radius:14px;color:#fff;background:#136348;border:1px solid #98eac1;font:600 15px sans-serif\">Google Play Games</button><button class=\"btn\" id=\"settingsOk\"");
replace("src/ui.js", "function importSaveCode() {", "\n  window.marsGame = {\n    ready: () => !!state && !window.saveProblem?.() && !window.FARM_CLOUD90_ENDPOINT,\n    take() {\n      if (!safeSaveNow().ok) throw Error(\"save\");\n      const copy = JSON.parse(localStorage.getItem(window.GAME.saveKey));\n      delete copy.r90Rewards;\n      delete copy.adsRewarded;\n      return copy;\n    },\n    restore(data) {\n      const box = $(\"saveCodeBox\");\n      if (!box || data.r90Rewards || data.adsRewarded || !Array.isArray(data.plots) ||\n          !data.storage?.items || !data.stats || !Number.isFinite(data.coins)) return false;\n      box.value = encodeSaveText(JSON.stringify(data));\n      return importSaveCode();\n    }\n  };\nfunction importSaveCode() {");
