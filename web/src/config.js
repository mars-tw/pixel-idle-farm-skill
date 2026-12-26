/* =========================================================================
 * config.js — Pixel Idle Farm 資料層（純資料，無副作用）
 * 所有作物、升級、訂單、遊戲常數都在這裡。改平衡只動這個檔。
 * 同時被 index.html（瀏覽器）與 scripts/test-economy.js（Node）載入。
 * ========================================================================= */

// ===== 遊戲常數 =====
const GAME = {
  saveKey: "pixel_idle_farm_save_v1",
  version: 1,
  startCoins: 16,
  startPlots: 6,
  maxPlots: 12,
  baseStorage: 30,
  offlineCapMs: 8 * 60 * 60 * 1000, // 離線收益上限 8 小時
  tickMs: 250,                       // 畫面更新間隔
  autosaveMs: 5000,                  // 自動存檔間隔
  orderSlots: 3,                     // 同時掛單數
  orderTtlMs: 30 * 60 * 1000,        // 訂單至少保留 30 分鐘，讓新手有時間完成首收
};

// ===== 作物 =====
// growMs 成長毫秒、seedCost 種子成本、yield 收成數量、sellValue 單位直售價、
// xp 每次收成 XP、unlockLevel 解鎖等級、spriteRow crop-growth.png 的列、
// emoji 後備圖示、color 後備色塊（土壤上作物色）
// R71（B-01 縮幅）：flavor＝圖鑑「祖母手札」一句話（祖母信件文風）。欄位契約一次定案：
// 沒有 flavor 的品項圖鑑不顯示手札列，後續輪次純資料補齊即可，不再動 UI。
const CROPS = {
  wheat:      { id: "wheat",      name: "小麥",   growMs: 15000,  seedCost: 1,  yield: 2, sellValue: 1,  xp: 1,  unlockLevel: 1, spriteRow: 0, icon: "crop_wheat", color: "#e3c567",
    flavor: "第一把小麥別急著賣，先捧起來聞聞看。曬過太陽的麥子，聞起來像剛收進來的棉被。" },
  carrot:     { id: "carrot",     name: "胡蘿蔔", growMs: 45000,  seedCost: 4,  yield: 3, sellValue: 3,  xp: 3,  unlockLevel: 2, spriteRow: 1, icon: "crop_carrot", color: "#f08a3c",
    flavor: "胡蘿蔔要慢慢拔，先左右搖一搖。急了就斷一半在土裡，你祖父斷過很多根。" },
  tomato:     { id: "tomato",     name: "番茄",   growMs: 120000, seedCost: 12, yield: 4, sellValue: 8,  xp: 8,  unlockLevel: 3, spriteRow: 2, icon: "crop_tomato", color: "#e0473b",
    flavor: "最紅的那顆番茄，留給路過的孩子。他們在田邊看好幾天了。" },
  strawberry: { id: "strawberry", name: "草莓",   growMs: 300000, seedCost: 30, yield: 5, sellValue: 22, xp: 18, unlockLevel: 4, spriteRow: 3, icon: "crop_strawberry", color: "#e23e57",
    flavor: "草莓很嬌氣，摘的人可不行。趁早上露水還在，彎腰去摘，最甜。" },
  corn:       { id: "corn",       name: "玉米",   growMs: 210000, seedCost: 20, yield: 4, sellValue: 12, xp: 12, unlockLevel: 4, spriteRow: 4, icon: "crop_corn", color: "#f0c84a", season: "夏",
    flavor: "夏天打過雷，玉米就長得特別快。你祖父不信，後來每次打雷都跑去量。" },
  pumpkin:    { id: "pumpkin",    name: "南瓜",   growMs: 900000, seedCost: 85, yield: 3, sellValue: 80, xp: 55, unlockLevel: 5, spriteRow: 5, icon: "crop_pumpkin", color: "#e8821e" },
  radish:      { id: "radish",     name: "櫻桃蘿蔔", growMs: 90000, seedCost: 10, yield: 4, sellValue: 5, xp: 6, unlockLevel: 5, icon: "crop_radish", color: "#d94b58", season: "春", sheet: "crops4" },
  bell_pepper: { id: "bell_pepper", name: "甜椒", growMs: 360000, seedCost: 38, yield: 4, sellValue: 24, xp: 22, unlockLevel: 5, icon: "crop_bell_pepper", color: "#4fae55", season: "夏", sheet: "crops2" },
  potato:      { id: "potato",      name: "馬鈴薯", growMs: 480000, seedCost: 45, yield: 5, sellValue: 22, xp: 28, unlockLevel: 6, icon: "crop_potato", color: "#b9834b", season: "春", sheet: "crops2" },
  sunflower:   { id: "sunflower",   name: "向日葵", growMs: 420000, seedCost: 48, yield: 3, sellValue: 26, xp: 26, orderXp: 40, unlockLevel: 6, icon: "crop_sunflower", color: "#e0a72a", season: "夏", sheet: "crops4" },
  grapes:      { id: "grapes",      name: "葡萄", growMs: 720000, seedCost: 72, yield: 4, sellValue: 55, xp: 42, unlockLevel: 7, icon: "crop_grapes", color: "#7c4aa6", season: "秋", sheet: "crops2" },
  melon:       { id: "melon",       name: "溫室甜瓜", growMs: 840000, seedCost: 90, yield: 3, sellValue: 90, xp: 58, unlockLevel: 8, icon: "crop_melon", color: "#8fcf6a", season: "冬", sheet: "crops2" },
  pea:          { id: "pea",         name: "豌豆", growMs: 540000, seedCost: 54, yield: 5, sellValue: 28, xp: 32, unlockLevel: 6, icon: "crop_pea", color: "#55b95d", season: "春", sheet: "crops3" },
  sweet_potato: { id: "sweet_potato", name: "地瓜", growMs: 660000, seedCost: 68, yield: 4, sellValue: 48, xp: 40, unlockLevel: 7, icon: "crop_sweet_potato", color: "#c46a3a", season: "秋", sheet: "crops3" },
  winter_kale:  { id: "winter_kale", name: "冬羽甘藍", growMs: 780000, seedCost: 84, yield: 4, sellValue: 64, xp: 52, unlockLevel: 8, icon: "crop_winter_kale", color: "#4f9f83", season: "冬", sheet: "crops3" },
};
const CROP_SHEET = { cols: 5, rows: 6, stages: 5 }; // crop-growth.png 版面

// R71（B-03 第二 commit）：broadcast＝換季時的「晨光鎮廣播」一句話，
// 換季 toast 與離線摘要（有 seasonsAdvanced 時）共用；純文案，可整段回退。
const SEASONS = [
  { id: "春", name: "春季", icon: "season_spring", broadcast: "晨光鎮廣播：喂，喂，有聲音喔？春天到了，種子拿出來曬一曬，棉被也順便。" },
  { id: "夏", name: "夏季", icon: "season_summer", broadcast: "晨光鎮廣播：夏天到了，田要澆水，人也要喝水。誰的斗笠掉在橋上，來鎮公所領。" },
  { id: "秋", name: "秋季", icon: "season_autumn", broadcast: "晨光鎮廣播：秋天到了，收成要記帳。不要像我，去年寫在手上，洗手就沒了。" },
  { id: "冬", name: "冬季", icon: "season_winter", broadcast: "晨光鎮廣播：冬天到了，老農班伯的湯鍋搬出來了。不用排隊，自己帶碗。" },
];
const SEASON_DURATION_MS = 20 * 60 * 1000;
const SEASON_UNLOCK_LEVEL = 6;
const SEASON_ORDER_BIAS = {
  春: {
    id: "spring_pea_market",
    name: "豌豆芽市",
    icon: "season_spring",
    preferredItems: ["pea", "radish", "river_mint", "potato"],
    weight: 4,
    toast: "春季市集「豌豆芽市」偏好豌豆、櫻桃蘿蔔與溪畔薄荷。",
  },
  夏: {
    id: "summer_river_pepper_week",
    name: "河岸甜椒週",
    icon: "season_summer",
    preferredItems: ["bell_pepper", "sunflower", "amber_resin", "corn"],
    weight: 4,
    toast: "夏季市集「河岸甜椒週」偏好甜椒、向日葵與河岸貨。",
  },
  秋: {
    id: "autumn_grape_chestnut_bundle",
    name: "葡萄栗子合單",
    icon: "season_autumn",
    preferredItems: ["grapes", "forest_chestnut", "sweet_potato", "wild_berry"],
    weight: 4,
    toast: "秋季市集「葡萄栗子合單」偏好葡萄、栗子與地瓜。",
  },
  冬: {
    id: "winter_frost_leaf_hotpot",
    name: "霜葉鍋物",
    icon: "season_winter",
    preferredItems: ["winter_kale", "frost_cherry", "potato", "mooncap_spore"],
    weight: 4,
    toast: "冬季市集「霜葉鍋物」偏好冬羽甘藍、霜櫻果與暖鍋食材。",
  },
};
const SEASON_EVENTS = {
  spring_seed_swap: {
    id: "spring_seed_swap",
    season: "春",
    name: "春播交換",
    icon: "sprout",
    desc: "拿早春小麥跟鎮民換一張豌豆播種貼紙，當作今年第一輪播種的紀念。",
    requires: { wheat: 5 },
    reward: { xp: 8, collectible: "spring_seed_swap_sticker" },
    actionLabel: "交換小麥",
    done: "春播交換完成，豌豆芽市的第一張貼紙收進圖鑑。",
  },
  summer_well_bless: {
    id: "summer_well_bless",
    season: "夏",
    name: "夏井祈願",
    icon: "rainwater",
    desc: "到井邊打水，把田裡的乾土全部澆過一輪。",
    reward: { xp: 4, waterAll: true, collectible: "summer_well_charm" },
    actionLabel: "汲水祈願",
    station: "well",
    done: "夏井祈願完成，水桶旁多了一枚小井繩結。",
  },
  autumn_share_basket: {
    id: "autumn_share_basket",
    season: "秋",
    name: "秋收分籃",
    icon: "basket",
    desc: "分一籃秋季作物給鎮上的孩子，圖圖說名牌由他負責寫。",
    requiresSeasonCrop: 3,
    reward: { coins: 12, xp: 4, collectible: "autumn_share_label" },
    actionLabel: "分出秋籃",
    done: "秋收分籃完成，圖圖替籃子綁上名牌，字有一點歪。",
  },
  winter_hearth_soup: {
    id: "winter_hearth_soup",
    season: "冬",
    name: "冬灶湯",
    icon: "dish_bamber_rain_soup",
    desc: "交一份冬羽甘藍或兩份馬鈴薯，老農班伯那鍋湯就差這一味。",
    requiresAny: { winter_kale: 1, potato: 2 },
    reward: { xp: 7, collectible: "winter_soup_note" },
    actionLabel: "添料入鍋",
    done: "冬灶湯完成，老農班伯舀了一碗給你，順手塞來一張小紙條。",
  },
};

