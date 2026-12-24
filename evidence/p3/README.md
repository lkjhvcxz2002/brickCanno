# P3 驗收證據

依 `docs/P3-UI畫面優化.md` 與 Brick Cannon P3 美術風格與 UI 實作規範 v1.0 執行。

| 驗收項目 | 命令或證據 | 結果 |
| --- | --- | --- |
| P3.1a 五種尺寸、無溢出、完整場地、DPR | `npm run test:p3`、battle-*.png | 通過 |
| P3.1b 四種材質、三種破損、特殊角標 | sprite-gallery.png、tests/p3-visual.test.mjs | 通過 |
| P3.2a 首頁、暫停、取消／確認放棄、結算 | home.png、result-desktop.png、result-mobile.png、test:browser、test:p3 | 通過 |
| P3.2b 科技與試演配置、錯誤狀態 | tech.png、demo-config.png、test:p3 與既有 profile/presets 單元測試 | 通過 |
| P3.3 七選一、Esc、Tab、鍵盤 7、觸控第七張、長按與滿欄進化 | seven-desktop.png、seven-mobile.png、full-slots-evolution.png、test:p3 | 通過 |
| P3.4a／b 砲彈、HP、死亡線、粒子預算、減少特效 | high-density.png、high-density-reduced.png、tests/p3-visual.test.mjs | 通過 |
| P3.5 完整自動化回歸 | `npm test` | 109/109 通過 |

瀏覽器測試使用 Windows 上 Chromium 161.0.8219.4、受控遊戲時間。手機與觸控在 Chromium 中模擬，尚未使用實體手機驗收。

種子 42 的完整遊戲結果與 P2 交接一致，24:00、Lv.75、擊破 3358、有效傷害 4730199.8、457 零件。減少特效與正常模式在相同種子和選卡序列下逐項比對引擎狀態一致。視覺事件僅向渲染層提供命中與目標位置等資料。

另以暫存的 P2 比對副本（還原此次新增視覺事件欄位）執行 3600 步逐步比對。一般局種子 42、7、20261221 與滿天星、冰火爆破試演均一致；比較範圍包含 XP、HP、砲彈、亂數、選卡、屬性、能力欄與統計值。
