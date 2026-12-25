const base={
  bounce:{name:'反彈',description:'命中磚塊後可額外反彈一次，撞牆與地板免費。新彈速度增加基礎值的 10%，最高 3600；存活時間增加一秒。',stat:'bounce',suffix:' 次'},
  pierce:{name:'貫穿',description:'命中磚塊後可再直線穿過一次。',stat:'pierce',suffix:' 次'},
  count:{maxRank:19,name:'多重射擊',description:'每輪增加一顆砲彈，單發傷害不變；整輪傷害增加起始整輪傷害的 100%。',stat:'count',suffix:' 顆'},
  damage:{name:'火力強化',description:'增加起始傷害的 50%。',stat:'damage',suffix:''},
  haste:{maxRank:22,name:'快速裝填',description:'發射冷卻變為目前的 85%，最低 0.10 秒。',stat:'cd',suffix:' 秒'},
  choice:{maxRank:2,name:'擴充選項',description:'從下一組起增加一個候選，仍只選一張。',stat:'choiceCount',suffix:' 項'},
  xp:{name:'經驗加成',description:'消珠經驗增加基礎值的 20%。',stat:'xpMultiplier',suffix:' 倍'},
  finisher:{name:'破甲尾擊',description:'最後一次直接命中傷害增加 30%。',stat:'finisher',suffix:' 倍'},
  size:{maxRank:10,name:'大口徑',description:'新彈半徑增加基礎值的 20%。',stat:'radius',suffix:' 單位'},
  crit:{name:'暴擊',description:'主彈暴擊率增加 10 個百分點，最高 100%；暴擊倍率增加 0.5。暴擊率滿級後仍可提升倍率。',stat:'crit',suffix:'%'},
  blast:{type:'special',maxRank:5,name:'爆裂彈',description:'主彈命中時對周圍其他磚造成範圍傷害。'},
  chain:{type:'special',maxRank:3,requires:{blast:1},name:'連鎖爆破',description:'爆炸擊破磚塊時延伸連鎖，每層傷害為上次的 60%。'},
  burn:{type:'special',maxRank:3,name:'燃燒彈',description:'主彈命中後每半秒造成燃燒傷害，共四次；刷新時保留較強傷害。'},
  lightning:{type:'special',maxRank:5,name:'閃電彈',description:'主彈命中後跳向 180 單位內最近的未訪問磚塊，每跳造成 45% 直擊傷害。'},
  overload:{type:'special',maxRank:3,requires:{lightning:1},name:'超載',description:'同一磚塊每累積三次電擊，追加第三次電擊來源的直擊傷害。'},
  frost:{type:'special',maxRank:5,name:'冰霜彈',description:'主彈命中每級減速 20%，持續 2 秒；期間累積三次命中凍結 1 秒。'},
  shatter:{type:'special',maxRank:3,requires:{frost:1},name:'碎冰',description:'主彈直接命中已凍結磚塊時，增加直擊傷害。'},
  split:{type:'special',maxRank:3,name:'分裂彈',description:'主彈首次命中向周圍均分射出子彈，每顆造成 35% 直擊傷害，存活 2 秒。'},
  momentum:{type:'special',maxRank:5,name:'動能累積',description:'每次對磚反彈後，增加後續直擊傷害。'},
  accelerate:{type:'special',maxRank:3,name:'加速反射',description:'對磚反彈後提高速度，最高為發射時的 3 倍。'},
  aim:{type:'special',maxRank:3,name:'精準彈射',description:'對磚反彈後朝最近的其他存活磚偏轉，避免重新指入原磚。'},
  heavy:{type:'special',maxRank:3,name:'重型砲彈',description:'主彈更大、更重，傷害提高但移動速度降低。'},
  charge:{type:'special',maxRank:3,name:'蓄力砲',description:'每第 5 輪整批主彈放大並提高傷害。'},
  turret:{type:'special',maxRank:2,name:'副砲台',description:'每座副砲每秒朝最危險的磚發射一顆副彈，傷害為基礎面板的 50%。'},
  nova:{type:'evolution',source:'frost',maxRank:1,requires:{frost:5,blast:3},name:'極寒新星',description:'保留冰霜彈，主彈引發的直接爆炸使存活受害者凍結 1 秒，不延長既有凍結。'},
  plasma:{type:'evolution',source:'lightning',maxRank:1,requires:{lightning:5,bounce:5},name:'電漿球',description:'保留閃電彈，主彈每 0.25 秒對 120 內最近磚塊造成 30% 面板傷害，不觸發超載。'},
  fission:{type:'evolution',source:'blast',maxRank:1,requires:{blast:5,split:3},name:'核分裂',description:'保留爆裂彈，每顆主彈首次直接爆炸額外產生 4 顆 25% 直擊傷害的子彈。'}
};
export const catalog=Object.freeze(Object.fromEntries(Object.entries(base).map(([id,card]) =>
  [id,Object.freeze({id,type:'base',maxRank:Infinity,requires:{},...card})]
)));
