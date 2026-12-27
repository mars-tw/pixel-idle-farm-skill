/* Rewarded ads are a native-only optional surface. Web/PWA execution is a no-op.
 * What a finished video is worth is decided by r90-rewards.js, never here. */
(function (root, factory) {
  "use strict";
  const API = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (root && root.document && API.isNativeAdMob(root)) API.boot(root);
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const REWARD_EVENT = "onRewardedVideoAdReward";
  const DISMISSED_EVENT = "onRewardedVideoAdDismissed";
  const FAILED_TO_SHOW_EVENT = "onRewardedVideoAdFailedToShow";

  function isNativeAdMob(env) {
    try {
      return !!(env && env.Capacitor && env.Capacitor.isNativePlatform &&
        env.Capacitor.isNativePlatform() && env.Capacitor.Plugins && env.Capacitor.Plugins.AdMob);
    } catch (_) {
      return false;
    }
  }

  // 本作在 App Store 為 4+、Google Play 目標對象含兒童（家庭政策）：兩個平台都不追蹤，
  // 不跳 App 追蹤透明度（ATT）詢問，一律標記兒童導向、未達同意年齡，只要求非個人化、普遍級廣告。
  // 2026-11-23 Apple 以 2.1 退回「宣告追蹤卻找不到 ATT 詢問」後，使用者選擇 iPhone 也不追蹤。
  function createClient(env, AdMob) {
    let initialized = false, initializing = null;

    async function initializeFlow() {
      let consent = await AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: true });
      if (consent && consent.status === "REQUIRED" && consent.isConsentFormAvailable) consent = await AdMob.showConsentForm();
      if (!consent || consent.canRequestAds !== true) return false;
      await AdMob.initialize({ tagForChildDirectedTreatment: true, tagForUnderAgeOfConsent: true, maxAdContentRating: "General" });
      return initialized = true;
    }

    async function ensureInitialized() {
      if (initialized) return true;
      if (!initializing) initializing = initializeFlow();
      try { return await initializing; }
      catch (_) { return false; }
      finally { initializing = null; }
    }

    function rewardedAdId() {
      try {
        const cfg = env.FARM_ADS_CONFIG || {};
        const row = cfg.rewardedAdUnitIds && cfg.rewardedAdUnitIds[env.Capacitor.getPlatform() === "ios" ? "ios" : "android"];
        if (!row) return "";
        return cfg.useTestAds !== false ? row.testAdUnitId : row.productionAdUnitId;
      } catch (_) {
        return "";
      }
    }

    return { ensureInitialized, rewardedAdId };
  }

  // Both bundled native plugins resolve the *individual* show promise with
  // the reward. The global Rewarded event has no impression id and may arrive
  // after a different video has started. It must never select a recipient.
  function createPlacementController(env, options = {}) {
    if (!isNativeAdMob(env)) return null;
    const sdk = env.Capacitor.Plugins.AdMob;
    const base = createClient(env, sdk);
    const valid = () => isNativeAdMob(env) && !!base.rewardedAdId() &&
      env.FARM_ADS_CONFIG?.allowRewardedAds !== false &&
      ["ios", "android"].includes(env.Capacitor.getPlatform?.());
    async function eligible() {
      if (!valid()) return false;
      try { return await base.ensureInitialized(); } catch (_) { return false; }
    }
    let locked = false;
    async function play(job) {
      if (locked) return "failed";
      locked = true;
      let shown = false, showing = false, finished = false, settled = false, timer;
      const handles = [];
      let resolve;
      const outcome = new Promise(done => { resolve = done; });
      function clear() {
        clearTimeout(timer);
        if (showing) env.FarmAudio?.adEnd?.();
        handles.splice(0).forEach(h => { try { Promise.resolve(h?.remove?.()).catch(() => {}); } catch (_) {} });
        locked = false;
      }
      function end(reason) {
        if (finished) return;
        finished = true;
        clear();
        resolve(reason);
      }
      function started() {
        if (shown || finished || !showing) return;
        shown = true;
        job.started();
      }
      function earn(item) {
        if (settled || !item || !(Number(item.amount) > 0)) return;
        settled = true;
        if (finished) { job.late(); return; }
        started();
        end("earned");
      }
      function dismiss() {
        if (!showing || finished) return;
        // Android can dismiss without resolving the promise at all. Allow
        // the per-show callback to arrive even after the player has left.
        clearTimeout(timer);
        timer = setTimeout(() => end("cancelled"), options.dismissGraceMs ?? 1200);
      }
      async function run() {
        if (!await eligible() || !job.current() || finished) return end("failed");
        for (const [name, fn] of [
          ["onRewardedVideoAdShowed", started],
          [DISMISSED_EVENT, dismiss],
          [FAILED_TO_SHOW_EVENT, () => end(shown ? "pending" : "failed")],
          [REWARD_EVENT, data => {
            // A future bridge may echo our id. Untagged notifications are
            // never sufficient; use the native per-show result above.
            if (showing && data?.attemptId === job.id) earn(data);
          }]
        ]) {
          const h = await sdk.addListener(name, fn);
          if (finished) { await h?.remove?.(); return; }
          handles.push(h);
        }
        if (!job.current()) return end("failed");
        const loaded = await sdk.prepareRewardVideoAd({
          adId: base.rewardedAdId(),
          isTesting: env.FARM_ADS_CONFIG.useTestAds !== false,
          npa: true,
          ...(job.reference ? {ssv:{customData:job.reference}} : {})
        });
        if (finished || !job.current() || !await job.beforeShow() || finished || !job.current()) return end("failed");
        clearTimeout(timer);
        timer = setTimeout(() => end("pending"), options.showTimeoutMs ?? 180000);
        showing = true;
        env.FarmAudio?.adBegin?.();
        try {
          const item = await sdk.showRewardVideoAd(loaded?.adId ? { adId: loaded.adId } : undefined);
          if (item?.amount > 0) earn(item);
          else if (!settled) dismiss();
        } catch (err) {
          if (err?.code === "REWARDED_AD_CANCELLED" || /dismissed before earning/i.test(String(err?.message))) dismiss();
          else end(shown ? "pending" : "failed");
        }
      }
      timer = setTimeout(() => end("failed"), options.loadTimeoutMs ?? 25000);
      run().catch(() => end(shown ? "pending" : "failed"));
      return outcome;
    }
    return { eligible, play, unit:()=>base.rewardedAdId().split("/").pop() };
  }

  function boot(env) {
    if (!isNativeAdMob(env) || !env.FarmRewards90) return null;
    return env.FarmRewardVideo90 = createPlacementController(env);
  }

  return { isNativeAdMob, createPlacementController, boot };
});
