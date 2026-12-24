# D5 角色資訊與 Combo 回饋

本機工作區無 Git commit。以 Playwright 啟動本機伺服器及 Chromium，手機畫面均為瀏覽器觸控模擬。一般局、1 倍速、DPR 1、390×844，另測 320×568 與桌機 1366×768。未修改 dist/game，未增加角色、角色解鎖或經濟規則。

## 瀏覽器畫面

[0 Combo 空座](empty.png) · [2 Combo](combo-2.png) · [下一手倒數](timer.png) · [4 Combo](combo-4.png) · [5 Combo](combo-5.png) · [7 Combo](combo-7.png) · [12 Combo](combo-12.png) · [15 Combo](combo-15.png) · [選卡](upgrade.png) · [跨級後](multi-level.png)

[桌機](desktop.png) · [小螢幕](small.png) · [橫向](../844x390.png) · [R11 觸發](laser.png) · [缺圖退回剪影](fallback.png) · [危機優先測試](danger-fixture.png) · [結算](../../browser-smoke/over.png)

1. 正式種子 42，無駕駛員時用空座，擊破數增加但經驗仍為零。R16 以 7→13 得 2 Combo、8 XP，第二手移動仍可看到上手資料。R11 以 4→9→16→15 觸發一次，暫停與恢復不重播。
2. 僅在測試攔截的 main.mjs 加入開局入口，R25 使用種子 32、14→15，遊戲按原規則連消 15 組、獲得 448.167259192 XP。七次選卡升至 Lv.8，當級餘額 151.167259192／159，結算帶保留 +448.17 XP。第五次選卡觸發一次贈送，下一期 2／5。[逐組紀錄](trace.json)
3. 另以測試限定狀態連送 R06 兩個序號並推進敵機至紅線前，確認紅框優先。攔截 R01 肖像請求，確認缺圖時固定寬度及姓名。五位皆可選，目前沒有鎖定角色狀態。無角色、空能力槽與未達觸發條件分別驗證。
4. 與 [Mockup](../../../docs/P3-D/reference/D-space.png) 比對，保留 720×960 戰區、現有角色與真實數值。以黃框和危機紅框表達情緒，沒有另畫表情。角色欄依各自判定顯示真實進度。狹窄狀態優先顯示整手及單組 XP，過長時收起倍率。修正結算帶接縫、拖曳文字重疊及小螢幕字級後已重拍。

## 測試與交付

- [40 件素材與產生器](brick-cannon-d5-art.zip)。執行 `node tools/export-d5.mjs`、`node tools/build-preview.mjs`。
- `node tools/test.mjs` [161／161](tests.log)。`node --test docs/pilots-v1/reference/*.test.mjs docs/P3-D/reference.test.mjs` 參考範例 30／30。
- 在專案根目錄以 node 執行 tests/ 內的 d1-browser、d2-browser、d3-browser、d4-browser、d5-browser、pilot-browser、p3-browser、browser-smoke、audio-browser、audio-acceptance 各 .mjs。各次結果存於同名 .log。包含原始手勢對照、八種尺寸、五位駕駛員、四檔速度、十次重開及離線預覽。
- [高壓與恢復序列](../d3/sequence.json) · [一般局固定手勢對照](../baseline.json) · [五位駕駛員](../../pilots/selection.png)。

## 效能與未驗證項

- 十套瀏覽器測試全部通過。以 AUDIO_STRESS_OUTPUT=evidence/p3-d/d5/stress 執行 `node tests/audio-stress.mjs`，五套試演、1× 與 3×、靜音與有聲各 60 秒，[20／20 通過](stress/results.json)。無削波，音訊峰值最高 −5.14 dBFS，暫停後活動聲部歸零。試演不含珠盤和駕駛員。
- 各組平均 33.14～58.74 FPS，低於 [D4 紀錄](../d4/stress/results.json)。部分測試並行，但另用 AUDIO_STRESS_CASE=stars-3x-muted 單獨跑 60 秒仍為 [31.94 FPS](stars-isolated/results.json)，幀工作時間 P95 為 59.4 ms。混音通過不代表穩定 60 FPS。沒有同環境的舊版執行檔對照，尚無法確定效能落差原因。
- `node tests/d5-perf.mjs` 單獨測 390×844、DPR 2、R11、1×、種子 42，[394 個畫格間隔](performance.json) 平均 49.98 FPS，間隔 P95 為 33.4 ms，工作時間 P95 為 5.4 ms，無超過 100 ms 的畫格。初版測試誤把首消 5 XP 當成整手結果，已用既有回放與獨立盤面核對，天降再得 3 XP，合計 8 XP。只修正測試預期。
- 尚待實機觸控與效能驗收。未執行 D6、D7 或 P4。
