# D0～D1 驗收紀錄

本機工作區沒有 .git，無可記錄的 commit。採用 docs/P3-D/P3-D-AGENT.md.txt、設計規範 §1–3、§8–10、tokens.json 和 [原圖](../../docs/P3-D/reference/D-space.png)。[架構差異與素材需求](../../ASSET_REQUEST.md)。

## 畫面與固定輸入

Playwright 啟動 tools/serve.mjs 的本機臨時連接埠，Chromium 161.0.8219.4，瀏覽器模擬觸控，DPR 1，1×，一般局，無角色。以受控 RAF 推進模擬。[原版](before.png) 與 [新版](after.png) 為同一開局時間。[基線](baseline.json) 使用種子 42，從 0 起算的 7→13 和 2→3。兩次操作後的 24 格、等級、XP、擊破、時間、Combo 與五個選項文字逐一相同。先得 8／9，再得 3，升至 Lv.2 剩 2／15。

|視窗與實際截圖|戰場 CSS px|珠盤 CSS px|布局|
|---|---:|---:|---|
|[320×568](320x568.png)|228×304|264×176|緊湊|
|[360×640](360x640.png)|261×347|264×176|直式|
|[390×693](390x693.png)|288×384|274×183|規範對照|
|[390×844](390x844.png)|343×458|390×260|直式|
|[412×915](412x915.png)|380×507|412×275|直式|
|[768×1024](768x1024.png)|387×516|520×347|平板|
|[844×390](844x390.png)|257×342|388×259|雙欄|
|[1366×768](1366x768.png)|540×720|520×347|雙欄加即時火力|

[完整座標](matrix.json) · [模擬安全區](safe.png) · [選卡](upgrade.png) · [暫停](pause.png) · [3× 倒數](../p3.6/orb-timer.png) · [Combo](../p3.6/four-combo-bonus.png) · [試演彈幕](../p3/high-density.png) · [結算](../browser-smoke/over.png)

已逐張檢視八個尺寸。以 390×844 為例，四區高約 52／458／74／260。原圖戰區較寬，為保留實際 3:4 世界與整格觸控，直式下依寬度配置珠盤，以艙壁補足左右。桌機與橫向採左右分欄。中央右側空座徽章不代表已啟用角色。小手機的舊像素 HP 偏小。正式敵機、砲座、星海、珠圖、角色與其他頁美術尚待 D2～D6。舊消珠提示動畫暫時保留。

## 測試與交付

- node tools/test.mjs 原版 142/142，新版 [144/144](tests.log)。node --test docs/P3-D/reference.test.mjs 7/7，屬文件範例，未接入星海。
- node tests/d1-browser.mjs 通過。測量第一排、紅線、主砲口距軸 32、畫面邊界、最小 44 px 格與按鍵。每種尺寸透過 CDP 實際觸碰四角與取消，最後一格為索引 23。縮至 320×400 安全暫停，恢復後盤面相同。另模擬 390×780 上右下左 36／6／24／6 px 安全區。
- node tests/p3-browser.mjs 通過，DPR 2、五尺寸、選卡與試演。node tests/browser-smoke.mjs 通過，正常結束、單一 RAF、重開十次。node tests/audio-acceptance.mjs 通過，離線音訊、四檔循環、3× 轉珠逾時與六組 Combo 音效。
- 未進行實體手機、瀏覽器真實網址列、D7 幀時間與記憶體量測。角色發動無本機資料，不能截取。試演沒有珠盤，維持原有畫面。未驗收動態星海或新戰鬥素材。
- 新增 dist/cabin.css、dist/ui/cabin.mjs、tests/cabin.test.mjs、tests/d1-browser.mjs、ASSET_REQUEST.md、evidence/p3-d/。修改 dist/index.html、dist/main.mjs、dist/orbs.css、dist/ui/orbs.mjs、tools/build-preview.mjs、tests/p3-browser.mjs、tests/audio-acceptance.mjs、HANDOFF.md。node tools/build-preview.mjs 重建 P1-preview.html。既有瀏覽器測試亦刷新 evidence/p3、p3.6、browser-smoke 的測試產物。dist/game 未修改。
