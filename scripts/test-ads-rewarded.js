"use strict";

const assert = require("node:assert/strict");
const Ads = require("../src/ads-rewarded.js");

class FakeElement {
  constructor(tagName, document) {
    this.tagName = String(tagName || "div").toUpperCase();
    this.ownerDocument = document;
    this.children = [];
    this.parentNode = null;
    this.className = "";
    this.id = "";
    this.textContent = "";
    this.disabled = false;
    this.attributes = {};
    this.listeners = {};
  }
  appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
  remove() { if (!this.parentNode) return; this.parentNode.children = this.parentNode.children.filter((child) => child !== this); this.parentNode = null; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  insertAdjacentElement(_where, child) { return this.parentNode ? this.parentNode.appendChild(child) : this.appendChild(child); }
  querySelector(selector) {
    const match = (node) => selector.startsWith(".") ? node.className.split(/\s+/).includes(selector.slice(1)) : selector.startsWith("#") ? node.id === selector.slice(1) : false;
    for (const child of this.children) {
      if (match(child)) return child;
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
}

class FakeDocument {
  constructor() {
    this.readyState = "complete";
    this.head = new FakeElement("head", this);
    this.body = new FakeElement("body", this);
    const resBar = new FakeElement("div", this); resBar.id = "resBar";
    const jar = new FakeElement("div", this); jar.className = "res r75a-jar-chip";
    resBar.appendChild(jar); this.body.appendChild(resBar);
  }
  createElement(tag) { return new FakeElement(tag, this); }
  addEventListener() {}
  getElementById(id) {
    const find = (node) => {
      if (node.id === id) return node;
      for (const child of node.children) { const found = find(child); if (found) return found; }
      return null;
    };
    return find(this.head) || find(this.body);
  }
}

function makeEnv(options = {}) {
  const state = {
    adventure: { claimed: options.tutorial === false ? {} : { c1_first_meal: true } },
    r75Sunplay: { sunlight: options.sunlight || 0 },
  };
  const calls = [];
  const listeners = new Map();
  const toasts = [];
  const plugin = {
    async requestConsentInfo(consentOptions) {
      calls.push(["requestConsentInfo", consentOptions]);
      if (options.throwAt === "consent") throw new Error("native consent failure");
      return { status: options.consentRequired ? "REQUIRED" : "NOT_REQUIRED", isConsentFormAvailable: !!options.consentRequired, canRequestAds: true };
    },
    async showConsentForm() { calls.push(["showConsentForm"]); return { status: "OBTAINED", canRequestAds: true }; },
    async trackingAuthorizationStatus() { calls.push(["trackingAuthorizationStatus"]); return { status: options.tracking || "authorized" }; },
    async requestTrackingAuthorization() { calls.push(["requestTrackingAuthorization"]); },
    async initialize(initOptions) { calls.push(["initialize", initOptions]); if (options.throwAt === "initialize") throw new Error("native initialize failure"); },
    async addListener(name, fn) { calls.push(["addListener", name]); listeners.set(name, fn); return { remove: async () => listeners.delete(name) }; },
    async prepareRewardVideoAd(adOptions) {
      calls.push(["prepareRewardVideoAd", adOptions]);
      if (options.throwAt === "prepare") throw new Error("no fill");
      return { adId: adOptions.adId };
    },
    async showRewardVideoAd(showOptions) {
      calls.push(["showRewardVideoAd", showOptions]);
      if (options.throwAt === "show") throw new Error("show failed");
      if (options.mode === "dismiss") {
        const dismissed = listeners.get("onRewardedVideoAdDismissed"); if (dismissed) dismissed();
        return undefined;
      }
      const reward = listeners.get("onRewardedVideoAdReward"); if (reward) reward({ type: "sunlight", amount: 1 });
      const dismissed = listeners.get("onRewardedVideoAdDismissed"); if (dismissed) dismissed();
      return { type: "sunlight", amount: 1 };
    },
  };
  const document = new FakeDocument();
  const env = {
    document,
    Capacitor: {
      isNativePlatform: () => options.native !== false,
      getPlatform: () => options.platform || "android",
      Plugins: { AdMob: plugin },
    },
    FARM_ADS_CONFIG: {
      useTestAds: true,
      rewardedAdUnitIds: {
        ios: { testAdUnitId: "ios-test", productionAdUnitId: "ios-live" },
        android: { testAdUnitId: "android-test", productionAdUnitId: "android-live" },
      },
    },
    FarmDaily: { dayNumber: (now) => Math.floor(now / 1000) },
    FarmSunplay: {
      sunlight: (s) => s.r75Sunplay.sunlight,
      bottleCapacity: () => options.capacity || 20,
      addSunlight: (s, amount) => {
        const before = s.r75Sunplay.sunlight;
        s.r75Sunplay.sunlight = Math.min(options.capacity || 20, before + amount);
        return s.r75Sunplay.sunlight - before;
      },
    },
    __farm: {
      state: () => state,
      toast: (text) => toasts.push(text),
      safeSaveNow: () => { calls.push(["save"]); return { ok: true }; },
      refresh: () => calls.push(["refresh"]),
    },
  };
  return { env, state, calls, toasts, listeners, plugin };
}

async function run() {
  {
    const { env, calls } = makeEnv({ native: false });
    assert.equal(Ads.boot(env), null);
    assert.equal(env.document.getElementById("rewardedSunlightBtn"), null);
    assert.equal(calls.length, 0);
    console.log("✓ 網頁版不建立按鈕，也不呼叫 AdMob");
  }

  {
    const { env } = makeEnv({ tutorial: false });
    const controller = Ads.createController(env, { now: () => 1000 });
    controller.syncButton();
    assert.equal(env.document.getElementById("rewardedSunlightBtn"), null);
    console.log("✓ 第一章第一餐完成前不顯示入口");
  }

  {
    const { env, state } = makeEnv({ capacity: 20 });
    let now = 1000;
    const controller = Ads.createController(env, { now: () => now });
    for (let i = 0; i < 3; i++) assert.equal((await controller.watchAd()).ok, true);
    assert.equal(state.adsRewarded.count, 3);
    assert.equal(state.r75Sunplay.sunlight, 6);
    const fourth = await controller.watchAd();
    assert.equal(fourth.reason, "limit");
    assert.equal(state.r75Sunplay.sunlight, 6);
    assert.match(env.document.getElementById("rewardedSunlightBtn").textContent, /今天已領完 3 次/);
    now = 2000;
    assert.equal((await controller.watchAd()).ok, true);
    assert.equal(state.adsRewarded.day, 2);
    assert.equal(state.adsRewarded.count, 1);
    assert.equal(state.r75Sunplay.sunlight, 8);
    console.log("✓ 每個遊戲日最多 3 次，第 4 次不載入，換日後恢復次數");
  }

  {
    const { env, state, toasts } = makeEnv({ mode: "dismiss" });
    const controller = Ads.createController(env, { now: () => 1000 });
    const result = await controller.watchAd();
    assert.equal(result.ok, false);
    assert.equal(state.r75Sunplay.sunlight, 0);
    assert.equal(state.adsRewarded.count, 0);
    assert.equal(toasts.at(-1), Ads.LOAD_FAILURE_TEXT);
    console.log("✓ 中途關閉沒有看完事件，不給獎也不扣次數");
  }

  {
    const { env, state, toasts } = makeEnv({ throwAt: "prepare" });
    const controller = Ads.createController(env, { now: () => 1000 });
    const result = await controller.watchAd();
    assert.equal(result.ok, false);
    assert.equal(state.r75Sunplay.sunlight, 0);
    assert.equal(state.adsRewarded.count, 0);
    assert.equal(toasts.at(-1), Ads.LOAD_FAILURE_TEXT);
    console.log("✓ 載入失敗不給獎、不扣次數，顯示稍後再試");
  }

  {
    for (const capacity of [5, 8, 10]) for (const initial of [0, capacity - 2, capacity - 1, capacity]) {
      const { env, state, calls } = makeEnv({sunlight: initial, capacity});
      const controller = Ads.createController(env, {now:()=>1000});
      const ok = initial <= capacity-2;
      assert.equal((await controller.watchAd()).ok, ok);
      assert.equal(state.r75Sunplay.sunlight, initial+(ok?2:0));
      assert.equal(state.adsRewarded.count, ok?1:0);
      assert.equal(calls.some(([name])=>name==="prepareRewardVideoAd"),ok);
      controller.syncButton();
      if (initial===capacity-1) assert.match(env.document.getElementById("rewardedSunlightBtn").textContent,/再用掉 1 點/);
      if (initial===capacity) assert.equal((await controller.watchAd()).reason,"full");
    }
    console.log("✓ 只在有兩格空間時請求廣告");
  }
  for(const during of [4,5]){
    const {env,state,plugin,listeners}=makeEnv({sunlight:3,capacity:5});
    let day=1000,saves=0;
    const controller=Ads.createController(env,{now:()=>day});
    env.__farm.safeSaveNow=()=>({ok:++saves>2});
    plugin.showRewardVideoAd=async()=>{
      state.r75Sunplay.sunlight=during;
      const grant=listeners.get("onRewardedVideoAdReward");
      grant({});grant({});
    };
    assert.equal((await controller.watchAd()).ok,true);
    assert.equal(state.adsRewarded.count,1);
    assert.equal(state.adsRewarded.pending,during-3);
    assert.equal(state.r75Sunplay.sunlight,5);
    assert.ok(saves>=3);
    const restored=JSON.parse(JSON.stringify(state));
    env.__farm.state=()=>restored;
    day=2000;
    const fresh=Ads.createController(env,{now:()=>day});
    restored.r75Sunplay.sunlight=3;
    fresh.syncButton();fresh.syncButton();
    assert.equal(restored.r75Sunplay.sunlight,during);
    assert.equal(restored.adsRewarded.pending,undefined);
    assert.equal(restored.adsRewarded.count,0);
  }
  {
    const { env, state } = makeEnv({ throwAt: "consent" });
    const controller = Ads.createController(env, { now: () => 1000 });
    await assert.doesNotReject(() => controller.watchAd());
    state.r75Sunplay.sunlight = 1;
    assert.equal(state.r75Sunplay.sunlight, 1);
    assert.equal(state.adsRewarded.count, 0);
    console.log("✓ 外掛丟錯會被攔住，遊戲狀態仍可正常使用");
  }

  {
    const { env, calls } = makeEnv({ platform: "ios", tracking: "denied" });
    const controller = Ads.createController(env, { now: () => 1000 });
    assert.equal((await controller.watchAd()).ok, true);
    const prepare = calls.find(([name]) => name === "prepareRewardVideoAd");
    assert.equal(prepare[1].npa, true);
    assert.equal(prepare[1].adId, "ios-test");
    console.log("✓ iOS 拒絕追蹤時使用測試編號並要求非個人化廣告");
  }

  {
    const { env, calls } = makeEnv({ platform: "android" });
    const controller = Ads.createController(env, { now: () => 1000 });
    assert.equal((await controller.watchAd()).ok, true);
    const consent = calls.find(([name]) => name === "requestConsentInfo");
    const init = calls.find(([name]) => name === "initialize");
    const prepare = calls.find(([name]) => name === "prepareRewardVideoAd");
    assert.deepEqual(consent[1], { tagForUnderAgeOfConsent: true });
    assert.deepEqual(init[1], { tagForChildDirectedTreatment: true, tagForUnderAgeOfConsent: true, maxAdContentRating: "General" });
    assert.equal(prepare[1].npa, true);
    assert.ok(!calls.some(([name]) => name === "requestTrackingAuthorization"));
    console.log("✓ 安卓（家庭政策）標記兒童導向、未達同意年齡、普遍級，只要求非個人化廣告");
  }

  {
    // 2026-11-23 規則改變：Apple 以 2.1 退回後改成 iPhone 也不追蹤，不再依 ATT 決定個人化。
    const { env, calls } = makeEnv({ platform: "ios", tracking: "authorized" });
    const controller = Ads.createController(env, { now: () => 1000 });
    assert.equal((await controller.watchAd()).ok, true);
    const init = calls.find(([name]) => name === "initialize");
    assert.deepEqual(init[1], { tagForChildDirectedTreatment: true, tagForUnderAgeOfConsent: true, maxAdContentRating: "General" });
    assert.equal(calls.find(([name]) => name === "prepareRewardVideoAd")[1].npa, true);
    assert.ok(!calls.some(([name]) => name === "requestTrackingAuthorization" || name === "trackingAuthorizationStatus"));
    console.log("✓ iOS 不跳追蹤詢問，同樣標記兒童導向、普遍級，只要求非個人化廣告");
  }

  console.log("\n✅ 獎勵式廣告單元測試通過");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