// ===== 等級曲線（累計 XP 門檻）=====
// 解鎖節奏對齊 game-design：碼表 lv2 約 20 秒、lv5 約 8 分鐘內可達
const LEVEL_XP = [0, 8, 30, 90, 220, 480, 900, 1600, 2700, 4300];
function levelFromXp(xp) {
  let lv = 1;
  for (let i = 0; i < LEVEL_XP.length; i++) if (xp >= LEVEL_XP[i]) lv = i + 1;
  return lv;
}
function xpForLevel(level) { return LEVEL_XP[level - 1] != null ? LEVEL_XP[level - 1] : Infinity; }

// ===== 升級（5 種，每種多級，cost 累進）=====
// effect 由 game.js 解讀：plotCount 加農地、growthSpeed 乘成長時間、
// sellBonus 加直售/訂單金、storageLevel 加倉容、helperLevel 解鎖自動收成
const UPGRADES = {
  plotCount: {
    name: "開墾農地", icon: "plant", desc: "增加可種植的農地格數",
    levels: [
      { cost: 25,   value: 8 },
      { cost: 140,  value: 10 },
      { cost: 420,  value: 12 },
    ],
  },
  growthSpeed: {
    name: "肥沃土壤", icon: "fertile_soil", desc: "所有作物成長更快",
    levels: [
      { cost: 50,   value: 0.9 },   // 成長時間 ×0.9
      { cost: 220,  value: 0.8 },
      { cost: 650,  value: 0.7 },
      { cost: 1800, value: 0.6 },
      { cost: 4200, value: 0.52 },
    ],
  },
  sellBonus: {
    name: "市集人脈", icon: "stall", desc: "賣出與訂單收益提升",
    levels: [
      { cost: 80,   value: 0.15 },  // +15%
      { cost: 260,  value: 0.30 },
      { cost: 720,  value: 0.50 },
      { cost: 2000, value: 0.80 },
      { cost: 4800, value: 1.05 },
    ],
  },
  storageLevel: {
    name: "擴建穀倉", icon: "barn_up", desc: "提高倉庫容量上限",
    levels: [
      { cost: 50,   value: 40 },    // 容量 base+40 → 70
      { cost: 180,  value: 90 },
      { cost: 520,  value: 160 },
      { cost: 1400, value: 280 },
    ],
  },
  helperLevel: {
    name: "稻草人幫手", icon: "scarecrow", desc: "自動收成成熟作物（離線也運作）",
    levels: [
      { cost: 300,  value: { autoHarvest: true, autoPlant: false } },
      { cost: 1200, value: { autoHarvest: true, autoPlant: true } }, // 進階：自動補種
    ],
  },
};
const UPGRADE_ORDER = ["plotCount", "growthSpeed", "sellBonus", "storageLevel", "helperLevel"];

// ===== 訂單設定 =====
// 訂單由已解鎖作物組成，獎金 = 作物直售總值 × payMultiplier（依稀有度）
const ORDER_RARITY = {
  common:   { label: "一般", payMult: 1.35, xpMult: 1.0, weight: 60, color: "#9aa7b4" },
  good:     { label: "優質", payMult: 1.7,  xpMult: 1.4, weight: 30, color: "#3b9ae0" },
  premium:  { label: "高級", payMult: 2.2,  xpMult: 1.9, weight: 10, color: "#b06ae0" },
  festival: { label: "豐年祭", payMult: 2.8, xpMult: 2.3, weight: 5, color: "#d88b2a" },
};
const ORDER_STREAK_BONUS = 0.05; // 每連續完成一單，獎金 +5%（上限見 game.js）
const ORDER_STREAK_CAP = 1.0;    // 連單獎金上限 +100%

// ===== 天氣（tier 5 解鎖，retention）=====
const WEATHER = {
  clear: { id: "clear", name: "晴朗", icon: "weather_clear", growthMul: 1.0,  sellMul: 1.0 },
  rain:  { id: "rain",  name: "降雨", icon: "weather_rain", growthMul: 0.7,  sellMul: 1.0 },  // 成長加速
  sunny: { id: "sunny", name: "豔陽", icon: "weather_sunny", growthMul: 1.0,  sellMul: 1.25 }, // 售價提升
  windy: { id: "windy", name: "微風", icon: "weather_windy", growthMul: 0.9,  sellMul: 1.05 }, // 小幅成長與售價加成
  fog:   { id: "fog",   name: "晨霧", icon: "weather_fog", growthMul: 1.15, sellMul: 1.10 }, // 成長稍慢、售價稍高
  snow:  { id: "snow",  name: "降雪", icon: "weather_snow", growthMul: 1.25, sellMul: 1.18 }, // 成長放慢、冬季貨價較高
  storm: { id: "storm", name: "暴風雨", icon: "weather_storm", growthMul: 0.82, sellMul: 0.95 }, // 小幅加速但市集人流變少
};
const WEATHER_UNLOCK_LEVEL = 5;
const WEATHER_DURATION_MS = 10 * 60 * 1000; // 每段天氣 10 分鐘

// ===== 成就（永久微加成，非必要）=====
const ACHIEVEMENTS = {
  firstHarvest: { name: "第一桶金", desc: "完成第一次收成", icon: "sprout" },
  order10:      { name: "可靠農戶", desc: "完成 10 筆訂單", icon: "orders" },
  coins1k:      { name: "小富農",   desc: "累計賺得 1000 金幣", icon: "coin" },
  allCrops:     { name: "全作物大師", desc: "解鎖全部作物", icon: "trophy" },
  duckKeeper:   { name: "鴨舍新聲", desc: "收集任一品質的鴨蛋", icon: "animal_duck" },
  seasonalTable:{ name: "四季餐桌", desc: "收成四種季節作物", icon: "banquet" },
  festivalDeal: { name: "豐年祭供應商", desc: "完成一張豐年祭訂單", icon: "lantern" },
  letterKeeper: { name: "信箋守護者", desc: "讀完祖母留下的八封季節信", icon: "mailbox" },
  neighborLetters: { name: "四鄰來信", desc: "讀完鎮長葛瑞、蘿拉、老農班伯與圖圖的鎮民附箋", icon: "letter", noBonus: true },
  fullPantry:   { name: "滿滿食物櫃", desc: "每一種作物都至少收成一次", icon: "basket" },
  stallOwner:   { name: "四季攤主", desc: "興建豐年祭小攤", icon: "stall" },
};

// ===== MVP2：動物產品（可賣、可入訂單，與作物同存 storage.items）=====
// Stage 7：每種產品分 normal/good/premium 三級品質，由收集當下的動物親密度決定。
// itemId 命名：normal 用原始 id（如 egg），good/premium 加後綴（egg_good/egg_premium）。
const QUALITY_TIERS = ["normal", "good", "premium"];
const QUALITY_SELL_MUL = { normal: 1, good: 1.6, premium: 2.6 };
const QUALITY_LABEL = { normal: "", good: "優質", premium: "頂級" };
function buildProducts() {
  const base = {
    egg:   { name: "雞蛋", icon: "item_egg", sellValue: 6,  source: "chicken" },
    milk:  { name: "牛奶", icon: "item_milk", sellValue: 18, source: "cow" },
    wool:  { name: "羊毛", icon: "item_wool", sellValue: 24, source: "sheep" },
    honey: { name: "蜂蜜", icon: "item_honey", sellValue: 15, source: "bee" },
    duck_egg: { name: "鴨蛋", icon: "item_duck_egg", sellValue: 9, source: "duck", qualitySheet: "product_quality_duck" },
  };
  const out = {};
  for (const bid of Object.keys(base)) {
    const b = base[bid];
    for (const q of QUALITY_TIERS) {
      const id = q === "normal" ? bid : bid + "_" + q;
      out[id] = { id, name: QUALITY_LABEL[q] + b.name, icon: b.icon, source: b.source,
        sellValue: Math.round(b.sellValue * QUALITY_SELL_MUL[q]), baseProduct: bid, quality: q };
      if (b.qualitySheet) out[id].qualitySheet = b.qualitySheet;
    }
  }
  return out;
}
const PRODUCTS = buildProducts();

