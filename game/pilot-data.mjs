import {captain,stars,fleet} from './pilot-config.mjs';
export const pilotData = {
  "version": 1,
  "volleyGapSeconds": 0.12,
  "characters": {
    "R01": {
      "id": "R01",
      "passive": "floatingArray",
      "params": captain,
      "accent": "#FF7157",
      "portrait": "assets/portraits/R01.png",
      "icon": "assets/icons/R01.svg"
    },
    "R06": {
      "id": "R06",
      "passive": "starBarrage",
      "params": stars,
      "accent": "#53EDDC",
      "portrait": "assets/portraits/R06.png",
      "icon": "assets/icons/R06.svg"
    },
    "R11": {
      "id": "R11",
      "passive": "orbitalBeam",
      "params": {
        "maxBeams": 3,
        "multiplier": 1.5,
        "priority": "leftmost",
        "lanes": [
          [
            1,
            2
          ],
          [
            2,
            3
          ],
          [
            4,
            5
          ],
          [
            5,
            6
          ],
          [
            7,
            8
          ],
          [
            8,
            9
          ]
        ]
      },
      "accent": "#8FC9FF",
      "portrait": "assets/portraits/R11.png",
      "icon": "assets/icons/R11.svg"
    },
    "R16": {
      "id": "R16",
      "passive": "storeAndRelease",
      "params": {
        "cap": 5,
        "rounds": [
          0,
          1,
          2,
          3,
          4,
          7
        ]
      },
      "accent": "#FFBC42",
      "portrait": "assets/portraits/R16.png",
      "icon": "assets/icons/R16.svg"
    },
    "R25": {
      "id": "R25",
      "passive": "reassembly",
      "params": fleet,
      "accent": "#95EF74",
      "portrait": "assets/portraits/R25.png",
      "icon": "assets/icons/R25.svg"
    }
  }
};
export const pilotText = {
  "common": {
    "title": "選擇駕駛員",
    "hint": "選擇一位駕駛員，本局出擊後無法更換。",
    "start": "確認出擊",
    "locked": "尚未解鎖",
    "detail": "被動能力",
    "first": "首消指放手後第一波消除，不含天降。",
    "round": "一輪指主砲同時發射的整批砲彈。",
    "levelTitle": "砲塔升級",
    "levelHint": "從 {choices} 項中選擇 1 項",
    "unknown": "未指定駕駛員",
    "colors": {
      "red": "紅",
      "blue": "藍",
      "yellow": "黃",
      "green": "綠"
    },
    "abilities": {
      "blast": "爆裂",
      "frost": "冰霜",
      "lightning": "閃電",
      "split": "分裂",
      "chain": "連鎖爆裂",
      "shatter": "碎冰",
      "overload": "超載",
      "fission": "裂變"
    }
  },
  "R01": {
    "name": "緋紅艦長",
    "skill": "浮游砲陣列",
    "tagline": "累積紅組，展開兩翼火力。",
    "description": "首消紅珠累積火力，每組展開一階。集滿三組，八座浮游砲向敵陣發動全面轟炸。",
    "tip": "分開兩組紅珠可一次升兩階，天降紅珠不計。",
    "quote": "分開點火，一起引爆！",
    "portraitAlt": "紅髮艦長戴著火焰徽記軍帽，肩披金色肩章。",
    "hud": "紅組 {progress}/3",
    "detail": "累積 {progress} 組紅珠，浮游砲 {count} 座。",
    "messages": {"fire":"浮游砲就位","wide":"全面轟炸","miss":"等待紅組"}
  },
  "R06": {
    "name": "三連星",
    "skill": "無限彈幕",
    "tagline": "精準三連，星彈滿場反射。",
    "description": "首消恰好 3 組充一星，2 或 4 組充半星。滿三星解放彈幕，連續三手精準達標再強化開場。",
    "tip": "天降不影響星能。爆發中再首消 3 組可延長 3 秒，最多兩次。",
    "quote": "三、二、一，齊射！",
    "portraitAlt": "青髮駕駛員頭戴護目鏡，橘色飛行服上有三顆星。",
    "hud": "{stars}/3",
    "detail": "星能 {stars}/3，連續精準 {streak} 手。",
    "messages": {"hit":"星能充填","finish":"火力解放","miss":"等待星能"}
  },
  "R11": {
    "name": "軌道砲手",
    "skill": "軌道雷射",
    "tagline": "把同色珠排滿一整直行，指定戰場火線。",
    "description": "首消每排滿一條同色直行，對應區域就降下 1 道貫穿雷射，最多取左側 3 道。每架命中敵機受到主砲整輪傷害的 150%，同手重疊只算一次。",
    "tip": "最右兩欄有敵機逼近時，優先把珠盤第 6 直行排滿同色。",
    "quote": "座標鎖定，軌道砲就緒。",
    "portraitAlt": "銀白短髮的砲手配戴藍色瞄準鏡。",
    "hud": "光×{beams}",
    "detail": "本手發射 {beams} 道，命中 {targets} 架。",
    "messages": {
      "fire": "軌道雷射 ×{beams}",
      "empty": "該區沒有敵機",
      "miss": "同色珠須排滿直行 4 格"
    }
  },
  "R16": {
    "name": "蓄能者",
    "skill": "能量壓縮",
    "tagline": "先避開紅珠蓄能，滿五層再用紅珠打出七輪。",
    "description": "首消有消珠且沒有紅珠時，蓄能 1 層，最多 5 層。首消含紅珠就釋放全部能量，每層追加 1 輪，滿 5 層改為追加 7 輪。",
    "tip": "別等到敵機壓線才找紅珠。先留三顆紅珠，必要時可以提早放砲。",
    "quote": "壓力到頂，全數釋放！",
    "portraitAlt": "蓄著短鬍的工程師戴著橘色耳罩，穿著黃色裝甲。",
    "hud": "{charge}/5",
    "detail": "蓄能 {charge} 層。下次首消紅珠可追加 {rounds} 輪。",
    "messages": {
      "gain": "蓄能 {charge}/5",
      "full": "滿能 · 等待紅珠",
      "release": "能量釋放 ×{rounds}",
      "max": "滿能齊射 ×7",
      "empty": "尚未蓄能"
    }
  },
  "R25": {
    "name": "自適應 AI",
    "skill": "殘骸重組",
    "tagline": "集滿四色，將敵機編入友軍。",
    "description": "首消、天降都能收集顏色。跨手集滿四色，自動接管戰場，把擊破的敵機編入友軍。",
    "tip": "兩色重組 2 架，三色 5 架。四色接管 10 秒，最多 24 架。",
    "quote": "演算完成，載入新模組。",
    "portraitAlt": "白色裝甲的 AI 駕駛員，黑色面罩內亮著綠色雙眼。",
    "hud": "{colors}",
    "detail": "已收集 {colors}，友軍 {count} 架。",
    "messages": {"waiting":"等待消珠"}
  }
};
