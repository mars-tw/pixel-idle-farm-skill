/*
 * AdMob rewarded-ad identifiers.
 * Production rewarded units are filled in (AdMob publisher pub-7093461193478903).
 * Ad unit IDs are public by design (they ship inside the app). Set useTestAds to
 * true for local device checks so real ads are never clicked during testing.
 */
(function (root) {
  "use strict";

  root.FARM_ADS_CONFIG = Object.freeze({
    useTestAds: false,
    rewardedAdUnitIds: Object.freeze({
      ios: Object.freeze({
        testAdUnitId: "ca-app-pub-3940256099942544/1712485313",
        productionAdUnitId: "ca-app-pub-7093461193478903/5673676579", // AdMob「看廣告領陽光 iOS」，2026-11-23 建立
      }),
      android: Object.freeze({
        testAdUnitId: "ca-app-pub-3940256099942544/5224354917",
        productionAdUnitId: "ca-app-pub-7093461193478903/3678068627", // AdMob「看廣告領陽光 Android」，2026-11-23 建立
      }),
    }),
  });
})(typeof window !== "undefined" ? window : globalThis);