// ===== Stage 12: East Forest forage, stored as items so orders/NPC requests can reuse it. =====
const FORAGE_ITEMS = {
  // R71（B-01）：flavor 契約同 CROPS——祖母手札一句話，無 flavor 則圖鑑不顯示手札列。
  forest_herb:   { id: "forest_herb",   name: "東林藥草", icon: "item_forest_herb", sellValue: 4, region: "east",
    flavor: "橋那邊的藥草，傍晚再去採。葉子背面摸起來涼涼的，那種最好。" },
  glow_mushroom: { id: "glow_mushroom", name: "螢光菇",   icon: "item_glow_mushroom", sellValue: 5, region: "east",
    flavor: "螢光菇晚上會亮，我有一次迷路，就是靠它走回來的。摘之前，先跟它說聲謝謝。" },
  wild_berry:    { id: "wild_berry",    name: "東林野莓", icon: "item_wild_berry", sellValue: 6, region: "east", season: "秋",
    flavor: "最甜的野莓都長在最刺的那叢。手會被刺到，我還是每年都去，因為真的好吃。" },
  river_mint:    { id: "river_mint",    name: "溪畔薄荷", icon: "item_river_mint", sellValue: 7, region: "east", season: "春" },
  fallen_branch: { id: "fallen_branch", name: "木枝", icon: "item_fallen_branch", sellValue: 2, region: "farm",
    flavor: "田埂邊的乾樹枝別踢開，撿起來。籬笆破了、椅腳短了，都用得上。" },
  mooncap_spore: { id: "mooncap_spore", name: "月帽菇孢", icon: "item_mooncap_spore", sellValue: 18, region: "east_deep", season: "冬" },
  amber_resin:   { id: "amber_resin",   name: "古樹琥珀脂", icon: "item_amber_resin", sellValue: 24, region: "east_deep", season: "夏" },
  forest_chestnut: { id: "forest_chestnut", name: "東林栗子", icon: "item_forest_chestnut", sellValue: 20, region: "east_deep", season: "秋" },
  frost_cherry:    { id: "frost_cherry",    name: "霜櫻果", icon: "item_frost_cherry", sellValue: 28, region: "east_deep", season: "冬" },
};
const FORAGE_NODE_COOLDOWN_MS = 10 * 60 * 1000;
const EAST_DEEP_FORAGE_COOLDOWN_MS = 30 * 60 * 1000;
const FORAGE_NODES = [
  { id: "farm_berry_patch", itemId: "wild_berry", x: 6, y: 8, yield: 1, name: "田邊野莓", starter: true,
    desc: "農場邊就能找到的一小叢野莓。", cooldownMs: FORAGE_NODE_COOLDOWN_MS },
  { id: "farm_branch_pile", itemId: "fallen_branch", x: 9, y: 8, yield: 1, name: "落葉木枝", starter: true,
    desc: "風吹落的乾木枝，隨手就能撿進背包。", cooldownMs: FORAGE_NODE_COOLDOWN_MS },
  { id: "east_herb_patch", itemId: "forest_herb", x: 18, y: 5, yield: 1, name: "東林藥草叢",
    desc: "橋後林地才長得好的清香藥草。", cooldownMs: FORAGE_NODE_COOLDOWN_MS },
  { id: "east_mushroom_log", itemId: "glow_mushroom", x: 21, y: 4, yield: 1, name: "螢光菇木",
    desc: "靠近古樹根部的微光菇蕈。", cooldownMs: FORAGE_NODE_COOLDOWN_MS },
  { id: "east_berry_thicket", itemId: "wild_berry", x: 18, y: 7, yield: 1, name: "東林野莓叢",
    desc: "秋天最甜的灌木野莓，適合做小點心。", cooldownMs: FORAGE_NODE_COOLDOWN_MS },
  { id: "east_mint_spring", itemId: "river_mint", x: 20, y: 6, yield: 1, name: "溪畔薄荷",
    desc: "靠近濕潤溪岸的清涼香草。", cooldownMs: FORAGE_NODE_COOLDOWN_MS },
  { id: "deep_mooncap_ring", itemId: "mooncap_spore", x: 20, y: 9, yield: 1, name: "月帽菇環",
    desc: "東林深處夜色較重的菇環，恢復很慢。", cooldownMs: EAST_DEEP_FORAGE_COOLDOWN_MS, requiresFlag: "eastDeepUnlocked" },
  { id: "deep_amber_root", itemId: "amber_resin", x: 21, y: 10, yield: 1, name: "古樹琥珀根",
    desc: "老樹根部滲出的琥珀色樹脂，少量即可入委託。", cooldownMs: EAST_DEEP_FORAGE_COOLDOWN_MS, requiresFlag: "eastDeepUnlocked" },
  { id: "deep_chestnut_bush", itemId: "forest_chestnut", x: 20, y: 8, yield: 1, name: "東林栗木叢",
    desc: "深處草地旁的秋栗，殼厚但香氣足。", cooldownMs: EAST_DEEP_FORAGE_COOLDOWN_MS, requiresFlag: "eastDeepUnlocked" },
  { id: "deep_frost_cherry", itemId: "frost_cherry", x: 19, y: 10, yield: 1, name: "霜櫻果叢",
    desc: "冬霜後才轉甜的小果，採收後要慢慢恢復。", cooldownMs: EAST_DEEP_FORAGE_COOLDOWN_MS, requiresFlag: "eastDeepUnlocked" },
];
const EAST_FORAGE_REPORT = {
  npcId: "merchant",
  wants: { forest_herb: 1, glow_mushroom: 1 },
  rewardCoins: 18,
  rewardXp: 6,
  offer: "東林的新貨喔？先登記再說。藥草和螢光菇各帶一份來，我幫你開鎮民委託，登記不收錢。",
  done: "這批可以喔！我連怎麼開價都想好了。以後東林採的東西，我一起放進委託清單。",
};
const EAST_DEEP_UNLOCK_COST = { coins: 90, wood: 4, stone: 2 };
const COLLECTIBLES = {
  east_deep_rubbing: {
    id: "east_deep_rubbing",
    name: "東林年輪拓印",
    icon: "rubbing",
    source: "解鎖東林深處",
    desc: "古樹根旁留下的年輪拓印，只作收藏紀錄，不產生收益。",
  },
  festival_lantern: {
    id: "festival_lantern",
    name: "豐年祭小燈籠",
    icon: "lantern",
    source: "完成豐年祭訂單",
    desc: "豐年祭攤位上的那顆小燈籠。四季的東西你都交得出來，這顆就歸你了。",
  },
  grandma_hat: {
    id: "grandma_hat",
    name: "祖母的草帽",
    icon: "hat",
    source: "讀完祖母的動物照護信",
    desc: "帽緣補過，針腳歪歪的。她蹲在田埂上看小雞的時候，戴的就是這一頂。",
  },
  seed_pouch: {
    id: "seed_pouch",
    name: "手縫種子袋",
    icon: "pouch",
    source: "寫下給祖母的回信",
    desc: "祖母的舊布袋，補過兩次。你把新種子裝進去，它又有事做了。",
  },
  spring_seed_swap_sticker: {
    id: "spring_seed_swap_sticker",
    name: "春播交換貼紙",
    icon: "sticker",
    source: "完成春播交換",
    desc: "豌豆芽市的小貼紙，只記錄第一輪春播，不提供收益加成。",
  },
  summer_well_charm: {
    id: "summer_well_charm",
    name: "夏井繩結",
    icon: "charm",
    source: "完成夏井祈願",
    desc: "綁在井桶上的小繩結。夏天看到它，就會想起水要先留給田。",
  },
  autumn_share_label: {
    id: "autumn_share_label",
    name: "秋籃姓名牌",
    icon: "nametag",
    source: "完成秋收分籃",
    desc: "圖圖寫的小名牌，有一個字寫反了。他說這樣才認得出是他寫的。",
  },
  winter_soup_note: {
    id: "winter_soup_note",
    name: "冬灶湯短箋",
    icon: "soup_note",
    source: "完成冬灶湯",
    desc: "老農班伯夾在照護筆記裡的小紙條，上面寫著「湯要喝完」。只作故事收藏。",
  },
};

// ===== Stage 7：動物照護（餵食/澆水/梳理 → 親密度 → 產物品質）=====
// 親密度 0-100，「已收藏值 + 距上次照護的時間衰減」推導，不用 tick 模擬（跟作物成長同一套哲學）。
const AFFINITY_MAX = 100;
const AFFINITY_DECAY_PER_HOUR = 6;                 // 沒照護時，每小時衰減多少
const AFFINITY_HAPPY_THRESHOLD = 70;                // 達到「開心」狀態，UI 顯示 happy、掉 premium
const AFFINITY_GOOD_THRESHOLD = 35;                 // 達到 good 品質門檻
const CARE_GAIN = { feed: 22, water: 16, groom: 18 }; // 各照護動作的親密度增量
const CARE_COOLDOWN_MS = 20 * 1000;                 // 澆水/梳理（免費動作）冷卻，避免瘋狂點擊瞬間衝滿
const STATUS_STALE_MS = 3 * 60 * 1000;              // 超過此時間沒做某動作 → UI 顯示對應提示圖示
// 統一查作物或產品的賣價/名稱/圖示（訂單與倉庫共用）
function getItemDef(id) { return CROPS[id] || PRODUCTS[id] || FORAGE_ITEMS[id] || null; }
function itemSellValue(id) { const d = getItemDef(id); return d ? d.sellValue : 0; }

// ===== MVP2：建材（清障礙取得，用於蓋建築/加成；存 state.materials）=====
const MATERIALS = {
  wood:    { id: "wood",    name: "木料", icon: "wood" },
  stone:   { id: "stone",   name: "石材", icon: "stone" },
  compost: { id: "compost", name: "堆肥", icon: "compost" },
  feather: { id: "feather", name: "烏鴉羽毛", icon: "feather" },
  rainwater:{ id: "rainwater", name: "雨水", icon: "rainwater" },
};

// ===== MVP2：地形（地圖磚規則，非裝飾）=====
const TERRAIN = {
  grass: { id: "grass", name: "草地", buildable: true,  walkable: true,  desc: "可興建建築" },
  soil:  { id: "soil",  name: "農土", buildable: false, walkable: true,  desc: "作物耕地（在上方農場種植）" },
  water: { id: "water", name: "水域", buildable: false, walkable: false, desc: "需架橋才能跨越/使用" },
  path:  { id: "path",  name: "步道", buildable: false, walkable: true,  desc: "加速移動與動作" },
};

// ===== MVP2：障礙物（可清除 → 取建材 + 釋出草地）=====
const OBSTACLES = {
  rock:  { id: "rock",  name: "巨石", icon: "stone", clearCost: 12, grants: { stone: 2 },   tall: false, desc: "清掉可以拿石材，也空出一塊草地" },
  stump: { id: "stump", name: "樹樁", icon: "stump", clearCost: 8,  grants: { wood: 2 },    tall: false, desc: "清掉可以拿木料，也空出一塊草地" },
  bush:  { id: "bush",  name: "灌木", icon: "bush", clearCost: 10, grants: { compost: 3 }, tall: false, desc: "清掉可以拿堆肥，也空出一塊草地" },
  tree:  { id: "tree",  name: "大樹", icon: "tree", clearCost: 18, grants: { wood: 4 },    tall: true,  desc: "長得高，會擋住後面；清掉可以拿木料，也空出一塊草地" },
};

