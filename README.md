# 自動砲台打磚塊

遊戲使用原生 ES Modules、Canvas 2D 與 DOM。直接編輯 `dist/` 下的原始碼，網站入口為 `dist/index.html`。設計規格放在 `docs/`，目前進度與下一個任務記在 `HANDOFF.md`。

## 一般局操作

在下方 6×4 盤面長按一顆火、水、木或雷珠，沿途與相鄰珠子交換，放手後消除同色橫排或直排。3、4、5、6 連的基礎經驗分別為 3、5、8、12 XP，交會的珠子只計一次。每個互相連通的同色消除群組算 1 Combo，各組依序消除並播放音效，整波結束才補珠。同波與後續補珠的 Combo 皆累加，第 4 Combo 起每組經驗乘上 1.33 的 Combo−3 次方。第一至第五次升級分別需要 9、15、21、27、33 XP，後續門檻依三倍曲線增加。擊破磚塊只計入戰績與本局結算，升級經驗全部來自消珠。

砲台預設持續自動瞄準與射擊，亦可拖曳上方戰場或用左右鍵暫時手動瞄準。轉珠區佔畫面高度 35%，選中珠浮起高亮，被交換的珠子移動至新格並保持灰階直到放手。首次交換格子後開始四秒真實時間倒數，倒數條取代左側消珠標題，最後一秒轉紅；可提前放手，逾時則自動消除當前盤面。鍵盤用 WASD 移動和 Enter 拿放，Esc 取消。手把以 X 切換轉珠模式，方向鍵移動、A 拿放、B 取消。試演保留全高戰場與原有五種配裝。

## 首次建置

準備 Node.js 22.12 以上與 npm，在專案根目錄執行以下指令。第一行依鎖檔安裝開發套件，第二行下載 Playwright 對應的 Chromium 無頭瀏覽器。Windows PowerShell 若限制執行 `npm.ps1`，可用 `npm.cmd` 執行同一組指令。

```sh
npm ci
npm run setup:browser
```

## 本機開發

```sh
npm run dev
```

開啟 [本機預覽](http://127.0.0.1:8080/)。修改 `dist/` 後重新整理頁面即可試玩，按 Ctrl+C 停止伺服器。若 8080 已被占用，可在 PowerShell 先執行 `$env:PORT = '8081'`，再開啟終端機顯示的網址。

| 指令 | 用途 |
| --- | --- |
| `npm test` | 在暫存目錄從目前原始碼建立離線版，執行引擎、碰撞、時間、UI 與離線版回歸。 |
| `npm run test:browser` | 自動啟停本機測試伺服器，在獨立 Chromium 工作階段操作開局、選卡、暫停、結算與重開。選卡、結算及戰鬥截圖寫入 `evidence/browser-smoke/`。 |
| `npm run test:p3` | Chromium 驗證五種視窗尺寸、像素圖鑑、商店、試演、七選一鍵盤／觸控及滿欄進化，截圖寫入 `evidence/p3/`。 |
| `npm run build:preview` | 重新產生根目錄的 `P1-preview.html`，可直接雙擊離線試玩。 |
| `npm run dev:lan` | 開放本機預覽供同一 Wi-Fi 的手機使用，終端機會顯示各網路介面的 IPv4 網址。 |
| `npm run test:audio` | 驗證音訊事件、設定、混音、遊戲狀態一致性與瀏覽器合成。 |
| `npm run test:audio:acceptance` | 重建單檔後執行，驗證循環、離線觸控轉珠、背景暫停及重開，產生試聽檔。 |
| `npm run test:audio:stress` | 五種試演各測 1×、3× 靜音與開聲，每組實時 60 秒，輸出到 evidence/p3.6/stress/。 |

瀏覽器測試使用固定種子 42 與受控的動畫時間。要測試已啟動的實例，可設定 `P1_URL`。已有 Chromium 系列瀏覽器時，也可用 `CHROMIUM_PATH` 指定其執行檔。

規格中的 `node --test tests/*.test.mjs` 可單獨執行原始碼回歸。已有 Python 3 的環境也可沿用 `python -m http.server 8080 --bind 127.0.0.1 --directory dist` 預覽。
