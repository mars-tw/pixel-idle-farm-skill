/* =========================================================================
 * state.js — 存檔結構、預設狀態、localStorage 讀寫、版本遷移
 * 純資料 + I/O，遊戲規則在 game.js。Node 可載入（存檔降級為記憶體）。
 * ========================================================================= */

(function (root) {
  const C = (typeof module !== "undefined" && module.exports)
    ? require("./config.js")
    : root;
  const Sunplay = (typeof module !== "undefined" && module.exports) ? require("./sunplay-r75.js") : root.FarmSunplay;

  // 建立空農地陣列
  function makePlots(n) {
    const plots = [];
    for (let i = 0; i < n; i++) {
      plots.push({ id: "p" + String(i + 1).padStart(2, "0"), cropId: null, plantedAt: 0 });
    }
    return plots;
  }

  // 多格建築/結構：footprint 磚標記 structureId + blocked（不可走、需走相鄰互動）
  function applyStructures(map) {
    for (const s of (C.STRUCTURES || [])) {
      for (let dy = 0; dy < s.h; dy++) for (let dx = 0; dx < s.w; dx++) {
        const tile = map.tiles.find((t) => t.x === s.x + dx && t.y === s.y + dy);
        if (tile) { tile.structureId = s.id; tile.blocked = true; tile.object = null; tile.station = null; }
      }
    }
    return map;
  }
  // 固定站點（grass 磚 + station 標記，阻擋移動需走相鄰格互動）
  function applyStations(map) {
    for (const s of (C.STATION_PLACEMENT || [])) {
      const tile = map.tiles.find((t) => t.x === s.x && t.y === s.y);
      if (tile && tile.terrain === "grass" && !tile.object && !tile.buildingId && !tile.structureId && !tile.blocked) tile.station = s.type;
    }
    return map;
  }
  // Stage 6：NPC 鎮民（grass 磚 + npc 標記；阻擋移動，需走相鄰格交談）
  function applyNpcs(map) {
    for (const n of (C.NPC_PLACEMENT || [])) {
      const tile = map.tiles.find((t) => t.x === n.x && t.y === n.y);
      if (tile && tile.terrain === "grass" && !tile.object && !tile.buildingId && !tile.structureId && !tile.blocked && !tile.station) {
        tile.npc = n.type; tile.npcFacing = n.facing || "down";
      }
    }
    return map;
  }
  function applyRegions(map) {
    for (const tile of (map.tiles || [])) {
      tile.region = (tile.x >= 19 && tile.y >= 8) ? "east_deep" : (tile.x >= C.EAST_REGION_MIN_X ? "east" : null);
    }
    return map;
  }
  function applyEvents(map) {
    for (const ev of Object.values(C.EVENTS || {})) {
      if (typeof ev.x !== "number" || typeof ev.y !== "number") continue;
      const tile = map.tiles.find((t) => t.x === ev.x && t.y === ev.y);
      if (tile) tile.event = ev.id;
    }
    return map;
  }
  function applyForage(map) {
    for (const n of (C.FORAGE_NODES || [])) {
      const tile = map.tiles.find((t) => t.x === n.x && t.y === n.y);
      if (tile && !tile.object && !tile.station && !tile.buildingId && !tile.structureId && !tile.npc) {
        tile.forage = n.id;
      }
    }
    return map;
  }
  function healthyMap(map) {
    if (!map || map.width !== C.MAP_W || map.height !== C.MAP_H || !Array.isArray(map.tiles)) return false;
    if (map.tiles.length !== C.MAP_W * C.MAP_H) return false;
    const coords = new Set(), ids = new Set(), plotIndexes = new Set();
    for (const tile of map.tiles) {
      if (!tile || typeof tile.x !== "number" || typeof tile.y !== "number") return false;
      if (tile.x < 0 || tile.x >= C.MAP_W || tile.y < 0 || tile.y >= C.MAP_H) return false;
      const coord = tile.x + "," + tile.y;
      if (coords.has(coord)) return false;
      coords.add(coord);
      const expectedId = "t" + tile.x + "_" + tile.y;
      if (tile.id !== expectedId || ids.has(tile.id)) return false;
      ids.add(tile.id);
      if (!C.TERRAIN[tile.terrain]) return false;
      if (tile.terrain === "soil") {
        if (!Number.isInteger(tile.plotIndex) || tile.plotIndex < 0 || tile.plotIndex >= C.GAME.maxPlots) return false;
        if (plotIndexes.has(tile.plotIndex)) return false;
        plotIndexes.add(tile.plotIndex);
      } else if (tile.plotIndex != null) return false;
    }
    return coords.size === C.MAP_W * C.MAP_H && plotIndexes.size === C.GAME.maxPlots;
  }
  function refreshDerivedMapFields(map) {
    const canonical = makeMap();
    const byId = {};
    for (const tile of (canonical.tiles || [])) byId[tile.id] = tile;
    for (const tile of (map.tiles || [])) {
      const ref = byId[tile.id];
      if (!ref) continue;
      tile.region = ref.region || null;
      tile.bridge = !!ref.bridge;
      tile.event = ref.event || null;
      tile.forage = ref.forage || null;
      if (ref.terrain === "soil") {
        tile.terrain = "soil";
        tile.plotIndex = ref.plotIndex;
      } else if (tile.terrain === "soil" || tile.plotIndex != null) {
        tile.terrain = ref.terrain;
        tile.plotIndex = null;
      } else {
        tile.terrain = ref.terrain;
      }
      if (ref.structureId) {
        tile.structureId = ref.structureId;
        tile.blocked = true;
        tile.station = null;
        tile.npc = null;
        tile.npcFacing = null;
        tile.object = null;
      } else {
        tile.structureId = null;
        tile.blocked = false;
        tile.station = ref.station || null;
        tile.npc = ref.npc || null;
        tile.npcFacing = ref.npc ? (ref.npcFacing || "down") : null;
        if (ref.station || ref.npc || ref.bridge || ref.event || ref.forage) {
          tile.object = null;
        }
      }
    }
    map.soilCount = (map.tiles || []).filter((t) => t.terrain === "soil").length;
    return map;
  }
  function nonNegativeNumber(value, fallback) {
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  }
  function tileById(map, id) {
    return (map.tiles || []).find((t) => t.id === id) || null;
  }
  function freeWorldTile(tile) {
    return !!(tile && ["grass", "path"].includes(tile.terrain) && tile.plotIndex == null
      && !tile.object && !tile.station && !tile.structureId && !tile.buildingId && !tile.npc
      && !tile.bridge && !tile.event && !tile.forage && !tile.adventureSite && !tile.region && !tile.blocked);
  }
  function nearestWorldTile(map, preferred, allowed) {
    return (map.tiles || []).filter(allowed).sort((a, b) => {
      const distance = (tile) => Math.abs(tile.x - preferred.x) + Math.abs(tile.y - preferred.y);
      return distance(a) - distance(b) || a.y - b.y || a.x - b.x;
    })[0] || null;
  }
  function relocatePicnicNpcs(map, adventure, player, rawBuildings, state) {
    if (!(adventure && adventure.claimed && adventure.claimed.c3_harvest_picnic)) return;
    const occupied = new Set((rawBuildings || []).filter((b) => b && C.BUILDINGS[b.type]).map((b) => b.tileId));
    Object.values(adventure.siteTiles || C.WORLD_PROJECT_SITES || {}).forEach((id) => occupied.add(id));
    for (const tile of map.tiles) { if (tile.npc) { tile.npc = null; tile.npcFacing = null; } }
    const saved = adventure.partyTiles || {};
    const positions = {};
    for (const [id, defaultId] of Object.entries(C.PICNIC_NPC_SEATS || {})) {
      const preferred = tileById(map, saved[id]) || tileById(map, defaultId);
      if (!preferred) continue;
      const allowed = (tile) => freeWorldTile(tile) && !occupied.has(tile.id) && (!player || tile.id !== player.tileId)
        && !(root.FarmDecor90?.occupied?.(state,tile) ?? root.FarmDecor90?.blocks?.(state,tile));
      const tile = allowed(preferred) ? preferred : nearestWorldTile(map, preferred, allowed);
      if (tile) { tile.npc = id; tile.npcFacing = "down"; positions[id] = tile.id; }
    }
    adventure.partyTiles = positions;
  }
  function preserveBuiltGround(map, rawBuildings) {
    for (const b of (rawBuildings || [])) {
      if (!b || !C.BUILDINGS[b.type] || structureForBuilding(b)) continue;
      const tile = tileById(map, b.tileId);
      if (!tile || tile.plotIndex != null || tile.object || tile.station || tile.structureId || tile.npc || tile.bridge || tile.event || tile.forage) continue;
      // Roads and shoreline edits must not erase an existing custom building.
      tile.terrain = "grass";
    }
  }
  function configureWorld(state) {
    if (!state || !state.map || !state.adventure || typeof state.adventure !== "object" || Array.isArray(state.adventure)) return state;
    const map = state.map, adventure = state.adventure;
    for (const tile of map.tiles) {
      if (!tile.adventureSite) continue;
      delete tile.adventureSite;
      if (!tile.structureId) tile.blocked = false;
    }
    const saved = adventure.siteTiles || {}, positions = {};
    for (const [id, defaultId] of Object.entries(C.WORLD_PROJECT_SITES || {})) {
      const preferred = tileById(map, saved[id]) || tileById(map, defaultId);
      if (!preferred) continue;
      const available = tile => freeWorldTile(tile) && !(root.FarmDecor90?.occupied?.(state,tile) ?? root.FarmDecor90?.blocks?.(state,tile));
      const tile = available(preferred) ? preferred : nearestWorldTile(map, preferred, available);
      if (tile) { tile.adventureSite = id; tile.blocked = true; positions[id] = tile.id; }
    }
    adventure.siteTiles = positions;
    relocatePicnicNpcs(map, adventure, state.player, state.buildings, state);
    return state;
  }
  function structureForBuilding(b) {
    if (!b || !b.type) return null;
    const expectedById = typeof b.id === "string" && b.id.slice(0, 2) === "b_" ? b.id.slice(2) : "";
    return (C.STRUCTURES || []).find((s) => s.building === b.type
      && (s.id === b.structureId || s.id === expectedById || b.tileId === "t" + s.x + "_" + s.y)) || null;
  }
  function clearBuildingIds(map) {
    for (const tile of (map.tiles || [])) tile.buildingId = null;
  }
  function canPlacePreservedBuilding(tile) {
    return !!(tile && tile.terrain === "grass" && !tile.object && !tile.station && !tile.structureId
      && !tile.blocked && !tile.buildingId && !tile.npc);
  }
  function placeBuildingOnMap(map, b) {
    const structure = structureForBuilding(b);
    if (structure) {
      const footprint = [];
      for (let dy = 0; dy < structure.h; dy++) for (let dx = 0; dx < structure.w; dx++) {
        const tile = (map.tiles || []).find((t) => t.x === structure.x + dx && t.y === structure.y + dy);
        if (!tile || (tile.buildingId && tile.buildingId !== b.id)) return false;
        footprint.push(tile);
      }
      footprint.forEach((tile) => { tile.buildingId = b.id; });
      return true;
    }
    const tile = tileById(map, b.tileId);
    if (!canPlacePreservedBuilding(tile)) return false;
    tile.buildingId = b.id;
    return true;
  }
  function sanitizeBuilding(raw, map, usedIds) {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !raw.id || usedIds.has(raw.id)) return null;
    if (!C.BUILDINGS[raw.type]) return null;
    const b = Object.assign({}, raw);
    // R74：R73 以前的建物可能沒有 level；保留原建物/座標，僅補 Lv1。
    // 同時把非數字、低於 1 或高於定義上限的值夾回合法範圍，避免髒存檔讀壞效果表。
    const levels = C.BUILDINGS[b.type].levels;
    const maxLevel = Array.isArray(levels) && levels.length ? levels.length : 1;
    const rawLevel = Number.isFinite(b.level) ? Math.floor(b.level) : 1;
    b.level = Math.max(1, Math.min(maxLevel, rawLevel));
    const structure = structureForBuilding(b);
    if (structure) {
      b.structureId = structure.id;
      b.tileId = "t" + structure.x + "_" + structure.y;
    } else if (typeof b.tileId !== "string" || !tileById(map, b.tileId)) {
      return null;
    }
    if (!placeBuildingOnMap(map, b)) return null;
    usedIds.add(b.id);
    return b;
  }
  function buildingCanHouseAnimal(building, animalType) {
    const def = building && C.BUILDINGS[building.type];
    const unlocks = def && def.effect && def.effect.unlockAnimal;
    return Array.isArray(unlocks) && unlocks.indexOf(animalType) !== -1;
  }
  function sanitizeAnimals(sourceAnimals, seededAnimals, buildings) {
    const animals = [];
    const usedIds = new Set();
    const byId = {};
    for (const b of buildings) byId[b.id] = b;
    const source = Array.isArray(sourceAnimals) ? sourceAnimals : seededAnimals;
    function add(raw) {
      if (!raw || typeof raw !== "object" || !C.ANIMALS[raw.type]) return;
      let home = byId[raw.homeId];
      if (!buildingCanHouseAnimal(home, raw.type)) home = buildings.find((b) => buildingCanHouseAnimal(b, raw.type));
      if (!home) return;
      let id = typeof raw.id === "string" && raw.id ? raw.id : "a_" + raw.type + "_" + (animals.length + 1);
      while (usedIds.has(id)) id = id + "_m";
      const a = Object.assign({}, raw, { id, homeId: home.id });
      usedIds.add(id);
      animals.push(a);
    }
    (source || []).forEach(add);
    return animals;
  }
  function canPlayerStandOn(map, tile, flags) {
    if (!tile) return false;
    if (tile.terrain === "water") return !!(tile.bridge && flags && flags.bridgeRepaired);
    if (tile.region === "east" && !(flags && flags.bridgeRepaired)) return false;
    if (tile.region === "east_deep" && !(flags && flags.eastDeepUnlocked)) return false;
    return !!(C.TERRAIN[tile.terrain] && !tile.object && !tile.station && !tile.npc
      && !tile.blocked && !tile.structureId && !tile.buildingId);
  }
  function sanitizePlayer(defPlayer, rawPlayer, map, flags) {
    const player = Object.assign({}, defPlayer, rawPlayer);
    const tile = tileById(map, player.tileId);
    if (!canPlayerStandOn(map, tile, flags)) return Object.assign({}, defPlayer);
    player.tileId = tile.id;
    player.x = tile.x;
    player.y = tile.y;
    if (["up", "down", "left", "right"].indexOf(player.facing) === -1) player.facing = defPlayer.facing;
    // Timers and action callbacks do not survive a process/reload. Resume from the
    // last reached physics tile, never from a stranded walk/action pose.
    player.action = "idle";
    player.actionTargetTileId = null;
    player.actionEndsAt = 0;
    return player;
  }
  function rebuildMapPreservingEntities(state, now) {
    const map = makeMap();
    const seeded = seedStructures(map, now);
    relocatePicnicNpcs(map, state.adventure, state.player, state.buildings, state);
    preserveBuiltGround(map, state.buildings);
    clearBuildingIds(map);
    const buildings = [];
    const usedBuildingIds = new Set();
    const addBuilding = (raw) => {
      const b = sanitizeBuilding(raw, map, usedBuildingIds);
      if (b) buildings.push(b);
    };
    if (Array.isArray(state.buildings)) state.buildings.forEach(addBuilding);
    seeded.buildings.forEach(addBuilding);
    return {
      map,
      buildings,
      animals: sanitizeAnimals(state.animals, seeded.animals, buildings),
    };
  }
  function reconcileBuildingsOnMap(map, rawBuildings, seededBuildings) {
    clearBuildingIds(map);
    const buildings = [];
    const usedBuildingIds = new Set();
    const addBuilding = (raw) => {
      const b = sanitizeBuilding(raw, map, usedBuildingIds);
      if (b) buildings.push(b);
    };
    if (Array.isArray(rawBuildings)) rawBuildings.forEach(addBuilding);
    for (const seeded of (seededBuildings || [])) {
      const structure = structureForBuilding(seeded);
      const alreadyPresent = structure && buildings.some((b) => b.structureId === structure.id);
      if (!alreadyPresent) addBuilding(seeded);
    }
    return buildings;
  }

  // 由 MAP_LAYOUT 產生大世界（soil→plot、grass/path/water、障礙、多格建築、站點、橋、事件點）
  function makeMap() {
    const layout = C.MAP_LAYOUT;
    const tiles = [];
    let plotIndex = 0;
    for (let y = 0; y < layout.length; y++) {
      for (let x = 0; x < layout[y].length; x++) {
        const ch = layout[y][x];
        // Stage 5：B=斷橋（水上、修好才可走）、E=事件點（草地上）
        let terrain, obstacle = null, bridge = false, event = null;
        if (ch === "B") { terrain = "water"; bridge = true; }
        else if (ch === "E") { terrain = "grass"; event = "east_clearing"; }
        else if (ch === "D") { terrain = "grass"; event = "east_deep_gate"; }
        else { obstacle = C.OBSTACLE_CODE[ch] || null; terrain = obstacle ? "grass" : (C.TERRAIN_CODE[ch] || "grass"); }
        const region = (x >= 19 && y >= 8) ? "east_deep" : (x >= C.EAST_REGION_MIN_X ? "east" : null); // 東林封鎖區（修橋後解鎖）
        tiles.push({
          id: "t" + x + "_" + y, x, y, terrain,
          object: obstacle,       // rock/stump/bush/tree（障礙，蓋在草地上）
          station: null,          // 固定站點（order_board/storage/mailbox/well/sign）
          structureId: null,      // 多格建築 footprint
          blocked: false,         // 不可走（水/障礙/建築 footprint 之外的明確阻擋）
          buildingId: null,       // 對應 state.buildings（動物家）
          bridge,                 // Stage 5：斷橋磚（修好後可走）
          event,                  // Stage 5：事件點 id（走過去觸發）
          forage: null,           // Stage 12：東林採集點 id
          region,                 // Stage 5：east＝東林封鎖區
          npc: null,              // Stage 6：NPC 鎮民 id（走相鄰交談）
          plotIndex: terrain === "soil" ? plotIndex++ : null,
        });
      }
    }
    const map = { width: layout[0].length, height: layout.length, tiles, soilCount: plotIndex, landscapeVersion: 75 };
    applyRegions(map);
    applyStructures(map);
    applyStations(map);
    applyNpcs(map);
    applyEvents(map);
    applyForage(map);
    return map;
  }

  // 由 STRUCTURES 預置動物家（雞舍起始 1 隻雞，動物可見＋可收集）+ 對應 buildingId
  // Stage 7：動物物件（含照護欄位）。affinity 為「上次照護當下的已收藏值」，
  // 實際親密度由 game.js 依經過時間衰減後現算，不在這裡模擬。
  function makeAnimal(id, type, homeId, now) {
    return { id, type, homeId, lastProducedAt: now,
      affinity: 0, lastCaredAt: now, lastFedAt: 0, lastWateredAt: 0, lastGroomedAt: 0,
      bestAffinity: 0 }; // Stage 11：歷史最高親密度（affinity 會隨時間衰減，Journal 的「曾經養到開心」里程碑要靠這個高水位，不能讀現值）
  }
  function seedStructures(map, now) {
    const buildings = [], animals = [];
    for (const s of (C.STRUCTURES || [])) {
      if (!s.building) continue;
      const b = { id: "b_" + s.id, type: s.building, tileId: "t" + s.x + "_" + s.y, structureId: s.id, builtAt: now, level: 1 };
      buildings.push(b);
      // footprint 磚的 buildingId 指向此 building（供收集互動）
      map.tiles.forEach((t) => { if (t.structureId === s.id) t.buildingId = b.id; });
      if (s.building === "chickenCoop") animals.push(makeAnimal("a_" + s.id + "_1", "chicken", b.id, now));
    }
    return { buildings, animals };
  }

  // 預設新存檔
  function defaultState(now) {
    now = now || Date.now();
    const map = makeMap();
    const seeded = seedStructures(map, now);
    return {
      version: C.GAME.version,
      createdAt: now,
      lastSeenAt: now,
      coins: C.GAME.startCoins,
      xp: 0,
      level: 1,
      selectedSeed: "wheat",
      selectedCare: "water",
      gender: "f",                             // Stage 6：主角性別（f=Miri / m=Kai），可在設定切換
      useSprites: true,
      storage: { items: {}, quality: {} },    // 一般品項與 R72A 優質作物分開保存
      plots: makePlots(C.GAME.maxPlots),      // 預建 maxPlots，soil 磚 1:1 對應；activePlotCount 控可用數
      upgrades: { plotCount: 0, growthSpeed: 0, sellBonus: 0, storageLevel: 0, helperLevel: 0 },
      orders: [],
      ordersSeededAt: 0,
      orderStreak: 0,
      weather: { id: "clear", untilMs: 0 },
      season: { id: "春", untilMs: now + (C.SEASON_DURATION_MS || 0) },
      achievements: {},                        // { id: true }
      // ===== MVP2 =====
      materials: { wood: 0, stone: 0, compost: 0 },
      map: map,
      buildings: seeded.buildings,             // 預置雞舍/畜舍（多格結構）
      animals: seeded.animals,                 // 預置雞舍 1 隻雞（可見＋可收集）
      // ===== 可走動世界 + camera =====
      camera: { x: 0, y: 0, followPlayer: true, focusTileId: null, focusUntil: 0 },
      player: { tileId: "t" + C.PLAYER_START.x + "_" + C.PLAYER_START.y, x: C.PLAYER_START.x, y: C.PLAYER_START.y,
                facing: "down", action: "idle", actionTargetTileId: null, actionEndsAt: 0 },
      interaction: { tool: "hand", buildType: null, selectedTileId: null, pendingPath: [], lastInvalidReason: null },
      // ===== 故事任務（地圖驅動）=====
      story: { questId: C.FIRST_QUEST, completed: {}, dialogueSeen: {}, markers: [] },
      mail: { unlocked: {}, read: {}, replied: false },
      // ===== Stage 5：世界探索旗標（修橋/事件）=====
      flags: { r78CareIntro: false, bridgeRepaired: false, eventsClaimed: {}, seasonEventsClaimed: {}, forageNodes: {}, eastForageDiscovered: false, eastForageReported: false, eastDeepUnlocked: false, unlocksSeen: { seeds: 1, upgrades: 1 } },
      stats: { harvested: {}, fulfilledOrders: 0, totalCoinsEarned: 0, plantCount: 0, cleared: 0, collected: {}, qualitySold: 0, npcRequestsCompleted: 0, festivalOrders: 0, seasonsReached: {} },
      discoveries: { items: {} }, // { [itemId]: firstDiscoveredAt }
      collections: {},            // { [collectibleId]: true }
      daily: { day: null, stamps: 0 },
      heirloom: { started: false, sunWheat: 0, delivered: false, choice: null, deliveredAt: 0 },
      r75Sunplay: { sunlight: 0, mirrorLevel: 0, bottleLevel: 0, firstRefracted: false, firstCaught: false, firstRipened: false, rack: { cropId: null, itemId: null, startedAt: 0, readyAt: 0, ready: false } },
      settings: { smartAssistant: true, smartAssistantCollapsed: true, offlineSummary: true, soundEnabled: true, soundVolume: 0.55, performanceMode: "auto", textSize: "medium", mapViewMode: "fit" },
      lastOfflineSummary: null,
      // ===== Stage 10：NPC 重複委託（依 npcId 為 key，同一時間每位 NPC 最多一張進行中）=====
      npcRequests: {},   // { [npcId]: { id, npcId, wants:{itemId:qty}, rewardCoins, rewardXp, createdAt } }
      npcRequestLog: {}, // { [npcId]: { lastRequestAt: 0, fulfilledCount: 0 } }
      npcSideQuests: {}, // { [npcId]: { id, status, startedAt, completedAt } }
    };
  }

  // 存檔代碼可以從別人那裡貼過來。訂單的品項和稀有度會直接畫到畫面上，
  // 認不得的整張丟掉：不然輕則訂單頁打不開、遊戲進不去，重則把夾帶的程式跑起來。補單會自己補滿。
  function validOrder(o) {
    if (!o || typeof o !== "object" || typeof o.id !== "string" || !/^[\w-]{1,96}$/.test(o.id) || !Object.prototype.hasOwnProperty.call(C.ORDER_RARITY || {}, o.rarity)) return false;
    if (!o.wants || typeof o.wants !== "object" || Array.isArray(o.wants) || !Number.isFinite(o.rewardCoins) || !Number.isFinite(o.rewardXp)) return false;
    const wants = Object.entries(o.wants);
    return wants.length > 0 && wants.every(([id, n]) => /^[\w-]{1,48}$/.test(id) && !(id in Object.prototype) && !!(C.getItemDef ? C.getItemDef(id) : C.CROPS[id]) && Number.isInteger(n) && n > 0);
  }

  // 鄰居的委託：要的東西或報酬壞掉就整張拿掉，鄰居會再開口。
  function validRequest(r) {
    return !!(r && typeof r === "object" && r.wants && typeof r.wants === "object" && !Array.isArray(r.wants) && Number.isFinite(r.rewardCoins) && Number.isFinite(r.rewardXp)
      && Object.entries(r.wants).length && Object.entries(r.wants).every(([id, n]) => /^[\w-]{1,48}$/.test(id) && !(id in Object.prototype) && Number.isInteger(n) && n > 0));
  }
  // 田格也一樣：空值補成空田，認不得的作物清成空田。以前只要有一格壞掉，開場算收成就當掉，遊戲從此打不開。
  function validPlot(raw, i, at) {
    const p = raw && typeof raw === "object" && !Array.isArray(raw) ? Object.assign({}, raw) : {};
    if (typeof p.id !== "string" || !/^[\w-]{1,24}$/.test(p.id)) p.id = "p" + String(i + 1).padStart(2, "0");
    if (typeof p.cropId !== "string" || !Object.prototype.hasOwnProperty.call(C.CROPS, p.cropId)) { p.cropId = null; p.plantedAt = 0; delete p.wateredAt; delete p.careMode; return p; }
    if (!Number.isFinite(p.plantedAt)) p.plantedAt = at; // 作物認得、只是時間壞了：當成剛種下
    if (p.wateredAt != null && !Number.isFinite(p.wateredAt)) delete p.wateredAt;
    return p;
  }

  // 版本遷移：保證舊存檔欄位補齊（向後相容）
  function migrate(state) {
    if (state.buildings != null && !Array.isArray(state.buildings)) state = Object.assign({}, state, { buildings: null });
    const def = defaultState(state.lastSeenAt || Date.now());
    const merged = Object.assign({}, def, state);
    // 深層補齊巢狀物件
    merged.storage = Object.assign({ items: {}, quality: {} }, state.storage);
    merged.storage.items = Object.assign({}, state.storage && state.storage.items);
    merged.storage.quality = Object.assign({}, state.storage && state.storage.quality);
    merged.selectedCare = ["water", "compost", "natural"].includes(state.selectedCare) ? state.selectedCare : "water";
    merged.upgrades = Object.assign({}, def.upgrades, state.upgrades);
    for (const key of Object.keys(C.UPGRADES || {})) {
      const max = Array.isArray(C.UPGRADES[key].levels) ? C.UPGRADES[key].levels.length : 0;
      const raw = Number.isFinite(merged.upgrades[key]) ? Math.floor(merged.upgrades[key]) : def.upgrades[key];
      merged.upgrades[key] = Math.max(0, Math.min(max, raw || 0));
    }
    merged.weather = Object.assign({ id: "clear", untilMs: 0 }, state.weather);
    if (typeof merged.weather.id!=="string" || !Object.prototype.hasOwnProperty.call(C.WEATHER,merged.weather.id)
        || !Number.isFinite(merged.weather.untilMs)) merged.weather = {id:"clear",untilMs:0};
    const cards=state.seasonPostcards;
    merged.seasonPostcards={};
    if(cards && typeof cards==="object"){
      for(const {id} of C.SEASONS)for(const w of Object.keys(C.WEATHER)){
        const key=id+":"+w;
        if(cards[key]===true)merged.seasonPostcards[key]=true;
      }
    }
    merged.season = Object.assign({ id: "春", untilMs: def.season.untilMs }, state.season);
    if (!(C.SEASONS || []).some((s) => s.id === merged.season.id)) merged.season.id = "春";
    if (!Number.isFinite(merged.season.untilMs)) merged.season.untilMs = def.season.untilMs;
    merged.achievements = Object.assign({}, state.achievements);
    merged.stats = Object.assign({}, def.stats, state.stats);
    merged.stats.harvested = Object.assign({}, state.stats && state.stats.harvested);
    merged.stats.collected = Object.assign({}, state.stats && state.stats.collected);
    merged.stats.seasonsReached = Object.assign({}, state.stats && state.stats.seasonsReached);
    merged.mail = Object.assign({}, def.mail, state.mail);
    merged.mail.unlocked = Object.assign({}, state.mail && state.mail.unlocked);
    merged.mail.read = Object.assign({}, state.mail && state.mail.read);
    merged.mail.replied = !!(state.mail && state.mail.replied);
    merged.npcRequests = Object.fromEntries(Object.entries(Object.assign({}, state.npcRequests)).filter(([, r]) => validRequest(r)));
    merged.npcRequestLog = Object.assign({}, state.npcRequestLog);
    merged.npcSideQuests = Object.assign({}, state.npcSideQuests);
    if (!Array.isArray(merged.plots) || merged.plots.length === 0) merged.plots = def.plots;
    merged.plots = Array.from(merged.plots, (p, i) => validPlot(p, i, def.lastSeenAt));
    merged.orders = (Array.isArray(merged.orders) ? merged.orders : []).filter(validOrder);
    // ===== MVP2 欄位補齊 =====
    merged.materials = Object.assign({ wood: 0, stone: 0, compost: 0 }, state.materials);
    merged.coins = nonNegativeNumber(merged.coins, def.coins);
    merged.xp = nonNegativeNumber(merged.xp, def.xp);
    merged.level = Math.max(1, Math.floor(nonNegativeNumber(merged.level, def.level)));
    for (const k of Object.keys(C.MATERIALS || {})) merged.materials[k] = nonNegativeNumber(merged.materials[k], 0);
    for (const [id, qty] of Object.entries(merged.storage.items || {})) {
      if (!Number.isFinite(qty) || qty <= 0) delete merged.storage.items[id];
      else merged.storage.items[id] = Math.floor(qty);
    }
    for (const [id, qty] of Object.entries(merged.storage.quality || {})) {
      if (!C.CROPS[id] || !Number.isFinite(qty) || qty <= 0) delete merged.storage.quality[id];
      else merged.storage.quality[id] = Math.floor(qty);
    }
    merged.flags = Object.assign({ bridgeRepaired: false, eventsClaimed: {}, seasonEventsClaimed: {}, forageNodes: {}, eastForageDiscovered: false, eastForageReported: false, eastDeepUnlocked: false, unlocksSeen: { seeds: 1, upgrades: 1 } }, state.flags);
    merged.flags.eventsClaimed = Object.assign({}, state.flags && state.flags.eventsClaimed);
    merged.flags.seasonEventsClaimed = Object.assign({}, state.flags && state.flags.seasonEventsClaimed);
    merged.flags.forageNodes = Object.assign({}, state.flags && state.flags.forageNodes);
    merged.flags.unlocksSeen = Object.assign({ seeds: 1, upgrades: 1 }, state.flags && state.flags.unlocksSeen);
    /* R78B：照顧方式的介紹進度。舊存檔沒有這個欄位——種過就算學過；新存檔要收過第一次才打開。 */
    merged.flags.r78CareIntro = typeof (state.flags && state.flags.r78CareIntro) === "boolean" ? state.flags.r78CareIntro : ((state.stats && state.stats.plantCount) || 0) > 0;
    // 地圖：尺寸相符但 tiles 不完整/不合法也視為髒存檔，重建地圖綁定資料。
    if (healthyMap(state.map)) {
      merged.map = state.map;
      if (merged.map.landscapeVersion !== 75) {
        for (const tile of merged.map.tiles) {
          if (tile.plotIndex != null || tile.object || tile.buildingId || tile.structureId || tile.station || tile.npc || tile.forage || tile.event || tile.bridge) continue;
          const code = C.MAP_LAYOUT[tile.y][tile.x];
          const terrain = C.TERRAIN_CODE[code];
          if (["grass", "path", "water"].includes(terrain)) tile.terrain = terrain;
        }
        merged.map.landscapeVersion = 75;
      }
      refreshDerivedMapFields(merged.map);
      relocatePicnicNpcs(merged.map, merged.adventure, state.player, state.buildings, merged);
      preserveBuiltGround(merged.map, state.buildings);
      merged.buildings = reconcileBuildingsOnMap(merged.map, state.buildings, def.buildings);
      merged.animals = sanitizeAnimals(Array.isArray(state.animals) ? state.animals : def.animals, def.animals, merged.buildings);
      merged.player = sanitizePlayer(def.player, state.player, merged.map, merged.flags);
    } else {
      const rebuilt = rebuildMapPreservingEntities(state, def.createdAt || state.lastSeenAt || 0);
      merged.map = rebuilt.map; merged.buildings = rebuilt.buildings; merged.animals = rebuilt.animals;
      merged.player = sanitizePlayer(def.player, state.player, merged.map, merged.flags);
    }
    // Stage 7：舊存檔的動物物件補齊照護欄位（新蓋的已經有，這裡對舊資料是 no-op）
    // Stage 11：bestAffinity 用舊 affinity 值當合理預設（沒有歷史資料，只能用現值墊底）
    merged.animals = (merged.animals || []).map((a) => Object.assign(
      { affinity: 0, lastCaredAt: a.lastProducedAt || 0, lastFedAt: 0, lastWateredAt: 0, lastGroomedAt: 0, bestAffinity: a.affinity || 0 }, a));
    // 確保 plots 數量足夠對應所有 soil 磚
    if (merged.plots.length < C.GAME.maxPlots) {
      while (merged.plots.length < C.GAME.maxPlots) merged.plots.push({ id: "p" + String(merged.plots.length + 1).padStart(2, "0"), cropId: null, plantedAt: 0 });
    }
    merged.camera = Object.assign({ x: 0, y: 0, followPlayer: true, focusTileId: null, focusUntil: 0 }, state.camera);
    merged.story = Object.assign({ questId: C.FIRST_QUEST, completed: {}, dialogueSeen: {}, markers: [] }, state.story);
    merged.discoveries = Object.assign({ items: {} }, state.discoveries);
    merged.discoveries.items = Object.assign({}, state.discoveries && state.discoveries.items);
    merged.settings = Object.assign({ smartAssistant: true, smartAssistantCollapsed: true, offlineSummary: true, soundEnabled: true, soundVolume: 0.55, performanceMode: "auto", textSize: "medium", mapViewMode: "fit" }, state.settings);
    if (!["auto", "high", "low"].includes(merged.settings.performanceMode)) merged.settings.performanceMode = "auto";
    if (!["small", "medium", "large"].includes(merged.settings.textSize)) merged.settings.textSize = "medium";
    if (!["fit", "natural"].includes(merged.settings.mapViewMode)) merged.settings.mapViewMode = "fit";
    merged.settings.soundVolume = Math.max(0, Math.min(1, Number.isFinite(merged.settings.soundVolume) ? merged.settings.soundVolume : 0.55));
    merged.lastOfflineSummary = state.lastOfflineSummary || null;
    const discoveredAtFallback = state.createdAt || state.lastSeenAt || Date.now();
    for (const [id, qty] of Object.entries(merged.stats.harvested || {})) {
      if (qty > 0 && !merged.discoveries.items[id]) merged.discoveries.items[id] = discoveredAtFallback;
    }
    for (const [id, qty] of Object.entries(merged.stats.collected || {})) {
      if (qty > 0 && !merged.discoveries.items[id]) merged.discoveries.items[id] = discoveredAtFallback;
    }
    merged.collections = Object.assign({}, state.collections);
    const dailyAPI = (typeof module !== "undefined" && module.exports) ? require("./daily.js") : root.FarmDaily;
    merged.daily = dailyAPI ? dailyAPI.normalize(state.daily) : { day: null, stamps: 0 };
    const heirloomAPI = (typeof module !== "undefined" && module.exports) ? require("./heirloom.js") : root.FarmHeirloom;
    merged.heirloom = heirloomAPI ? heirloomAPI.normalize(state.heirloom) : def.heirloom;
    merged.gender = state.gender === "m" ? "m" : "f"; // Stage 6：主角性別
    merged.interaction = Object.assign({ tool: "hand", buildType: null, selectedTileId: null, pendingPath: [], lastInvalidReason: null }, state.interaction);
    merged.interaction.pendingPath = [];
    configureWorld(merged);
    merged.player = sanitizePlayer(def.player, merged.player, merged.map, merged.flags);
    if (Sunplay) Sunplay.normalize(merged);
    merged.version = C.GAME.version;
    return merged;
  }

  // Never let a migration failure enter the first-run autosave path.
  const backupKey90 = C.GAME.saveKey + "_known_good";
  const petals=typeof module==='object' && module.exports ? require('./petals91.js') : root.FarmPetals91;
  // 匯入前的農場另外留一份；匯入後第一次開場成功才拿掉記號，沒成功就優先還原這一份。
  const importBackupKey = C.GAME.saveKey + "_backup_r31", importMark = C.GAME.saveKey + "_import_check", triedKey = C.GAME.saveKey + "_recover_tried";
  let readFailure = null, lastBackupAt = 0, ledger90 = '', starting = false;
  function readRecord(raw) {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || !Number.isFinite(value.coins) ||
        !value.storage?.items || !Array.isArray(value.plots) || value.version > C.GAME.version ||
        value.farmSchema > 91 || (value.farmSchema===91 && !value.r90Rewards?.wallet) ||
        (value.r90Rewards?.wallet!=null && (!petals?.inspect(value.r90Rewards) || root.FARM_CLOUD90_ENDPOINT)) ||
        (value.r90Rewards != null &&
          (value.r90Rewards.v !== 1 || !value.r90Rewards.events || !value.r90Rewards.standard ||
           !value.r90Rewards.gold || !value.r90Rewards.visit || !value.r90Rewards.farmId))) throw new Error("unreadable_save");
    return migrate(value);
  }
  function saveProblem() { return readFailure; }
  function mark(key, value) { try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch (_) {} }
  function peek(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function importPending(on) { if (on !== undefined) mark(importMark, on ? "1" : null); return peek(importMark) === "1"; }
  /* 開場的三個時刻。開場中先不換備份：這份農場還不知道開不開得起來，不能把上一份好的蓋掉。
     沒開成就擋住存檔，畫面改成還原備份，不會停在讀取中。 */
  function startupBegin() { starting = true; }
  function startupDone() { starting = false; importPending(false); mark(triedKey, null); }
  function startupFailed() { starting = false; readFailure = "crashed"; }
  function recoverLocal90() {
    if (!readFailure) return false;
    try {
      const previous = localStorage.getItem(C.GAME.saveKey);
      const tried = String(peek(triedKey) || "").split(",");
      let restored = null, used = "";
      for (const key of importPending() ? [importBackupKey, backupKey90] : [backupKey90, importBackupKey]) {
        const good = localStorage.getItem(key);
        if (!good || good === previous || (readFailure === "crashed" && tried.includes(key))) continue;
        try { restored = readRecord(good); used = key; break; } catch (_) { /* 這一份也讀不出來，換下一份 */ }
      }
      if (!restored) return false;
      if (previous !== null) {
        localStorage.setItem(C.GAME.saveKey + "_unreadable", previous);
      }
      // Merge only a ledger originating from this same farm. A later unlock
      // or a declined one-shot reward must survive a local recovery.
      if (restored.r90Rewards && root.FarmRewards90?.merge) {
        let current;
        try { current = JSON.parse(previous)?.r90Rewards; } catch (_) {}
        if (current?.v === 1 && current.farmId === restored.r90Rewards.farmId &&
            (!current.wallet || petals?.inspect(current)))
          restored.r90Rewards = root.FarmRewards90.merge(restored.r90Rewards, current);
      }
      localStorage.setItem(C.GAME.saveKey, JSON.stringify(restored));
      mark(triedKey, tried.concat(used).filter(Boolean).join(","));
      importPending(false);
      readFailure = null;
      return true;
    } catch (_) { return false; }
  }
  function load() {
    try {
      readFailure = null;
      if (typeof localStorage === "undefined") { readFailure = "storage"; return null; }
      const raw = localStorage.getItem(C.GAME.saveKey);
      if (raw === null) return null;
      return readRecord(raw);
    } catch (e) {
      readFailure = "unreadable";
      console.warn("讀不到農場，原始存檔已保留。");
      return null;
    }
  }

  // 安全存檔：失敗時不覆蓋既有 localStorage 內容。
  function safeSave(state) {
    if (readFailure) return { ok: false, reason: "protected_save" };
    try {
      if (typeof localStorage === "undefined") return { ok: false, reason: "storage" };
      if (root.FarmCloud90?.canSave?.(state) === false) return {ok:false,reason:"switching"};
      if (!state || typeof state !== "object" || !state.version) return { ok: false, reason: "bad_state" };
      if (state.farmSchema > 91 || !state.storage?.items || !Array.isArray(state.plots) ||
          !Number.isFinite(state.coins)) return {ok:false,reason:"invalid_save"};
      const before = localStorage.getItem(C.GAME.saveKey);
      let prior;
      if (before && (state.r90Rewards?.wallet || before.includes('"wallet"'))) prior=JSON.parse(before);
      if ((state.farmSchema===91 && !state.r90Rewards?.wallet) ||
          (state.r90Rewards?.wallet && (!petals?.inspect(state.r90Rewards) || root.FARM_CLOUD90_ENDPOINT)) ||
          (prior?.r90Rewards?.wallet && !petals?.canReplace(prior.r90Rewards,state.r90Rewards)))
        return {ok:false,reason:'stale_or_invalid_wallet'};
      state.farmSchema = state.r90Rewards?.wallet ? 91 : 90;
      const raw = JSON.stringify(state);
      JSON.parse(raw);
      const ts = Date.now();
      const ledger = state.r90Rewards ? JSON.stringify(state.r90Rewards) : '';
      // Publish the whole transaction in one setItem. Never put an uncommitted
      // debit or award in the backup if the primary write fails.
      localStorage.setItem(C.GAME.saveKey, raw);
      if (!starting && (!lastBackupAt || ts - lastBackupAt > 60000 || ledger90 !== ledger)) {
        const previous = before;
        if (previous && previous !== raw) {
          try {
            const old = prior || JSON.parse(previous);
            if (old?.storage?.items && Array.isArray(old.plots) && Number.isFinite(old.coins)) {
              if (state.r90Rewards && (!old.r90Rewards || old.r90Rewards.farmId === state.r90Rewards.farmId))
                old.r90Rewards=state.r90Rewards;
              localStorage.setItem(backupKey90, JSON.stringify(old));
              lastBackupAt = ts;
              ledger90 = ledger;
            }
          } catch (_) { /* Keep a valid backup if the previous write was interrupted. */ }
        }
      }
      try { root.FarmCloud90?.onSaved?.(state); } catch (_) { /* Local save already committed. */ }
      return { ok: true };
    } catch (e) {
      console.warn("存檔失敗：", e);
      return { ok: false, reason: "exception", error: e };
    }
  }
  function save(state) { safeSave(state); }

  // 清檔（測試用）
  function reset() {
    if (typeof localStorage === "undefined") return;
    try { localStorage.removeItem(C.GAME.saveKey); localStorage.removeItem(backupKey90); readFailure = null; } catch (e) {}
  }

  const StateAPI = { defaultState, migrate, load, save, safeSave, reset, makePlots, configureWorld, saveProblem, recoverLocal90, importPending, startupBegin, startupDone, startupFailed };
  if (typeof window !== "undefined") Object.assign(window, StateAPI);
  if (typeof module !== "undefined" && module.exports) module.exports = StateAPI;
})(typeof window !== "undefined" ? window : globalThis);
