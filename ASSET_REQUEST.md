# Brick Cannon｜D0 素材需求與工程盤點

## D6 交付更新

[瀏覽器驗收](evidence/p3-d/d6/README.md) · [12 件 SVG 與產生器](evidence/p3-d/d6/brick-cannon-d6-art.zip)

- `tools/export-d6.mjs` 在 `dist/assets/ui/` 輸出 128×128 SVG。panel、card、tech、parts、audio、record 對應原需求，另有標題砲塔 turret 和 card-{bounce,pierce,count,damage,haste} 五張首輪能力插圖。
- D6 v1 使用專案原創向量路徑與幾何圖案，未裁切 Mockup、引入外部圖庫或字型。授權依專案約定。面板框依角落切片縮放，功能圖示以中心對齊，保留透明外緣。彩色卡圖滿版出血，顯示約 28～90 CSS px。
- 沿用 pilots-v1 肖像、D2 砲身與底座、D5 能力圖示。選卡保留引擎原順序及實值。執行 `node tools/export-d6.mjs` 後用 `node tools/build-preview.mjs` 更新離線版。D6 無待補外部素材。

## D5 交付更新

[驗收報告](evidence/p3-d/d5/README.md) · [素材與繪製原始碼](evidence/p3-d/d5/brick-cannon-d5-art.zip)

- 以 `node tools/export-d5.mjs` 產生 `dist/assets/icons/cards/` 30 張 128² 透明 PNG 及 `dist/assets/ui/` 10 張透明 SVG。D5 v1 由本專案以原創路徑繪製，無第三方圖庫、字型或定稿裁切。圖示中心錨點，約 5% 安全邊，實際顯示約 20～32 CSS px。授權依專案約定。
- 能力欄及選卡共用同一組圖示。結算帶、空座、進度、計時器、能力槽、XP 分段、倍速、暫停使用 SVG。等級框與珠槽使用 CSS 保留響應式邊角，level.svg 及 socket.svg 為備用。重新匯出後請執行 `node tools/build-preview.mjs`。
- D0 盤點後已整合 R01、R06、R11、R16、R25，沿用 pilots-v1 的五張 HUD 肖像及五枚技能徽章。角色狀態用外框表達，不依賴表情替換稿。D5 無待補素材。

## D4 交付更新

[驗收報告](evidence/p3-d/d4/README.md) · [八張透明 PNG 與繪製原始碼](evidence/p3-d/d4/brick-cannon-d4-art.zip)

以 `node tools/export-d4.mjs` 產生 `dist/assets/orbs/` 下八張 256×256 PNG。四色圖形 leaf、flame、bolt、water 與 select、pop、land 由 orbs.css 直接載入，暗紫槽以 CSS 繪製。plus 預留。替換 PNG 後請用 `node tools/build-preview.mjs` 同步離線版。

## D2 交付更新

[驗收報告](evidence/p3-d/d2/README.md) · [下載圖檔及向量繪製原始碼](evidence/p3-d/d2/brick-cannon-d2-art.zip)

本階段原創 Canvas 向量素材位於 dist/assets/。遊戲直接使用繪製模組，PNG 作為交付與檢視用，替換 PNG 不會直接改變執行畫面。無外部圖庫、字型或參考圖裁切。以下為 D2 已交付項目，後文保留 D0 原始清單供對照。

|目錄|PNG|尺寸及錨點|
|---|---:|---|
|enemies|13|256×160，中心對齊，76×36 繪製框等比留邊。4 種普通機、6 種特殊機完整外觀、眼窗與兩層破損|
|icons|8|96×96，以機身局部或外框定位，護盾段數由程式繪製|
|cannons|10|四組底座和砲管 256²，軸心分別為 (128,128)、(64,128)，管口 (224,128)。甲板與封閉砲座 256×96|
|projectiles|7|96²，主彈、反彈、分裂、重型、蓄力、副彈、尾跡。依實際半徑和方向繪製|
|effects|7|火光、命中、反彈、貫穿、碎片 192²，爆炸與電弧 384²。遊戲使用事件位置與半徑|

其餘元素與進化專屬原畫仍屬素材需求，現有遊戲透過通用爆炸、電弧、碎片及機身狀態呈現。D3～D6 素材尚未製作。

