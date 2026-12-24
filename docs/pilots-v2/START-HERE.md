# Brick Cannon｜三位駕駛員試玩版交接

本包是開發規格與視覺素材。先雙擊 [preview.html](preview.html)，由左至右比對艦長、三連星、自適應 AI。可切換一階、二階、爆發、清場後及暫停。畫面中的敵群、血量與軌跡為指定構圖，正式判定由遊戲引擎執行。

## 可直接交給下一位 Agent 的指令

> 請先讀根目錄 HANDOFF.md、docs/pilots-v2/START-HERE.md 與 DESIGN.md。依 M00～M06 完成 R01 浮游砲陣列、R06 無限彈幕、R25 殘骸重組試玩版。每次只讀當項所需文件與程式，先記錄現有版本及測試基線。遵循公開介面、固定步進與事件結算。五位都由轉珠直接觸發，角色頭像僅顯示狀態。R11、R16 沿用既有能力。R25 首消與所有天降均算，顏色跨手保留。採用 DESIGN.md 的試玩預設，將可調數值集中配置。按 ART.md 使用隨附原創圖件，勿把展示頁載入遊戲。每項完成後跑對應測試，最終回歸、重建離線版、提供手機尺寸畫面與動態錄影，更新 HANDOFF.md 至 12 行以內後停止等待驗收。 

## 決策順序

1. 玩家確認五位全自動觸發，本輪重製限 R01、R06、R25。AI 要能用天降補色。優先呈現戰線反轉與空場留彈。
2. [DESIGN.md](DESIGN.md) 定義這一版的試玩假設，包含 R06 半星容錯、R25 跨手集色與替換贈卡、火力係數、時間及上限。這些數值待玩家試玩。
3. [ART.md](ART.md) 與 [assets.json](assets.json) 對應原稿、PNG、畫法和離線整合。[CHECKS.md](CHECKS.md) 包含驗收案例與難度對照。
4. v1 的角色 ID、人像、角色選擇流程、無人駕駛開局與 D3～D6 畫面規範繼續使用。三位角色技能以本包為準。歷史 HANDOFF 寫擊破 0 XP，製包時工作區的 config.mjs、engine.mjs 已有 XP_PER_KILL 與 killXp。以接手時基線為準，保留既有改動。不要把改動中的經驗平衡誤當成角色回歸或順手還原。
5. 文件資料夾內操作可直接預覽。要跑探針、匯出或整合，請將整包放在專案 docs/pilots-v2/，沿用專案 Node、Playwright 和 Chromium。

## 開發順序

| 任務 | 交付與接點 | 完成檢查 |
|---|---|---|
| M00 基線 | 閱讀 dist/game/{engine,orbs,pilots,pilot-data,evolution}.mjs。確認現有工作區、XP、重開、角色與試演基線。確認 tools/import-pilots.mjs 從何處生成資料，避免再匯入 v1 覆寫新規則。 | node tools/test.mjs、node tests/pilot-browser.mjs、node tests/pilot-fx-browser.mjs。存基線到新目錄。 |
| M01 共用狀態 | 在現有駕駛員資料中加入三位配置、說明與局內狀態。首消仍由 commitPilot 依 moves 去重，另在逐組結算處觀察 AI。所有演出依序號觸發。 | CHECKS 的共用案例，另跑 orbs、time、pilots。 |
| M02 艦長 | 接入兩翼砲座、火箭、巡航、追蹤與爆炸。 | R01 案例，effects、physics、special-bricks。 |
| M03 三連星 | 接入半星、連續精準、星彈、有限時的撞敵反射、側牆複製及星爆。 | R06 案例，physics、projectile-effects、elemental、evolution。 |
| M04 AI | 接入逐組顏色、圖鑑、重組編隊與突擊。移除 R25 舊的五選卡贈禮入口及舊 HUD 依賴。 | R25 案例，pilots、offers、profile、evolution、presets。 |
| M05 畫面整合 | 更新選角、暫停說明、HUD、Canvas、減少動態、離線打包。沿用原有聲音事件節流。 | 依 ART 比對三人四景，執行 pilot-browser、d4-browser、d5-browser、d6-browser。 |
| M06 平衡與驗收 | 執行 CHECKS 的整局、極端數量與多倍速測試。記錄每人第一次及後續爆發手數、清場時間、6～7 分鐘等級、幀時間與最高物件數。 | 重建 P1-preview.html，跑完整回歸，附結果、差異、截圖、短片、待驗項目。 |

表內單元測試簡稱對應 tests/名稱.test.mjs，瀏覽器測試對應 tests/名稱.mjs。每個步驟先補針對性案例。舊 tests/pilots.test.mjs、d5-browser.mjs、pilot-fx-browser.mjs 等含舊行為斷言，將變更限於本版明確替換的技能，保留其餘回歸保障。舊 reference 測試保留作歷史規格。
