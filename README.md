# 陽光農場｜籃底的手記

種兩畦小麥，烤張麥餅，趁熱送給一早就去修釣台的班伯。

<img src="docs/cover.png" alt="陽光農場" width="520">

## 下載

[App Store](https://apps.apple.com/app/id6819987687)　[Android 安裝檔（APK）](https://github.com/mars-tw/pixel-idle-farm-skill/releases/download/v1.3.1/pixel-idle-farm-skill-1.3.1.apk)

## 庫存夠不夠？交貨前先算給你看

兩張訂單都要小麥，先交哪一張？點開告示牌，就能看庫存、交貨後剩多少，這一趟又能賺多少。

市集可以比較不同份量的價格。平板上資源列換行時，下方地名也會跟著移動。

第一次開啟會跟著手機語言顯示。到遊戲設定，可以切換繁體中文、英文、日文、韓文或簡體中文。

以上是 Android 開源版 1.3.1 的更新。iPhone 請以 App Store 頁面顯示的版本為準。

Android 下載檔使用開發簽章。如果手機提示簽章不符，請保留原 App，先備份進度。

## 遊戲畫面

<a href="docs/1.png"><img src="docs/1.png" width="174" alt="在光斑下收麥子"></a>
<a href="docs/2.png"><img src="docs/2.png" width="174" alt="顧好爐火"></a>
<a href="docs/3.png"><img src="docs/3.png" width="174" alt="翻開鎮長的手記"></a>
<a href="docs/4.png"><img src="docs/4.png" width="174" alt="市集開張囉"></a>

## 怎麼玩

- 看陽光落在哪一畦。趁光還在的時候收割，能多收一份作物。
- 守著小灶添柴、掀蓋，烤好的麥餅可以裝進餐籃送給鄰居。
- 帶著收成上市集，聽客人點菜，趕在收攤前把貨送到對的人手上。
- 翻開四季曆，看看今天的天氣適合做哪些農活。也可以挑幾件免費擺飾，把小院布置成自己喜歡的樣子。
- 離開農場後，作物照樣生長，母雞也會下蛋。離線收成最多累積八小時。

## 自己編譯

安裝 Node.js 22 以上版本。在專案根目錄執行 `npm ci`，接著執行 `node prepare.mjs`。修改 `web/` 的遊戲內容後，再跑一次後者，將檔案複製到兩個平台。

- iPhone 需要 macOS 與 Xcode 26。打開 `ios/App/App.xcodeproj`，等 Swift 套件載入後，選 App 目標，在 Signing & Capabilities 選自己的 Team，填入可用的 Bundle Identifier，選裝置後按 Run。
- Android 需要 JDK 21、Android SDK 36 與 Android Studio。在 `android` 目錄執行 `./gradlew assembleDebug`（Windows 用 `gradlew.bat assembleDebug`）。安裝檔在 `app/build/outputs/apk/debug/app-debug.apk`。

兩個平台都使用 Google 測試廣告。專案未附發行用簽章。

## 授權與支援

[授權條款](LICENSE) · [素材與第三方程式](CREDITS.md) · [更新紀錄](CHANGELOG.md) · [隱私政策](https://mars-tw.github.io/pixel-idle-farm-skill/privacy.html) · [遊戲支援](https://mars-tw.github.io/pixel-idle-farm-skill/support.html)

## Android Play Games

[Android 隱私權政策](https://mars-tw.github.io/pixel-idle-farm-skill/android-privacy.html)

預設建置不會啟動 Play Games。若要測試登入、成就、排行榜與手動備份，請使用自己的遊戲專案和測試帳號。

1. 在 Play Console 建立自己的遊戲服務，用 Android 應用程式識別碼及測試簽章設定 OAuth。啟用 Saved Games，建立一個分數越高越好的排行榜與三項成就。
2. 在 `android/app/src/main/res/values/mars_games.xml` 填入遊戲服務專案編號。在 `android/app/src/main/java/tw/mars/pgs/GameConfig.java` 填入實際的 `PACKAGE`、`BOARD` 與三個 `AWARDS`，確認設定後將 `LIVE` 改為 `true`。請勿提交金鑰或簽章。
3. 執行 `node prepare.mjs --play-games`，再建置 Android。每次更新遊戲內容後都要重新執行這道指令。分數取自完成訂單數，三項成就的門檻依序為 1、10、50。
4. 在遊戲設定開啟 Google Play Games。確認備份後才會上傳進度。還原會取代本機進度，請先留一份備份。發布前請用自己的帳號核對權限、資料安全、隱私權政策及適用的目標年齡規範。

遊戲只在裝置上檢查出生年月。通過年齡確認的成人同意後才會連線到 Play Games。
