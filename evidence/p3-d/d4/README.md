# D4 轉珠能源盤驗收

工作區沒有 Git 版本號。以 Chromium 161.0.8219.4 測試本機站台及離線預覽。以下手機畫面使用瀏覽器觸控模擬，未在實體手機驗證。

## 畫面

[開局](board.png) · [拖曳](drag.png) · [第一組](clear-1.png) · [第四組](clear-4.png) · [補珠中](fall.png) · [R11 直行](../../pilots/laser.png) · [320×568](../320x568.png) · [橫向](../844x390.png) · [桌機](../1366x768.png)

主序列為 390×844、DPR 1、1 倍速、無角色、種子 42。使用受控 RAF 推進遊戲，在瀏覽器中暫停 CSS 動畫取樣，消除取第 55 ms，落珠取第 94 ms。實際開局保留原本亂數與 HUD，珠序和參考圖不同。對照原圖檢視四色輪廓、深紫槽與網點。修正首組 XP 重複顯示後重拍。消除資料放在盤面上緣，原格留奶油色內框，實際指尖仍決定取樣位置。

## 重現

- `node tools/export-d4.mjs` 及 `node tools/build-preview.mjs` 匯出素材與離線頁面。[素材包](brick-cannon-d4-art.zip) 包含八張圖及產生器。＋圖示僅預留。
- `node tools/test.mjs` [161／161](tests.log)。`node --test docs/pilots-v1/reference/*.test.mjs docs/P3-D/reference.test.mjs` 規格範例 30／30。
- 在 tests/ 下逐一以 node 執行 d1-browser.mjs、d2-browser.mjs、d3-browser.mjs、d4-browser.mjs、pilot-browser.mjs、browser-smoke.mjs、p3-browser.mjs、audio-browser.mjs、audio-acceptance.mjs，九套皆通過。涵蓋八種布局、四角、透明區起手、跨格、第二指碰暫停、觸控取消、失焦、旋轉、五位駕駛員與離線版、十次重開及兩首音樂循環。
- 與 [D0 基線](../baseline.json) 比對，格號從 0 起算。7→13 得 2 Combo、8 XP，接著 2→3 得 3 XP，升至 Lv.2、剩 2／15。盤面、時間、擊破、經驗與五個選項皆一致。
- 新增 D4 手勢 11→16→15→8→3→9，依序 1～6 Combo、25.35 XP。最終盤面 012213／201322／320233／013231。未修改 dist/game 內的判定或數值。
- [動態星海壓力序列](../d3/sequence.json) · [低壓](../d3/low.png) · [高壓](../d3/high.png) · [恢復](../d3/recovered.png) · [五選一](../upgrade.png) · [結算](../../browser-smoke/over.png)。

## 試演回歸

以 AUDIO_STRESS_OUTPUT=evidence/p3-d/d4/stress 執行 `node tests/audio-stress.mjs`。[結果](stress/results.json) 為五套試演 × 1、3 倍速 × 靜音、有聲，每組 60 秒，20／20 通過。各組平均 59.37～60.01 FPS，幀工作時間 P95 最高 10.2 ms，音訊峰值最高 −4.86 dBFS，零削波，暫停後無活動聲部。高密度音效有既有限流捨棄，詳見各組 voices.dropped。試演模式不含轉珠，這些數據僅代表本機戰鬥及混音回歸。
