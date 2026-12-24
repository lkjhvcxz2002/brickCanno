# D6 其他遊戲畫面驗收

本機工作區無 Git commit。使用 Chromium 161.0.8219.4 在本機伺服器與離線 HTML 驗證。主序列為 390×844、DPR 1、1 倍速、種子 42，手機與觸控均使用瀏覽器模擬。以受控 RAF 推進遊戲，混音壓測另用實際時間。

## 畫面檢視

- [首頁](home.png) · [320×568](home-small.png) · [1366×768](home-desktop.png) · [選角](pilot.png) · [選定 R06 後](home-pilot.png)
- [五選一](offer-5-390.png) · [六選一](offer-6-390.png) · [七選一與進化](offer-7-390.png) · [橫向](offer-5-844.png) · [平板](offer-6-600.png) · [桌機](offer-7-1366.png)
- [暫停](pause.png) · [滿欄](pause-slots.png) · [聲音設定](settings.png) · [永久科技](tech.png) · [試演](demo.png) · [試演暫停](demo-pause.png) · [遊戲結束](result.png) · [桌機結算](result-desktop.png)
- [低壓](../d3/low.png) · [高壓](../d3/high.png) · [低 → 高 → 低時間序列](../d3/sequence.json)

參照 [D-space](../../../docs/P3-D/reference/D-space.png) 與 [五選一](../../../docs/P3-D/reference/砲塔升級：五選一.png)。對照實際截圖後修正首輪卡片箭頭覆字、小螢幕長數值及桌機截圖解碼時機。沿用實際戰場與能源珠，選卡期間凍結並壓暗。首輪五張用新增插圖，其他能力用 D5 圖示。既有第一組不能重抽，標示下次可用次數。實際 3 欄、技能數值及順序來自本機，不套用示意圖數字。

## 實作與重現

- 來源為 dist/index.html、main.mjs、ui/{panels,pilot-ui,render}.mjs、{panels,style,orbs,cabin}.css 與 assets/ui/。未修改 dist/game、駕駛員資料、存檔格式或獎勵規則。最高 Combo 與消珠 XP 在畫面控制器記錄，每手依 lastXp 入帳一次，重開清除。
- [12 件 SVG 與繪製原始碼](brick-cannon-d6-art.zip)。依序執行 `node tools/export-d6.mjs`、`node tools/build-preview.mjs`。首頁的火力試演按鈕維持既有隱藏設定，測試透過原按鈕進入。
- `node tools/test.mjs` [161／161](tests.log)。`node --test docs/pilots-v1/reference/*.test.mjs docs/P3-D/reference.test.mjs` 參考測試 30／30。
- `node tests/d6-browser.mjs` [15 種選卡尺寸與卡數](matrix.json)。320×568、390×844、600×820、844×390、1366×768 各驗證 5、6、7 張。五選一均免捲動，超高的六、七選一只有卡片區捲動。測試以引擎產生合法選項，透過測試專屬入口準備滿欄與連升，畫面順序與 offers 相同。
- 驗證轉珠被暫停打斷時復原、離場取消與確認、購買扣款、試演不寫入正式存檔、重抽後焦點、舊 offerId、按住滑鼠與數字鍵混用、250 ms 連升保護、離線載入。R11 從正式選角出擊，4→9→16→15 後自然結算為 2 Combo、8 XP，重開保留 R11 並清除事件序號。
- 其他瀏覽器套件以 node 執行 tests/ 下的 d1-browser、d2-browser、d3-browser、d4-browser、d5-browser、pilot-browser、p3-browser、browser-smoke、audio-browser、audio-acceptance 各 .mjs。紀錄見同名 .log。

## 回歸結果與效能

11 套瀏覽器回歸全部通過，包含五位駕駛員、原版固定手勢、選卡、暫停、十次重開、音樂循環與離線版。另以 `node tests/audio-stress.mjs` 進行 [20 組混音壓測](stress/results.json)，AUDIO_STRESS_OUTPUT 指向本目錄的 stress。五套試演各 1×、3×，靜音與有聲各 60 秒。20／20 通過，音訊峰值最高 −3.79 dBFS，無削波，暫停後活動聲部歸零。

各組平均幀率 19.61～58.44 FPS。部分時段並行執行其他回歸。最低的閃電試演 3× 有聲以 AUDIO_STRESS_CASE=tesla-3x-audio [單獨複測](tesla-isolated/results.json)，平均 34.39 FPS，畫格工作時間 P95 為 33.3 ms。混音通過不代表高負載維持 60 FPS，試演也不等同一般局。尚待實體手機的效能與觸控驗收，D7 未開始。
