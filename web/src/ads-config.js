
(function (root) {
  "use strict";

  root.FARM_ADS_CONFIG = Object.freeze({
    useTestAds: true,
    rewardedAdUnitIds: Object.freeze({
      ios: Object.freeze({
        testAdUnitId: "ca-app-pub-3940256099942544/1712485313",
        productionAdUnitId: "",
      }),
      android: Object.freeze({
        testAdUnitId: "ca-app-pub-3940256099942544/5224354917",
        productionAdUnitId: "",
      }),
    }),
  });
})(typeof window !== "undefined" ? window : globalThis);
