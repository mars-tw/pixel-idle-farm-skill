/*
 * AdMob rewarded-ad identifiers.
 * These are Google's public demo identifiers, not secrets and not a real account.
 * Before the first ad-enabled store release, replace only productionAdUnitId and
 * set useTestAds to false. Keep the demo IDs for development and device checks.
 */
(function (root) {
  "use strict";

  root.FARM_ADS_CONFIG = Object.freeze({
    useTestAds: true,
    rewardedAdUnitIds: Object.freeze({
      ios: Object.freeze({
        testAdUnitId: "ca-app-pub-3940256099942544/1712485313",
        productionAdUnitId: "", // TODO(ad-enabled release): replace with the iOS rewarded ad unit ID.
      }),
      android: Object.freeze({
        testAdUnitId: "ca-app-pub-3940256099942544/5224354917",
        productionAdUnitId: "", // TODO(ad-enabled release): replace with the Android rewarded ad unit ID.
      }),
    }),
  });
})(typeof window !== "undefined" ? window : globalThis);
