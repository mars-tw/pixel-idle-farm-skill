#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ADMOB_VERSION = "8.3.2";
const IOS_TEST_APP_ID = "ca-app-pub-3940256099942544~1458002511";
const ANDROID_TEST_APP_ID = "ca-app-pub-3940256099942544~3347511713";

// Google Mobile Ads iOS quick-start list, checked 2026-11-16.
// Refresh this list from Google's official guide before an ad-enabled release.
const SK_AD_NETWORK_IDS = [
  "cstr6suwn9.skadnetwork", "4fzdc2evr5.skadnetwork", "2fnua5tdw4.skadnetwork",
  "ydx93a7ass.skadnetwork", "p78axxw29g.skadnetwork", "v72qych5uu.skadnetwork",
  "ludvb6z3bs.skadnetwork", "cp8zw746q7.skadnetwork", "3sh42y64q3.skadnetwork",
  "c6k4g5qg8m.skadnetwork", "s39g8k73mm.skadnetwork", "wg4vff78zm.skadnetwork",
  "3qy4746246.skadnetwork", "f38h382jlk.skadnetwork", "hs6bdukanm.skadnetwork",
  "mlmmfzh3r3.skadnetwork", "v4nxqhlyqp.skadnetwork", "wzmmz9fp6w.skadnetwork",
  "su67r6k2v3.skadnetwork", "yclnxrl5pm.skadnetwork", "t38b2kh725.skadnetwork",
  "7ug5zh24hu.skadnetwork", "gta9lk7p23.skadnetwork", "vutu7akeur.skadnetwork",
  "y5ghdn5j9k.skadnetwork", "v9wttpbfk9.skadnetwork", "n38lu8286q.skadnetwork",
  "47vhws6wlr.skadnetwork", "kbd757ywx3.skadnetwork", "9t245vhmpl.skadnetwork",
  "a2p9lx4jpn.skadnetwork", "22mmun2rn5.skadnetwork", "44jx6755aq.skadnetwork",
  "k674qkevps.skadnetwork", "4468km3ulz.skadnetwork", "2u9pt9hc89.skadnetwork",
  "8s468mfl3y.skadnetwork", "klf5c3l5u5.skadnetwork", "ppxm28t8ap.skadnetwork",
  "kbmxgpxpgc.skadnetwork", "uw77j35x4d.skadnetwork", "578prtvx9j.skadnetwork",
  "4dzt52r2t5.skadnetwork", "tl55sbb4fm.skadnetwork", "c3frkrj4fj.skadnetwork",
  "e5fvkxwrpn.skadnetwork", "8c4e2ghe7u.skadnetwork", "3rd42ekr43.skadnetwork",
  "97r2b46745.skadnetwork", "3qcr597p9d.skadnetwork",
];

function usage(message) {
  if (message) console.error(message);
  console.error("用法：node scripts/native/apply-admob.mjs [--dry-run] <原生 App 資料夾>");
  process.exitCode = 1;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readText(file) {
  return fs.readFileSync(file, "utf8");
}

function writeText(file, value, dryRun) {
  if (!dryRun) fs.writeFileSync(file, value, "utf8");
}

function locate(root, candidates, label) {
  const found = candidates.map((rel) => path.join(root, rel)).find((file) => fs.existsSync(file));
  if (!found) throw new Error(`找不到 ${label}：${candidates.join("、")}`);
  return found;
}

function updatePackageJson(file) {
  const raw = readText(file);
  const pkg = JSON.parse(raw);
  pkg.dependencies = pkg.dependencies && typeof pkg.dependencies === "object" ? pkg.dependencies : {};
  const before = pkg.dependencies["@capacitor-community/admob"];
  if (before === ADMOB_VERSION) return { changed: false, value: raw, details: ["package.json 已是 @capacitor-community/admob 8.3.2"] };
  pkg.dependencies["@capacitor-community/admob"] = ADMOB_VERSION;
  const sorted = Object.fromEntries(Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b)));
  pkg.dependencies = sorted;
  const newline = raw.endsWith("\r\n") ? "\r\n" : "\n";
  const value = JSON.stringify(pkg, null, 2).replace(/\n/g, newline) + newline;
  return { changed: true, value, details: [`package.json：${before ? `更新 ${before}` : "新增套件"} → @capacitor-community/admob ${ADMOB_VERSION}`] };
}

function plistHasKey(text, key) {
  return new RegExp(`<key>\\s*${escapeRegExp(key)}\\s*</key>`).test(text);
}

function plistEntry(key, value) {
  return `\n\t<key>${key}</key>\n\t<string>${value}</string>`;
}