視覺基準 [941×1672 定稿](docs/P3-D/reference/D-space.png) · [原版手機](evidence/p3-d/before.png) · [固定操作紀錄](evidence/p3-d/baseline.json)

## 本機與定稿的差異

|項目|本機來源與現況|設計處理|
|---|---|---|
|執行與資料|dist/index.html → main.mjs，原生 ESM，單一 RAF，120 Hz 固定步，game/engine.mjs 的 getView 是唯讀即時代理。Canvas 2D 畫戰鬥，DOM 畫 HUD 與珠盤。tools/build-preview.mjs 打包離線版|沿用 dispatch、step、getView、draw、syncUI、bindOrbs。dist 是來源，離線 HTML 由建置產生|
|比例|原本上下兩條 HUD、右側能力欄、35dvh 珠盤，部分視窗拉伸戰場。定稿戰區寬高比 1.24，本機 game/config.mjs 固定 720×960，9 欄每欄 80，磚 76×36|採 §2.2 的 0.75 等比投影，以艙壁填兩側。定稿四段比例不能直接套用|
|砲座|死亡線 y=880，主軸 (360,920)，主砲口距軸 32，副砲 x=120、600 依等級生成。副砲目前朝上繪製，射擊方向即時計算、出生點在軸心，view.turrets 沒有持續角度|保留實際座標。D2 需分開驗收主砲口與副砲出生點，不能為對齊圖改彈道|
|敵人與特效|ui/sprites.mjs 程序像素磚、4 材質與 3 損傷階段，ui/render.mjs 畫砲、彈、紅線，ui/vfx.mjs 畫事件特效。無正式圖庫、星海或自帶字體|依 kind 和 status 分層，HP/maxHp、角度、彈種讀 view。事件按 tick 消費，沒有全局 runId、通用事件序號或背景壓力摘要|
|轉珠與升級|ui/orbs.mjs 以當前 DOMRect 送 orbStart/Move/End/Cancel，main 送 orbTick。game/orbs.mjs 提供 cells、cursor、cleared、removed、drops、earned、lastXp；引擎結算 XP 後進 choosing，pick/reroll。試演沒有珠盤|四色 6×4，首次換格 4 秒，第四組起加成，擊破零 XP。沒有強化珠狀態。示意 7 Combo 非預設|
|角色與構築|有砲種、科技、槽位與進化，沒有角色庫、肖像鍵、被動條件／進度／觸發事件。ui/icons.mjs 為 7×7 遮罩，panels.mjs 讀 slots、ranks、evolved|頂欄 3 槽依實際順序，保留四檔速度。中央右側用空座徽章，無五格假進度或假能力。D5 角色演出待資料|

## 交付規格