// ===== MVP2：建築（生產模組，蓋在草地，影響經濟/進度）=====
// R74：levels 沿用全域升級的逐級資料風格；第 1 筆同時是建造成本與 Lv1 效果，
// 後續每筆是升到該級的成本與「該級完整效果」（不是與前級相加）。
// Lv2 金幣約為建造價 1.8～2.7 倍，Lv3 再為 Lv2 的 2.2～3 倍，並持續吃對應建材；
// 三段封頂避免瞬間無限升級，前期仍保留一個可企及的首次強化目標。
const BUILDINGS = {
  compostHeap: { id: "compostHeap", name: "堆肥場", icon: "build_compostHeap", unlockLevel: 1,
                 levels: [
                   { cost: { coins: 12 }, effect: { growthAura: 0.90 }, effectLabel: "作物成長時間 ×0.90" },
                   { cost: { coins: 160, compost: 5 }, effect: { growthAura: 0.84 }, effectLabel: "作物成長時間 ×0.84" },
                   { cost: { coins: 480, compost: 9 }, effect: { growthAura: 0.78 }, effectLabel: "作物成長時間 ×0.78" },
                 ],
                 maxCount: 1,
                 desc: "Lv1 作物成長時間 ×0.90（全場，最多 1 座生效）" },
  silo:        { id: "silo", name: "筒倉", icon: "build_silo", unlockLevel: 3,
                 levels: [
                   { cost: { coins: 180, stone: 4 }, effect: { storageBonus: 90 }, effectLabel: "倉庫容量 +90" },
                   { cost: { coins: 360, stone: 7 }, effect: { storageBonus: 170 }, effectLabel: "倉庫容量 +170" },
                   { cost: { coins: 980, stone: 12 }, effect: { storageBonus: 300 }, effectLabel: "倉庫容量 +300" },
                 ],
                 maxCount: 1,
                 desc: "Lv1 倉庫容量 +90（最多 1 座生效）" },
  chickenCoop: { id: "chickenCoop", name: "雞舍", icon: "build_chickenCoop", unlockLevel: 3,
                 levels: [
                   { cost: { coins: 140, wood: 4 }, effect: { unlockAnimal: ["chicken"], capacity: 3 }, effectLabel: "可住 3 隻雞" },
                   { cost: { coins: 320, wood: 7 }, effect: { unlockAnimal: ["chicken"], capacity: 4 }, effectLabel: "可住 4 隻雞" },
                   { cost: { coins: 820, wood: 12 }, effect: { unlockAnimal: ["chicken"], capacity: 5 }, effectLabel: "可住 5 隻雞" },
                 ],
                 maxCount: 2,
                 desc: "解鎖雞，生產雞蛋（Lv1 每座 3 隻；全場最多 2 座）" },
  barn:        { id: "barn", name: "畜舍", icon: "build_barn", unlockLevel: 5,
                 levels: [
                   { cost: { coins: 420, wood: 10, stone: 4 }, effect: { unlockAnimal: ["cow", "sheep"], capacity: 4 }, effectLabel: "可住 4 隻牛羊" },
                   { cost: { coins: 760, wood: 14, stone: 6 }, effect: { unlockAnimal: ["cow", "sheep"], capacity: 5 }, effectLabel: "可住 5 隻牛羊" },
                   { cost: { coins: 1800, wood: 22, stone: 10 }, effect: { unlockAnimal: ["cow", "sheep"], capacity: 6 }, effectLabel: "可住 6 隻牛羊" },
                 ],
                 maxCount: 2,
                 desc: "解鎖牛與羊（Lv1 每座 4 隻；全場最多 2 座）" },
  beeBox:      { id: "beeBox", name: "蜂箱", icon: "build_beeBox", unlockLevel: 6,
                 levels: [
                   { cost: { coins: 320, wood: 6 }, effect: { unlockAnimal: ["bee"], capacity: 2, growthAura: 0.92 }, effectLabel: "可住 2 群蜂・成長 ×0.92" },
                   { cost: { coins: 680, wood: 10, compost: 4 }, effect: { unlockAnimal: ["bee"], capacity: 3, growthAura: 0.88 }, effectLabel: "可住 3 群蜂・成長 ×0.88" },
                   { cost: { coins: 1540, wood: 18, compost: 8 }, effect: { unlockAnimal: ["bee"], capacity: 4, growthAura: 0.84 }, effectLabel: "可住 4 群蜂・成長 ×0.84" },
                 ],
                 maxCount: 1,
                 desc: "Lv1 產蜂蜜 + 作物成長 ×0.92（最多 1 座生效）" },
  duckPen:     { id: "duckPen", name: "鴨舍", icon: "build_duckPen", unlockLevel: 6,
                 levels: [
                   { cost: { coins: 380, wood: 8, stone: 2 }, effect: { unlockAnimal: ["duck"], capacity: 3 }, effectLabel: "可住 3 隻鴨" },
                   { cost: { coins: 720, wood: 12, stone: 4 }, effect: { unlockAnimal: ["duck"], capacity: 4 }, effectLabel: "可住 4 隻鴨" },
                   { cost: { coins: 1580, wood: 20, stone: 8 }, effect: { unlockAnimal: ["duck"], capacity: 5 }, effectLabel: "可住 5 隻鴨" },
                 ],
                 maxCount: 1,
                 desc: "解鎖鴨，生產鴨蛋（Lv1 每座 3 隻；全場最多 1 座）" },
  memory_garden: { id: "memory_garden", name: "祖母花圃", icon: "build_memory_garden", unlockLevel: 4,
                 levels: [
                   { cost: { wood: 6, compost: 4 }, effect: { orderXpBonus: 0.05, mailFlavor: true }, effectLabel: "訂單 XP +5%" },
                   { cost: { coins: 240, wood: 10, compost: 7 }, effect: { orderXpBonus: 0.08, mailFlavor: true }, effectLabel: "訂單 XP +8%" },
                   { cost: { coins: 720, wood: 18, compost: 12 }, effect: { orderXpBonus: 0.12, mailFlavor: true }, effectLabel: "訂單 XP +12%" },
                 ],
                 maxCount: 1,
                 desc: "Lv1 訂單 XP +5%，並解鎖一封花圃短箋（最多 1 座）" },
  greenhouse:  { id: "greenhouse", name: "溫室", icon: "build_greenhouse", unlockLevel: 8,
                 levels: [
                   { cost: { coins: 760, wood: 10, stone: 6 }, effect: { growthAura: 0.88 }, effectLabel: "作物成長時間 ×0.88" },
                   { cost: { coins: 1500, wood: 18, stone: 10 }, effect: { growthAura: 0.82 }, effectLabel: "作物成長時間 ×0.82" },
                   { cost: { coins: 3400, wood: 28, stone: 18 }, effect: { growthAura: 0.76 }, effectLabel: "作物成長時間 ×0.76" },
                 ],
                 maxCount: 1,
                 desc: "Lv1 全年控溫，作物成長時間 ×0.88（最多 1 座生效）" },
  festival_stall: { id: "festival_stall", name: "豐年祭小攤", icon: "build_festival_stall", unlockLevel: 7,
                 levels: [
                   { cost: { coins: 620, wood: 8, stone: 4 }, effect: { seasonalSellBonus: 0.15 }, effectLabel: "當季作物直售 +15%" },
                   { cost: { coins: 1300, wood: 14, stone: 7 }, effect: { seasonalSellBonus: 0.24 }, effectLabel: "當季作物直售 +24%" },
                   { cost: { coins: 3000, wood: 24, stone: 12 }, effect: { seasonalSellBonus: 0.35 }, effectLabel: "當季作物直售 +35%" },
                 ],
                 maxCount: 1,
                 desc: "Lv1 當季作物直售額外 +15%（最多 1 座生效）" },
  // R66B（第 5 項）：Lv 2 中期小設施。不加入 BUILDING_ORDER，避免改變既有建造目錄順序；
  // 建造入口由 src/midgame-r66.js 注入既有建造選單，產出邏輯也在該檔。
  r66_beehive: { id: "r66_beehive", name: "蜂箱", icon: "build_r66_beehive", unlockLevel: 2,
                 levels: [
                   { cost: { coins: 40 }, effect: { r66Facility: "beehive" }, effectLabel: "每 3 分鐘產 1 份蜂蜜" },
                 ],
                 maxCount: 1,
                 desc: "每 3 分鐘產 1 份蜂蜜，可交訂單或做料理（最多 1 座）" },
  r66_herb_garden: { id: "r66_herb_garden", name: "香草小圃", icon: "build_r66_herb_garden", unlockLevel: 2,
                 levels: [
                   { cost: { coins: 35 }, effect: { r66Facility: "herb" }, effectLabel: "每 4 分鐘產 1 份薄荷" },
                 ],
                 maxCount: 1,
                 desc: "每 4 分鐘產 1 份薄荷，是薄荷茶的食材（最多 1 座）" },
  r66_feed_trough: { id: "r66_feed_trough", name: "雞舍餵食槽", icon: "build_r66_feed_trough", unlockLevel: 2,
                 levels: [
                   { cost: { coins: 45 }, effect: { r66Facility: "feed_trough", eggBonus: 1 }, effectLabel: "每次收雞蛋多 1 顆" },
                 ],
                 maxCount: 1,
                 desc: "每次收雞蛋多 1 顆（最多 1 座）" },
};
// 舊有建造、動物解鎖與靜態稽核仍讀 def.cost / def.effect；由 levels[0] 衍生，
// 避免保留兩份可能漂移的 Lv1 真值。
for (const def of Object.values(BUILDINGS)) {
  def.cost = def.levels[0].cost;
  def.effect = def.levels[0].effect;
}
const BUILDING_ORDER = ["compostHeap", "silo", "chickenCoop", "barn", "memory_garden", "beeBox", "duckPen", "festival_stall", "greenhouse"];

// ===== MVP2：動物（蓋家 → 計時生產 → 收集 → 入訂單/賣出；可餵食加速）=====
// produceMs 生產週期、feedCost 餵食成本（用作物加速、立即產出）、unlockLevel 解鎖等級
const ANIMALS = {
  chicken: { id: "chicken", name: "雞",  icon: "animal_chicken", product: "egg",   produceMs: 6 * 60 * 1000,  home: "chickenCoop", unlockLevel: 3, cost: 40,  feedCost: { wheat: 2 } },
  cow:     { id: "cow",     name: "牛",  icon: "animal_cow", product: "milk",  produceMs: 20 * 60 * 1000, home: "barn",        unlockLevel: 5, cost: 220, feedCost: { carrot: 2 } },
  sheep:   { id: "sheep",   name: "羊",  icon: "animal_sheep", product: "wool",  produceMs: 30 * 60 * 1000, home: "barn",        unlockLevel: 5, cost: 180, feedCost: { carrot: 3 } },
  bee:     { id: "bee",     name: "蜜蜂", icon: "animal_bee", product: "honey", produceMs: 15 * 60 * 1000, home: "beeBox",      unlockLevel: 6, cost: 120, feedCost: { wheat: 3 } },
  duck:    { id: "duck",    name: "鴨",  icon: "animal_duck", product: "duck_egg", produceMs: 10 * 60 * 1000, home: "duckPen", unlockLevel: 6, cost: 95, feedCost: { potato: 2 }, sheet: "animals_duck", careSheet: "animals_duck" },
};

// ===== 互動工具（roadmap：明確工具模式，點擊行為依工具改變）=====
const TOOLS = {
  hand:    { id: "hand",    name: "手", icon: "glove", desc: "種植/收成作物、收集產物" },
  water:   { id: "water",   name: "澆水", icon: "water", desc: "對已種植的乾土澆水加速一輪" },
  clear:   { id: "clear",   name: "清除", icon: "clear", desc: "清除地圖上的石/樁/灌木取建材" },
  build:   { id: "build",   name: "建造", icon: "build", desc: "在草地興建建築" },
  inspect: { id: "inspect", name: "查看", icon: "inspect", desc: "查看磚/作物的資訊與效果" },
};
const TOOL_ORDER = ["hand", "water", "clear", "build", "inspect"];
const MOISTURE_MUL = 0.75;            // 濕土：當輪成長時間 ×0.75（更快）

