/* Revenue comes only from a player's explicit choice to watch a particular video.
 * The account service also requires this file for the pure ledger functions.
 * Never post farming inventory or an entire save to the advertising provider.
 */
(function (root, factory) {
  "use strict";
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { ...factory(globalThis), create: factory };
  } else {
    root.FarmRewards90 = factory(root);
  }
})(typeof window !== "undefined" ? window : globalThis, function createRewards(env) {
  "use strict";

  const chapters = [
    ["c1_first_meal", "wreath", "回家的第一餐", "麥穗花環", "你烤的第一張麥餅，邊邊有焦，我那時候沒講。你祖母第一次也烤焦，照樣分著吃光光。"],
    ["c2_fishing_dock", "chime", "河邊有個落腳處", "木雕魚風鈴", "釣台那塊會叫的木板，記得吧？現在大家踩上去都免驚。"],
    ["c3_garden", "butterfly", "桌邊的小花園", "蝴蝶花牌", "你把花園整理好那天，圖圖把第一朵花夾進手記，夾到整本闔不起來。"],
    ["c4_market_expansion", "flag", "把市集撐大一點", "蘋果旗飾", "市集撐大以後，蘿拉透早就來問，今天田裡收了什麼。我說人家還在睏。"],
    ["c5_festival_dinner", "lantern", "河畔收穫祭晚餐", "河畔星燈", "那晚在河邊吃飯，圖圖平常最早睡，那天怎麼叫都不肯回家。"]
  ];
  const visitQuest = ["r90_return", "plaque", "晨光鎮回訪", "木刻紀念門牌"];
  const quests = [...chapters, visitQuest];
  const products = [
    ["daisy", "雛菊盆栽", "普通", 1],
    ["hat", "櫻花草帽", "精緻", 3],
    ["outfit", "櫻花農夫服裝", "稀有", 5],
    ["cottage", "櫻花農舍", "典藏", 8]
  ];
  const LIMITS = Object.freeze(Object.fromEntries(products.map(([id,,,n]) => [id,n])));
  // Only the local R91 client uses the new shop. Existing cloud pilots and
  // their server-side verifiers still use the original per-product protocol.
  const wallet = env.FARM_CLOUD90_ENDPOINT || env.FARM_CLOUD90_BETA || env.FARM_CLOUD90_SSV
    ? null : env.FarmPetals91;
  const DAILY = ["harvest", "sun", "build", ...(wallet ? ["orders"] : [])];
  const ORDER_USES = 3;
  const PETAL_DAILY = 2;
  const kinds = [...DAILY, "gold", "item", ...(wallet ? ["petal"] : [])];
  const balance = s => wallet?.inspect(s?.r90Rewards)?.balance || 0;
  const quantity = (s,id) => wallet?.quantity(s,id) || 0;
  const goldName = label => "黃金" + label.replace(/^木雕|^木刻/, "");
  const materials = { wood: "木料", stone: "石材" };
  const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const byId = id => quests.find(q => q[0] === id);
  const now = () => env.Date?.now() ?? Date.now();
  const today = () => Math.floor((now() + 8 * 3600000) / 86400000);
  // 這是外觀館自己的次數，與六次農務獎勵分開。已入帳的餘額永不截斷。
  function petalLeft(record, day=today(), ignoreId) {
    return Math.max(0, PETAL_DAILY - events(record).filter(e =>
      e.kind==="petal" && (e.result==="earned" || (e.result==="pending" && e.id!==ignoreId)) && e.day===day).length);
  }
  const uuid = () => env.crypto?.randomUUID?.() ||
    [now().toString(36), Math.random().toString(36).slice(2), Math.random().toString(36).slice(2)].join("-");
  const farm = () => env.__farm?.state?.();
  const doc = env.document;
  const events = record => Object.values(record?.events || {}).filter(Boolean);
  const safeInt = (n, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n > 0 ? Math.min(n, max) : 0;
  const copy = o => JSON.parse(JSON.stringify(o));

  function counts(record, day = today()) {
    const tally = { sun: 0, harvest: 0, build: 0, total: 0 };
    if (record?.legacy?.day === day) tally.sun = safeInt(record.legacy.count, 3);
    for (const e of events(record)) {
      if (e.result === "earned" && e.day === day && DAILY.includes(e.kind)) {
        tally[e.kind] = (tally[e.kind] || 0) + 1;
      }
    }
    tally.total = tally.sun + tally.harvest + tally.build + (tally.orders || 0);
    return tally;
  }
  function progress(record, target) {
    if (!own(LIMITS, target)) return 0;
    return Math.min(LIMITS[target], events(record).filter(e =>
      e.kind === "item" && e.target === target && e.result === "earned").length);
  }
  function owns(state, id) {
    const r = state?.r90Rewards;
    if (!r) return false;
    if (wallet?.item(id) && r.wallet) return quantity(state,id)>0;
    return own(LIMITS, id) ? progress(r,id) === LIMITS[id] :
      r.standard?.[id] === true || r.gold?.[id] === "earned";
  }

  // Monotone facts only. Loadout, inventory, pending crops and the physical
  // farm are never added together across two divergent saves.
  const rank = (a, b, order) => order.indexOf(a) > order.indexOf(b) ? a : b;
  function merge(local, remote) {
    const a = local || {}, b = remote || {};
    const standard = {}, gold = {}, records = {};
    for (const [,id] of quests) {
      if (a.standard?.[id] === true || b.standard?.[id] === true) standard[id] = true;
      const key = "gold-" + id;
      const phase = rank(a.gold?.[key], b.gold?.[key], ["offered","legacy","skipped","pending","earned"]);
      if (phase) gold[key] = phase;
    }
    for (const owner of [b, a]) {
      for (const [id, e] of Object.entries(owner.events || {})) {
        if (!e || e.id !== id || !/^[a-zA-Z0-9_-]{1,96}$/.test(id) || own(Object.prototype,id) || !kinds.includes(e.kind)) continue;
        const previous = records[id];
        const phase = rank(previous?.result, e.result, ["loading","pending","failed","cancelled","skipped","earned"]);
        if (!previous || phase === e.result) {
          records[id] = { ...e };
          if (previous && previous.result === e.result && phase === "earned" && ("due" in e || "due" in previous)) {
            records[id].due = Math.min(safeInt(e.due), safeInt(previous.due));
          }
        }
      }
    }
    const earlier = a.legacy || {}, other = b.legacy || {};
    const legacy = { ...(safeInt(earlier.day) > safeInt(other.day) ? earlier : other) };
    if (earlier.day === other.day) {
      legacy.count = Math.max(safeInt(earlier.count,3), safeInt(other.count,3));
      legacy.due = Math.min(safeInt(earlier.due,2), safeInt(other.due,2));
    }
    const visit = { ...((a.visit?.stage || 0) >= (b.visit?.stage || 0) ? a.visit : b.visit) };
    visit.eligible = !!(a.visit?.eligible || b.visit?.eligible);
    if (standard.plaque) visit.stage = 3;
    const combined = {
      v: 1, farmId: a.farmId || b.farmId || "", standard, gold, visit, legacy,
      events: records, harvest: a.harvest ? { ...a.harvest } : null
    };
    return wallet ? wallet.restoreLedger(combined,a,b) : combined;
  }

  function blank() {
    return { v: 1, farmId: uuid(), standard: {}, gold: {}, visit: { eligible:false, stage:0 },
      legacy: {day:today(),count:0,due:0}, events: {}, harvest: null };
  }
  function init(s, options = {}) {
    if (!s) return null;
    detached = false;
    const previous = s.r90Rewards;
    if (!previous?.v) {
      const r = s.r90Rewards = blank();
      if (!options.isNew && !options.imported) {
        for (const [quest,id] of chapters) {
          if (s.adventure?.claimed?.[quest] === true) {
            r.standard[id] = true;
            r.gold["gold-" + id] = "legacy";
            r.visit.eligible = true;
          }
        }
        const old = s.adsRewarded;
        if (old) r.legacy = {day: safeInt(old.day), count: safeInt(old.count,3), due: safeInt(old.pending,2)};
      }
    }
    delete s.adsRewarded;
    const r = s.r90Rewards;
    if (wallet) wallet.migrate(r);
    for (const [id, phase] of Object.entries(r.gold)) {
      if (phase === "offered" && !showing(s, id)) r.gold[id] = "skipped";
    }
    for (const e of events(r)) {
      if (e.id === active?.id) continue;
      if (e.result === "loading") e.result = "failed";
      // 沒有伺服器可以回頭問的獎勵，遊戲重開後就不會再有回音。
      // 留著「確認中」會把三種農務獎勵永遠鎖住，所以當成沒看完。
      if (e.result === "pending" && !e.ssv && !e.bound) {
        e.result = "cancelled";
        if (e.kind === "gold" && r.gold[e.target] === "pending") r.gold[e.target] = "skipped";
      }
    }
    // A committed claim is never turned into a new offer by reloading.
    if (doc) queueMicrotask(() => { if (farm() === s) void recover(s); });
    return r;
  }

  function prepareImport(incoming, current) {
    delete incoming.adsRewarded;
    const local = current?.r90Rewards;
    incoming.r90Rewards = local ? copy(local) : blank();
    if(wallet)wallet.migrate(incoming.r90Rewards);
    incoming.r90Rewards.harvest = null;
    return incoming;
  }
  function hasVisit(s) {
    return !!s?.r90Rewards?.visit?.eligible && !owns(s, "plaque");
  }
  function onHarvest(s, plotIndex, cropId, added) {
    if (!s?.r90Rewards || !(added > 0) || !Number.isInteger(plotIndex) || !env.CROPS?.[cropId]) return;
    s.r90Rewards.harvest = { id: uuid(), plotIndex, cropId };
  }
  function onClaim(s, questId) {
    const row = byId(questId);
    if (!row || !s?.r90Rewards || owns(s,row[1])) return false;
    if (questId === visitQuest[0] ? !hasVisit(s) || s.r90Rewards.visit.stage !== 2 : !s.adventure?.claimed?.[questId]) return false;
    const r = s.r90Rewards;
    if (questId === visitQuest[0]) r.visit.stage = 3;
    r.standard[row[1]] = true;
    const target = "gold-" + row[1];
    if (r.gold[target]) return false;
    r.gold[target] = "offered";
    if (doc && farm() === s) {
      queue.push({s, row, target});
      // The kitchen still has to consume the shared bread in this call stack.
      queueMicrotask(showNextClaim);
      return true;
    }
    r.gold[target] = "skipped";
    return false;
  }

  function support(s) {
    const G = env.Game;
    if (!s?.map?.tiles || !G) return [];
    const eligible = [];
    function add(key, label, cost) {
      const missing = [];
      for (const [id,need] of Object.entries(cost || {})) {
        const have = id === "coins" ? s.coins : env.MATERIALS?.[id] ? s.materials?.[id] : s.storage?.items?.[id];
        const n = need - (have || 0);
        if (n > 0) {
          if (!own(materials,id) || n !== 1) return;
          missing.push(id);
        }
      }
      if (missing.length === 1 && !events(s.r90Rewards).some(e => e.kind === "build" && e.target === key && e.result === "earned")) {
        eligible.push({ target:key, label, material:missing[0] });
      }
    }
    if (G.canRepairBridge?.(s)?.reason === "materials") add("repair-bridge", "修復東邊斷橋", env.BRIDGE_COST);
    for (const p of env.AdventureAPI?.projects(s) || []) {
      if (p.status === "available" && !p.restored) add("repair-" + p.id, "修復" + p.name, p.cost);
    }
    const land = s.map.tiles.some(t => G.canBuildOn(s,t) && G.isWalkable(s,t) && t.id !== s.player?.tileId);
    if (land) {
      for (const type of env.BUILDING_ORDER || []) {
        if (!G.buildingUnlocked(s,type) || G.buildingAtMaxCount(s,type)) continue;
        const def = env.BUILDINGS[type];
        const nth = G.buildingCount(s,type) + 1;
        add("build-" + type + "-" + nth, "建造" + def.name + (nth > 1 ? "（第 " + nth + " 座）" : ""), def.cost);
      }
    }
    for (const building of s.buildings || []) {
      const upgrade = G.nextBuildingUpgrade(s,building.id);
      if (upgrade) add("upgrade-" + building.id + "-" + upgrade.level,
        env.BUILDINGS[building.type].name + "升至 " + upgrade.level + " 級", upgrade.cost);
    }
    return eligible;
  }

  let active = null, page = null, dirty = null, checking = null, detached = false;
  const queue = [];
  const isGuest = () => !env.FarmCloud90?.isBound?.();
  const ownerId = () => env.FarmCloud90?.accountId?.() || "";
  const ssvEnabled = () => env.FarmCloud90?.ssvEnabled?.() === true;
  const canRequest = () => !!env.FarmRewardVideo90 && env.Capacitor?.isNativePlatform?.() === true &&
    (env.FARM_CLOUD90_SSV !== true || ssvEnabled());
  const showing = (s,id) => (page?.s === s && page.target === id) ||
    queue.some(row => row.s === s && row.target === id);
  const attached = s => !detached && (farm() === s || (!doc && !farm()));
  function persist(s) {
    if (!attached(s)) return false;
    let saved;
    try {
      saved = env.__farm?.safeSaveNow ? env.__farm.safeSaveNow() : env.safeSave?.(s);
    } catch (_) { saved = null; }
    dirty = saved?.ok === true ? null : s;
    return !dirty;
  }
  // 本機獎勵等不到回音時不能一直擋著下一支；晚到的回音仍會照原本那一筆入帳。
  const inflight = e => e.result === "loading" ||
    e.result === "pending" && (!!e.ssv || !!e.bound || e.id === active?.id);
  function capacity(s) {
    const sun = env.FarmSunplay;
    return sun ? sun.bottleCapacity(s) - sun.sunlight(s) : 0;
  }
  function room(s) { return env.Game.storageCapacity(s) - env.Game.storageUsed(s); }
  function allowance(s, kind, target) {
    const r = s.r90Rewards;
    if (!r || dirty === s) return "進度還沒存好，請確認裝置空間。";
    const records = events(r);
    if (kind === "gold") return r.gold[target] === "offered" && showing(s,target) ? "" : "這次領獎已結束。";
    const pending = "正在確認上一筆獎勵，確認後就能繼續。";
    if (kind === "petal") {
      if (!petalLeft(r)) return "今天的花瓣幣已領完，明天再來。";
      if(!wallet || target!=="wallet" || !isGuest() || !wallet.hasSpace(s))return "目前無法再兌換商品。";
      // A local SDK may have been interrupted by the OS. An unanswered
      // receipt must never block the whole wallet after a restart.
      return active ? pending : "";
    }
    if (kind === "item") {
      if(wallet)return "請從外觀館領取花瓣幣。";
      if (!own(LIMITS,target) || owns(s,target)) return "已解鎖。";
      return records.some(e => e.kind === kind && e.target === target && inflight(e)) ? pending : "";
    }
    if (!DAILY.includes(kind) || !s.adventure?.claimed?.c1_first_meal) return "完成回家的第一餐後開放。";
    const n = counts(r);
    if (n.total >= 6 || n[kind] >= 2) return "今天已領完，明天再來。";
    if (records.some(e => DAILY.includes(e.kind) && inflight(e))) return pending;
    if (kind === "orders") {
      if (target !== "board" || !isGuest() || ssvEnabled()) return "目前無法領取訂單加成。";
      return env.Game.orderBonusLeft(s) ? "用完這次的加成，就能再領。" : "";
    }
    if (kind === "sun") {
      if (r.legacy?.due || records.some(e => e.kind === "sun" && e.due)) return "上次的陽光會在瓶裡有空位時補上。";
      return capacity(s) < 2 ? "蓄光瓶要先空出 2 格。" : "";
    }
    if (kind === "harvest") {
      if (records.some(e => e.kind === "harvest" && e.due)) return "先整理倉庫，收下上次的作物。";
      if (!target || target !== r.harvest?.id || !env.CROPS?.[r.harvest.cropId] ||
          records.some(e => e.kind === kind && e.target === target && e.result === "earned")) return "親手收成下一畦再來。";
      return room(s) < 1 ? "倉庫要先空出 1 格。" : "";
    }
    return support(s).some(row => row.target === target) ? "" : "請再確認工程需要的材料。";
  }

  // Pending quantities are carried by the original receipt, never a new view.
  function deliver(s) {
    let changed = false;
    const r = s.r90Rewards;
    for (const e of [r.legacy, ...events(r)]) {
      if (e?.kind === "orders") continue; // 只有成功交單才會扣掉次數。
      const due = safeInt(e?.due,2);
      if (!due) continue;
      let amount = 0;
      if (e === r.legacy || e.kind === "sun") {
        if (capacity(s) > 0) amount = env.FarmSunplay.addSunlight(s,due);
      } else if (e.kind === "harvest" && room(s) > 0 && own(env.CROPS,e.cropId)) {
        amount = env.Game.addToStorage(s,e.cropId,1).added;
      } else if (e.kind === "build" && own(materials,e.material)) {
        env.Game.grantMaterials(s,{[e.material]:1});
        amount = 1;
      }
      if (amount > 0) {
        e.due = Math.max(0,due-amount);
        changed = true;
      }
    }
    return changed;
  }
  function credit(s, e) {
    if (e.result === "earned") return false;
    const r = s.r90Rewards;
    if (e.kind==="petal" && !petalLeft(r,e.day,e.id)) return false;
    if (e.kind === "orders") {
      const n = counts(r, e.day);
      if (e.result !== "pending" || env.Game.orderBonusLeft(s) || n.total >= 6 || n.orders >= 2) return false;
      e.due = ORDER_USES;
    }
    e.result = "earned";
    if (e.kind === "gold") r.gold[e.target] = "earned";
    else if (DAILY.includes(e.kind) && e.kind !== "orders") e.due = e.kind === "sun" ? 2 : 1;
    deliver(s);
    persist(s);
    env.FarmAudio?.play?.("reward");
    env.__farm?.refreshResources?.();
    return true;
  }
  function receipt(e) {
    const {id,kind,target,day,leaseId,ssv,unit,cropId,material} = e;
    return {id,kind,target,day,leaseId,ssv,unit,cropId,material};
  }
  async function cloud(method,args) {
    try { return await env.FarmCloud90?.[method]?.(args) || {ok:false}; }
    catch (_) { return {ok:false}; }
  }
  async function finish(s, e, checking = false) {
    if (!e.ssv && (!e.bound || isGuest())) return true;
    const result = e.result;
    const ack = await cloud("finishReward",{ ...receipt(e),result,checking,event:{ ...e } });
    if (!attached(s)) return false;
    const live = s.r90Rewards.events[e.id];
    if (live && live.result === result) {
      const changed = !!live.unsynced !== !ack.ok;
      if (ack.ok) delete live.unsynced;
      else live.unsynced = true;
      if (changed) persist(s);
    }
    return !!ack.ok;
  }
  const checks = new Map();
  async function verifyEvent(s,event) {
    const ack = await cloud("verifyReward",{id:event.id,ssv:event.ssv});
    if (!attached(s) || !ack.ok || ack.id !== event.id || (event.ssv && ack.ssv !== true)) return;
    const e = s.r90Rewards.events[event.id];
    if (!e || !["pending","cancelled"].includes(e.result)) return;
    if (ack.result === "earned") {
      checks.delete(e.id);
      credit(s,e);
      if (page?.s === s) tell(page,success(s,e));
      else env.__farm?.toast?.(success(s,e));
    } else if (["cancelled","skipped","failed"].includes(ack.result)) {
      e.result = ack.result;
      if (e.kind === "gold") s.r90Rewards.gold[e.target] = "skipped";
      persist(s);
    }
  }
  async function recover(s) {
    if (!attached(s) || !s.r90Rewards || checking || active) return;
    checking = s;
    try {
      const changed = deliver(s);
      if (changed || dirty === s) {
        if (persist(s) && changed) {
          env.__farm?.refreshResources?.();
          env.__farm?.toast?.("已補上之前還沒收到的農務獎勵。");
        }
        if (page?.s === s) render();
      }
      if ((isGuest() && !ssvEnabled()) || env.navigator?.onLine === false) return;
      for (const event of events(s.r90Rewards)) {
        if (!attached(s) || active) break;
        if (!event.ssv && (!event.bound || isGuest())) continue;
        if (event.ssv && isGuest() && !ssvEnabled()) continue;
        if (!event.unsynced && event.result !== "pending") continue;
        const schedule = checks.get(event.id);
        if (schedule?.next > now()) continue;
        const delay = Math.min(300000,(schedule?.delay || 2500)*2);
        checks.set(event.id,{delay,next:now()+delay});
        if (event.unsynced) await finish(s,event,true);
        if (event.result === "pending") await verifyEvent(s,event);
      }
    } finally { checking = null; }
  }
  function offered(pageRef) { return !!pageRef && pageRef === page && attached(pageRef.s); }
  function tell(view, text) {
    if (offered(view)) { view.notice = text; render(); }
  }
  function success(s, e) {
    if (dirty === s) return "獎勵正在儲存。請保留遊戲畫面，並確認裝置空間。";
    if (e.kind === "orders") return "訂單加成領到了！交單時會自動加上去。";
    if (e.due) return "已記下這次獎勵，有空位時會自動補上。";
    if (e.kind === "petal" || (e.kind==="item" && s.r90Rewards.wallet?.folded[e.id]))
      return "收到 "+wallet.AD+" 枚花瓣幣，目前有 "+balance(s)+" 枚。";
    if (e.kind === "item") {
      const item = products.find(p => p[0] === e.target);
      return owns(s,e.target) ? item[1] + "已解鎖，現在就能使用。" :
        item[1] + "已累計 " + progress(s.r90Rewards,e.target) + "／" + item[3] + " 支。";
    }
    if (e.kind === "gold") return "黃金款已入藏，兩款都能自由布置。";
    if (e.kind === "build") return "已收下 1 份" + materials[e.material] + "。回到農場就能動工。";
    if (e.kind === "harvest") return "倉庫裡多了 1 份" + env.CROPS[e.cropId].name + "。";
    return "蓄光瓶裡多了 2 點陽光。";
  }
  async function watch(view, kind, target) {
    if (!offered(view) || active || !view.available || !canRequest()) return;
    if(kind==="petal"){
      if(!wallet||view.tab!=="shop"||view.offer!=="earn"||target!=="wallet")return;
      view.offer=null;
      view.scrollTo=view.previousScroll||0;
    }
    if (env.navigator?.onLine === false) {
      view.available = false;
      return tell(view, "目前離線。連線後可在這一頁再試。");
    }
    const s = view.s;
    const reason = allowance(s,kind,target);
    if (reason) return tell(view, reason);
    const bound = !isGuest(), owner = ownerId(), day = today();
    const id = uuid(), r = s.r90Rewards;
    const entry = {id,kind,target,day,bound,result:"loading"};
    if (ssvEnabled()) {
      entry.ssv = true;
      entry.unit = env.FarmRewardVideo90.unit();
    }
    if (kind === "harvest") entry.cropId = r.harvest.cropId;
    if (kind === "build") entry.material = support(s).find(b => b.target === target).material;
    const job = active = {id, view, started:false, reserved:false};
    r.events[id] = entry;
    if (!persist(s)) {
      delete r.events[id];
      active = null;
      return tell(view,"暫時存不了進度，這次沒有播放廣告。");
    }
    const current = () => attached(s) && owner === ownerId() && s.r90Rewards?.events?.[id];
    const watching = () => !!current() && offered(view) && active === job && env.navigator?.onLine !== false;
    const late = async () => {
      const e = current();
      if (e?.ssv) { await verifyEvent(s,e); return; }
      if (!e || !["pending","cancelled"].includes(e.result) || !credit(s,e)) return;
      await finish(s,e);
      if (offered(view)) tell(view,success(s,e));
      else if (attached(s)) env.__farm?.toast?.(success(s,e));
    };
    tell(view,"正在準備這一支廣告…");
    let outcome = "failed", message = "";
    try {
      if (bound || entry.ssv) {
        const hold = await cloud("reserveReward",receipt(entry));
        if (!hold.ok) message = "無法確認帳號進度，請確認連線和其他裝置的觀看狀態。";
        else {
          job.reserved = true;
          if (entry.ssv && (!hold.ssv || !/^[A-Za-z0-9_-]{32}$/.test(hold.reference || ""))) {
            message = "無法確認這次觀看的編號，未播放廣告。";
          }
          if (entry.ssv) job.reference=hold.reference;
          entry.leaseId = hold.leaseId || id;
          if (current()) current().leaseId = entry.leaseId;
        }
      }
      if (watching() && !message) {
        outcome = await env.FarmRewardVideo90.play({
          id, reference:job.reference, current: watching, late,
          async beforeShow() {
            if (!watching()) return false;
            const e = current();
            if (kind==="petal" && !petalLeft(s.r90Rewards,e.day,e.id)) return false;
            if (kind === "item" && owns(s,target)) return false;
            if (kind === "gold" && s.r90Rewards.gold[target] !== "offered") return false;
            if (kind === "build" && !support(s).some(p => p.target === target && p.material === entry.material)) return false;
            if (kind === "orders" && env.Game.orderBonusLeft(s)) return false;
            if (kind === "sun" && capacity(s) < 2 || kind === "harvest" && room(s) < 1) return false;
            e.result = "pending";
            if (!persist(s) || !await finish(s,e) || !watching()) return false;
            return true;
          },
          started() {
            job.started = true;
            if (!current()) return;
            if (kind === "gold") s.r90Rewards.gold[target] = "pending";
            persist(s);
          }
        });
      }
    } catch (_) { outcome = job.started ? "pending" : "failed"; }
    const e = current();
    try {
      if (!e) return;
      // In verified mode a positive device callback only requests a check.
      if (outcome === "earned" && e.ssv) outcome = "pending";
      if (outcome === "earned") credit(s,e);
      else if (e.result !== "earned") {
        if (outcome === "failed" && job.started) outcome = "pending";
        if (kind === "gold" && outcome === "failed" && !offered(view)) outcome = "skipped";
        e.result = outcome;
        if (kind === "gold") s.r90Rewards.gold[target] =
          outcome === "failed" ? "offered" : outcome === "pending" ? "pending" : "skipped";
        persist(s);
      }
      if (job.reserved) await finish(s,e,true);
      if (e.ssv && e.result === "pending") await verifyEvent(s,e);
      if (e.result === "earned") message = success(s,e);
      else if (e.result === "pending") message = "正在確認獎勵。可以回農場，確認後會自動入帳。";
      else if (e.result === "cancelled") message = kind === "gold" ?
        "本次觀看已結束，一般款已保留。" : "這次沒有完成觀看，進度不變。";
      else if (!message) message = "這次沒有播出廣告。可在此重試，或先回農場。";
    } finally {
      if (active === job) active = null;
      tell(view,message);
      if (page && page !== view) render();
    }
  }
  const esc = v => String(v ?? "").replace(/[&<>"']/g,c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const icon = id => '<span class="rw90-art" aria-hidden="true">' + (env.FarmDecor90?.icon?.(id) || "") + '</span>';
  const button = (key,text,look="",disabled=false) => '<button type="button" data-rw90="' + esc(key) +
    '" class="rw90-' + look + '"' + (disabled ? ' disabled' : '') + '>' + esc(text) + '</button>';
  const tabNames = { farm:"農務", collection:"收藏", shop:"外觀館", visit:"回訪" };
  const back = () => button("back","回農場","light");
  function use(id) {
    const on = env.FarmDecor90?.equipped?.(id);
    const wear = ["hat","outfit","cottage"].includes(id);
    return button("use:" + id, on ? wear ? "已裝備 · 換下" : "調整位置" : wear ? "使用" : "布置", "go");
  }
  function viewButton(v, kind, target, text) {
    if (!v.available) return "";
    const reason = allowance(v.s,kind,target);
    return reason ? '<small class="rw90-note">' + esc(reason) + '</small>' :
      button("watch:" + kind + ":" + target, text,"go", !!active);
  }
  function farmPanel(v) {
    const s = v.s, r = s.r90Rewards;
    if (!s.adventure?.claimed?.c1_first_meal)
      return '<p>和班伯完成「回家的第一餐」後，這裡會有農務獎勵。</p>' + back();
    const left = wallet ? env.Game.orderBonusLeft(s) : 0;
    const bonus = left ? '<p class="rw90-lead">還有 ' + left + ' 張訂單能多拿 8% 金幣。滿 13 金才算，小數捨去。離線也能用。</p>' : "";
    if (!v.available) return bonus + '<p>' +
      (v.probing ? "正在確認能否播放廣告…" : "這台裝置目前無法提供獎勵廣告。你可以繼續種田、收成，也可以到市集補購建材。") +
      '</p>' + back();
    const n = counts(r), h = r.harvest, crop = env.CROPS[h?.cropId];
    const row = (name, kind, detail, action) => '<article class="rw90-row"><div><h3>' + name +
      ' <small>今日剩 ' + Math.max(0,Math.min(2-(n[kind] || 0),6-n.total)) + ' 次</small></h3><p>' +
      esc(detail) + '</p></div>' + action + '</article>';
    return '<p class="rw90-lead">想拿哪一種，就看 1 支廣告。今天還能領 ' + Math.max(0,6-n.total) + ' 次，午夜重算。</p>' +
      (bonus || (wallet ? row("訂單加成","orders","接下來 " + ORDER_USES + " 張滿 13 金的訂單，每張多拿 8% 金幣。小數捨去，用完才能再領。",
        viewButton(v,"orders","board","看廣告領 " + ORDER_USES + " 張訂單加成")) : "")) +
      row("豐收","harvest",crop ? "剛收成的" + crop.name + "，多拿 1 份普通品。" : "親手收割一畦後，可多拿同種作物 1 份。",
        crop ? viewButton(v,"harvest",h.id,"看廣告領" + crop.name + " 1 份") : "") +
      row("陽光","sun","留在蓄光瓶，想催熟作物或曬乾貨時再用。",viewButton(v,"sun","sun","看廣告領 2 點陽光")) +
      support(s).map(p => row("建設支援","build",p.label + "只差 1 份" + materials[p.material] + "。",
        viewButton(v,"build",p.target,"看廣告領" + materials[p.material] + " 1 份"))).join("") +
      '<p class="rw90-note">每類一天最多 2 次。建設支援會在工程只差 1 份木料或石材時出現。</p>';
  }
  function collectionPanel(v) {
    const s = v.s, total = chapters.filter(q => owns(s,q[1])).length;
    let html = '<p class="rw90-lead">小鎮紀念品　' + total + '／5</p><div class="rw90-grid">';
    for (const [,id,title,name] of quests) {
      if (id === "plaque" && !owns(s,id)) continue;
      const standard = owns(s,id);
      html += '<article class="rw90-piece' + (standard ? "" : " rw90-future") + '">' + icon(id) +
        '<div><small>' + title + '</small><h3>' + name + '</h3>' +
        (standard ? use(id) : '<p>完成任務後取得</p>') + '</div></article>';
      if (owns(s,"gold-" + id)) html += '<article class="rw90-piece">' + icon("gold-"+id) +
        '<div><small>任務紀念</small><h3>' + goldName(name) + '</h3>' + use("gold-"+id) + '</div></article>';
    }
    return html + '</div>' + (hasVisit(s) ? button("visit","打開班伯的回訪邀請","go") : "");
  }
  function shopPanel(v) {
    if(wallet && env.FarmPetalUI91)
      return env.FarmPetalUI91.panel(v,{button,icon,dirty:dirty===v.s,busy:!!active,petalLeft:petalLeft(v.s.r90Rewards)});
    const s = v.s;
    return '<p class="rw90-lead">' + (v.available ? "每支廣告只算在選定的物品。進度跨日保留，不會連播。" :
      "先看看搭配效果。已經收藏的物品隨時能使用。") + '</p><div class="rw90-grid">' +
      products.map(([id,name,tier,n]) => {
        const done = owns(s,id), seen = progress(s.r90Rewards,id);
        return '<article class="rw90-piece rw90-shop">' + icon(id) + '<div><small>' + tier +
          '</small><h3>' + name + '</h3>' + (v.available && !done ?
            '<p>已看 ' + seen + '／' + n + ' 支，還差 ' + (n-seen) + ' 支</p><progress aria-label="' +
            name + '觀看進度" value="' + seen + '" max="' + n + '"></progress>' : "") +
          '<div class="rw90-actions">' + button("preview:" + id, ["hat","outfit"].includes(id) ? "試穿" : "預覽","light",!!active) +
          (done ? use(id) : viewButton(v,"item",id,"看 1 支廣告 · 進度 +1")) + '</div></div></article>';
      }).join("") + '</div>';
  }
  function visitPanel(v) {
    const r = v.s.r90Rewards;
    if (!hasVisit(v.s)) return '<p>' + (owns(v.s,"plaque") ? "木刻紀念門牌已經收在收藏裡。" : "本次沒有回訪邀請。") + '</p>' + button("collection","去看收藏","go");
    const visit = r.visit;
    const row = byId(visit.choice);
    if (!visit.stage || !row) {
      return '<div class="rw90-letter"><small>班伯的邀請</small><h3>回來坐坐吧！</h3>' +
        '<p>我翻到幾頁老手札，想起我們一起做過的事。你還記得哪一件？來，坐著講。</p></div>' +
        '<div class="rw90-list">' + chapters.filter(q => r.gold["gold-"+q[1]] === "legacy").map(q =>
          button("memory:"+q[0],q[2],"light")).join("") + '</div>';
    }
    if (visit.stage === 1) return '<div class="rw90-letter"><small>老農班伯　／　' + row[2] + '</small><h3>那年在晨光鎮</h3><p>' +
      row[4] + '</p><p>門邊那塊木頭，我把我們鎮的名字刻上去了，刻到手痠。回去看看。</p></div>' +
      button("talk","和班伯道謝","go") + button("leave","下次再聊","light");
    return '<div class="rw90-letter"><small>農舍門前</small><h3>班伯留給你的木刻門牌</h3><p>門牌上刻著「晨光鎮」。木頭磨得很光滑，還聞得到淡淡的松香。</p></div>' +
      button("claim-visit","回農舍領門牌","go") + button("leave","稍後再來","light");
  }
  function claimPanel(v) {
    const [,id,title,label] = v.row;
    const phase = v.s.r90Rewards.gold[v.target];
    if (dirty === v.s) return '<p>進度還沒存好，請確認裝置空間。還沒播放廣告。</p>' + button("save","重新儲存","go") + back();
    const free = '<article class="rw90-prize">' + icon(id) + '<small>已入藏</small><h3>' + label + '</h3></article>';
    const canOffer = phase === "offered" && v.available;
    const golden = canOffer || phase === "earned" ? '<article class="rw90-prize rw90-gold">' +
      icon(v.target) + '<small>' + (phase === "earned" ? "已入藏" : "當次加贈") + '</small><h3>' +
      goldName(label) + '</h3></article>' : "";
    const info = phase === "pending" ? "正在確認獎勵。可以先回農場，確認後會自動入帳。" : canOffer ?
      "看完 1 支廣告可再領黃金款。兩款都只供裝飾，離開這一頁就不能補看。" :
      phase === "offered" && canRequest() && env.navigator?.onLine === false ?
      "目前離線。連線後可在這一頁重新確認，離開後不會再次顯示。" :
      v.probing ? "已收藏" + label + "。正在確認其他選項…" :
      phase === "earned" ? "兩款都能自由布置。" : "下次打開收藏，就可以把它擺進農場。";
    return '<p class="rw90-lead">' + title + '</p><div class="rw90-prizes">' + free + golden +
      '</div><p>' + info + '</p><div class="rw90-actions rw90-choices">' +
      button("leave","帶著" + label + "回農場","go") +
      (canOffer ? viewButton(v,"gold",v.target,"看廣告領" + goldName(label)) : "") + '</div>';
  }

  function render() {
    const v = page;
    if (!v || !v.dialog?.isConnected || !attached(v.s)) return;
    const d = v.dialog;
    const shopping = !v.row && v.tab==="shop" && !!wallet;
    d.classList.toggle("petals91",shopping);
    d.classList.toggle("petal-confirming",shopping && !!v.offer);
    const focus = doc.activeElement?.dataset?.rw90;
    const scroll = d.querySelector(".rw90-body")?.scrollTop || 0;
    const tabs = Object.keys(tabNames).filter(k => k !== "visit" || hasVisit(v.s));
    const title = v.row ? "小鎮紀念品" : v.tab === "visit" ? visitQuest[2] : tabNames[v.tab];
    const body = v.row ? claimPanel(v) : v.tab === "farm" ? farmPanel(v) :
      v.tab === "visit" ? visitPanel(v) : v.tab === "collection" ? collectionPanel(v) : shopPanel(v);
    d.innerHTML = '<section class="rw90-card"><div class="rw90-head"><h2 id="rw90Title">' +
      title + '</h2>' + button("close","關閉","close") + '</div>' +
      (v.row ? "" : '<nav aria-label="農場收藏與獎勵">' + tabs.map(k => '<button type="button" data-rw90="' +
        k + '" aria-pressed="' + (v.tab === k) + '"' + (active ? " disabled" : "") + '>' + tabNames[k] + '</button>').join("") + '</nav>') +
      '<div class="rw90-body">' + body + '</div><footer><span role="status">' + esc(v.notice) + '</span>' +
      (v.available ? '<a href="mailto:a820628a@gmail.com?subject=' + encodeURIComponent("陽光農場・廣告內容回報") +
       '">回報廣告內容</a>' : "") + '</footer></section>';
    d.querySelector(".rw90-body").scrollTop = v.scrollTo ?? scroll;
    v.scrollTo=null;
    const next = Array.from(d.querySelectorAll("button")).find(b => b.dataset.rw90 === focus && !b.disabled);
    (next || d).focus({preventScroll:true});
  }
  function shopAction(v,key,id) {
    const s=v.s, r=s.r90Rewards;
    if(!wallet || v.tab!=="shop" || !r.wallet || v.row)return false;
    if(key==="category" && ["looks","garden"].includes(id)){
      v.category=id;v.offer=null;v.scrollTo=0;tell(v,"");return true;
    }
    if(key==="ack"){
      const before=r.wallet.seen;
      r.wallet.seen=wallet.inspect(r).legacy;
      if(!persist(s))r.wallet.seen=before;
      tell(v,dirty===s?"還沒存好，請再試一次。":"");return true;
    }
    if(key==="cancel"){
      const source=v.offer;
      v.offer=null;v.scrollTo=v.previousScroll||0;tell(v,"");
      const previous=source==="earn"?"earn":"buy:"+source?.sku;
      Array.from(v.dialog.querySelectorAll("button")).find(b=>b.dataset.rw90===previous)?.focus({preventScroll:true});
      return true;
    }
    if(key==="earn" || key==="buy"){
      if(v.offer || dirty===s)return true;
      if(key==="earn"){
        const reason=allowance(s,"petal","wallet");
        if(!v.available || reason){tell(v,reason||"目前沒有可看的廣告。");return true;}
        v.offer="earn";
      } else {
        const q=wallet.quote(s,id);
        if(!q.ok)return true;
        v.offer={...q,id:uuid()};
      }
      v.previousScroll=v.dialog.querySelector(".rw90-body").scrollTop;
      v.scrollTo=0;tell(v,"");
      v.dialog.querySelector('[data-rw90="cancel"]')?.focus({preventScroll:true});
      return true;
    }
    if(key==="confirm"){
      const intent=v.offer;
      if(!intent || intent.sku!==id)return true;
      v.offer=null;v.scrollTo=v.previousScroll||0;
      const q=wallet.quote(s,id);
      if(!q.ok || intent.before!==q.before || dirty===s){tell(v,"餘額或商品已變動，請再確認一次。");return true;}
      const result=wallet.purchase(s,id,intent.id,persist);
      if(!result.ok){
        // The purchase was rolled back; keep unsaved ad rewards protected.
        if(result.reason==="save")dirty=null;
        tell(v,"沒能儲存，未扣花瓣幣。請確認空間或重新開啟農場。");return true;
      }
      const item=wallet.item(id);
      tell(v,"已取得"+item.name+(item.repeat?" "+item.units+" "+item.unit:"")+"，剩下 "+result.after+" 枚花瓣幣。");
      return true;
    }
    if(key==="preview" && wallet.item(id)){
      env.FarmDecor90?.preview?.(id);return true;
    }
    if(key==="use" && wallet.item(id)?.repeat && quantity(s,id)>0){
      close();env.FarmDecor90?.open?.(id);return true;
    }
    return false;
  }
  async function probe(v) {
    if (!offered(v) || !canRequest() || v.probing || env.navigator?.onLine === false) return;
    v.probing = true;
    render();
    try { v.available = !!await env.FarmRewardVideo90.eligible() && env.navigator?.onLine !== false; }
    catch (_) { v.available = false; }
    v.probing = false;
    if (offered(v)) render();
  }
  function showNextClaim() {
    if (page) return;
    while (queue.length) {
      const claim = queue.shift();
      if (!attached(claim.s)) continue;
      persist(claim.s);
      show("claim", claim);
      break;
    }
  }
  function close() {
    const v = page;
    if (!v) return;
    page = null;
    if (v.row && attached(v.s)) {
      const r = v.s.r90Rewards;
      if (r.gold[v.target] === "offered") {
        r.gold[v.target] = "skipped";
        persist(v.s);
      }
    }
    env.FarmDecor90?.endPreview?.();
    if (v.dialog.open) v.dialog.close?.();
    v.dialog.remove();
    // The kitchen replaces Share/Eat with new actions on the same turn.
    // Restore focus to the current dialog, never a detached former button.
    const underlying = doc.querySelector(".modal.show");
    const target = underlying ? (underlying.querySelector('[data-stove="river"]') ||
      underlying.querySelector('.world-modal-close,button:not(:disabled)')) : v.focus;
    if (target?.isConnected) target.focus?.({preventScroll:true});
    if (v.row) env.dispatchEvent(new env.CustomEvent("farm-rewards90-dismiss", {
      detail:{questId:v.row[0],id:v.row[1]}
    }));
    if (queue.length) queueMicrotask(showNextClaim);
  }
  function show(tab, claim = null) {
    const s = farm();
    if (!doc || !s?.r90Rewards || page?.row || detached) return false;
    if (page) close();
    const d = doc.createElement("dialog");
    d.id = "farmRewards90";
    d.setAttribute("role","dialog");
    d.setAttribute("aria-modal","true");
    d.setAttribute("aria-labelledby","rw90Title");
    d.tabIndex = -1;
    const view = page = { tab,s,dialog:d,focus:doc.activeElement,notice:"",...claim };
    doc.body.appendChild(d);
    if (d.showModal) d.showModal();
    else d.setAttribute("open","");
    d.addEventListener("close",() => { if (page === view) close(); });
    const dismiss=()=>view.offer?shopAction(view,"cancel",""):close();
    d.addEventListener("cancel",e => { e.preventDefault(); if (page === view) dismiss(); });
    d.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); dismiss(); return; }
      if (e.key !== "Tab") return;
      const nodes = Array.from(d.querySelectorAll("button:not(:disabled),a[href]"));
      if (e.shiftKey && (doc.activeElement === nodes[0] || doc.activeElement === d)) {
        e.preventDefault(); nodes.at(-1)?.focus();
      } else if (!e.shiftKey && doc.activeElement === nodes.at(-1)) {
        e.preventDefault(); nodes[0]?.focus();
      }
    });
    d.addEventListener("pointerdown", () => { view.cancelTap = false; });
    d.addEventListener("click", event => {
      event.stopPropagation();
      const b = event.target.closest("button[data-rw90]");
      if (!b || b.disabled || (view.cancelTap && event.detail !== 0) || !offered(view)) return;
      const [key,...parts] = b.dataset.rw90.split(":");
      const id = parts.join(":");
      if (key === "leave" || key === "close" || key === "back") { close(); return; }
      if (active) return;
      if(shopAction(view,key,id))return;
      if (own(tabNames,key)) {
        view.offer=null;
        view.tab = key;
        view.notice = "";
        render();
        d.querySelector(".rw90-body").scrollTop = 0;
        if (!view.available && (key === "shop" || key === "farm")) void probe(view);
      } else if (key === "watch") {
        void watch(view,parts[0],parts.slice(1).join(":"));
      } else if (key === "use" && owns(s,id)) {
        close();
        env.FarmDecor90?.equip?.(id);
      } else if (key === "preview" && own(LIMITS,id)) {
        env.FarmDecor90?.preview?.(id);
      } else if (key === "save") {
        persist(s);
        render();
      } else if (hasVisit(s)) {
        const visit = s.r90Rewards.visit;
        if (key === "memory" && chapters.some(q => q[0] === id && s.r90Rewards.gold["gold-"+q[1]] === "legacy")) {
          visit.stage = 1;
          visit.choice = id;
        } else if (key === "talk" && visit.stage === 1) {
          visit.stage = 2;
        } else if (key === "claim-visit" && visit.stage === 2) {
          close();
          onClaim(s,visitQuest[0]);
          return;
        } else return;
        if (!persist(s)) view.notice = "還沒存好，請確認裝置空間。";
        render();
      }
    });
    render();
    if (tab === "shop" || tab === "farm" || claim) void probe(view);
    return true;
  }
  function detach() {
    close();
    queue.length = 0;
    checks.clear();
    detached = true;
    active = null;
    dirty = null;
  }
  if (doc && env.addEventListener) {
    env.addEventListener("resize",() => { if (page) page.cancelTap = true; });
    env.addEventListener("offline",() => {
      if (!page || !canRequest()) return;
      page.available = false;
      if (!active) render();
    });
    env.addEventListener("online",() => {
      checks.clear();
      if (farm()) void recover(farm());
      if (page && !active && (page.row || page.tab === "farm" || page.tab === "shop")) {
        page.notice = "";
        void probe(page);
      }
    });
    env.setInterval(() => {
      const s = farm();
      if (s && s.r90Rewards && !doc.hidden && !detached && !active) void recover(s);
    },5000);
  }
  return { merge, progress, counts, LIMITS, init, hasVisit, prepareImport, owns, onClaim, onHarvest, support,
    balance, quantity, petalLeft,
    open: () => show("farm"), openShop: () => show("shop"), openCollection: () => show("collection"), openVisit: () => show("visit"), detach };
});
