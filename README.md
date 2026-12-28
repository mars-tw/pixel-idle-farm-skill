# 陽光農場｜籃底的手記

種兩畦小麥，烤張麥餅，趁熱送給一早就去修釣台的班伯。

<img src="docs/cover.png" alt="陽光農場" width="520">

## 下載

[App Store](https://apps.apple.com/tw/app/id6819987687)　[Android 安裝檔（APK）](https://github.com/mars-tw/pixel-idle-farm-skill/releases/download/v1.3.0/pixel-idle-farm-skill-1.3.0.apk)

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
