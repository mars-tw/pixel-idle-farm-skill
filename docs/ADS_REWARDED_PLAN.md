# 獎勵式廣告上架前清單

這一輪只完成程式與原生設定修補工具，不把廣告送進目前正在審查的版本。以下事項要在「商店審查通過後的下一版」逐項完成，做完並用 iOS、Android 實機驗證後才能送審。

## 1. 換成正式 AdMob 編號

- `src/ads-config.js`
  - 填入 iOS `productionAdUnitId`。
  - 填入 Android `productionAdUnitId`。
  - 將 `useTestAds` 改成 `false`。
- iOS `Info.plist`
  - 把 `GADApplicationIdentifier` 的 Google 測試 App ID 換成正式 iOS App ID。
- Android `AndroidManifest.xml`
  - 把 `com.google.android.gms.ads.APPLICATION_ID` 的 Google 測試 App ID 換成正式 Android App ID。
- 廣告單元 ID 使用斜線 `/`，App ID 使用波浪號 `~`，兩者不要填反。
- 正式版仍要先把實機登錄為測試裝置再測試；不要用自己的正式廣告反覆點擊。

`scripts/native/apply-admob.mjs` 只會補缺少的欄位，不會覆寫已存在的正式 App ID。正式編號要由上架人員明確換入並讀回確認。

## 2. iOS：App Store「App 隱私權」

依實際打包進去的 Google Mobile Ads SDK、UMP 設定、是否啟用個人化廣告與其他 SDK 填寫，至少重新檢查並申報：

| App Store 資料類型 | 這個功能的用途 | 是否用於追蹤 |
| --- | --- | --- |
| 裝置 ID | 第三方廣告、成效分析、防詐與頻率控制 | 若使用 IDFA 做跨 App／網站廣告追蹤，填「是」；ATT 拒絕後不得把 IDFA 用於追蹤 |
| 產品互動 | App 啟動、點擊、廣告觀看等互動，用於廣告成效與分析 | 依正式 AdMob／同意設定判定，不可直接沿用舊版的「否」 |
| 廣告資料 | 看過哪些廣告、廣告曝光與成效 | 若會連結資料做跨 App／網站追蹤，填「是」；否則依實際資料流填「否」 |
| 診斷 | 當機、啟動時間、效能、延遲等 SDK 診斷 | 一般診斷用途通常不是追蹤，仍須以實際 SDK 隱私報告為準 |

Google 的目前文件也列出可能由 IP 推算的約略位置與效能資料。送審前要用 Xcode 的 Privacy Report、實際 SDK 版本與 [Google Mobile Ads iOS 資料揭露說明](https://developers.google.com/admob/ios/privacy/data-disclosure) 再對一次，不能只照本文件勾選。

ATT 說明文字固定為：「用來決定廣告是否依你的興趣顯示」。若 AdMob 後台已設定由 UMP 顯示 IDFA 訊息，就不要再由 App 重複跳一次 ATT；兩條流程只能留一條，實機確認後再鎖定。

## 3. Android：Google Play「資料安全性」

Google Mobile Ads SDK 會依設定自動收集或分享資料。Google Play Console 至少要重新檢查：

- 「大概位置」：IP 位址可能用來推估大概位置。
- 「App 活動／App 互動」：App 啟動、點擊、廣告觀看。
- 「App 資訊與效能／診斷」：啟動時間、當機、卡住、耗電或其他效能資料。
- 「裝置 ID 或其他 ID」：Android Advertising ID、App Set ID 與其他適用識別碼。
- 用途：廣告或行銷、分析、防詐／安全／法規遵循；若正式設定有個人化，也要申報個人化用途。
- 資料是否分享、是否為必要、使用者能否選擇，以及傳輸中是否加密，都要依正式 SDK 與 App 實際行為回答。

送審前以 [Google Mobile Ads Android 資料揭露說明](https://developers.google.com/admob/android/privacy/play-data-disclosure) 和 Play Console 當下表單逐項讀回，不要複製舊版答案。

## 4. 隱私權政策要補的段落

可先用下面文字當底稿，再補上正式隱私權政策連結、聯絡方式與資料保存／刪除說明：

> 本 App 提供玩家自行選擇觀看的獎勵式廣告，廣告由 Google AdMob 提供。只有在你主動按下「看廣告領陽光」後，App 才會嘗試載入並顯示廣告。Google Mobile Ads SDK 可能處理裝置或廣告識別碼、廣告曝光與互動、App 互動、約略位置及診斷資料，用於顯示廣告、衡量成效、分析及防止詐欺。iOS 會依你的 App Tracking Transparency 選擇決定是否允許追蹤；未同意追蹤時，本 App 只要求非個人化廣告。部分地區會先顯示 Google UMP 同意視窗，你可以在該視窗管理選擇。詳情請參閱 Google 的《隱私權與條款》及本 App 的聯絡資訊。

政策頁還要明寫：獎勵是遊戲內「蓄光瓶陽光」，沒有現金價值；每天最多 3 次；不看廣告也能繼續遊戲；未看完或載入失敗不給獎勵，也不扣次數。

## 5. app-ads.txt

在 App Store Connect／Google Play Console 填寫的「開發者網站」根目錄放置 `app-ads.txt`，網址應可直接開啟，例如：

```text
https://example.com/app-ads.txt
```

檔案每行格式：

```text
google.com, pub-XXXXXXXX, DIRECT, f08c47fec0942fa0
```

將 `pub-XXXXXXXX` 換成正式 AdMob 發布商 ID。上線後用未登入瀏覽器讀回，確認 HTTP 200、純文字內容正確，而且 AdMob 後台能找到同一個開發者網站網域。

## 6. 送審說明

下一個含廣告的版本，不可再寫「本 App 沒有廣告」。改成：

> 本版本新增自願觀看的 Google AdMob 獎勵式廣告。玩家只有主動按下「看廣告領陽光」才會看到廣告；每看完一段可獲得蓄光瓶 2 點陽光，每個遊戲日最多 3 次。關閉未看完、載入失敗或顯示失敗都不會發獎，也不會扣次數。不看廣告不影響主要遊戲進度。iOS 首次需要時會顯示 Google UMP 同意視窗與 App Tracking Transparency 權限；拒絕追蹤後只要求非個人化廣告。

Review Notes 另附測試路徑：完成第一章「回家的第一餐」→ 查看上方蓄光瓶旁按鈕 → 點「看廣告領陽光」。送審前確認審查版使用正式廣告單元或 Google 允許的審查設定，並提供審查人員可重現的存檔／步驟。

## 7. 實機與送審前驗收

- iOS：UMP 必要時才顯示；ATT 只顯示一次；允許與拒絕兩條路都能載入廣告；拒絕時請求帶 `npa: true`。
- Android：Google 測試獎勵廣告可載入、看完、關閉；返回 WebView 後遊戲音效、觸控與存檔正常。
- 兩平台：看完事件只發一次獎；中途關閉不發獎；無網路／no-fill／外掛丟錯時不當機；當日第 4 次不可看；遊戲日切換後恢復 3 次。
- 蓄光瓶只剩 1 格時最多加 1 點；已滿時按鈕寫明原因且不能看。
- 網頁版、GitHub Pages、一般瀏覽器與既有截圖流程沒有按鈕、同意視窗或任何廣告畫面。
- 重新啟動 App 後次數與陽光仍在；調整裝置時間往回不能重領舊日次數。
- 送審前重新查 Google 官方 iOS SKAdNetwork 清單；`scripts/native/apply-admob.mjs` 內的清單是 2026-11-16 的開發快照。