// ===== Stage 4/5 世界（22×12，camera 跟隨，地圖為主畫面）=====
// 西側 0–15＝主農場；col16＝河（含斷橋）；cols17–21＝東林空地（封鎖區，修橋後解鎖）。
// S=農土 g=草地 p=步道 w=水域 R=石 U=樹樁 b=灌木 T=大樹(遮擋) B=斷橋 E=事件點
const MAP_W = 22, MAP_H = 12;
const EAST_REGION_MIN_X = 17;         // x ≥ 此值＝東林封鎖區（state.flags.bridgeRepaired 後可走）
const TILE_PX = 48;                   // 邏輯磚像素邊長（場景以像素佈局 + camera）
function buildV4Layout() {
  const g = Array.from({ length: MAP_H }, () => Array(MAP_W).fill("g"));
  const set = (x, y, c) => { if (x >= 0 && x < MAP_W && y >= 0 && y < MAP_H) g[y][x] = c; };
  const hline = (y, x0, x1) => { for (let x = x0; x <= x1; x++) if (g[y][x] === "g") set(x, y, "p"); };
  const vline = (x, y0, y1) => { for (let y = y0; y <= y1; y++) if (g[y][x] === "g") set(x, y, "p"); };
  // 農土田 4×3 = 12 plots（cols2-5, rows1-3）
  for (let y = 1; y <= 3; y++) for (let x = 2; x <= 5; x++) set(x, y, "S");
  // 步道網（北南主道 col7、西側連田 row4、北橫道 row3、西道 col1、南橫道 row9、東道 col14、中橫道 row6）
  vline(7, 1, 9); hline(4, 4, 7); hline(3, 7, 14);
  hline(9, 3, 10); hline(6, 7, 11); vline(10, 9, 10);
  vline(14, 3, 4);
  // 池塘（左下 3×2）+ 旁草地放水井
  for (let y = 10; y <= 11; y++) for (let x = 0; x <= 2; x++) set(x, y, "w");
  set(0, 9, "w");
  // 障礙（可清/遮擋）
  set(4, 0, "T"); set(13, 0, "T"); set(9, 7, "T");   // 大樹（遮擋）
  set(3, 6, "R"); set(10, 5, "R");                   // 巨石
  set(6, 10, "b"); set(13, 11, "b");                 // 灌木
  set(8, 8, "U");                                    // 樹樁（擋住通往南區的舊路 → clear_old_path 任務）
  // ===== Stage 5：河 + 斷橋 + 東林封鎖區 =====
  for (let y = 0; y <= 11; y++) set(16, y, "w");     // col16 整條河（阻斷東西）
  hline(4, 14, 15);                                  // 把 col14 主道往東接到河西岸 (15,4)
  set(16, 4, "B");                                   // 斷橋（修好才可走過河）
  hline(4, 17, 20);                                  // 東岸登陸 (17,4) → 東林步道
  set(20, 4, "E");                                   // 事件點：東林古樹
  set(19, 8, "D");                                   // 東林深處入口（輕門檻解鎖）
  set(18, 2, "T"); set(21, 8, "T"); set(19, 9, "b"); // 東林裝飾（樹/灌木）
  return g.map((row) => row.join(""));
}
const MAP_LAYOUT = buildV4Layout();
const TERRAIN_CODE = { S: "soil", g: "grass", p: "path", w: "water" };
const OBSTACLE_CODE = { R: "rock", U: "stump", b: "bush", T: "tree" };
const PLAYER_START = { x: 7, y: 5 };  // 主道中央，可達田地/站點/建築
const WORLD_PROJECT_SITES = { fishing_dock: "t2_9", picnic_table: "t10_10", garden: "t6_2" };
const PICNIC_NPC_SEATS = { mayor: "t8_10", merchant: "t11_10", elder: "t9_11", child: "t12_10" };
const MOVE_MS = 200;                  // 每格移動 tween 毫秒
// ===== Stage 5：修橋成本 + 事件點 =====
const BRIDGE_COST = { wood: 6, stone: 4 };   // 修橋消耗（清樹樁得木材、清石得石頭）
const EVENTS = {
  east_clearing: {
    id: "east_clearing", name: "東林古樹", tileChar: "E", x: 20, y: 4,
    desc: "穿過修好的斷橋，東林深處有一棵古樹。",
    reward: { coins: 120, materials: { wood: 3 } },   // 首次抵達一次性獎勵
    once: true,
  },
  east_deep_gate: {
    id: "east_deep_gate", name: "東林深處入口", tileChar: "D", x: 19, y: 8,
    desc: "枝葉擋住的小徑，需要補強踏板後才能進入更深處。",
    once: true,
  },
};

// ===== 多格建築/結構（單一大型 sprite 覆蓋多格 footprint，加遮擋）=====
// footprint = w×h 磚；anchorTile = 互動站立基準（玩家走到相鄰）；sheet/frame 為素材；
// occlude = 高於地面、角色走到後方被遮住。
const STRUCTURES = [
  { id: "farmhouse", type: "farmhouse", name: "農舍",   sheet: "buildings", frame: "farmhouse",    x: 11, y: 4, w: 3, h: 2, occlude: true,  interaction: "home" },
  { id: "coop",      type: "coop",      name: "雞舍",   sheet: "buildings", frame: "chicken_coop", x: 3,  y: 7, w: 2, h: 2, occlude: true,  interaction: "coop", building: "chickenCoop" },
  { id: "barn",      type: "barn",      name: "畜舍",   sheet: "buildings", frame: "barn",         x: 12, y: 6, w: 2, h: 2, occlude: true,  interaction: "barn",  building: "barn" },
  { id: "shop",      type: "shop",      name: "市集攤", sheet: "buildings", frame: "shop",         x: 11, y: 1, w: 2, h: 2, occlude: true,  interaction: "shop" },
];

// ===== 地圖站點（固定設施，需「走過去 + 播動作」才觸發；非裝飾）=====
const STATIONS = {
  order_board: { id: "order_board", name: "訂單看板", frame: "order_board",  action: "station", effect: "orders", desc: "走過去查看市集訂單" },
  storage:     { id: "storage",     name: "倉庫木箱", frame: "storage_crate", action: "carry",   effect: "sell",   desc: "走過去賣出所有庫存" },
  mailbox:     { id: "mailbox",     name: "信箱",     frame: "mailbox",       action: "station", effect: "mail",   desc: "走過去看信件與任務" },
  sign:        { id: "sign",        name: "告示牌",   frame: "order_board",   action: "station", effect: "story",  desc: "走過去閱讀陽光農場告示" },
  well:        { id: "well",        name: "水井",     frame: "well",          action: "water",   effect: "well",   desc: "走過去汲水替全部乾土澆水" },
};
// 放在草地磚（須為 grass、不堵障礙唯一通道、不與 STRUCTURES footprint 重疊）：
const STATION_PLACEMENT = [
  { type: "mailbox",     x: 8,  y: 5 },
  { type: "sign",        x: 6,  y: 5 },
  { type: "order_board", x: 9,  y: 2 },
  { type: "storage",     x: 10, y: 7 },
  { type: "well",        x: 3,  y: 10 },
];

// ===== Stage 6：NPC 鎮民（地圖實體，走近才能交談；台詞依故事進度變化）=====
// phase：start（序章）→ ch1done → bridge → ch2done → ch3done → ch4done → ch5done → postscript
const NPCS = {
  mayor: { id: "mayor", name: "鎮長葛瑞", title: "晨光鎮長", frame: "mayor", lines: {
    start:   ["咳，歡迎回到晨光鎮。歡迎詞我寫了三頁，先欠著，你先喝口水。", "你祖母的田荒了好一陣子。先去告示牌接第一張委託，章我都幫你蓋好了。"],
    ch1done: ["麥香飄進鎮公所了，有人要關窗，被大家罵。都在問是誰家的田，咳，我說是你家的，講得很大聲。", "東邊那座橋壞很久了，公文我寫了七年。你把它修好，就能進東林。"],
    bridge:  ["橋通了！剪綵的剪刀我找不到，就當作剪過了。", "東林那棵古樹比晨光鎮還老。去樹下看看，聽說你祖母在那裡留了東西。"],
    ch2done: ["連東林你都走完了。你祖母當年也是這樣，鞋子從來沒乾淨過。", "想讓農場熱鬧一點，就去找老農班伯學照顧動物。他要是兇你，就是喜歡你。"],
    ch3done: ["田跟動物都顧得這麼好，鎮公所一張申訴單都沒收到。", "以後我會帶點小委託過來。照規矩要先問你方不方便……方便吧？"],
    ch4done: ["豐年祭辦完，四季的東西都上了桌，鎮誌我多寫了兩頁。", "今年晨光鎮的招牌就是你的農場。這句話有蓋章，不是客套。"],
    ch5done: ["你祖母把信交給我的時候，手一直按著那頂草帽。", "我以前是送信的。她這幾封，是我這輩子送最久的信，現在總算送到了。"],
    postscript: ["明年的豐年祭，我想多排一列攤位。圖都畫好了，就等圖圖來說哪裡會擋到路。", "還有，欠你的那篇歡迎詞我改好了。改到最後剩一句：歡迎回家。"] } },
  merchant: { id: "merchant", name: "商人 蘿拉", title: "市集商人", frame: "merchant", lines: {
    start:   ["欸，先別急著走！等你有收成，拿來我這裡，市集隨時收，價錢當面算給你看。"],
    ch1done: ["你這麥子可以喔，我秤都還沒擺好就有人在問。訂單看板上的客人會搶。"],
    bridge:  ["東林通了？等一下，我算一下運費……少繞一大圈耶，野花蜜可以進貨了！"],
    ch2done: ["路是你打通的，生意變好的是我。這樣算我占便宜，下次幫你挑好的。"],
    ch3done: ["優質蛋奶你都拿得出來？這種貨我一定擺最前面，站很遠都看得到。", "有好貨先留一份給我試賣。價錢好談，感情不能談，談了我會算太便宜。"],
    ch4done: ["甜椒、葡萄、鴨蛋，四季貨架總算沒有空格。我站在前面看太久，差點忘記收攤。", "豐年祭那張訂單，我幫你貼在市集最顯眼的位置。那個位置，平常我要收租的。"],
    ch5done: ["你祖母都把最好的種子留到最後才賣。我問她幹嘛不先賣，她說，明年還要種啊。", "你回的那封信，我幫她收在貨架最裡面。那邊吹不到風。"],
    postscript: ["下一季的貨單我先幫你空著。甜椒、向日葵、葡萄，都有人來問過了。", "有個客人把你的菜帶去很遠的地方。那裡我沒去過，你的菜先幫我去了。"] } },
  elder: { id: "elder", name: "老農班伯", title: "隔壁老農", frame: "elder", lines: {
    start:   ["哼，雞舍那隻母雞養得還可以。記得餵，別等牠來叫你。"],
    ch1done: ["要多收蛋、多收奶，就把動物顧好。這款事沒有偷吃步啦。"],
    bridge:  ["東林的草有肥喔。以後羊放去那裡吃，羊會胖，你會笑。"],
    ch2done: ["少年仔，再來要學養動物了。牠跟你親，生出來的東西才會好，這騙不了人。"],
    ch3done: ["顧動物這功夫，你算出師了。先別臭屁，牠們明天照樣要吃。", "有多的蛋啊奶啊，拿來給我看看。我不是要吃，是要檢查。"],
    ch4done: ["連鴨子都肯聽你的？夭壽，我養四十年，牠們還在跟我吵架。", "季節會換，手不能停。什麼時候種什麼，看天就知。別問我，我也是看天。"],
    ch5done: ["她那年把草帽掛在雞舍旁邊，說總有一天會有人接著戴。", "你顧得很好。雞知道，土也知道，我嘛知道。"],
    postscript: ["花圃長了草，先別急著拔光。有幾株小花，時間到自己會開，比日曆還準。", "明天動物一樣會肚子餓。會叫就好，最怕哪天雞舍靜悄悄。"] } },
  child: { id: "child", name: "孩童 圖圖", title: "鎮上孩童", frame: "child", lines: {
    start:   ["你會種田喔？教我教我！我會數到一百，可以幫你數種子！"],
    ch1done: ["哇，好多麥子！我數到三十七就忘記了，我重數一次！"],
    bridge:  ["橋修好了！我可以去河對面玩嗎？我走中間就好，不會去玩水！"],
    ch2done: ["東林那棵樹超級大！我抱它，手碰不到手，下次我們一起抱！"],
    ch3done: ["我也要幫忙跑腿！可是跑腿會餓，可以幫我準備一盒野餐點心嗎？"],
    ch4done: ["豐年祭的燈籠好漂亮喔！下次最高的那一個給我掛，老農班伯說要抱我上去！"],
    ch5done: ["信箱剛剛亮了一下下。我覺得是你祖母在跟我們說晚安。", "我也要寫信，寫給長大的我，叫他不可以忘記這個農場。"],
    postscript: ["我的野餐地圖又多一條路了！秋天我們去撿栗子，你要戴帽子，栗子會掉下來打頭。", "你明年還會在，對不對？我要把最大朵的向日葵種在你家門口。"] } },
};
const NPC_PLACEMENT = [
  { type: "mayor",    x: 10, y: 4, facing: "down" },
  { type: "merchant", x: 14, y: 2, facing: "down" },
  { type: "elder",    x: 5,  y: 8, facing: "down" },
  { type: "child",    x: 8,  y: 7, facing: "down" },
];