下表路徑相對於 **dist/assets/**，大括號逐項展開。除標為「程序」外均為待製作原創圖，PNG、sRGB、透明底、無文字數字或 UI 合圖。各列最後一欄接在以下共同 Prompt 後，逐件出圖。

> Original American sci-fi comic game art, bold near-black ink contour, hard two-tone cel shading, upper-left key light, sparse halftone in shadow corners, deep violet steel and hazard yellow, strong readable silhouette at phone size, isolated transparent background, no type, no logos, no watermark.

|素材與用途|建議路徑|像素／數量／底|Prompt 補句|
|---|---|---|---|
|駕駛員半身，專注、成功、危機|characters/{id}-{focus,active,danger}.png|768² ×3／角色，透，待角色定案|Left-facing smiling space mechanic, purple hair, yellow flight jacket, brass goggles, identical eye position, focused / triumphant / alarmed.|
|普通敵機四階外殼|enemies/hull-{1,2,3,4}.png|256×160 ×4 透|Wide squat alien interceptor, side pods, violet / indigo / plum / red, blank dark central HP plate.|
|強化與特殊機差異裝甲|enemies/{enhanced,gold,armor,shield,regen,bomb}.png|256×160 ×6 透|Matching plated overlay, double fins / coin rim / heavy rivets / shield rim / repair cross / fuse, clear center.|
|眼窗與破損覆層|enemies/{eyes,cracked,critical}.png|256×160 ×3 透|Narrow yellow angry visor / chipped edge / broken outer corners, same hull registration.|
|敵機狀態角標|icons/{armor,shield,regen,bomb,burn,frozen,slow,gold}.png|96² ×8 透|Single bold badge, plate / shield / cross / fuse / flame / ice / snow / coin.|
|標準、速射、普通與造型副砲|cannons/{normal,rapid,sub,sub-skin}-{base,barrel}.png|256² ×8 透|Fixed yellow armored pivot housing or separate right-facing steel rotating barrel, no flash.|
|關閉砲位與甲板|cannons/{port,deck}.png|256×96 ×2 透|Sealed low dock or violet beveled mount with short hazard stripe.|
|彈體、短尾，優先程序|projectiles/{main,reflected,sub,heavy,charged,trail}.png|96² ×6 透|White core / cyan twin streak / diamond / dense slug / charged core / tapering trail.|
|開火、命中、反彈、貫穿、碎片|effects/{muzzle,hit,bounce,pierce,debris}.png|192² ×5 透|Short directional starburst / sharp impact / ricochet wedge / pierced lines / jagged steel chips.|
|特殊與進化效果|effects/{blast,chain,burn,arc,overload,frost,shatter,split,nova,plasma,fission}.png|384² ×11 透|Isolated radial comic explosion, linked burst, fire, electric arc, overload, ice mist, shards, fork, ice nova, plasma, nuclear split respectively.|
|四色能源珠|orbs/{leaf,flame,bolt,water}.png|256² ×4 透|Bright green veined leaf / red orange flame / angular yellow bolt / blue teardrop, single highlight, no enclosing circle.|
|強化標記、選取、消除、落地|orbs/{plus,select,pop,land}.png|256² ×4 透，plus 預留|Corner plus / lifted rim / broken radial ring / small landing ticks, clear center.|
|行星、斜向星雲|backgrounds/{planet,mist}.png|1024² ×2 透|Dim cropped planet on left / sparse diagonal muted navy nebula, no bright stars.|
|三層星點|backgrounds/{dust,star,streak}.svg|16×32 ×3 透，程序|Faint blue pinprick / small star / short vertical streak.|
|能力與選卡共用|icons/cards/{id}.png|128² ×30 透|One high-contrast ivory pictogram for the named ability, chunky silhouette, dark keyline, no frame.|
|艙體共用邊框與黃黑飾板|ui/{frame,rail,hazard,rivet}.svg|96² ×4 透，程序|Cut corner violet steel trim, side rail, short diagonal warning tape, recessed bolt.|
|頂欄等級框、經驗遮罩、槽、倍速、暫停|ui/{level,xp,slot,speed,pause}.svg|96² ×5 透，程序|Clipped instrument plate, segmented meter, recessed socket, yellow key, twin cream pause bars.|
|結算帶、角色空座、被動、倒數、珠槽|ui/{combo,empty-seat,passive,timer,socket}.svg|128² ×5 透，程序|Yellow slanted ribbon, vacant pilot helmet insignia, condition pip, time track, square inset socket.|
|其他頁共用面板、選卡、科技、零件、音量、紀錄|ui/{panel,card,tech,parts,audio,record}.svg|128² ×6 透，D6|Modular frame, upgrade plate, circuit, gear, speaker and medal. |

能力 id 取 game/catalog.mjs，每項獨立檔。bounce、pierce、count、damage、haste、choice、xp、finisher、critPower、speed、size、crit、lifetime、blast、chain、burn、lightning、overload、frost、shatter、split、momentum、accelerate、aim、heavy、charge、turret、nova、plasma、fission。

- 共用錨點為中心，透明邊約 5%，覆層共用母圖原點。機身適配 76×36 世界框，中央預留至少 60% 給動態 HP。砲管建議軸 (64,128)、口 (224,128)，主砲對應 32 世界單位。肖像右下對齊，帶寬約 25%，下緣不可跨珠盤。珠圖占格約 80%，圖標顯示 20–36 CSS px。框用切片或 CSS，數字與斜切填充獨立。
- 程序件為可選替換規格，無須先交圖。D1 使用 CSS、內嵌向量與既有像素暫圖。尚無外部原畫授權記錄。交圖時逐件附來源、作者、商用／修改授權、錨點、透明邊、顯示尺寸與版本。不得裁用定稿或打包未授權字型。