function insertBeforeRootDictClose(text, entry) {
  const match = /\n([ \t]*)<\/dict>\s*<\/plist>\s*$/.exec(text);
  if (!match) throw new Error("Info.plist 找不到最外層 </dict></plist>");
  return text.slice(0, match.index) + entry + text.slice(match.index);
}

function updateInfoPlist(file) {
  let text = readText(file);
  const details = [];
  if (!plistHasKey(text, "GADApplicationIdentifier")) {
    text = insertBeforeRootDictClose(text, plistEntry("GADApplicationIdentifier", IOS_TEST_APP_ID));
    details.push(`Info.plist：新增 GADApplicationIdentifier（Google 測試 App ID）`);
  }
  // 本作不追蹤使用者（不使用 ATT）：追蹤說明文字若存在就移除，避免 App Store 以為會要求追蹤。
  if (plistHasKey(text, "NSUserTrackingUsageDescription")) {
    text = text.replace(/\s*<key>\s*NSUserTrackingUsageDescription\s*<\/key>\s*<string>[^<]*<\/string>/, "");
    details.push("Info.plist：移除 NSUserTrackingUsageDescription（不追蹤）");
  }

  const missing = SK_AD_NETWORK_IDS.filter((id) => !text.includes(`<string>${id}</string>`));
  if (missing.length) {
    const dictionaries = missing.map((id) => `\n\t\t<dict>\n\t\t\t<key>SKAdNetworkIdentifier</key>\n\t\t\t<string>${id}</string>\n\t\t</dict>`).join("");
    const block = /(<key>\s*SKAdNetworkItems\s*<\/key>\s*<array>)([\s\S]*?)(<\/array>)/.exec(text);
    if (block) {
      const replacement = block[1] + block[2].replace(/\s*$/, "") + dictionaries + "\n\t" + block[3];
      text = text.slice(0, block.index) + replacement + text.slice(block.index + block[0].length);
    } else {
      const entry = `\n\t<key>SKAdNetworkItems</key>\n\t<array>${dictionaries}\n\t</array>`;
      text = insertBeforeRootDictClose(text, entry);
    }
    details.push(`Info.plist：補上 ${missing.length} 個 Google 官方 SKAdNetworkIdentifier`);
  }
  if (!details.length) details.push("Info.plist：AdMob 欄位與 SKAdNetworkItems 已存在，未重複加入");
  return { changed: details.some((line) => !line.includes("已存在")), value: text, details };
}

function updateAndroidManifest(file) {
  const raw = readText(file);
  const name = "com.google.android.gms.ads.APPLICATION_ID";
  if (raw.includes(`android:name="${name}"`) || raw.includes(`android:name='${name}'`)) {
    return { changed: false, value: raw, details: ["AndroidManifest.xml：AdMob APPLICATION_ID 已存在，未重複加入"] };
  }
  const app = /<application\b[^>]*>/.exec(raw);
  if (!app) throw new Error("AndroidManifest.xml 找不到 <application> 區塊");
  const indentMatch = /\n([ \t]*)<application\b/.exec(raw.slice(0, app.index + app[0].length));
  const indent = (indentMatch ? indentMatch[1] : "    ") + "    ";
  const meta = `\n${indent}<meta-data android:name="${name}" android:value="${ANDROID_TEST_APP_ID}" />`;
  const at = app.index + app[0].length;
  const value = raw.slice(0, at) + meta + raw.slice(at);
  return { changed: true, value, details: ["AndroidManifest.xml：新增 AdMob APPLICATION_ID（Google 測試 App ID）"] };
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const positional = args.filter((arg) => arg !== "--dry-run");
if (positional.length !== 1) {
  usage();
} else {
  try {
    const root = path.resolve(positional[0]);
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new Error(`原生 App 資料夾不存在：${root}`);
    const targets = [
      [locate(root, ["package.json"], "package.json"), updatePackageJson],
      [locate(root, ["ios/App/App/Info.plist", "ios/App/Info.plist"], "iOS Info.plist"), updateInfoPlist],
      [locate(root, ["android/app/src/main/AndroidManifest.xml"], "AndroidManifest.xml"), updateAndroidManifest],
    ];
    let changed = 0;
    for (const [file, updater] of targets) {
      const result = updater(file);
      result.details.forEach((line) => console.log(`${dryRun ? "[dry-run] " : ""}${line}`));
      if (result.changed) {
        changed++;
        writeText(file, result.value, dryRun);
      }
    }
    console.log(`${dryRun ? "[dry-run] " : ""}${changed ? `共 ${changed} 個檔案${dryRun ? "會被修改" : "已修改"}` : "沒有需要修改的檔案"}`);
  } catch (error) {
    console.error(`apply-admob 失敗：${error && error.message ? error.message : error}`);
    process.exitCode = 1;
  }
}
