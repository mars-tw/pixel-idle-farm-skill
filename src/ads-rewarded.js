/* Rewarded ads are a native-only optional surface. Web/PWA execution is a no-op. */
(function (root, factory) {
  "use strict";
  const API = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (root && root.document && API.isNativeAdMob(root)) {
    root.FarmRewardedAds = API;
    API.boot(root);
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const MAX_DAILY_REWARDS = 3;
  const SUNLIGHT_REWARD = 2;
  const BUTTON_ID = "rewardedSunlightBtn";
  const STYLE_ID = "rewardedSunlightStyle";
  const LOAD_FAILURE_TEXT = "廣告暫時載入不到，晚點再試";
  const REWARD_EVENT = "onRewardedVideoAdReward";
  const DISMISSED_EVENT = "onRewardedVideoAdDismissed";
  const FAILED_TO_LOAD_EVENT = "onRewardedVideoAdFailedToLoad";
  const FAILED_TO_SHOW_EVENT = "onRewardedVideoAdFailedToShow";

  function isNativeAdMob(env) {
    try {
      return !!(env && env.Capacitor && env.Capacitor.isNativePlatform &&
        env.Capacitor.isNativePlatform() && env.Capacitor.Plugins && env.Capacitor.Plugins.AdMob);
    } catch (_) {
      return false;
    }
  }

  function createController(env, options) {
    const opts = options || {};
    const clock = typeof opts.now === "function" ? opts.now : function () { return Date.now(); };
    const AdMob = env && env.Capacitor && env.Capacitor.Plugins ? env.Capacitor.Plugins.AdMob : null;
    let initialized = false;
    let initializing = null;
    let listenersReady = false;
    let observer = null;
    let busy = false;
    let activeAttempt = null;
    let nonPersonalized = false;

    function gameState() {
      try {
        return env.__farm && typeof env.__farm.state === "function" ? env.__farm.state() : null;
      } catch (_) {
        return null;
      }
    }

    function toast(text) {
      try {
        if (env.__farm && typeof env.__farm.toast === "function") env.__farm.toast(text);
      } catch (_) { /* Ads must never interrupt the game. */ }
    }

    function gameDay() {
      try {
        if (env.FarmDaily && typeof env.FarmDaily.dayNumber === "function") return Math.max(0, env.FarmDaily.dayNumber(clock()));
      } catch (_) { /* Fall back to the same UTC+8 boundary used by daily.js. */ }
      return Math.max(0, Math.floor((clock() + 8 * 3600000) / 86400000));
    }

    function normalizeUsage(state) {
      const today = gameDay();
      const old = state && state.adsRewarded && typeof state.adsRewarded === "object" ? state.adsRewarded : {};
      const oldDay = Number.isSafeInteger(old.day) && old.day >= 0 ? old.day : null;
      const oldCount = Number.isFinite(old.count) ? Math.max(0, Math.min(MAX_DAILY_REWARDS, Math.floor(old.count))) : 0;
      const usage = oldDay === null || today > oldDay ? { day: today, count: 0 } : { day: oldDay, count: oldCount };
      if (state) state.adsRewarded = usage;
      return usage;
    }

    function tutorialComplete(state) {
      return !!(state && state.adventure && state.adventure.claimed && state.adventure.claimed.c1_first_meal);
    }

    function sunlightStatus(state) {
      try {
        const sun = env.FarmSunplay;
        if (!state || !sun || typeof sun.sunlight !== "function" || typeof sun.bottleCapacity !== "function") return null;
        return { amount: sun.sunlight(state), capacity: sun.bottleCapacity(state) };
      } catch (_) {
        return null;
      }
    }

    function eligibility(state) {
      if (!tutorialComplete(state)) return { visible: false, allowed: false, reason: "tutorial", remaining: MAX_DAILY_REWARDS };
      const usage = normalizeUsage(state);
      const remaining = Math.max(0, MAX_DAILY_REWARDS - usage.count);
      const sun = sunlightStatus(state);
      if (!sun) return { visible: true, allowed: false, reason: "state", remaining };
      if (sun.amount >= sun.capacity) return { visible: true, allowed: false, reason: "full", remaining, sun };
      if (remaining <= 0) return { visible: true, allowed: false, reason: "limit", remaining: 0, sun };
      return { visible: true, allowed: !busy, reason: busy ? "busy" : "", remaining, sun };
    }

    function buttonCopy(status) {
      if (status.reason === "full") return "蓄光瓶已滿，先用掉一些陽光";
      if (status.reason === "limit") return "今天已領完 3 次，明天再來";
      if (status.reason === "busy") return "廣告準備中…";
      if (status.reason === "state") return "蓄光瓶暫時讀不到";
      return `看廣告領陽光（今天還能 ${status.remaining} 次）`;
    }

    function removeButton() {
      try {
        const node = env.document && env.document.getElementById(BUTTON_ID);
        if (node && typeof node.remove === "function") node.remove();
      } catch (_) { /* UI cleanup is best effort. */ }
    }

    function syncButton() {
      try {
        const state = gameState();
        const status = eligibility(state);
        if (!status.visible || !env.document) { removeButton(); return status; }
        const host = env.document.getElementById("resBar");
        if (!host) return status;
        let button = env.document.getElementById(BUTTON_ID);
        if (!button) {
          button = env.document.createElement("button");
          button.id = BUTTON_ID;
          button.type = "button";
          button.className = "rewarded-sunlight-btn";
          button.setAttribute("data-audit", "rewarded-sunlight");
          button.addEventListener("click", function () { void watchAd(); });
          const jar = typeof host.querySelector === "function" ? host.querySelector(".r75a-jar-chip") : null;
          if (jar && typeof jar.insertAdjacentElement === "function") jar.insertAdjacentElement("afterend", button);
          else host.appendChild(button);
        }
        const label = buttonCopy(status);
        if (button.textContent !== label) button.textContent = label;
        button.disabled = !status.allowed;
        button.setAttribute("aria-label", label);
        button.title = status.reason === "full" ? "蓄光瓶已滿，先用掉一些陽光再來。" :
          status.reason === "limit" ? "今天的 3 次都領完了。" : "看完一段廣告，蓄光瓶會收到 2 點陽光。";
        return status;
      } catch (_) {
        return { visible: false, allowed: false, reason: "ui" };
      }
    }

    function persistAndRefresh(state) {
      try {
        if (env.__farm && typeof env.__farm.safeSaveNow === "function") env.__farm.safeSaveNow();
        else if (typeof env.save === "function") env.save(state);
      } catch (_) { /* Reward is already in memory; autosave can retry later. */ }
      try {
        if (env.__farm && typeof env.__farm.refresh === "function") env.__farm.refresh();
      } catch (_) { /* Rendering failures must not roll back an earned reward. */ }
      syncButton();
    }

    function grantReward() {
      const attempt = activeAttempt;
      if (!attempt || attempt.rewarded || attempt.ended) return false;
      attempt.rewarded = true;
      const state = gameState();
      const status = eligibility(state);
      if (!state || !status.visible || status.reason === "limit") return false;
      let gained = 0;
      try {
        gained = env.FarmSunplay.addSunlight(state, SUNLIGHT_REWARD);
      } catch (_) {
        gained = 0;
      }
      if (gained <= 0) {
        toast("蓄光瓶已滿，先用掉一些陽光。");
        return false;
      }
      const usage = normalizeUsage(state);
      usage.count = Math.min(MAX_DAILY_REWARDS, usage.count + 1);
      state.adsRewarded = usage;
      persistAndRefresh(state);
      const after = sunlightStatus(state);
      toast(gained === 1 ? "看完了，蓄光瓶收到 1 點陽光，現在滿了。" : "看完了，蓄光瓶收到 2 點陽光。");
      if (after && after.amount >= after.capacity) syncButton();
      return true;
    }

    function failAttempt() {
      const attempt = activeAttempt;
      if (attempt && !attempt.rewarded && !attempt.failureShown) {
        attempt.failureShown = true;
        toast(LOAD_FAILURE_TEXT);
      }
      if (attempt) attempt.ended = true;
      busy = false;
      syncButton();
    }

    async function addListener(eventName, handler) {
      try {
        if (!AdMob || typeof AdMob.addListener !== "function") return false;
        await AdMob.addListener(eventName, handler);
        return true;
      } catch (_) {
        return false;
      }
    }

    async function registerListeners() {
      if (listenersReady) return true;
      const rewardReady = await addListener(REWARD_EVENT, function () {
        try { grantReward(); } catch (_) { /* Never let a native callback reach the game loop. */ }
      });
      if (!rewardReady) return false;
      await addListener(DISMISSED_EVENT, function () {
        try {
          if (activeAttempt && !activeAttempt.rewarded) failAttempt();
          else { busy = false; if (activeAttempt) activeAttempt.ended = true; syncButton(); }
        } catch (_) { /* Native callback isolation. */ }
      });
      await addListener(FAILED_TO_LOAD_EVENT, function () { try { failAttempt(); } catch (_) {} });
      await addListener(FAILED_TO_SHOW_EVENT, function () { try { failAttempt(); } catch (_) {} });
      listenersReady = true;
      return true;
    }

    function platform() {
      try {
        if (env.Capacitor && typeof env.Capacitor.getPlatform === "function") return env.Capacitor.getPlatform();
      } catch (_) { /* Default below. */ }
      return "android";
    }

    function rewardedAdId() {
      try {
        const cfg = env.FARM_ADS_CONFIG || {};
        const row = cfg.rewardedAdUnitIds && cfg.rewardedAdUnitIds[platform() === "ios" ? "ios" : "android"];
        if (!row) return "";
        return cfg.useTestAds !== false ? row.testAdUnitId : row.productionAdUnitId;
      } catch (_) {
        return "";
      }
    }

    // Google Play 上本作的目標對象含兒童（家庭政策）：安卓一律標記兒童導向、
    // 未達同意年齡，只要求非個人化、普遍級廣告。iOS 依 ATT 結果決定。
    function childSafe() { return platform() === "android"; }

    async function initializeFlow() {
      if (!AdMob) return false;
      let consent = null;
      try {
        consent = await AdMob.requestConsentInfo(childSafe() ? { tagForUnderAgeOfConsent: true } : undefined);
      } catch (_) {
        return false;
      }
      try {
        if (consent && consent.status === "REQUIRED" && consent.isConsentFormAvailable) consent = await AdMob.showConsentForm();
      } catch (_) {
        return false;
      }
      if (!consent || consent.canRequestAds !== true) return false;

      nonPersonalized = false;
      if (platform() === "ios") {
        let tracking = null;
        try {
          tracking = await AdMob.trackingAuthorizationStatus();
        } catch (_) {
          tracking = null;
        }
        if (tracking && tracking.status === "notDetermined") {
          try { await AdMob.requestTrackingAuthorization(); } catch (_) { /* Continue with npa. */ }
          try { tracking = await AdMob.trackingAuthorizationStatus(); } catch (_) { tracking = null; }
        }
        nonPersonalized = !tracking || tracking.status !== "authorized";
      }

      if (childSafe()) nonPersonalized = true;
      try {
        await AdMob.initialize(childSafe() ? { tagForChildDirectedTreatment: true, tagForUnderAgeOfConsent: true, maxAdContentRating: "General" } : undefined);
      } catch (_) {
        return false;
      }
      initialized = await registerListeners();
      return initialized;
    }

    async function ensureInitialized() {
      if (initialized) return true;
      if (initializing) return initializing;
      initializing = initializeFlow();
      try { return await initializing; }
      catch (_) { return false; }
      finally { initializing = null; }
    }

    async function watchAd() {
      try {
        const state = gameState();
        const status = eligibility(state);
        if (!status.visible) return { ok: false, reason: "tutorial" };
        if (status.reason === "full") { toast("蓄光瓶已滿，先用掉一些陽光。"); return { ok: false, reason: "full" }; }
        if (status.reason === "limit") { toast("今天的 3 次都領完了，明天再來。"); return { ok: false, reason: "limit" }; }
        if (busy) return { ok: false, reason: "busy" };

        busy = true;
        activeAttempt = { rewarded: false, failureShown: false, ended: false };
        syncButton();
        if (!await ensureInitialized()) { failAttempt(); return { ok: false, reason: "initialize" }; }
        const adId = rewardedAdId();
        if (!adId) { failAttempt(); return { ok: false, reason: "missing_ad_id" }; }

        let loaded = null;
        try {
          loaded = await AdMob.prepareRewardVideoAd({
            adId,
            isTesting: !!((env.FARM_ADS_CONFIG || {}).useTestAds !== false),
            npa: nonPersonalized,
          });
        } catch (_) {
          failAttempt();
          return { ok: false, reason: "load" };
        }
        try {
          const showOptions = loaded && loaded.adId ? { adId: loaded.adId } : undefined;
          await AdMob.showRewardVideoAd(showOptions);
        } catch (_) {
          if (activeAttempt && !activeAttempt.rewarded) failAttempt();
          return { ok: false, reason: "show" };
        }
        await Promise.resolve();
        const rewarded = !!(activeAttempt && activeAttempt.rewarded);
        if (!rewarded) failAttempt();
        else { busy = false; activeAttempt.ended = true; syncButton(); }
        return { ok: rewarded, reason: rewarded ? "rewarded" : "dismissed" };
      } catch (_) {
        failAttempt();
        return { ok: false, reason: "exception" };
      } finally {
        if (activeAttempt && activeAttempt.ended) activeAttempt = null;
      }
    }

    function injectStyle() {
      try {
        if (!env.document || env.document.getElementById(STYLE_ID)) return;
        const style = env.document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = ".rewarded-sunlight-btn{min-height:34px;padding:6px 9px;border:1.5px solid #b77924;border-radius:9px;background:#fff4bf;color:#4d3514;font:800 11px/1.2 system-ui,sans-serif;cursor:pointer;white-space:normal}.rewarded-sunlight-btn:disabled{cursor:default;opacity:.72;background:#f2ead6;color:#6f6248}@media(max-width:520px){.rewarded-sunlight-btn{max-width:170px;font-size:10px;padding:5px 7px}}";
        (env.document.head || env.document.body).appendChild(style);
      } catch (_) { /* Style is optional. */ }
    }

    function start() {
      injectStyle();
      syncButton();
      try {
        if (typeof env.MutationObserver === "function") {
          const host = env.document && env.document.getElementById("resBar");
          if (host) {
            observer = new env.MutationObserver(function () { syncButton(); });
            observer.observe(host, { childList: true, subtree: true });
          }
        }
      } catch (_) { observer = null; }
      void ensureInitialized().then(function () { syncButton(); }).catch(function () { syncButton(); });
      return true;
    }

    return { start, syncButton, watchAd, eligibility, normalizeUsage, ensureInitialized, gameState, get busy() { return busy; }, get observer() { return observer; } };
  }

  function boot(env) {
    if (!isNativeAdMob(env)) return null;
    const controller = createController(env);
    const start = function () { try { controller.start(); } catch (_) { /* Native ads stay optional. */ } };
    try {
      if (env.document.readyState === "loading") env.document.addEventListener("DOMContentLoaded", start, { once: true });
      else start();
    } catch (_) { /* Do not affect game startup. */ }
    return controller;
  }

  return { isNativeAdMob, createController, boot, MAX_DAILY_REWARDS, SUNLIGHT_REWARD, LOAD_FAILURE_TEXT };
});