// ===== Stage 10：NPC 重複委託（走近 NPC 觸發，交付後進冷卻，非到期制）=====
// pool 只是候選白名單，實際生成時會跟 availableOrderItems(state) 取交集，
// 確保永遠不會要求玩家還沒解鎖/還沒收集過的品項（沿用 D 系統的發現閥門）。
const NPC_REQUEST_COOLDOWN_MS = 8 * 60 * 1000; // 交付後多久可再接下一張委託
// R71（B-02 縮幅）：flavorOffer/flavorDone 各 2 變體/人；選句用該張委託的 createdAt
// 取模（決定性，不引入 Math.random），同一張委託反覆對話永遠同一句，offer/done 同索引成組。
const NPC_REQUESTS = {
  mayor:    { pool: ["wheat", "carrot", "tomato", "radish", "corn", "bell_pepper", "sunflower", "potato", "melon"], rewardMul: 1.0,
    flavorOffer: ["鎮上要辦個小活動，公文都寫好了，就缺{item}。可以先撥給我嗎？",
                  "活動都貼上公告欄了，我才發現還缺{item}。咳，可以幫我補一下嗎？"],
    flavorDone:  ["謝謝。活動準時開始，晨光鎮很久沒有這麼準時了。",
                  "謝名單第一行寫你的農場，第二行才是我。照規矩。"] },
  merchant: { pool: ["strawberry", "corn", "pumpkin", "radish", "bell_pepper", "sunflower", "potato", "grapes", "melon", "forest_herb", "glow_mushroom", "wild_berry", "river_mint", "mooncap_spore", "amber_resin", "forest_chestnut", "frost_cherry", "egg_good", "egg_premium", "duck_egg_good", "duck_egg_premium", "milk_good", "milk_premium", "wool_good", "wool_premium", "honey_good", "honey_premium"], rewardMul: 1.15,
    flavorOffer: ["攤子空一格好難看喔！就缺{item}，你手邊有嗎？我不殺你價。",
                  "有個外地客人指名要{item}。他願意等，我不願意等，有貨先給我！"],
    flavorDone:  ["賣掉了啦！我貨才剛擺好，客人的手就伸過來了。",
                  "這批我幫你記了一筆好價錢。下次有稀奇的貨，第一個要想到我喔。"] },
  elder:    { pool: ["radish", "potato", "winter_kale", "egg", "duck_egg", "milk", "wool", "honey", "forest_herb", "glow_mushroom", "wild_berry", "river_mint", "mooncap_spore", "amber_resin", "forest_chestnut", "frost_cherry", "egg_good", "duck_egg_good", "milk_good", "wool_good", "honey_good"], rewardMul: 1.1,
    flavorOffer: ["少年仔，幫我找{item}，湯要滾了。緊啦！",
                  "天黑前幫我找{item}。老人家晚餐吃得早，再晚我就睡去了。"],
    flavorDone:  ["嗯，有顧過的就是不一樣，一看就知。",
                  "這個功夫，你祖母看了也會點頭。要她點頭很難喔。"] },
  child:    { pool: ["wheat", "carrot", "radish", "corn", "sunflower", "strawberry", "grapes", "wild_berry", "frost_cherry"], rewardMul: 0.85,
    flavorOffer: ["我想要{item}，可以嗎？我肚子一直叫，叫得比老農班伯打呼還大聲！",
                  "我野餐要帶{item}，分給大家吃！你也有份，所以可以先跟你拿嗎？"],
    flavorDone:  ["謝謝！我現在就要吃一口，一口就好！",
                  "耶！最好吃的我會留到最後，不可以偷看喔！"] },
};

// ===== R15/R19：鎮民一次性支線（固定小委託；不使用隨機報酬公式）=====
const NPC_SIDE_QUESTS = {
  mayor: {
    id: "mayor_notice_board", npcId: "mayor", title: "公告欄重新開張",
    wants: { wheat: 4 }, rewardCoins: 16, rewardXp: 3,
    offer: "公告欄要重新開張了，第一格我幫你留著。送 4 份小麥來當登記樣品，手續就算完成。",
    done: "這樣才像公告欄嘛。以前上面只貼一張「公告欄整修中」，貼了五年。",
    lore: "鎮公所的公告欄，用的是舊農場拆下來的木板。委託貼滿以後，大家出門買菜，都會先繞過來看一眼。",
    steps: [
      { id: "mayor_notice_board_1", title: "公告欄重新開張",
        wants: { wheat: 4 }, rewardCoins: 16, rewardXp: 3,
        offer: "公告欄要重新開張了，第一格我幫你留著。送 4 份小麥來當登記樣品，手續就算完成。",
        done: "這樣才像公告欄嘛。以前上面只貼一張「公告欄整修中」，貼了五年。" },
      { id: "mayor_notice_board_2", title: "巡路便當",
        wants: { carrot: 2 }, rewardCoins: 9, rewardXp: 2,
        offer: "路修好了要有人去巡，那個人就是我。幫我準備 2 份胡蘿蔔當巡路便當，不然我走到一半會去蘿拉那邊亂買。",
        done: "便當很實在。橋那邊我巡了兩趟，第二趟是坐在那裡把它吃完。" },
      { id: "mayor_notice_board_3", title: "鎮會樣品",
        wants: { tomato: 1 }, rewardCoins: 10, rewardXp: 3,
        offer: "鎮會的人想知道農場現在有什麼，光聽我講他們不信。帶 1 份番茄來當樣品，放桌上最有說服力。",
        done: "會開到一半，樣品就被切來吃了，全體通過。以後鎮上缺什麼，都貼公告欄給你看。" },
    ],
  },
  merchant: {
    id: "merchant_forest_bundle", npcId: "merchant", title: "東林試賣組",
    wants: { forest_herb: 1, glow_mushroom: 1 }, rewardCoins: 14, rewardXp: 4,
    offer: "東林的東西我想配成一組試賣，賣相我來顧。藥草和螢光菇各一份給我就好。",
    done: "綁一條繩子，看起來就貴了，這個叫包裝！東林這兩個字，客人開始會唸了。",
    lore: "蘿拉替東林的東西另外擺了一架。外地客人買完香包，都會多問一句：森林往哪邊走？",
    steps: [
      { id: "merchant_forest_bundle_1", title: "東林試賣組",
        wants: { forest_herb: 1, glow_mushroom: 1 }, rewardCoins: 14, rewardXp: 4,
        offer: "東林的東西我想配成一組試賣，賣相我來顧。藥草和螢光菇各一份給我就好。",
        done: "綁一條繩子，看起來就貴了，這個叫包裝！東林這兩個字，客人開始會唸了。" },
      { id: "merchant_forest_bundle_2", title: "森林香包",
        wants: { wild_berry: 1, river_mint: 1 }, rewardCoins: 14, rewardXp: 4,
        offer: "下一批做森林香包。野莓和薄荷各一份，酸的配涼的，我的鼻子說可以。",
        done: "好香喔！這批我放最前面，風一吹，客人自己會走過來，省我喊一個下午。" },
      { id: "merchant_forest_bundle_3", title: "旅人樣貨",
        wants: { corn: 1 }, rewardCoins: 13, rewardXp: 3,
        offer: "外地客人回家要走好幾天，東西要放得久才行。帶 1 份玉米來，我配一包給他看。",
        done: "田裡的、森林裡的都有了。他說下次會繞過來買，我叫他先付訂金。開玩笑的啦！" },
    ],
  },
  elder: {
    id: "elder_coop_check", npcId: "elder", title: "雞舍巡查",
    wants: { egg: 2 }, rewardCoins: 12, rewardXp: 4,
    offer: "雞舍顧得怎樣，用講的我不聽。帶 2 顆雞蛋來，我看蛋殼就知。",
    done: "嗯，殼有厚，雞有吃飽。雞舍算你及格。",
    lore: "老農班伯年輕時替鎮上顧過動物棚。那本照護筆記他改了又改，翻開第一頁就寫：「不會就來問，我在。」",
    steps: [
      { id: "elder_coop_check_1", title: "雞舍巡查",
        wants: { egg: 2 }, rewardCoins: 12, rewardXp: 4,
        offer: "雞舍顧得怎樣，用講的我不聽。帶 2 顆雞蛋來，我看蛋殼就知。",
        done: "嗯，殼有厚，雞有吃飽。雞舍算你及格。" },
      { id: "elder_coop_check_2", title: "照護筆記",
        wants: { egg_good: 1 }, rewardCoins: 10, rewardXp: 3,
        offer: "顧得夠細，蛋就不同款。帶 1 顆優質雞蛋來，我要記進筆記。",
        done: "這粒漂亮。我畫進筆記了，畫得像馬鈴薯，旁邊有寫「蛋」，看得懂啦。" },
      { id: "elder_coop_check_3", title: "老農草藥",
        wants: { forest_herb: 1, glow_mushroom: 1 }, rewardCoins: 11, rewardXp: 3,
        offer: "棚裡太潮，牛羊會咳。東林藥草和螢光菇各帶一份來，我掛在梁上。",
        done: "這樣就乾爽了。這步是我阿公教我的，現在換你會了，記得教下去。" },
    ],
  },
  child: {
    id: "child_picnic_pack", npcId: "child", title: "野餐小包",
    wants: { wheat: 2, carrot: 2 }, rewardCoins: 10, rewardXp: 3,
    offer: "我要做野餐小包！可以幫我準備 2 份小麥和 2 份胡蘿蔔嗎？蝴蝶結我自己會綁。",
    done: "野餐小包完成！蝴蝶結不小心綁成死結了，沒關係，用咬的就會開。",
    lore: "圖圖把第一次野餐畫成地圖，橋、菇木、薄荷水邊都有標。現在大人散步，也照他那張走。",
    steps: [
      { id: "child_picnic_pack_1", title: "野餐小包",
        wants: { wheat: 2, carrot: 2 }, rewardCoins: 10, rewardXp: 3,
        offer: "我要做野餐小包！可以幫我準備 2 份小麥和 2 份胡蘿蔔嗎？蝴蝶結我自己會綁。",
        done: "野餐小包完成！蝴蝶結不小心綁成死結了，沒關係，用咬的就會開。" },
      { id: "child_picnic_pack_2", title: "森林點心",
        wants: { wild_berry: 1 }, rewardCoins: 7, rewardXp: 2,
        offer: "野餐如果有東林野莓，就變成冒險了！可以帶 1 份給我嗎？",
        done: "好甜！我在地圖上畫了一顆莓果。旁邊那坨紫色是真的果汁，不是畫的。" },
      { id: "child_picnic_pack_3", title: "路線標記",
        wants: { wheat: 2, carrot: 1 }, rewardCoins: 7, rewardXp: 2,
        offer: "最後一個了！我要做小點心當路線標記，再給我 2 份小麥和 1 份胡蘿蔔。",
        done: "完成！照我的地圖就走得到東林邊。點心標記被小鳥吃掉兩個，我有補回去。" },
    ],
  },
};

