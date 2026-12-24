# D2 宇宙戰鬥區域驗收

[原圖](../../../docs/P3-D/reference/D-space.png) · [離線遊戲](../../../P1-preview.html) · [透明素材及原始碼](brick-cannon-d2-art.zip) · [素材需求](../../../ASSET_REQUEST.md)

## Chromium 實際截圖

Playwright、Chromium 161.0.8219.4，透過 tools/serve.mjs 本機伺服器，390×844、DPR 2、一般局種子 42、1×、無駕駛員。工作區沒有 Git 紀錄。

- [正常開局](initial.png) · [單砲自動戰鬥](normal.png) · [320×568](../320x568.png) · [844×390](../844x390.png) · [1366×768](../1366x768.png)
- [三砲及特殊機](three.png) · [爆炸與電弧](impact.png) · [同幀減少特效](reduced.png) · [觸線前](threat.png) · [觸線後](over.png)
- 第二列由隔離測試局產生，配置三砲、爆破、閃電、不同 HP 和狀態。測試局使用正式引擎和渲染器，不改玩家進度。第 122 tick 兩座副砲共發射 2 發，畫面 14 彈。第 136 tick 產生實際命中、爆炸、閃電與反彈。距離測例把機體下緣放到 879.9、880，分別仍在遊戲及下一步結束。沒有消珠，XP 維持 0。[事件紀錄](report.json)
- 檢視結果顯示 9 欄完整，手機小尺寸保留數字與眼窗，省略次要鉚釘。警戒三角逼近時移到線下避開 HP。相較原圖，機體受 76×36 碰撞框限制較扁，砲管長度依引擎。D2 依拆單保留純深色背景。星海、珠子、角色及其他頁美術不在本次範圍。

## 測試

|命令|結果|
|---|---|
|node tools/test.mjs|[148/148](tests.log)，含同種子模擬、傷害、碰撞、升級、HP 臨界值、砲口投影及後座|
|node --test docs/P3-D/reference.test.mjs|7/7 文件參考算式|
|node tests/d1-browser.mjs|8 尺寸、四角觸控、暫停恢復、安全區、D0 固定手勢及五張候選卡一致。刷新上一層截圖及矩陣，保留 before.png 和 baseline.json|
|node tests/d2-browser.mjs|單砲、三砲、不同 HP、距離與觸線通過，繪製和不繪製的兩局在兩個檢查點序列化結果一致|
|node tests/p3-browser.mjs|DPR 2、5 尺寸、試演、滿欄進化、選卡通過|
|node tests/browser-smoke.mjs|自然結束 03:05、Lv.2、擊破 159，重開 10 次及單 RAF 通過|
|node tests/audio-browser.mjs、node tests/audio-acceptance.mjs|音訊設定、離線、3× 限時拖曳、六組 Combo 通過|

未做本次實體手機、長時間音訊壓測與 D7 幀時間量測。D2 基本動畫沿用遊戲 tick。副砲方向依當前威脅位置投影，非引擎持續儲存角度。副彈出生點仍為軸心。主砲後座最大 1.35 CSS px，無後座時主軸對準的砲口與單發出生點一致。

## 檔案

- 新增 dist/assets/comic.mjs、enemies/hulls.mjs、cannons/mounts.mjs、projectiles/rounds.mjs 及 45 張透明 PNG。node tools/export-d2.mjs 可重新輸出。
- 修改 dist/ui/render.mjs、sprites.mjs、vfx.mjs、panels.mjs。暫停頁新增可展開的敵機 HP 與狀態明細。dist/game 維持原樣。
- 新增 tests/d2.test.mjs、tests/d2-browser.mjs，更新 tests/p3-visual.test.mjs 和 tests/d1-browser.mjs。node tools/build-preview.mjs 重建離線頁。更新 ASSET_REQUEST.md、HANDOFF.md 與驗收紀錄。