// ===== 故事任務（地圖驅動：信箱/告示觸發、目標在地圖上有標記）=====
const QUESTS = {
  intro_reopen_farm: { id: "intro_reopen_farm", title: "回到陽光農場",
    desc: "先走到告示牌或信箱，看看陽光農場的第一張任務。", next: "plant_wheat",
    trigger: "read_sign", marker: { kind: "station", type: "sign" } },
  plant_wheat:       { id: "plant_wheat", title: "種下第一批小麥",
    desc: "選小麥種子，走到空農土種下。", next: "first_water",
    objective: "plant", marker: { kind: "soil" } },
  first_water:       { id: "first_water", title: "替小麥澆水",
    desc: "走到水井汲水，或用澆水工具替麥田澆水。", next: "first_harvest",
    objective: "water", marker: { kind: "station", type: "well" } },
  first_harvest:     { id: "first_harvest", title: "交給老農班伯 2 份小麥（已收 0/2）",
    desc: "收成 2 份小麥，準備交給老農班伯。", next: "first_delivery",
    objective: "harvest", marker: { kind: "soil" } },
  first_delivery:    { id: "first_delivery", title: "交給老農班伯 2 份小麥（已收 2/2）",
    desc: "把 2 份小麥交給老農班伯，完成第一章的主線交付。", next: "clear_old_path",
    objective: "elder_wheat", marker: { kind: "npc", type: "elder" } },
  clear_old_path:    { id: "clear_old_path", title: "清開荒地舊路",
    desc: "用清除工具清掉擋路的樹樁，取得修橋用木料並打通南邊。", next: "repair_bridge",
    objective: "clear", marker: { kind: "obstacle", object: "stump" }, chapter: 1 },
  // ===== 第二章：世界可探索（Stage 5）=====
  repair_bridge:     { id: "repair_bridge", title: "修復東邊斷橋",
    desc: "依任務列的材料清單清除大樹與巨石，湊齊木料 6、石頭 4 後走到斷橋修復。", next: "explore_new_area",
    objective: "repair_bridge", marker: { kind: "bridge" }, chapter: 2 },
  explore_new_area:  { id: "explore_new_area", title: "探索東林空地",
    desc: "過橋走到東林古樹，看看封鎖已久的東邊有什麼。", next: "discover_east_forage",
    objective: "reach_event", marker: { kind: "event", event: "east_clearing" }, chapter: 2 },
  discover_east_forage: { id: "discover_east_forage", title: "辨認東林採集點",
    desc: "前往東林的藥草叢或菇木，先記下可採集的位置。", next: "collect_east_forage",
    objective: "discover_forage", marker: { kind: "forage" }, chapter: 2 },
  collect_east_forage: { id: "collect_east_forage", title: "收集東林樣品",
    desc: "各採集一份東林藥草與螢光菇，帶回鎮上確認用途。", next: "report_east_forage",
    objective: "collect_forage", marker: { kind: "forage" }, chapter: 2 },
  report_east_forage: { id: "report_east_forage", title: "回報東林新貨源",
    desc: "把東林藥草與螢光菇交給商人登記，讓採集品進入鎮民委託。", next: "learn_animal_care",
    objective: "report_forage", marker: { kind: "npc", type: "merchant" }, chapter: 2 },
  // ===== 第三章：動物照護（Stage 7）=====
  learn_animal_care: { id: "learn_animal_care", title: "跟老農學動物照護",
    desc: "找老農班伯聊聊，學習怎麼照顧動物。", next: "feed_care_animal",
    trigger: "npc_elder", marker: { kind: "npc", type: "elder" }, chapter: 3 },
  feed_care_animal:  { id: "feed_care_animal", title: "餵食、澆水或梳理一隻動物",
    desc: "走到雞舍或畜舍，選一隻動物餵食、澆水或梳理。", next: "raise_affinity_happy",
    objective: "care_animal", marker: { kind: "structure", id: "coop" }, chapter: 3 },
  raise_affinity_happy: { id: "raise_affinity_happy", title: "讓一隻動物養到開心",
    desc: "多照顧同一隻動物，親密度達到開心程度。", next: "collect_quality_product",
    objective: "affinity_happy", marker: { kind: "structure", id: "coop" }, chapter: 3 },
  collect_quality_product: { id: "collect_quality_product", title: "收集一份優質或頂級產物",
    desc: "親密度夠高時收集，產物品質會提升。", next: "deliver_quality_order",
    objective: "collect_quality", marker: { kind: "structure", id: "coop" }, chapter: 3 },
  deliver_quality_order: { id: "deliver_quality_order", title: "賣出或交付優質產物",
    desc: "把優質/頂級產物直售或交付訂單，讓晨光鎮嚐嚐用心照顧的成果。", next: "prepare_four_seasons",
    objective: "deliver_quality", chapter: 3 },
  // ===== 第四章：豐年祭・四季物產（R47）=====
  prepare_four_seasons: { id: "prepare_four_seasons", title: "備齊四季物產",
    desc: "至少收成四種不同季節的作物，讓祭典攤位有春夏秋冬的代表。",
    next: "welcome_ducks", objective: "harvest_four_seasons", marker: { kind: "soil" }, chapter: 4 },
  welcome_ducks: { id: "welcome_ducks", title: "迎接鴨舍新成員",
    desc: "興建鴨舍、飼養鴨，收集一顆鴨蛋作為新物產樣品。",
    next: "finish_festival_order", objective: "collect_duck_egg", marker: { kind: "building", type: "duckPen" }, chapter: 4 },
  finish_festival_order: { id: "finish_festival_order", title: "完成豐年祭訂單",
    desc: "交付一張豐年祭訂單，讓四季物產正式登上晨光鎮祭典。",
    next: null, objective: "festival_order", marker: { kind: "station", type: "order_board" }, chapter: 4 },
};
const FIRST_QUEST = "intro_reopen_farm";
// 章節任務分組（故事面板：第一章完成度 X/6，第二章 X/2、第三章 X/5 另計）
const PROLOGUE_QUESTS = ["intro_reopen_farm", "plant_wheat", "first_water", "first_harvest", "first_delivery", "clear_old_path"];
const CHAPTER2_QUESTS = ["repair_bridge", "explore_new_area", "discover_east_forage", "collect_east_forage", "report_east_forage"];
const CHAPTER3_QUESTS = ["learn_animal_care", "feed_care_animal", "raise_affinity_happy", "collect_quality_product", "deliver_quality_order"];
const CHAPTER4_QUESTS = ["prepare_four_seasons", "welcome_ducks", "finish_festival_order"];

const LETTERS = [
  {
    id: "letter_first_delivery",
    title: "第一封：田重新會呼吸",
    from: "祖母",
    season: "春",
    unlock: { type: "story_completed", id: "first_delivery" },
    body: [
      "孩子，你讀到這封信，表示第一批作物已經收進倉庫，也端上晨光鎮的餐桌了。",
      "你祖父第一次牽著我的手播種時，整塊田硬得像石頭。我們也是從幾把小麥開始，種著種著，土就鬆了。",
      "看到田荒了，不要難過。荒掉的田，只是在等一個肯彎腰的人。",
      "你肯回來，我就放心了。"
    ],
  },
  {
    id: "letter_bridge",
    title: "第二封：橋那邊的風",
    from: "祖母",
    season: "夏",
    unlock: { type: "flag", flag: "bridgeRepaired" },
    body: [
      "東橋修好了，你一定會先聽見河上的風，聲音跟你小時候在門口追蜻蜓時一樣。",
      "那座橋是你祖父跟鎮上的人一起搭的，他說農場不能只顧自己的田，也要替大家留一條路。",
      "後來木板老了，我的膝蓋也老了，那邊的林子就很久沒去看了。",
      "現在你走過去時，請替我摸摸橋欄，跟它說一聲：我們回來了。"
    ],
  },
  {
    id: "letter_animals",
    title: "第三封：母雞認得溫柔",
    from: "祖母",
    season: "春",
    unlock: { type: "animal_happy" },
    body: [
      "一座農場有沒有好好照顧，動物比人先知道。",
      "旱災那年，我們省下井水給母雞喝，牠少下了好幾週的蛋，卻在第一場雨後站到門口叫我起床。",
      "你祖父笑說，那不是催人工作，是牠在確認家裡的人還在。",
      "牠們肯靠近你的時候，草帽戴穩，話講慢一點。你有沒有在疼牠，牠聽得出來。"
    ],
  },
  {
    id: "letter_spring",
    title: "第四封：春天的第一把泥",
    from: "祖母",
    season: "春",
    unlock: { type: "season_reached", season: "春" },
    body: [
      "春天來時，別只看花，先抓一把濕泥聞聞。",
      "裡面有去年的葉子，還有一點冬天的涼氣。聞到了，就知道可以種了。",
      "我年輕時都在春分前後種豌豆。它爬得快，一天一個樣，心情不好就去看它。",
      "你要是覺得重新開始笨手笨腳，沒關係。新芽剛冒出來的時候，也都站不穩。"
    ],
  },
  {
    id: "letter_summer",
    title: "第五封：夏日要記得留水",
    from: "祖母",
    season: "夏",
    unlock: { type: "season_reached", season: "夏" },
    body: [
      "夏天的晨光鎮會亮得讓人瞇眼，連石板路都像剛烤過。",
      "旱災最嚴重那一年，我跟你祖父把水桶排在井邊，先給苗、再給雞，最後才輪到自己洗手。",
      "那一年我才學會，收得再多，也要替明天留一點。",
      "你種甜椒、玉米或地瓜，記得看天，也要看自己有沒有力氣。中午太熱，就回屋裡躺一下。"
    ],
  },
  {
    id: "letter_autumn",
    title: "第六封：秋天把名字留下",
    from: "祖母",
    season: "秋",
    unlock: { type: "season_reached", season: "秋" },
    body: [
      "秋天是我最喜歡記帳的季節，因為每一筆收成後面都有一個人的名字。",
      "葡萄送去給蘿拉，栗子留給圖圖，地瓜要挑幾條細長的，讓鎮長拿去分給巡路的人。",
      "你祖父常說，倉庫只堆貨，家裡就安安靜靜的；想得到要分給誰，門口才會熱鬧。",
      "所以好東西儘管拿出去分，土裡還會再長。"
    ],
  },
  {
    id: "letter_winter",
    title: "第七封：霜裡也有綠",
    from: "祖母",
    season: "冬",
    unlock: { type: "season_reached", season: "冬" },
    body: [
      "冬天的田看起來慢，其實只是把力氣藏在土裡。",
      "我老了以後最愛種冬羽甘藍，葉子被霜凍過，反而更甜。",
      "你祖父走後的第一個冬天，我每天都到田埂站一下，不說話，就看那些還綠著的葉子。",
      "孩子，哪天你覺得孤單，就去看看冬天的菜。那麼冷，它們還在長。"
    ],
  },
  {
    id: "letter_festival",
    title: "第八封：豐年祭的燈",
    from: "祖母",
    season: "四季",
    unlock: { type: "festival_orders", count: 1 },
    body: [
      "豐年祭的燈籠又掛起來了吧。我想晨光鎮現在，一定比我記得的還亮。",
      "我把這些信交給鎮長的時候，沒有跟他多說。我怕你回來，會怨我留下這麼多沒做完的事。",
      "農場以前是你祖父跟我在顧，現在是你在顧。誰肯彎腰，它就是誰的。",
      "現在換你寫一封信了。不用寫給我，寫給明天還會走進這塊田的你。"
    ],
  },
  {
    id: "letter_mayor_notice_back",
    title: "鎮長葛瑞：公告欄背面的字",
    from: "鎮長葛瑞",
    season: "四季",
    unlock: { type: "side_quest_done", npcId: "mayor" },
    body: [
      "先說明，這封不是公文。我翻修舊公告欄的時候，看見背面刻著你祖母的字：『留一格給還沒回家的人。』",
      "以前我當她是念舊。等你把委託一張一張接回來，大家又開始在公告欄前面停下來聊天，我才看懂那句話。",
      "那一格，她是留給你的。謝謝你回來。"
    ],
  },
  {
    id: "letter_merchant_ledger_leaf",
    title: "蘿拉：市集帳本夾層",
    from: "蘿拉",
    season: "四季",
    unlock: { type: "side_quest_done", npcId: "merchant" },
    body: [
      "我整理帳本，掉出一張你祖母夾的紙，上面只有一句：『好貨要有人情味，才賣得遠。』",
      "我本來想說，人情味又不能秤斤賣。結果你那批香包和樣貨，回頭客多了三個。她算得比我還準。",
      "下次來市集，我幫你留一格最吹不到風的位置。不收錢，這次是真的不收錢。"
    ],
  },
  {
    id: "letter_elder_care_note",
    title: "老農班伯：照護筆記末頁",
    from: "老農班伯",
    season: "四季",
    unlock: { type: "side_quest_done", npcId: "elder" },
    body: [
      "照護筆記最後一頁本來是空的，我今天補一行：『人肯慢慢學，動物就肯慢慢信你。』",
      "你送來的蛋不是最大粒，不過粒粒都一樣好。偶爾生一粒大的不稀奇，這個才難。",
      "早上雞有叫，牛有應，我睡得比較好。以後照這樣做就好，免改。"
    ],
  },
  {
    id: "letter_child_picnic_map",
    title: "圖圖：野餐地圖背面",
    from: "圖圖",
    season: "四季",
    unlock: { type: "side_quest_done", npcId: "child" },
    body: [
      "這是地圖的背面！田是方方的，橋是亮亮的，信箱旁邊那顆大星星是我剛剛加的，因為很漂亮。",
      "你給我的點心都很好吃。可是我最喜歡的是，現在大家又有地方可以去了。",
      "下次豐年祭，我要把這張地圖拿給全部的人看。你要站我旁邊喔。"
    ],
  },
  {
    id: "letter_memory_garden",
    title: "花圃邊的短箋",
    from: "祖母",
    season: "四季",
    unlock: { type: "building_owned", id: "memory_garden" },
    body: [
      "如果你替我留下一小塊花圃，請別把它整理得太整齊。",
      "有些花會自己選地方長，像人會自己選回家的日子。",
      "你若從旁邊走過，就當我在田埂上向你點頭。"
    ],
  },
  {
    id: "letter_r58_first_harvest",
    title: "祖母的信：第一把收成",
    from: "祖母",
    season: "春",
    unlock: { type: "r58_first_harvest" },
    body: [
      "孩子，第一把收成捧在手裡時，先別急著數能賣多少錢，先聞聞它曬過太陽的味道。",
      "我第一次收小麥那年，手抖得把穗子撒了一地，你祖父蹲下來陪我一粒一粒撿，說土地給的東西，慢一點收也沒關係。",
      "你現在走的路，我也這樣走過。收成不大不要緊，農場就是從這一把開始醒過來的。"
    ],
  },
  {
    id: "letter_r58_market_open",
    title: "祖母的信：市集重新開門",
    from: "祖母",
    season: "春",
    unlock: { type: "r58_market_open" },
    body: [
      "市集重新開門那天，記得替我看看蘿拉的秤。她嘴上算得快，心裡其實最怕農場的人白忙一場。",
      "我年輕時第一次把麥子交出去，手心全是汗，怕人嫌少，又怕人嫌不好。回家的路上，你祖父買了一顆糖給我，說麥子都賣掉了，還在怕什麼。",
      "現在輪到你把名字擺上攤子了。別怕，晨光鎮的人會慢慢認得你的手藝。"
    ],
  },
  {
    id: "letter_r58_first_cook",
    title: "祖母的信：灶火第一次亮",
    from: "祖母",
    season: "四季",
    unlock: { type: "r58_first_cook" },
    body: [
      "灶火第一次亮起來的時候，農舍才算真的有人住。第一道料理做得鹹一點、淡一點，都不要緊。",
      "我第一回烤麥餅，把邊烤得焦黑，你祖父還是吃得直點頭，說焦邊有煙火味，是家裡才有的味道。",
      "你若把料理端給鄰居，先看他們坐下來沒有。飯要趁熱吃，話也要趁熱說。"
    ],
  },
  {
    id: "letter_r58_neighbor_hand",
    title: "祖母的信：把手伸向鄰居",
    from: "祖母",
    season: "四季",
    unlock: { type: "r58_first_personal" },
    body: [
      "農場不是一個人種出來的。誰家缺一把菜、少一口點心，你若剛好有，就先伸手。",
      "我以前總把多出來的收成放在門口，不寫名字。傍晚回來，籃子空了，裡面多半躺著鄰居回放的一顆蛋或一把花。",
      "你替鄰居做的每一件小事，土地都記得。人情走動起來，路就不會長草。"
    ],
  },
];
const CHAPTER5_LETTERS = [
  "letter_first_delivery",
  "letter_bridge",
  "letter_animals",
  "letter_spring",
  "letter_summer",
  "letter_autumn",
  "letter_winter",
  "letter_festival",
];
const TOWNSFOLK_LETTERS = [
  "letter_mayor_notice_back",
  "letter_merchant_ledger_leaf",
  "letter_elder_care_note",
  "letter_child_picnic_map",
];

const MAP_DEFAULT = { width: MAP_W, height: MAP_H };
// 走路方向 → walk-cycle sheet 列（4 列：下/左/右/上）
const FACING_ROW = { down: 0, left: 1, right: 2, up: 3 };

// ===== 匯出（瀏覽器掛 window、Node 用 module.exports）=====
const CONFIG = {
  GAME, CROPS, CROP_SHEET, SEASONS, SEASON_DURATION_MS, SEASON_UNLOCK_LEVEL,
  SEASON_ORDER_BIAS, SEASON_EVENTS,
  LEVEL_XP, levelFromXp, xpForLevel,
  UPGRADES, UPGRADE_ORDER, ORDER_RARITY, ORDER_STREAK_BONUS, ORDER_STREAK_CAP,
  WEATHER, WEATHER_UNLOCK_LEVEL, WEATHER_DURATION_MS, ACHIEVEMENTS,
  PRODUCTS, FORAGE_ITEMS, FORAGE_NODES, FORAGE_NODE_COOLDOWN_MS, EAST_DEEP_FORAGE_COOLDOWN_MS,
  EAST_FORAGE_REPORT, EAST_DEEP_UNLOCK_COST, COLLECTIBLES,
  getItemDef, itemSellValue, MATERIALS, TERRAIN, OBSTACLES,
  BUILDINGS, BUILDING_ORDER, ANIMALS, MAP_DEFAULT,
  TOOLS, TOOL_ORDER, MOISTURE_MUL,
  MAP_LAYOUT, TERRAIN_CODE, OBSTACLE_CODE, PLAYER_START, MOVE_MS, FACING_ROW,
  STATIONS, STATION_PLACEMENT,
  WORLD_PROJECT_SITES, PICNIC_NPC_SEATS,
  MAP_W, MAP_H, TILE_PX, STRUCTURES, QUESTS, FIRST_QUEST,
  EAST_REGION_MIN_X, BRIDGE_COST, EVENTS, PROLOGUE_QUESTS, CHAPTER2_QUESTS, CHAPTER3_QUESTS, CHAPTER4_QUESTS,
  LETTERS, CHAPTER5_LETTERS, TOWNSFOLK_LETTERS,
  NPCS, NPC_PLACEMENT, NPC_REQUESTS, NPC_REQUEST_COOLDOWN_MS, NPC_SIDE_QUESTS,
  QUALITY_TIERS, QUALITY_SELL_MUL, QUALITY_LABEL,
  AFFINITY_MAX, AFFINITY_DECAY_PER_HOUR, AFFINITY_HAPPY_THRESHOLD, AFFINITY_GOOD_THRESHOLD,
  CARE_GAIN, CARE_COOLDOWN_MS, STATUS_STALE_MS,
};
if (typeof window !== "undefined") Object.assign(window, CONFIG, { CONFIG });
if (typeof module !== "undefined" && module.exports) module.exports = CONFIG;
