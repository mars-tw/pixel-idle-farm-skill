/* =========================================================================
 * ui.js — DOM 渲染與互動（瀏覽器專用）
 * 依賴 config.js / game.js / state.js 先載入。
 * 渲染原則：畫面從 state + config 推導；計時靠 Date.now() 與 plantedAt。
 * ========================================================================= */
(function () {
  "use strict";
  const G = window;          // game.js 把函式掛在 window
  const CROP_SHEET = window.CROP_SHEET;
  const ASSET_VERSION_QUERY = window.FARM_VERSION_QUERY || "";
  const assetUrl = (path) => path + ASSET_VERSION_QUERY;
  const ASSETS = { crops: assetUrl("assets/generated/crop-growth.png") };

  let state = null;
  let selectedSeed = "wheat";
  let selectedCare = "water";
  let carePopoverPlotIndex = null;
  let carePopoverTileId = null;
  let carePopoverTimer = null;
  let selectedLetterId = null;
  let spritesReady = false;
  let lastOrderSig = "";
  let pendingTrashOrderId = null;
  let pendingTrashUntil = 0;
  let pendingTrashTimer = null;
  let lastAssistantSig = "";
  let saveTimer = null;
  let selectedTileId = null;
  let pendingTouchFarmAction = null;
  let lastTouchMapAt = 0;
  let lastMapPointer = null;
  let moveTimer = null;
  let quickHarvestTarget = null;
  let atlasReady = false;
  let journalDetailSelection = null;
  let resourceHudSnapshot = null;
  let perfMonitorStarted = false;
  let perfAvgFps = 60;
  let perfLowFrames = 0;
  let perfStableFrames = 0;
  let perfAutoLow = false;
  const perfEventHistory = [];
  let lastModalFocus = null;
  const plotEls = []; // 農地格 DOM 快取
  const tileEls = []; // 地圖磚 DOM 快取
  let lastFarmRenderAt = 0;
  let lastMapRenderAt = 0;
  let lastAssistantRenderAt = 0;
  let perfNeedsBaseline = false;
  let seedDrawerOpen = false;
  let recentSeeds = [];
  let sceneControlBound = false;
  let dpadRepeatTimer = null;
  let questDockExpanded = false;
  const sideListExpanded = {};
  let lastMapFitSig = "";

  const $ = (id) => document.getElementById(id);
  const now = () => Date.now();
  const escapeHtml = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));
  const uiIcon = (slug, extra) => `<span class="ui-icon i-${String(slug).replace(/_/g, "-")}${extra ? " " + extra : ""}" aria-hidden="true"></span>`;
  /* 畫面上的小圖一律走 FarmIcon（像素 PNG），不放表情符號。 */
  const px = (id, cls) => (window.FarmIcon ? window.FarmIcon.html(id, cls) : "");
  const TOOL_UI_ICONS = { hand: "tool_plant", water: "tool_water", clear: "tool_clear", build: "tool_build", inspect: "tool_inspect" };
  const OFFLINE_SUMMARY_MIN_MS = 5 * 60 * 1000;
  const MAP_POINTER_SEQUENCE_MAX_AGE_MS = 350;
  const LEGACY_TOUCH_CLICK_WINDOW_MS = 350;
  const ORDER_TRASH_CONFIRM_MS = 5000;
  const SAVE_BACKUP_SUFFIX = "_backup_r31";
  /* 給玩家看的版本號跟商店同一個；底下那個只拿來換掉舊檔案。 */
  const APP_VERSION = window.FARM_APP_VERSION || "1.3.0";

  // ---------- 物品/建材顯示 ----------
  const FX_MAX_PARTICLES = 28;
  const FX_MAX_NODES = 72;
  const FX_SEASON_COLORS = {
    "春": "rgba(255, 214, 168, .44)",
    "夏": "rgba(255, 235, 142, .38)",
    "秋": "rgba(238, 155, 82, .40)",
    "冬": "rgba(188, 225, 255, .42)",
  };
  const cropReadySeen = new Set();
  let harvestCombo = 0;
  let harvestComboTimer = null;

  function itemDef(id) { return window.getItemDef ? window.getItemDef(id) : (window.CROPS[id] || (window.PRODUCTS || {})[id]); }
  function itemIconId(id) { const d = itemDef(id) || (window.MATERIALS || {})[id] || (window.COLLECTIBLES || {})[id]; return (d && d.icon) || "unknown"; }
  function itemName(id) { const d = itemDef(id); if (d) return d.name; const m = (window.MATERIALS || {})[id]; if (m) return m.name; const c = (window.COLLECTIBLES || {})[id]; return c ? c.name : id; }

  // ---------- 工具 ----------
  function fmtTime(ms) {
    const s = Math.ceil(ms / 1000);
    if (s < 60) return s + "s";
    const m = Math.floor(s / 60), r = s % 60;
    if (m < 60) return m + "m" + (r ? " " + r + "s" : "");
    const h = Math.floor(m / 60), rm = m % 60;
    return h + "h" + (rm ? " " + rm + "m" : "");
  }
  function fmtOrderCountdown(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes} 分 ${String(seconds).padStart(2, "0")} 秒`;
  }
  function fmtBuffCountdown(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  }
  function fmtNum(n) {
    if (n < 1000) return "" + n;
    if (n < 1e6) return (n / 1000).toFixed(n < 1e4 ? 1 : 0) + "k";
    return (n / 1e6).toFixed(1) + "M";
  }
  function fmtDate(ms) {
    if (!ms) return "尚未發現";
    try {
      return new Date(ms).toLocaleString("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      return "已記錄";
    }
  }
  // R79B：同一句 2.5 秒內不重複；底部深色提示一次只顯示一條，其餘依序排隊。
  const TOAST_DEDUPE_MS = 2500;
  const recentToasts = new Map();
  const pendingToasts = new Set();
  const normalToastQueue = [];
  let normalToastVisible = false;
  const feedbackQueue = G.createFeedbackQueue ? G.createFeedbackQueue() : null;
  const settlementQueue = [];
  let settlementVisible = false;
  let seasonWarningUntil = 0;
  let closeActiveSettlement = null;
  function r80bCarePopoverVisible() {
    const care = typeof document.querySelector === "function" ? document.querySelector(".r74a-care-popover") : null;
    if (!care || care.hidden || !care.getClientRects || !care.getClientRects().length) return false;
    const style = getComputedStyle(care); return style.display !== "none" && style.visibility !== "hidden";
  }
  // R37：結算／里程碑卡顯示時，玩家點其他地方（例如打開訂單）就先收起卡片，不攔截操作
  document.addEventListener("pointerdown", (event) => { if (closeActiveSettlement && !(event.target && event.target.closest && event.target.closest(".settlement-card"))) closeActiveSettlement(); }, true);
  function showNextSettlement() {
    if (window.Farm90?.busy?.()) return;
    if (settlementVisible) return;
    const zone = $("toast-zone");
    if (!zone) { settlementVisible = false; return; }
    if (zone.children && zone.children.length) return;
    /* R84B 第 2 項：結算卡是自己跳出來的一層——對話、手札、集章小卡、看火候開著時先排隊（不丟），畫面空出來才出（焦點檢查每 250 毫秒再試一次）。 */
    if (window.FarmLayers && window.FarmLayers.mustWait("settlement")) return;
    const data = feedbackQueue ? feedbackQueue.next() : settlementQueue.shift();
    if (!data) return;
    /* R84B 第 1 項：結算卡的「下一步」在真的出現那一刻才讀，讀的是任務卡「現在做」同一個來源；排隊排久了也不會跟任務卡打架（圖 106）。 */
    if (data.kind === "first_harvest" || (data.kind === "order" && state && state.adventure && state.adventure.claimed && !state.adventure.claimed.c1_first_meal)) {
      try { const live = r84bNowText(); if (live) data.next = live; } catch (e) {}
    }
    settlementVisible = true;
    const card = document.createElement("button");
    card.type = "button";
    card.className = "toast settlement-card" + (data.kind === "milestone" ? " milestone-card" : "");
    card.dataset.audit = data.kind === "milestone" ? "milestone-card" : "settlement-card";
    card.innerHTML = data.kind === "milestone"
      ? `<strong>${escapeHtml(data.title)}</strong>${data.type === "level_up" || /^農場等級提升/.test(String(data.earned || "")) ? "" /* R80C 第 6 項：升級卡標題已寫「升到 Lv N」，不再重複一行「獲得：農場等級提升到 Lv N」 */ : `<span>獲得：${escapeHtml(data.earned)}</span>`}${Array.isArray(data.unlocks) && data.unlocks.length ? `<span class="r79c-unlocks" data-r79c-unlocks>新解鎖：${data.unlocks.map((row) => `<i class="r79c-unlock" data-kind="${escapeHtml(row.kind)}">${row.icon ? `<img src="${escapeHtml(row.icon)}${window.FARM_VERSION_QUERY || ""}" alt="" width="20" height="20">` : row.mark ? px(row.mark) : ""}${escapeHtml(row.name)}</i>`).join("")}</span>` : `<span>新解鎖：${escapeHtml(data.unlocked)}</span>`}<span>下一步：${escapeHtml(data.next)}</span>`
      : `${[data.coins > 0 ? `${data.coins} 金` : "", data.xp > 0 ? `${data.xp} 經驗` : ""].filter(Boolean).length ? `獲得 ${[data.coins > 0 ? `${data.coins} 金` : "", data.xp > 0 ? `${data.xp} 經驗` : ""].filter(Boolean).join("・")}・` : ""}下一步：${escapeHtml(data.next)}`;
    zone.appendChild(card);
    r84bKeepToastOffDock();
    let timer = setTimeout(close, 2500);
    function close() {
      if (!settlementVisible) return;
      settlementVisible = false;
      clearTimeout(timer);
      closeActiveSettlement = null;
      card.remove();
      if (feedbackQueue) feedbackQueue.close();
      showNextSettlement();
      showNextToast();
    }
    card.onclick = close;
    closeActiveSettlement = close;
  }
  function enqueueSettlement(data) {
    if (!data || !data.next) return;
    /* 結算是較高優先的提示；收掉尚未顯示的短訊息，避免排隊一路拖到下一次操作。 */
    normalToastQueue.length = 0;
    const zone = $("toast-zone"), normal = zone && zone.querySelector(".toast:not(.settlement-card)");
    if (normal) { normal.remove(); normalToastVisible = false; }
    if (feedbackQueue) feedbackQueue.push(data); else settlementQueue.push(data);
    showNextSettlement();
  }
  function enqueueResultFeedback(result) {
    if (!result) return;
    (result.feedback || []).forEach(showActionFeedback);
    /* R81B：第一收成的結果先在 game.js 建立，主線事件則在收成後才寫入；顯示前重讀一次，
       避免田裡已經種下下一株，結算卡還叫玩家「去種小麥」。 */
    if (result.settlement && result.settlement.kind === "first_harvest" && window.AdventureAPI && (window.AdventureAPI.nextGuidance || window.AdventureAPI.nextFarmStep)) {
      const live = window.AdventureAPI.nextGuidance ? window.AdventureAPI.nextGuidance(state, now()) : window.AdventureAPI.nextFarmStep(state, now());
      if (live && live.text) result.settlement.next = live.text;
    }
    /* R78 整合：在光裡收成多幾份、入瓶幾點陽光，收成那一行提示與田上的大字已經各寫一次；結算卡只留金幣、經驗與下一步，不再把同一句重複第三次。 */
    if (result.settlement) enqueueSettlement(result.settlement);
    (result.milestones || []).forEach(enqueueSettlement);
  }
  function toast(msg, icon, deferCount) {
    const zone = $("toast-zone"); if (!zone) return;
    const key = String(msg);
    // R53：對話中延後的提示同一句只排一次；畫面上已有同一句也不再重複疊加
    if (!deferCount && pendingToasts.has(key)) return;
    if ([...zone.children].some((n) => n.textContent === (window.PlayLocale?.translate(key) || key))) { pendingToasts.delete(key); return; }
    const dlg = $("worldDialogue"); if (dlg && !dlg.hidden && (deferCount || 0) < 40) { pendingToasts.add(key); setTimeout(() => { recentToasts.delete(key); toast(msg, icon, (deferCount || 0) + 1); }, 300); return; }
    pendingToasts.delete(key);
    const at = Date.now();
    const last = recentToasts.get(key);
    if (last && at - last < TOAST_DEDUPE_MS) return;
    recentToasts.set(key, at);
    if (recentToasts.size > 24) for (const [k, v] of recentToasts) if (at - v >= TOAST_DEDUPE_MS) recentToasts.delete(k);
    normalToastQueue.push({ text: key, icon: icon || "" });
    showNextToast();
  }
  function showNextToast() {
    const zone = $("toast-zone");
    if (!zone || normalToastVisible || settlementVisible || (zone.children && zone.children.length) || !normalToastQueue.length) return;
    /* R80B：一般底部提示先排隊，等照顧彈窗與光的田上倒數收掉再顯示，避免把選項或秒數蓋住。 */
    if (r80bCarePopoverVisible()) return;
    const { text: msg, icon } = normalToastQueue.shift();
    normalToastVisible = true;
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = msg;
    if (icon) addIcon(t, icon, true);
    zone.appendChild(t);
    r84bKeepToastOffDock();
    setTimeout(() => { t.remove(); normalToastVisible = false; showNextSettlement(); showNextToast(); }, 2100);
  }
  /* 把小圖放進一個只有文字的元素；測試用的假畫面沒有 insertBefore 時就只留文字。 */
  function addIcon(el, id, first) {
    const img = window.FarmIcon && window.FarmIcon.node ? window.FarmIcon.node(id) : null; if (!img) return;
    if (first && el.firstChild && typeof el.insertBefore === "function") el.insertBefore(img, el.firstChild); else if (typeof el.appendChild === "function") el.appendChild(img);
  }
  function floatText(x, y, text, color, icon) {
    if (!shouldUseJuiceFx()) return;
    const f = document.createElement("div");
    f.className = "float"; f.textContent = text; f.style.color = color || "#fff"; if (icon) addIcon(f, icon);
    f.style.left = x + "px"; f.style.top = y + "px";
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 900);
  }
  function showResourceDelta(event) {
    const target = document.querySelector(event.target === "coins" ? ".res.coins" : ".res.storage");
    if (!target || typeof target.getBoundingClientRect !== "function") return;
    const rect = target.getBoundingClientRect();
    const f = document.createElement("div");
    f.className = "float resource-delta";
    f.dataset.audit = "resource-delta";
    f.dataset.target = event.target;
    f.textContent = event.text;
    f.style.color = event.text.startsWith("－") ? "#b93b32" : "#2f7a39";
    f.style.left = Math.round(rect.left + rect.width / 2) + "px";
    f.style.top = Math.round(rect.bottom + 4) + "px";
    document.body.appendChild(f);
    target.classList.remove("r55-hud-flash");
    void target.offsetWidth;
    target.classList.add("r55-hud-flash");
    setTimeout(() => target.classList.remove("r55-hud-flash"), 480);
    setTimeout(() => f.remove(), 1200);
  }
  function showActionFeedback(event) {
    if (!event) return;
    if (event.kind === "harvest" && event.plotIndex != null && state && state.map) {
      const tile = state.map.tiles.find((row) => row.plotIndex === event.plotIndex);
      if (tile) { const c = tileCenter(tile.id); floatText(c.x, c.y - 20, event.text, "#fff3a6"); }
    }
  }
  function reducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  }
  function shouldUseJuiceFx() {
    return !reducedMotion() && !isLowPerformanceTier();
  }
  function rootFxLayer() {
    let layer = $("screenFxLayer");
    if (!layer && document.body) {
      layer = document.createElement("div");
      layer.id = "screenFxLayer";
      layer.setAttribute("aria-hidden", "true");
      document.body.appendChild(layer);
    }
    return layer;
  }
  function trimFxLayer(layer, room) {
    if (!layer || !layer.children) return;
    const keepRoom = Math.max(0, room || 0);
    while (layer.children.length + keepRoom > FX_MAX_NODES) {
      const first = layer.children[0];
      if (!first) break;
      const before = layer.children.length;
      first.remove();
      if (layer.children.length === before) break;
    }
  }
  function removeFxNode(el, ms) {
    if (!el) return;
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      el.remove();
    };
    try { el.addEventListener("animationend", cleanup, { once: true }); } catch (e) {}
    setTimeout(cleanup, ms);
  }
  function elementCenter(el) {
    if (!el || !el.getBoundingClientRect) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }
  function tileCenter(tileId) {
    return elementCenter(tileElOf(tileId));
  }
  function screenBurst(x, y, glyphs, opts) {
    if (!shouldUseJuiceFx()) return;
    const layer = rootFxLayer(); if (!layer) return;
    const list = Array.isArray(glyphs) ? glyphs : [glyphs || "sparkle"];
    const count = Math.min((opts && opts.count) || 10, FX_MAX_PARTICLES);
    trimFxLayer(layer, count);
    for (let i = 0; i < count; i++) {
      const p = document.createElement("div");
      p.className = "juice-particle" + (opts && opts.className ? " " + opts.className : "");
      addIcon(p, list[i % list.length]);
      const angle = (-105 + Math.random() * 210) * Math.PI / 180;
      const dist = ((opts && opts.distance) || 54) * (0.55 + Math.random() * 0.75);
      p.style.left = x + "px";
      p.style.top = y + "px";
      p.style.setProperty("--jx", Math.cos(angle) * dist + "px");
      p.style.setProperty("--jy", Math.sin(angle) * dist - Math.random() * 18 + "px");
      p.style.setProperty("--jr", (Math.random() * 120 - 60).toFixed(0) + "deg");
      p.style.animationDelay = (Math.random() * 55).toFixed(0) + "ms";
      layer.appendChild(p);
      removeFxNode(p, 980);
    }
  }
  function popCoinHud() {
    if (!shouldUseJuiceFx()) return;
    const coin = document.querySelector(".res.coins");
    if (!coin) return;
    coin.classList.remove("coin-pop");
    void coin.offsetWidth;
    coin.classList.add("coin-pop");
    setTimeout(() => coin.classList.remove("coin-pop"), 360);
  }
  function flyCoinsToHud(x, y, count) {
    if (!shouldUseJuiceFx()) return;
    popCoinHud();
    const target = document.querySelector(".res.coins");
    const layer = rootFxLayer();
    if (!target || !layer) return;
    const end = elementCenter(target);
    const n = Math.min(count || 3, 8);
    trimFxLayer(layer, n);
    for (let i = 0; i < n; i++) {
      const c = document.createElement("div");
      c.className = "juice-coin";
      addIcon(c, "coin");
      const sx = x + (Math.random() * 28 - 14);
      const sy = y + (Math.random() * 18 - 9);
      c.style.left = sx + "px";
      c.style.top = sy + "px";
      c.style.setProperty("--tx", (end.x - sx) + "px");
      c.style.setProperty("--ty", (end.y - sy) + "px");
      c.style.animationDelay = (i * 45) + "ms";
      layer.appendChild(c);
      removeFxNode(c, 900);
    }
  }
  // R79：收成進倉庫——作物飛向倉庫數字，抵達時倉庫格跳一下（不是金幣，收成本身不給錢）。
  function popHud(selector) {
    if (!shouldUseJuiceFx()) return;
    const el = document.querySelector(selector);
    if (!el) return;
    el.classList.remove("coin-pop");
    void el.offsetWidth;
    el.classList.add("coin-pop");
    setTimeout(() => el.classList.remove("coin-pop"), 360);
  }
  function flyItemsToStorage(x, y, glyph, count) {
    if (!shouldUseJuiceFx()) return;
    const target = document.querySelector(".res.storage");
    const layer = rootFxLayer();
    if (!target || !layer) return;
    const end = elementCenter(target);
    const n = Math.min(count || 3, 6);
    trimFxLayer(layer, n);
    for (let i = 0; i < n; i++) {
      const c = document.createElement("div");
      c.className = "juice-coin juice-item";
      addIcon(c, glyph || "crop_wheat");
      const sx = x + (Math.random() * 28 - 14);
      const sy = y + (Math.random() * 18 - 9);
      c.style.left = sx + "px";
      c.style.top = sy + "px";
      c.style.setProperty("--tx", (end.x - sx) + "px");
      c.style.setProperty("--ty", (end.y - sy) + "px");
      c.style.animationDelay = (i * 55) + "ms";
      layer.appendChild(c);
      removeFxNode(c, 980);
    }
    setTimeout(() => popHud(".res.storage"), 640);
  }
  function harvestComboText(x, y) {
    if (!shouldUseJuiceFx()) return;
    harvestCombo++;
    if (harvestComboTimer) clearTimeout(harvestComboTimer);
    harvestComboTimer = setTimeout(() => { harvestCombo = 0; harvestComboTimer = null; }, 2400);
    if (harvestCombo <= 1) return;
    const layer = rootFxLayer(); if (!layer) return;
    const el = document.createElement("div");
    el.className = "combo-float" + (harvestCombo >= 5 ? " combo-hot" : harvestCombo >= 3 ? " combo-warm" : "");
    el.textContent = "連收 ×" + harvestCombo;
    el.style.left = x + "px";
    el.style.top = (y - 28) + "px";
    trimFxLayer(layer, 1);
    layer.appendChild(el);
    removeFxNode(el, 820);
  }
  function screenBurstFromEl(el, glyphs, opts) {
    const c = elementCenter(el);
    screenBurst(c.x, c.y, glyphs, opts);
    return c;
  }
  function cropHarvestFx(tileId, crop, added) {
    const c = tileCenter(tileId);
    const glyph = (crop && crop.icon) || "crop_wheat";
    screenBurst(c.x, c.y, [glyph], { count: Math.min(12, 5 + (added || 1)), distance: 62 });
    flyItemsToStorage(c.x, c.y, glyph, Math.max(2, added || 2));
    harvestComboText(c.x, c.y);
  }
  // ---------- R79 陽光光斑 ----------
  let sunSig = "";
  function sunCatchFx(tileId, sun) {
    if (!sun) return;
    const c = tileCenter(tileId);
    screenBurst(c.x, c.y, ["sparkle", "sun", "sparkle"], { count: 6, distance: 42, className: "sun-particle" });
    const resultText = sun.kind === "harvest" ? sunHarvestResultText(sun, "") : sunGrowthResultText(sun);
    /* R78B 第 6 項：光裡收成改跳「多 1 份」「陽光 +N」兩行大字（FarmSunplay.harvestPopText 從這次收成的結果組出來）；光裡種下、或大字放不出來時維持原本那一行。 */
    const popLines = sun.kind === "harvest" && window.FarmSunplay && window.FarmSunplay.harvestPopText ? window.FarmSunplay.harvestPopText({ sun }) : [];
    if (!(popLines.length && r78bSunPop(Object.assign({ tileId }, c), popLines))) floatText(c.x, c.y - 116, resultText, "#ffe680");
    playSound("sun_catch");
    const beam = worldEl && worldEl.querySelector('.sun-beam[data-tile-id="' + tileId + '"]');
    if (beam) { beam.classList.add("caught"); }
    sunSig = "";
  }
  function fmtBoostTime(ms) { return fmtTime(Math.max(0, Math.round(ms || 0))); }
  function sunGrowthResultText(sun) {
    const parts = [`快了 ${fmtBoostTime(sun && sun.boostMs)}`];
    if (sun && sun.sunlight > 0) parts.push(`陽光 +${sun.sunlight}`);
    else if (sun && sun.bottleFull) parts.push("蓄光瓶滿了，這點陽光沒接到");
    return parts.join("・");
  }
  function sunHarvestResultText(sun, cropName) {
    const parts = [];
    if (sun && sun.source === "喜光豐收" && sun.bonus > 0) parts.push(`${cropName || "作物"}多 ${sun.bonus} 份`);
    else if (sun && sun.source === "半日照優質") parts.push("日照剛好：1 份優質");
    else if (sun && sun.source === "半日照曬過頭") parts.push("曬過頭了，這次沒有加成");
    else if (sun && sun.source === "陰涼熟成") parts.push("陰涼熟成：整批優質");
    if (sun && sun.sunlight > 0) parts.push(`陽光 +${sun.sunlight}`);
    else if (sun && sun.bottleFull) parts.push("蓄光瓶滿了，這點陽光沒接到");
    return parts.length ? `在光裡收成：${parts.join("・")}` : "在光裡收成";
  }
  function r83aDropStaleGrowToasts() {
    const zone = $("toast-zone");
    if (zone) [...zone.querySelectorAll(".toast")].forEach((node) => { if (/還沒成熟|還在長/.test(node.textContent || "")) node.remove(); });
  }
  function r83aStaleHarvestBar(t) {
    const bar = $("sceneActionBar");
    if (!selectedTileId || !bar || bar.hidden || !bar.querySelector('[data-action="harvest"]')) return false;
    const tile = G.getTileById(state, selectedTileId), plot = tile && tile.plotIndex != null ? state.plots[tile.plotIndex] : null;
    return !!tile && tile.plotIndex != null && (!plot || !plot.cropId || !G.getCropProgress(state, plot, t).ready);
  }
  function syncSunBeams(t) {
    if (!worldEl || !G.sunpatchStatus || !state.map) return;
    const st = G.sunpatchStatus(state, t);
    const activePlots = G.activePlotCount(state);
    const readyPlots = [];
    for (let i = 0; i < activePlots; i++) {
      const plot = state.plots && state.plots[i];
      if (plot && plot.cropId && G.getCropProgress(state, plot, t).ready) readyPlots.push(i);
    }
    worldEl.querySelectorAll(".r68a-ready-badge").forEach((node) => { if (!readyPlots.includes(Number(node.dataset.plotIndex)) || node.dataset.tileId === selectedTileId) node.remove(); });
    /* 選取中的田格剛成熟：標籤與動作列只在點選或落光時重畫，這裡補畫一次，否則「可收成」標示旁還留著「種滿再澆水」。 */
    let selectedJustRipened = false;
    for (const i of readyPlots) {
      const tile = state.map.tiles.find((row) => row.plotIndex === i); if (!tile) continue;
      let badge = worldEl.querySelector(`.r68a-ready-badge[data-plot-index="${i}"]`);
      if (!badge && tile.id === selectedTileId) selectedJustRipened = true;
      if (!badge && tile.id !== selectedTileId) { badge = document.createElement("button"); badge.type = "button"; badge.className = "r68a-ready-badge"; badge.dataset.audit = "r68a-ready-badge"; badge.dataset.plotIndex = String(i); badge.dataset.tileId = tile.id; badge.textContent = "可收成"; badge.title = "可收成，點一下收成"; badge.onclick = (event) => { event.stopPropagation(); setTool("hand"); handleMapClick(tile.id); }; worldEl.appendChild(badge); }
      if (!badge) continue;
      badge.style.left = pxv((tile.x + .5) * TILE); badge.style.top = pxv((tile.y + 1.08) * TILE); badge.style.zIndex = String(Math.round((tile.y + 2) * TILE + 8));
    }
    /* R83A 第 6 項：選取中的田成熟了，先前點擊留下的「還沒成熟／還在長」提示已經過期，不跟「可收成」同屏（圖 132）。 */
    if (selectedJustRipened) { r83aDropStaleGrowToasts(); renderSceneActionsForSelection(); }
    /* R83A 第 6 項：選取中的田已經收掉或清空（例如等光自動收成、讀檔重整），田邊動作列不能還留著「收成」鈕（圖 83）。 */
    else if (r83aStaleHarvestBar(t)) renderSceneActionsForSelection();
    const scene = $("mapScene");
    if (scene && scene.dataset.sun !== (st.active ? "on" : "off")) scene.dataset.sun = st.active ? "on" : "off";
    const playerTile=G.getTileById(state,state.player.tileId);
    const playerNode=$('player');
    if(playerNode)playerNode.classList.toggle('sunlit-player',!!(st.active && playerTile && playerTile.plotIndex!=null && G.isSunlit(state,playerTile.plotIndex,t)));
    // R40：受光格標記（暖色邊框＋小太陽＋剩餘秒數進度條），每格一個、只框該格。
    const sunSecs = Math.max(0, Math.ceil((st.remainingMs || 0) / 1000));
    const sunPct = st.durationMs ? Math.max(0, Math.min(100, (st.remainingMs || 0) / st.durationMs * 100)) : 0;
    const wantSun = st.active ? st.plots : [];
    /* R77A 第 2 項：光要走之前 3 秒變淡提醒（只換樣式、不閃爍）；倒數秒數那一塊維持清楚可讀。 */
    const sunFading = !!(st.active && (st.remainingMs || 0) > 0 && st.remainingMs <= 3000);
    worldEl.querySelectorAll(".sun-beam:not(.caught)").forEach((n) => { n.classList.toggle("r77a-sun-fading", sunFading); });
    worldEl.querySelectorAll(".r40-sun-tile").forEach((n) => { if (!wantSun.includes(Number(n.dataset.plotIndex))) n.remove(); });
    for (const i of wantSun) {
      const tile = state.map.tiles.find((x) => x.plotIndex === i); if (!tile) continue;
      let m = worldEl.querySelector('.r40-sun-tile[data-plot-index="' + i + '"]');
      if (!m) {
        m = document.createElement("div");
        m.className = "r40-sun-tile"; m.dataset.audit = "r40-sun-tile"; m.dataset.plotIndex = String(i); m.dataset.tileId = tile.id;
        m.setAttribute("aria-hidden", "true");
        m.innerHTML = '<span class="r40-sun-icon" aria-hidden="true">' + px("sun") + '</span><span class="r40-sun-secs"></span><span class="r40-sun-bar"><i></i></span>';
        worldEl.appendChild(m);
      }
      m.style.left = pxv(tile.x * TILE); m.style.top = pxv(tile.y * TILE);
      m.style.width = pxv(TILE); m.style.height = pxv(TILE);
      m.style.zIndex = String(Math.round((tile.y + 1) * TILE + 2));
      const plot = state.plots && state.plots[i];
      const ready = !!(plot && plot.cropId && G.getCropProgress(state, plot, t).ready);
      m.classList.toggle("r68a-crop-ready", ready);
      m.dataset.cropReady = ready ? "true" : "false";
      m.dataset.remainingSeconds = String(sunSecs);
      m.classList.toggle("r77a-sun-fading", sunFading);
      const secsEl = m.querySelector(".r40-sun-secs"); if (secsEl) secsEl.textContent = sunSecs + " 秒";
      const fill = m.querySelector(".r40-sun-bar i"); if (fill) fill.style.width = sunPct.toFixed(1) + "%";
    }
    const sig = st.active ? TILE + "|" + state.sun.startsAt + "|" + st.plots.join(",") : "";
    if (sig === sunSig && (!sig || worldEl.querySelector(".sun-beam:not(.caught)"))) return;
    sunSig = sig;
    worldEl.querySelectorAll(".sun-beam").forEach((n) => {
      if (n.classList.contains("caught") && !n.dataset.leaving) { n.dataset.leaving = "1"; setTimeout(() => n.remove(), 520); }
      else if (!n.classList.contains("caught")) n.remove();
    });
    if (!st.active) return;
    for (const i of st.plots) {
      const tile = state.map.tiles.find((x) => x.plotIndex === i); if (!tile) continue;
      const b = document.createElement("div");
      b.className = "sun-beam"; b.dataset.audit = "sun-beam"; b.dataset.plotIndex = String(i); b.dataset.tileId = tile.id;
      b.setAttribute("aria-hidden", "true");
      b.style.left = pxv((tile.x - .72) * TILE); b.style.top = pxv((tile.y - .45) * TILE);
      b.style.width = pxv(TILE * 2.2); b.style.height = pxv(TILE * 1.8);
      b.style.zIndex = String(Math.round((tile.y + 1) * TILE + 1));
      b.style.setProperty("--sun-left", (st.remainingMs / 1000).toFixed(2) + "s");
      b.style.setProperty("--sun-total", (st.durationMs / 1000).toFixed(2) + "s");
      b.style.setProperty("--sun-progress", (1 - st.remainingMs / st.durationMs).toFixed(3));
      /* R77A 第 2 項：斜射光柱＋地面亮斑；光剛落下（預告圈倒數結束）那一刻多一層由圈心往整格擴散的光，只播一次。
         視窗縮放等原因重畫光束時不再重播擴散。低效能模式由 CSS 改成靜態亮斑。 */
      const sunFresh = t - (Number(state.sun.startsAt) || 0) < 1500;
      b.dataset.r77aFresh = sunFresh ? "1" : "0";
      b.classList.toggle("r77a-sun-fading", sunFading);
      b.innerHTML = '<i class="sun-ray"></i><i class="sun-pool"></i><i class="r77a-sun-shaft"></i><i class="r77a-sun-spot"></i>' + (sunFresh ? '<i class="r77a-sun-spread"></i>' : '') + '<i class="sun-mote m1"></i><i class="sun-mote m2"></i><i class="sun-mote m3"></i><b class="sun-timer"><i></i></b>';
      worldEl.appendChild(b);
    }
  }
  function updateSunpatchTick(t) {
    if (!G.updateSunpatch || !state) return;
    const r = G.updateSunpatch(state, t);
    if (window.FarmSunplay && window.FarmSunplay.refreshLightCountdown) window.FarmSunplay.refreshLightCountdown(state.sun || {}, t);
    if (r.spawned) {
      playSound("sun_push", {db: -8});
      if (r.first) {
        /* R85B 第 3 項：手機一次讀不完 35 個字，改短，數字照實際規則（在光裡種、澆：生長時間少三成；在光裡收：多一份）。 */
        const line = "看，陽光照到田上了！在光裡種、澆、收：長快三成，多收一份。";
        if (window.FarmWorld && window.FarmWorld.speak) window.FarmWorld.speak("鎮長葛瑞", line); else toast(line, "sun");
      }
      scheduleSave();
    }
    const queued = G.lightHarvestQueue ? G.lightHarvestQueue(state) : null;
    if (queued && queued.autoHarvest && G.isSunlit(state, queued.plotIndex, t)) {
      const tile = state.map.tiles.find((row) => row.plotIndex === queued.plotIndex);
      const result = tile ? G.harvest(state, queued.plotIndex, t) : { ok: false };
      if (result.ok) {
        spawnVfx(tile.id, "harvest_pop"); G.advanceStory(state, "harvest");
        const crop = window.CROPS[result.cropId]; cropHarvestFx(tile.id, crop, result.added); playSound("harvest"); if (result.sun) sunCatchFx(tile.id, result.sun);
        toast(`光到了，自動收下 ${result.added} 份${crop.name}。`);
        afterChange(true); enqueueResultFeedback(result);
      } else if (G.clearLightHarvestQueue) G.clearLightHarvestQueue(state);
    }
    syncSunBeams(t);
    if (r.spawned || r.expired || r.previewed) renderSceneActionsForSelection();
    /* 預告圈亮起、光落下或散掉的當下就重畫任務卡，不等每 750ms 一次的例行更新，免得田上已經亮圈、任務卡還寫著「等第一道光落下」。 */
    if ((r.spawned || r.expired || r.previewed) && window.FarmWorld && window.FarmWorld.renderObjective) window.FarmWorld.renderObjective(state);
  }
  function waterSplashFx(tileId) {
    const c = tileCenter(tileId);
    screenBurst(c.x, c.y, ["drop"], { count: 7, distance: 36, className: "water-drop-particle" });
  }
  function softFlashAt(tileId) {
    if (!shouldUseJuiceFx()) return;
    const el = tileElOf(tileId); if (!el) return;
    const f = document.createElement("div");
    f.className = "mature-flash";
    el.appendChild(f);
    removeFxNode(f, 620);
  }
  function cropMatureCue(key, tileId, el) {
    if (!key) return;
    if (cropReadySeen.has(key)) return;
    cropReadySeen.add(key);
    playSound("crop_pop");
    if (!shouldUseJuiceFx()) return;
    if (el) {
      el.classList.remove("crop-mature-pop");
      void el.offsetWidth;
      el.classList.add("crop-mature-pop");
      setTimeout(() => el.classList.remove("crop-mature-pop"), 620);
    }
    softFlashAt(tileId);
  }
  function resetCropMatureCue(key) {
    if (key) cropReadySeen.delete(key);
  }
  function orderCompleteFx(anchorEl, coins) {
    const c = screenBurstFromEl(anchorEl, ["coin", "xp"], { count: 18, distance: 86, className: "reward-particle" });
    flyCoinsToHud(c.x, c.y, Math.min(8, Math.max(3, Math.round((coins || 0) / 20))));
  }
  function levelUpFx(anchorEl) {
    const c = screenBurstFromEl(anchorEl || document.querySelector(".res.level"), ["sparkle", "xp", "sprout"], { count: 20, distance: 92, className: "level-particle" });
    if (!shouldUseJuiceFx()) return;
    const layer = rootFxLayer(); if (!layer) return;
    const fan = document.createElement("div");
    fan.className = "level-fanfare";
    fan.textContent = "升級！";
    fan.style.left = c.x + "px";
    fan.style.top = (c.y + 8) + "px";
    trimFxLayer(layer, 1);
    layer.appendChild(fan);
    removeFxNode(fan, 1150);
  }
  function mailArriveFx() {
    const mailbox = stationTileOf("mailbox");
    const el = mailbox ? tileElOf(mailbox) : document.querySelector('.ob[data-station="mailbox"]');
    if (el && shouldUseJuiceFx()) {
      el.classList.remove("mail-bell-ring");
      void el.offsetWidth;
      el.classList.add("mail-bell-ring");
      setTimeout(() => el.classList.remove("mail-bell-ring"), 900);
    }
    if (el) screenBurstFromEl(el, ["letter", "sparkle"], { count: 8, distance: 42, className: "mail-particle" });
  }
  function seasonTransitionFx(seasonId) {
    if (!shouldUseJuiceFx()) return;
    const layer = rootFxLayer(); if (!layer) return;
    const wash = document.createElement("div");
    wash.className = "season-wash";
    wash.style.background = FX_SEASON_COLORS[seasonId] || "rgba(255, 244, 204, .35)";
    trimFxLayer(layer, 1);
    layer.appendChild(wash);
    removeFxNode(wash, 1050);
  }
  function clamp01(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
  }
  function playSound(kind, options) {
    window.FarmAudio?.play(kind, options);
    if (kind === "build") window.FarmAudio?.play("build_done", {delay: .6});
  }
  /* 存不進去就要讓玩家知道，不能安靜地丟掉進度。同一個狀況一分鐘最多講一次；存得進去了再報平安。 */
  let saveTroubleAt = 0;
  function saveGame() {
    if (!window.safeSave) { window.save(state); return true; }
    const result = window.safeSave(state);
    if (!result || result.ok !== false || result.reason === "switching") {
      if (saveTroubleAt && result && result.ok) { saveTroubleAt = 0; toast("好了，進度都存進去了。"); }
      return true;
    }
    if (now() - saveTroubleAt >= 60000) { saveTroubleAt = now(); toast("進度沒存進去！先別關掉，看看手機空間是不是滿了。"); }
    return false;
  }
  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => { saveTimer = null; state.lastSeenAt = asleepAt90 ?? now(); saveGame(); }, 600);
  }
  function focusFirstInModal(modal, preferredSelector) {
    if (!modal || typeof modal.querySelector !== "function") return;
    const target = (preferredSelector && modal.querySelector(preferredSelector)) ||
      modal.querySelector("button, [href], input, textarea, select, [tabindex]:not([tabindex='-1'])");
    if (target && typeof target.focus === "function") {
      try { target.focus({ preventScroll: true }); }
      catch (e) { target.focus(); }
    }
  }
  function setModalBackgroundInert(inert) {
    const appShell = typeof document.querySelector === "function" ? document.querySelector(".wrap") : null;
    if (appShell) {
      if (inert) {
        if (typeof appShell.setAttribute === "function") appShell.setAttribute("inert", "");
        appShell.inert = true;
      } else {
        if (typeof appShell.removeAttribute === "function") appShell.removeAttribute("inert");
        appShell.inert = false;
      }
    }
    if (document.body && document.body.classList) document.body.classList.toggle("modal-open", !!inert);
  }
  function openModal(id, preferredSelector) {
    const modal = $(id); if (!modal) return;
    lastModalFocus = document.activeElement || lastModalFocus;
    document.querySelectorAll(".modal.show").forEach((open) => {
      if (open !== modal) open.classList.remove("show");
    });
    if (typeof modal.setAttribute === "function") {
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
    }
    modal.classList.add("show");
    setModalBackgroundInert(true);
    if (window.FarmWorld && window.FarmWorld.syncWorldHitTargets) window.FarmWorld.syncWorldHitTargets();
    focusFirstInModal(modal, preferredSelector);
  }
  function closeModal(id) {
    const modal = $(id); if (!modal) return false;
    modal.classList.remove("show");
    if (typeof document.querySelector !== "function" || !document.querySelector(".modal.show")) {
      setModalBackgroundInert(false);
      if (window.FarmWorld && window.FarmWorld.syncWorldHitTargets) window.FarmWorld.syncWorldHitTargets();
    }
    if (lastModalFocus && typeof lastModalFocus.focus === "function") {
      setTimeout(() => lastModalFocus.focus(), 0);
    }
    // 面板關閉回到世界時依目前任務同步一次；同一步驟手動選過工具則維持玩家選擇。
    syncQuestTool();
    renderToolbar();
    return true;
  }
  function closeOpenModal() {
    const modal = typeof document.querySelector === "function" ? document.querySelector(".modal.show") : null;
    return modal && modal.id ? closeModal(modal.id) : false;
  }

  // ---------- 資源列 ----------
  function renderResBar() {
    const nextResourceSnapshot = G.resourceSnapshot(state);
    if (resourceHudSnapshot) G.resourceDeltaEvents(resourceHudSnapshot, nextResourceSnapshot).forEach(showResourceDelta);
    resourceHudSnapshot = nextResourceSnapshot;
    const cap = G.storageCapacity(state), used = G.storageUsed(state);
    const lvXp = window.LEVEL_XP[state.level - 1] || 0;
    const nextXp = window.LEVEL_XP[state.level] != null ? window.LEVEL_XP[state.level] : null;
    /* 舊存檔若帶入負值或低於本級門檻，顯示從 0 起，不把損壞狀態畫成負經驗。 */
    const xpInLv = Math.max(0, (Number(state.xp) || 0) - lvXp);
    const xpNeed = nextXp != null ? nextXp - lvXp : 1;
    const xpPct = nextXp != null ? Math.max(0, Math.min(100, (xpInLv / xpNeed) * 100)) : 100;
    const wId = G.currentWeather(state, now());
    const w = window.WEATHER[wId];
    const weatherUnlocked = state.level >= window.WEATHER_UNLOCK_LEVEL;
    const seasonUnlocked = state.level >= (window.SEASON_UNLOCK_LEVEL || 6);
    const sId = G.currentSeason ? G.currentSeason(state, now()) : "春";
    const season = (window.SEASONS || []).find((s) => s.id === sId) || { id: sId, name: sId, icon: "season_spring" };
    const nextSeason = (window.SEASONS || [])[((window.SEASONS || []).findIndex((row) => row.id === sId) + 1) % Math.max(1, (window.SEASONS || []).length)] || season;
    const seasonLeft = seasonUnlocked && state.season && state.season.untilMs ? fmtTime(Math.max(0, state.season.untilMs - now())) : "";
    const seasonText = seasonUnlocked ? `${sId}・再 ${seasonLeft} 換${nextSeason.id}` : `${sId}・Lv 6 起換季`;
    /* R76 整合：手機直式放不下整句，改顯示短版（季節名＋剩餘時間），整句留在長按提示與桌機。 */
    const seasonShort = seasonUnlocked ? `${sId} ${seasonLeft}` : `${sId}季`;
    const mealBuffs = window.AdventureAPI && window.AdventureAPI.activeBuffs ? window.AdventureAPI.activeBuffs(state, now()) : null;
    const buffHtml = mealBuffs ? `${mealBuffs.growthRemainingMs > 0 ? `<div class="res r59-buff-chip" title="作物成長時間縮短 ${mealBuffs.growthPct || 25}%"><span class="ic">${px("dish_rustic_bread")}</span><span class="sub">${mealBuffs.growthMeal || "料理"}・成長快 ${mealBuffs.growthPct || 25}%・剩 ${fmtBuffCountdown(mealBuffs.growthRemainingMs)}</span></div>` : ""}${mealBuffs.orderRemainingMs > 0 ? `<div class="res r59-buff-chip" title="訂單金幣收入提高 ${mealBuffs.orderPct || 20}%"><span class="ic">${px("dish_carrot_wheat_stew")}</span><span class="sub">${mealBuffs.orderMeal || "料理"}・訂單 +${mealBuffs.orderPct || 20}%・剩 ${fmtBuffCountdown(mealBuffs.orderRemainingMs)}</span></div>` : ""}${mealBuffs.harvestRemainingMs > 0 ? `<div class="res r59-buff-chip" title="每次收成多 ${mealBuffs.harvestBonus} 份"><span class="ic">${px("basket")}</span><span class="sub">${mealBuffs.harvestMeal || "料理"}・收成 +${mealBuffs.harvestBonus}・剩 ${fmtBuffCountdown(mealBuffs.harvestRemainingMs)}</span></div>` : ""}${mealBuffs.forageRemainingMs > 0 ? `<div class="res r59-buff-chip" title="每個採集點多 ${mealBuffs.forageBonus} 份"><span class="ic">${px("dish_mint_tea")}</span><span class="sub">${mealBuffs.forageMeal || "料理"}・採集 +${mealBuffs.forageBonus}・剩 ${fmtBuffCountdown(mealBuffs.forageRemainingMs)}</span></div>` : ""}` : "";
    $("resBar").innerHTML = `
      <div class="res coins">${uiIcon("system_coin")} ${fmtNum(state.coins)}</div>
      <div class="res level">${uiIcon("system_xp")}
        <div><div>Lv ${state.level}</div><div class="xp-track"><div class="xp-fill" style="width:${xpPct}%"></div></div></div>
        <span class="sub">${nextXp != null ? xpInLv + "/" + xpNeed : "MAX"}</span>
      </div>
      <div class="res storage" title="倉庫：${used} 份／${cap} 份" aria-label="倉庫 ${used} 份，容量 ${cap}${used > cap ? '，待整理 ' + (used - cap) + ' 份' : ''}">${uiIcon("system_storage")}<span class="res-name">倉庫</span> ${Math.min(used, cap)}<span class="sub">/${cap}${used > cap ? '・另存 ' + (used - cap) + ' 份待整理' : ''}</span></div>
      ${weatherUnlocked ? `<div class="res weather" title="${w.name}"><span class="ic">${px(w.icon)}</span><span class="sub">${w.name}</span></div>` : ""}
      <div class="res season" title="${seasonText}" aria-label="${seasonText}"><span class="ic">${px(season.icon)}</span><span class="sub season-chip"><span class="r76-season-full">${seasonText}</span><span class="r76-season-short" aria-hidden="true">${seasonShort}</span></span></div>
      ${window.FarmSunplay && window.FarmSunplay.jarChipHtml ? window.FarmSunplay.jarChipHtml(state) : ""}
      ${buffHtml}
      ${matChips()}`;
  }
  // 建材顯示（>0 才顯示，省空間）
  function matChips() {
    const mats = state.materials || {};
    const held = Object.keys(window.MATERIALS).filter((k) => (mats[k] || 0) > 0);
    const detail = held.map((k) => `${window.MATERIALS[k].name} ${mats[k]}`).join("・");
    return `<div class="res mat" title="材料：${detail}" aria-label="木料 ${mats.wood || 0} 份，石材 ${mats.stone || 0} 份，堆肥 ${mats.compost || 0} 份"><span class="compactMaterials" aria-hidden="true"><span>${px("wood")}${mats.wood || 0}</span><span>${px("stone")}${mats.stone || 0}</span><span>${px("compost")}${mats.compost || 0}</span></span><span class="ic">${px("toolbox")}</span><span class="material-name">${px("wood")}木料 ${mats.wood || 0}</span><span class="material-sep">・</span><span class="material-name">${px("stone")}石材 ${mats.stone || 0}</span><span class="material-sep">・</span><span class="material-name">${px("compost")}堆肥 ${mats.compost || 0}</span></div>`;
  }

  // ---------- 種子選擇 ----------
  function rememberSeedUse(id) {
    if (!id || id === selectedSeed) return;
    recentSeeds = [selectedSeed].concat(recentSeeds.filter((x) => x && x !== id && x !== selectedSeed)).slice(0, 4);
  }
  // R72（D-2 教學引導斷點）：一次性情境提示——首次接觸該介面才提示，之後不再打擾。
  // 旗標存 localStorage（非存檔 state，避免動到存檔 schema）。
  function onceHint(key, message, icon) {
    try {
      const flag = "pixel_farm_hint_" + key;
      if (!window.localStorage || window.localStorage.getItem(flag)) return;
      window.localStorage.setItem(flag, "1");
      toast(message, icon);
    } catch (e) { /* 私隱模式等 localStorage 不可用時靜默略過 */ }
  }
  function chooseSeed(id) {
    const c = window.CROPS[id];
    if (!c || !G.isCropUnlocked(state, id)) return;
    clearTouchFarmPreview();
    hideBuildWheel();
    hideObjectBubble();
    rememberSeedUse(id);
    selectedSeed = id;
    state.selectedSeed = id;
    seedDrawerOpen = false;
    renderSeeds();
    renderSceneActionsForSelection();
    scheduleSave();
  }
  function seedChip(c, seasonUnlocked, sId, compact, isNew) {
    const unlocked = G.isCropUnlocked(state, c.id);
    const el = document.createElement("div");
    const inSeason = seasonUnlocked && c.season && c.season === sId;
    const seasonBadge = c.season ? `<span class="seed-season ${inSeason || !seasonUnlocked && c.season === "春" ? "active" : ""}">${(inSeason || !seasonUnlocked && c.season === "春") ? "當季・快 15%" : escapeHtml(c.season) + "季・慢 15%"}</span>` : "";
    el.className = "seed" + (selectedSeed === c.id && unlocked ? " sel" : "") + (unlocked ? "" : " locked");
    el.dataset.seedId = c.id;
    el.title = c.name;
    el.innerHTML = unlocked
      ? `<span class="se">${uiIcon("crop_" + c.id)}</span><span class="sn"><span class="r78-seed-prefix">種子 </span>${escapeHtml(c.name)}${isNew ? '<em class="new-unlock-badge">新</em>' : ''}</span><span class="sc">${c.seedCost} 金</span>${window.FarmSunplay ? `<small class="r75a-light-trait"><b>${px(window.FarmSunplay.traitInfo(c.id).icon)}${escapeHtml(window.FarmSunplay.traitInfo(c.id).name)}</b><span class="r78-trait-text">${escapeHtml("：" + (window.FarmSunplay.traitText ? window.FarmSunplay.traitText(state, c.id) : window.FarmSunplay.traitInfo(c.id).text))}</span></small>` : ""}${compact ? "" : seasonBadge}`
      : `<span class="se">?</span><span class="sn">${escapeHtml(c.name)}</span><span class="sc">${c.id === "carrot" && state.level >= c.unlockLevel ? "開墾取得" : `Lv${c.unlockLevel}`}</span>${compact ? "" : seasonBadge}`;
    if (unlocked) el.onclick = () => chooseSeed(c.id);
    return el;
  }
  function renderSeeds(keepActiveCare = false) {
    const row = $("seedRow"); if (!row) return;
    const oldCare = typeof document.querySelector === "function" ? document.querySelector(".r74a-care-popover") : null;
    // Timer ticks must not destroy a control between pointerdown and pointerup.
    // Direct seed changes still rebuild the panel immediately.
    if (keepActiveCare === true && oldCare && oldCare.dataset.tileId === carePopoverTileId &&
        selectedTileId === carePopoverTileId && currentTool() === "hand" &&
        state.plots[carePopoverPlotIndex]?.cropId) {
      r78bRefreshCareRows(oldCare);
      return;
    }
    if (oldCare) oldCare.remove();
    row.innerHTML = "";
    const crops = Object.values(window.CROPS);
    const seasonUnlocked = state.level >= (window.SEASON_UNLOCK_LEVEL || 6);
    const sId = G.currentSeason ? G.currentSeason(state, now()) : "";
    const unlockedIds = crops.filter((c) => G.isCropUnlocked(state, c.id)).map((c) => c.id);
    const newSeedIds = new Set((G.unseenLevelUnlocks ? G.unseenLevelUnlocks(state, "seeds") : []).map((entry) => entry.id));
    if (!window.CROPS[selectedSeed] || unlockedIds.indexOf(selectedSeed) === -1) selectedSeed = unlockedIds[0] || "wheat";
    const quickIds = [];
    const addQuick = (id) => {
      if (id && quickIds.indexOf(id) === -1 && window.CROPS[id] && G.isCropUnlocked(state, id)) quickIds.push(id);
    };
    addQuick(selectedSeed);
    recentSeeds.forEach(addQuick);
    unlockedIds.forEach((id) => { if (quickIds.length < 5) addQuick(id); });

    const quick = document.createElement("div");
    quick.className = "seed-quickbar";
    quickIds.slice(0, 5).forEach((id) => quick.appendChild(seedChip(window.CROPS[id], seasonUnlocked, sId, true, newSeedIds.has(id))));
    const care = document.createElement("div");
    care.className = "r72a-care-picker r74a-care-popover";
    care.ariaLabel = "選擇照顧方式";
    const careEffectText = (mode) => r78bCareSummary(mode, true);
    const modes = Object.values(G.FARM_CARE || {});
    /* R77A 第 3 項：彈窗開在某一株上時，三種照顧方式各寫這一株的實際秒數與份數（G.careForecast 用 plotGrowMs 與收成公式算，季節、天氣、料理、光都算在內）；
       沒有指到哪一株（只是在種子列選預設照顧方式）時維持原本那一句說明。 */
    const careForecast = carePopoverPlotIndex != null && G.careForecast ? G.careForecast(state, carePopoverPlotIndex, now()) : null;
    const careRows = careForecast && careForecast.ok ? careForecast.rows : [];
    const careSelected = careForecast && careForecast.ok && careForecast.selected ? careForecast.selected : selectedCare;
    const careEffectHtml = careRows.length
      ? careRows.map((row) => `<span class="r77a-care-row${row.id === careSelected ? " sel" : ""}" data-care-row="${row.id}" data-care-seconds="${row.seconds}" data-care-qty="${row.qty}">${escapeHtml(row.text)}</span>`).join("")
      : careEffectText(G.FARM_CARE && G.FARM_CARE[selectedCare]);
    /* R78B 第 3 項：彈窗多一行「這次為什麼選這個」，跟著手上的限時訂單、祭典、種子存量變（G.careAdvice），並在最適合的那一顆上做記號。 */
    const careWhy = careRows.length && G.careAdvice ? G.careAdvice(state, carePopoverPlotIndex, now()) : null;
    const careWhyHtml = careWhy && careWhy.ok ? `<div class="r78b-care-why" data-care-why="${careWhy.need}" data-care-best="${careWhy.best}" role="note">${escapeHtml(careWhy.text)}</div>` : "";
    care.innerHTML = `<div class="r73a-care-segments" role="group" aria-label="照顧方式">${modes.map((mode) => `<button type="button" class="r72a-care ${selectedCare === mode.id ? "sel" : ""}${careWhy && careWhy.ok && careWhy.best === mode.id ? " r78b-care-best" : ""}" data-care="${mode.id}" aria-pressed="${selectedCare === mode.id ? "true" : "false"}" ${mode.id === "compost" && !(state.materials && state.materials.compost > 0) ? "disabled" : ""}><span class="r73a-care-icon" aria-hidden="true">${px(mode.icon)}</span><span class="r73a-care-name">${mode.name}</span></button>`).join("")}</div><div class="r73a-care-effect${careRows.length ? " r77a-care-rows" : ""}" data-care-effect role="status">${careEffectHtml}</div>${careWhyHtml}`;
    care.querySelectorAll("[data-care]").forEach((button) => button.onclick = (event) => {
      event.preventDefault(); event.stopPropagation();
      const nextCare = button.dataset.care;
      const plot = carePopoverPlotIndex != null ? state.plots[carePopoverPlotIndex] : null;
      if (plot && plot.cropId) {
        if (nextCare === "compost" && plot.careMode !== "compost") {
          const compost = Math.max(0, Number(state.materials && state.materials.compost) || 0);
          if (!compost) {
            selectedCare = "water"; state.selectedCare = "water"; plot.careMode = "water";
            toast("堆肥不足，已改用勤澆水", "compost");
            renderSeeds(); scheduleSave(); return;
          }
          state.materials.compost = compost - 1;
        }
        plot.careMode = nextCare;
      }
      selectedCare = nextCare; state.selectedCare = nextCare;
      renderSeeds(); scheduleSave();
    });
    const more = document.createElement("div");
    more.className = "seed more" + (seedDrawerOpen ? " sel" : "");
    more.title = "全部種子";
    more.innerHTML = `<span class="se">${seedDrawerOpen ? "×" : "+"}</span><span class="sn">全部</span>`;
    more.onclick = () => {
      if (window.FarmWorld) { window.FarmWorld.openSeedBag(); return; }
      seedDrawerOpen = !seedDrawerOpen;
      renderSeeds();
      if (seedDrawerOpen) {
        // R73：橫式固定系統工具列新增後，從側欄返回再展開種子時先把場景帶回可視區；
        // #mapScene 的 scroll-margin-bottom 已沿用 --fixed-bottom-inset，不會把種子列捲進工具列後方。
        const scene = $("mapScene");
        if (scene && typeof scene.scrollIntoView === "function") {
          try { scene.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) { scene.scrollIntoView(); }
        }
        onceHint("seed_drawer", "種子欄可左右捲動看全部；再點×收起", "sprout");
      }
    };
    quick.appendChild(more);
    row.appendChild(quick);
    const careTile = carePopoverTileId ? G.getTileById(state, carePopoverTileId) : null;
    const carePlot = careTile && careTile.plotIndex != null ? state.plots[careTile.plotIndex] : null;
    if (careTile && careTile.plotIndex === carePopoverPlotIndex && careTile.plotIndex < G.activePlotCount(state) && carePlot && carePlot.cropId && currentTool() === "hand") {
      const scene = $("mapScene");
      if (scene) {
        care.dataset.tileId = careTile.id;
        scene.appendChild(care);
        placeSceneOverlay(care, tileViewportPoint(careTile.id, .05));
        r78bPlaceCarePopover(care, careTile);
      }
    }

    if (seedDrawerOpen) {
      const drawer = document.createElement("div");
      drawer.className = "seed-drawer";
      crops.forEach((c) => drawer.appendChild(seedChip(c, seasonUnlocked, sId, false, newSeedIds.has(c.id))));
      row.appendChild(drawer);
    }
    if (newSeedIds.size && G.markLevelUnlocksSeen) { G.markLevelUnlocksSeen(state, "seeds"); scheduleSave(); }
  }
  function clearCarePopover() {
    if (carePopoverTimer) clearTimeout(carePopoverTimer);
    carePopoverTimer = null; carePopoverPlotIndex = null; carePopoverTileId = null;
    const care = typeof document.querySelector === "function" ? document.querySelector(".r74a-care-popover") : null;
    if (care) care.remove();
  }
  function showCarePopover(tileId, plotIndex) {
    if (carePopoverTimer) clearTimeout(carePopoverTimer);
    carePopoverTileId = tileId; carePopoverPlotIndex = plotIndex;
    /* R78B 第 3 項：被點的那一格沒有整格在畫面裡（被底下那一排或畫面邊緣切到）時，先把鏡頭帶過去，彈窗才有地方貼著它。 */
    if (!r78bTileOnScreen(tileId, true)) focusCameraOnTile(tileId);
    renderSeeds();
    /* R77A：彈窗現在有三行實際數字要看，停留時間由 4 秒拉長到 6.5 秒。 */
    carePopoverTimer = setTimeout(() => { clearCarePopover(); }, 6500);
  }
  /* R78B：三種照顧方式的說明只從 G.FARM_CARE 的數值組出來，彈窗與田上的小徽章共用，數值改了兩邊一起變。 */
  function r78bCareSummary(mode, withStock) {
    if (!mode) return "";
    const parts = [];
    if (mode.id === "water") parts.push("成熟最快");
    else parts.push("種下後會顯示比勤澆水慢幾秒");
    if (mode.yieldBonus) parts.push(`產量 +${mode.yieldBonus}`);
    if (mode.qualityChance) parts.push(`${["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"][Math.max(0, Math.min(10, Math.round(mode.qualityChance * 10)))]}成機率優質`);
    if (withStock && mode.id === "compost") parts.push(`用掉 1 份堆肥（剩 ${Math.max(0, Number(state.materials && state.materials.compost) || 0)}）`);
    if (mode.seedBack) parts.push(`收成帶回 ${mode.seedBack} 包種子`);
    return mode.name + "：" + parts.join("，");
  }
  /* R78B：量畫面上的方框。量不到（元素不在畫面上、或測試用的假畫面）就回 null，呼叫的地方一律當成「不用處理」。 */
  function r78bBox(el) {
    try {
      if (!el || typeof el.getBoundingClientRect !== "function") return null;
      const r = el.getBoundingClientRect();
      if (!r || !(r.width > 0) || !(r.height > 0)) return null;
      return { left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height, width: r.width, height: r.height };
    } catch (e) { return null; }
  }
  function r78bHit(a, b, gap) {
    const g = gap || 0;
    return !!(a && b && a.left < b.right + g && a.right > b.left - g && a.top < b.bottom + g && a.bottom > b.top - g);
  }
  /* 場景真正看得到的範圍：場景框與視窗的交集，底邊再扣掉固定在畫面下方的那一排。 */
  function r78bSceneBox() {
    try {
      const sr = r78bBox($("mapScene"));
      if (!sr) return null;
      const viewW = window.innerWidth || sr.right, viewH = window.innerHeight || sr.bottom;
      let inset = 0;
      try { inset = Number(measureFixedBottomInset().inset) || 0; } catch (e) { inset = 0; }
      const box = { left: Math.max(sr.left, 0), top: Math.max(sr.top, 0), right: Math.min(sr.right, viewW), bottom: Math.min(sr.bottom, viewH - inset) };
      return box.right > box.left && box.bottom > box.top ? box : null;
    } catch (e) { return null; }
  }
  function r78bTileOnScreen(tileId, whole) {
    const view = r78bSceneBox(), box = r78bBox(tileElOf(tileId));
    if (!view || !box) return true;
    if (whole) return box.left >= view.left - 1 && box.right <= view.right + 1 && box.top >= view.top - 1 && box.bottom <= view.bottom + 1;
    const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2;
    return cx >= view.left && cx <= view.right && cy >= view.top && cy <= view.bottom;
  }
  /* R78B 第 3 項：照顧方式彈窗貼著被點的那一格，但不蓋住那一格、光的預告圈與光的提示條；放得下時也不蓋住其他田與固定介面。
     先看現在的位置能不能用，不行才在場景裡找離那一格最近的空位；同一個畫面每次算出來的位置都一樣，不會跳來跳去。 */
  function r78bPlaceCarePopover(care, tile) {
    try {
      const view = r78bSceneBox(), own = r78bBox(care), tileBox = tile ? r78bBox(tileElOf(tile.id)) : null;
      if (!view || !own || !tileBox) return false;
      const shown = (n) => { try { const cs = getComputedStyle(n); return cs.visibility !== "hidden" && cs.display !== "none"; } catch (e) { return true; } };
      const boxes = (list) => list.flatMap((sel) => [...document.querySelectorAll(sel)]).filter((n) => n !== care && !care.contains(n) && !n.hidden && shown(n)).map(r78bBox).filter(Boolean);
      const must = [tileBox].concat(boxes([".r75a-sun-preview", ".r77a-refract-ghost", "#sunChip"]));
      const active = G.activePlotCount(state);
      const field = state.map.tiles.filter((row) => row.plotIndex != null && row.plotIndex < active && row.id !== tile.id).map((row) => r78bBox(tileElOf(row.id))).filter((b) => b && r78bHit(b, view, 0));
      const dock = boxes(["#questDock", "#toast-zone > *"]);
      const core = dock.concat(boxes(["header", "#farmDock", ".tool-bar", ".side-tabs", "#mobileControls button", "#actionA"]));
      const hud = core.concat(boxes([".seed-hud", "#worldLocation", "#worldMinimap", "#sceneActionBar > *", "#tileStateLabel", "#r76cStampCard"]));
      const minL = view.left + 6, maxL = view.right - 6 - own.width, minT = view.top + 6, maxT = view.bottom - 6 - own.height;
      if (maxL < minL || maxT < minT) return false;
      const cx = (tileBox.left + tileBox.right) / 2, cy = (tileBox.top + tileBox.bottom) / 2;
      const free = (L, T, blockers) => { const box = { left: L, top: T, right: L + own.width, bottom: T + own.height }; return !blockers.some((b) => r78bHit(box, b, 4)); };
      /* 放不下時的退讓順序：先讓出田上標籤與場景動作鈕（彈窗開著那幾秒先選照顧方式），再不行才蓋到別格田；被點的那格、預告圈、光的提示條永遠不蓋。 */
      const tiers = [must.concat(field, hud), must.concat(field, core), must.concat(hud), must.concat(dock), must];
      /* R79B：手機直式的六格田下方仍有完整空帶時，先把彈窗放到整片田的下方；避免寬彈窗橫跨第二排田。 */
      const fieldBottom = Math.max(tileBox.bottom, ...field.map((box) => box.bottom));
      const belowT = fieldBottom + 8, belowL = Math.min(maxL, Math.max(minL, cx - own.width / 2));
      const portraitBottomLimit = (window.innerHeight || view.bottom) - 78 - own.height;
      if (window.innerWidth <= 620 && belowT <= portraitBottomLimit) {
        care.style.left = Math.round((parseFloat(care.style.left) || 0) + belowL - own.left) + "px";
        care.style.top = Math.round((parseFloat(care.style.top) || 0) + belowT - own.top) + "px";
        care.dataset.r78bPlaced = "true"; return true;
      }
      if (window.innerWidth <= 620 && belowT <= maxT && free(belowL, belowT, tiers[0])) {
        care.style.left = Math.round((parseFloat(care.style.left) || 0) + belowL - own.left) + "px";
        care.style.top = Math.round((parseFloat(care.style.top) || 0) + belowT - own.top) + "px";
        care.dataset.r78bPlaced = "true"; return true;
      }
      if (own.left >= minL - 1 && own.left <= maxL + 1 && own.top >= minT - 1 && own.top <= maxT + 1 && free(own.left, own.top, tiers[0])) return true;
      const xs = [], ys = [];
      for (let L = minL; L <= maxL; L += 12) xs.push(L);
      xs.push(maxL, Math.min(maxL, Math.max(minL, cx - own.width / 2)));
      for (let T = minT; T <= maxT; T += 12) ys.push(T);
      ys.push(maxT, Math.min(maxT, Math.max(minT, tileBox.top - own.height - 8)), Math.min(maxT, Math.max(minT, tileBox.bottom + 8)));
      let best = null;
      for (const blockers of tiers) {
        for (const L of xs) for (const T of ys) {
          if (!free(L, T, blockers)) continue;
          const dx = Math.max(L - cx, 0, cx - (L + own.width)), dy = Math.max(T - cy, 0, cy - (T + own.height));
          const score = dx * dx + dy * dy + Math.abs(L + own.width / 2 - cx) * 0.25;
          if (!best || score < best.score) best = { L, T, score };
        }
        if (best) break;
      }
      if (!best) return false;
      care.style.left = Math.round((parseFloat(care.style.left) || 0) + best.L - own.left) + "px";
      care.style.top = Math.round((parseFloat(care.style.top) || 0) + best.T - own.top) + "px";
      care.dataset.r78bPlaced = "true";
      return true;
    } catch (e) { return false; }
  }
  /* 彈窗開著的那幾秒，三行「約幾秒」跟著時間往下數，不會停在剛種下去那一刻的數字（別處寫 11 秒、這裡還寫 12 秒）。 */
  function r78bRefreshCareRows(care) {
    const forecast = carePopoverPlotIndex != null && G.careForecast ? G.careForecast(state, carePopoverPlotIndex, now()) : null;
    if (!forecast || !forecast.ok) return;
    forecast.rows.forEach((row) => {
      const node = care.querySelector('[data-care-row="' + row.id + '"]');
      if (!node) return;
      if (node.textContent !== row.text) node.textContent = row.text;
      if (node.dataset.careSeconds !== String(row.seconds)) node.dataset.careSeconds = String(row.seconds);
    });
  }
  /* R78B 第 2 項：熟了、光又快落在這一格時，標籤直接寫出兩個結果讓玩家選——現在收幾份、等幾秒收幾份加多少陽光。
     數字都從規則那一支算出來；秒數跟預告圈、提示條同一拍更新。光一落下這一行就拿掉。 */
  var r78bLabelKey = "";
  function r78bChoiceFor(tile) {
    try { return tile && tile.plotIndex != null && G.lightHarvestChoice ? G.lightHarvestChoice(state, tile.plotIndex, now()) : null; } catch (e) { return null; }
  }
  function r78bLabelKeyFor(tile, text) {
    const choice = r78bChoiceFor(tile);
    return tile.id + "|" + text + "|" + (choice && choice.ok ? choice.nowText + "|" + choice.waitText.replace(/^等 \d+ 秒/, "") : "");
  }
  function r78bWaitChoiceRow(label, tile, text) {
    const choice = r78bChoiceFor(tile);
    if (!choice || !choice.ok || !label) return false;
    try {
      const row = document.createElement("span");
      row.className = "r78b-wait-choice";
      row.dataset.audit = "r78b-wait-choice";
      row.setAttribute("aria-hidden", "true");
      const secs = document.createElement("b");
      secs.setAttribute("data-r78b-light-secs", "");
      secs.textContent = choice.seconds + " 秒";
      /* R78 整合：兩個選項各包成一段不斷行的字，放不下時只在「｜」那裡換行，不會只剩一個數字掉到下一行。 */
      const half = (nodes) => { const s = document.createElement("span"); s.className = "r78b-wait-half"; nodes.forEach((n) => s.appendChild(typeof n === "string" ? document.createTextNode(n) : n)); return s; };
      row.appendChild(document.createTextNode("\n"));
      if (choice.hasTradeoff) {
        row.appendChild(half([choice.nowText]));
        row.appendChild(document.createTextNode("｜"));
        row.appendChild(half(["等 ", secs, choice.waitText.replace(/^等光再收：/, "再收：")]));
      } else row.appendChild(half(["等光再收：等 ", secs, `，${choice.waitQty} 份＋陽光 ${choice.waitSunlight}（現在收只有 ${choice.nowQty} 份）`])); /* R83C：跟 tutorialText 同一種說法 */
      label.textContent = String(text).split("\n")[0];
      label.appendChild(row);
      return true;
    } catch (e) { return false; }
  }
  /* R78B 第 7 項：右下互動鈕——面前（或剛點選、就在身邊）的田還在長、現在沒有事可做時，就寫它自己的狀態，不借旁邊那一格的「種植・空田」；
     看不到的田也不拿來當按鈕文字。按下去做的事跟按鈕上的字用同一個判斷。 */
  function r78bFacingCropLabel(tile) {
    try { return tile && G.facingPlotLabel ? G.facingPlotLabel(state, tile, now()) : ""; } catch (e) { return ""; }
  }
  function r79bSelectedPlotTile() {
    const tile = selectedTileId ? G.getTileById(state, selectedTileId) : null;
    return tile && tile.plotIndex != null && tile.plotIndex < G.activePlotCount(state) ? tile : null;
  }
  function r79bSelectedPlotLabel(tile) {
    if (!tile) return "";
    const plot = state.plots[tile.plotIndex];
    if (!plot || !plot.cropId) return "種植・空田";
    const choice = r78bChoiceFor(tile), queued = G.lightHarvestQueue ? G.lightHarvestQueue(state) : null;
    if (G.getCropProgress(state, plot, now()).ready) {
      if (queued && queued.plotIndex === tile.plotIndex) return G.isSunlit && G.isSunlit(state, tile.plotIndex, now()) ? `收成・${(window.CROPS[plot.cropId] || {}).name || "作物"}田` : queued.autoHarvest ? "等光中" : "已選等光";
      /* R84C 第 1 項：「等光再收」只寫在田邊動作列；右下大鈕跟面向田的寫法一樣寫「等光・某某田」。 */
      return choice && choice.ok && !choice.hasTradeoff ? `等光・${(window.CROPS[plot.cropId] || {}).name || "作物"}田` : `收成・${(window.CROPS[plot.cropId] || {}).name || "作物"}田`;
    }
    const crop = window.CROPS[plot.cropId];
    return `生長中・${crop ? crop.name : "作物"}田`;
  }
  function r78bOwnCropTile(facing) {
    try {
      if (!facing) return null;
      const idle = (tile) => !!tile && !sceneActionsForTile(tile).length && interactLabelFor(tile) === "互動" && !!r78bFacingCropLabel(tile);
      if (idle(facing)) return facing;
      if (sceneActionsForTile(facing).length || interactLabelFor(facing) !== "互動") return null;
      const picked = selectedTileId ? G.getTileById(state, selectedTileId) : null;
      const pt = G.getTileById(state, state.player.tileId);
      return picked && pt && Math.abs(picked.x - pt.x) + Math.abs(picked.y - pt.y) === 1 && idle(picked) ? picked : null;
    } catch (e) { return null; }
  }
  function r78bPlotInSight(tile) { return !tile || tile.plotIndex == null || r78bTileOnScreen(tile.id, false); }
  function r78bGrowingToast(tile) {
    const plot = tile && tile.plotIndex != null ? state.plots[tile.plotIndex] : null;
    const crop = plot && plot.cropId ? window.CROPS[plot.cropId] : null;
    if (!crop) return false;
    const left = G.getCropProgress(state, plot, now()).remainingMs;
    renderTileStateLabel(tile);
    toast(`${crop.name}還在長，約 ${G.careDurationText ? G.careDurationText(left) : fmtTime(left)}後可以收。`);
    return true;
  }
  function r82aKeepTileLabelOffPlots() {
    const label = $("tileStateLabel");
    if (!label || label.hidden || window.innerHeight > 500 || window.innerWidth < 600) { if (label) label.style.translate = ""; return; }
    label.style.translate = "";
    const r = label.getBoundingClientRect(), plots = [...document.querySelectorAll(".gtile.farm-plot")].map((node) => node.getBoundingClientRect()).filter((box) => box.width > 0 && box.height > 0);
    const hits = plots.filter((box) => r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top);
    if (!hits.length) return;
    const rightEdge = Math.max(...plots.map((box) => box.right)), rightShift = rightEdge + 6 - r.left;
    if (r.right + rightShift <= window.innerWidth - 4) { label.style.translate = rightShift + "px 0"; return; }
    const leftEdge = Math.min(...plots.map((box) => box.left)), leftShift = leftEdge - 6 - r.right;
    if (r.left + leftShift >= 4) label.style.translate = leftShift + "px 0";
  }
  /* R78B 第 6 項：光裡收成的當下，在那一格上方跳出「多 1 份」「陽光 +N」兩行大字（像素風、整數像素位移），不蓋住最上面的資源列。 */
  function r78bSunPop(c, lines) {
    try {
      if (!c || !lines || !lines.length || !document.body || typeof document.createElement !== "function") return false;
      document.querySelectorAll(".r78b-sun-pop").forEach((n) => n.remove());
      const pop = document.createElement("div");
      pop.className = "r78b-sun-pop";
      pop.dataset.audit = "r78b-sun-pop";
      pop.setAttribute("role", "status");
      lines.forEach((line, index) => {
        const row = document.createElement("b");
        row.className = "r78b-sun-pop-line" + (index ? " r78b-sun-pop-sun" : "");
        row.textContent = line;
        pop.appendChild(row);
      });
      const place = (pt) => {
        const vw = window.innerWidth || 0, vh = window.innerHeight || 0, tileW = pt.w || c.w || 64, tileH = pt.h || c.h || 64;
        const own0 = r78bBox(pop); if (!own0) return;
        const hud = ["header", "#questDock", ".seed-hud", "#worldMinimap", ".tool-bar", ".side-tabs", "#farmDock", "#mobileControls", "#sceneActionBar", ".sun-chip"]
          .flatMap((sel, priority) => [...document.querySelectorAll(sel)].map((node) => ({ node, priority }))).filter((row) => row.node !== pop && !row.node.hidden && getComputedStyle(row.node).display !== "none" && getComputedStyle(row.node).visibility !== "hidden")
          .map((row) => ({ box: r78bBox(row.node), critical: row.priority < 2 })).filter((row) => row.box);
        const halfW = own0.width / 2, maxTop = Math.max(4, vh - own0.height - 4);
        const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
        const criticalBottom = hud.filter((row) => row.critical).reduce((bottom, row) => Math.max(bottom, row.box.bottom), 0);
        const candidates = [
          { side: "above", x: pt.x, y: pt.y - tileH / 2 - own0.height - 10 },
          { side: "right", x: pt.x + tileW / 2 + halfW + 10, y: pt.y - own0.height / 2 },
          { side: "below", x: pt.x, y: pt.y + tileH / 2 + 10 },
          { side: "left", x: pt.x - tileW / 2 - halfW - 10, y: pt.y - own0.height / 2 },
          { side: "safe-below", x: pt.x, y: criticalBottom + 8 },
        ].map((row) => {
          const x = clamp(row.x, halfW + 4, Math.max(halfW + 4, vw - halfW - 4)), y = clamp(row.y, 4, maxTop);
          const box = { left: x - halfW, right: x + halfW, top: y, bottom: y + own0.height };
          const areas = hud.map((h) => ({ critical: h.critical, area: Math.max(0, Math.min(box.right, h.box.right) - Math.max(box.left, h.box.left)) * Math.max(0, Math.min(box.bottom, h.box.bottom) - Math.max(box.top, h.box.top)) }));
          const criticalOverlap = areas.filter((h) => h.critical).reduce((sum, h) => sum + h.area, 0);
          const overlap = areas.reduce((sum, h) => sum + h.area, 0);
          return Object.assign(row, { x, y, overlap, criticalOverlap });
        }).sort((a, b) => a.criticalOverlap - b.criticalOverlap || a.overlap - b.overlap);
        const best = candidates[0];
        pop.dataset.side = best.side;
        pop.style.left = Math.round(best.x) + "px";
        pop.style.top = Math.round(best.y) + "px";
      };
      document.body.appendChild(pop);
      place(c);
      /* R79 整合：收成後鏡頭還會繼續捲向玩家，大字原本固定在收成當下的螢幕位置，田移走了字還留在原地；
         顯示的 1.8 秒內每一格畫面都重新對準那塊田。 */
      if (c.tileId && typeof window.requestAnimationFrame === "function") {
        const until = Date.now() + 1800;
        const follow = () => {
          if (!pop.isConnected || Date.now() > until) return;
          /* 田格重繪的那一格畫面暫時找不到元素時先不動（elementCenter 找不到會退回畫面中央）。 */
          const el = tileElOf(c.tileId);
          const pt = el ? elementCenter(el) : null;
          if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) place(pt);
          window.requestAnimationFrame(follow);
        };
        window.requestAnimationFrame(follow);
      }
      setTimeout(() => { pop.remove(); }, 1800);
      return true;
    } catch (e) { return false; }
  }
  /* R78B 第 5 項：一次只有一個主要互動層。哪些算主要層、哪些算提示卡、誰讓誰，規則集中在 FarmSunplay 的那一支函式；
     這裡只量畫面現況，把結果寫到 <html> 的 data-r78-focus／data-r78-card 與任務卡的 r78b-folded，樣式跟著這幾個記號走，不在每個面板各寫一次。 */
  const R78B_PRIMARY = {
    modal: ".modal.show",
    dialogue: "#worldDialogue:not([hidden]), .r76b-dialogue",
    cook: ".r75b-cook-overlay",
    rack: ".r75a-rack-overlay",
    panel: ".side-panel.world-panel-open",
    menu: "#farmMenu:not([hidden])",
    build: "#buildWheel:not([hidden])",
  };
  const R78B_CARDS = {
    settlement: "#toast-zone .settlement-card",
    care: ".r74a-care-popover",
    stamp: "#r76cStampCard:not([hidden])",
  };
  function r78bSyncFocus() {
    const seen = (sel) => { try { return [...document.querySelectorAll(sel)].some((n) => !n.hidden && n.getClientRects().length > 0); } catch (e) { return false; } };
    const there = (sel) => { try { return !!document.querySelector(sel); } catch (e) { return false; } };
    const open = Object.keys(R78B_PRIMARY).filter((key) => seen(R78B_PRIMARY[key]));
    const cards = Object.keys(R78B_CARDS).filter((key) => there(R78B_CARDS[key]));
    const rule = window.FarmSunplay.focusRule({ open, cards });
    const root = document.documentElement;
    const primary = rule.primary || "", card = rule.card || "";
    if (root.dataset.r78Focus !== primary) root.dataset.r78Focus = primary;
    if (root.dataset.r78Card !== card) root.dataset.r78Card = card;
    const dock = $("questDock"), folded = rule.questDock === "folded";
    if (dock && dock.classList.contains("r78b-folded") !== folded) dock.classList.toggle("r78b-folded", folded);
    /* 對話框開著時提示讓到它的上方；對話框換了位置就重量一次。對話框在畫面上半部時，提示留在原本的底部位置，不被推到資源列上或畫面外。 */
    try {
      const talk = document.querySelector("#worldDialogue:not([hidden])"), high = window.innerHeight || 0;
      const box = talk && talk.getBoundingClientRect ? talk.getBoundingClientRect() : null;
      if (box && box.height > 0 && high > 0 && root.style && root.style.setProperty) {
        const gap = box.top + box.height / 2 < high / 2 ? "calc(var(--fixed-bottom-inset, 0px) + 18px)" : Math.round(high - box.top + 8) + "px";
        if (root.style.getPropertyValue("--world-dialogue-top-gap") !== gap) root.style.setProperty("--world-dialogue-top-gap", gap);
      }
    } catch (e) { /* 量不到就沿用原本的位置 */ }
    return rule;
  }
  /* ===== R84B 第 2 項：一次只留一個主要互動層（對話、手札、結算卡、集章小卡、看火候） =====
     規則在 FarmSunplay.layerRule（玩家按出來的馬上出、其他層收掉；自己跳出來的排隊）。這裡只量畫面現況、照規則收掉或叫它等。
     手札＝側邊面板開著而且是「手札」或「圖鑑」那一頁；訂單、升級頁不算，交訂單的結算卡照舊看得到。
     對話＝下方對話框；鄰居順口一句（#worldDialogue）是提示那一級：下方對話框一開就收起（圖 29），它自己也會等手札、下方對話框關掉才出（R37），
     但不擋結算卡（R78B：對話時收成結算卡仍看得到，兩張不疊）。 */
  const R84B_LAYERS = {
    dialogue: ".r76b-dialogue",
    journal: ".side-panel.world-panel-open .side-pane.sel:is([data-pane=\"story\"],[data-pane=\"journal\"])",
    settlement: "#toast-zone .settlement-card",
    stamp: "#r76cStampCard:not([hidden])",
    cook: ".r75b-cook-overlay",
  };
  let r84bHold = { kind: "", until: 0 };
  function r84bShown(node) {
    if (!node || node.hidden || !node.getClientRects || !node.getClientRects().length) return false;
    const style = getComputedStyle(node); return style.display !== "none" && style.visibility !== "hidden";
  }
  function r84bLayersOpen() {
    return Object.keys(R84B_LAYERS).filter((key) => { try { return [...document.querySelectorAll(R84B_LAYERS[key])].some(r84bShown); } catch (e) { return false; } });
  }
  function r84bCloseLayer(id) {
    if (id === "dialogue") {
      const box = $("worldDialogue"); if (box && !box.hidden) box.hidden = true;
      /* 下方對話框等於按「晚點再說」：故事狀態不變，之後從地圖物件或手札再接。 */
      document.querySelectorAll(".r76b-dialogue").forEach((overlay) => {
        /* 只對按鈕本身發一次不往外冒的點擊：頁面上「點面板外面就關面板」的規則不會把剛打開的手札又關掉。 */
        const later = overlay.querySelector("[data-r76b-later]"), done = overlay.querySelector("[data-r76b-next]"), press = (b) => b.dispatchEvent(new MouseEvent("click", { bubbles: false, cancelable: true }));
        if (later) press(later); else if (done && /知道了/.test(done.textContent || "")) press(done); else overlay.remove();
      });
    } else if (id === "journal") { const panel = document.querySelector(".side-panel"); if (panel) panel.classList.remove("world-panel-open"); }
    else if (id === "settlement") { if (closeActiveSettlement) closeActiveSettlement(); }
    else if (id === "stamp") { const book = window.FarmSunbook; if (book && book.hideCard) { book.hideCard(true); if (book.showCard) book.showCard(); } } /* 看過的收掉；剛冒出來的排回去，等畫面空出來再出 */
    else if (id === "cook") { const x = document.querySelector(".r75b-cook-overlay [data-r75b-close]"); if (x) x.dispatchEvent(new MouseEvent("click", { bubbles: false, cancelable: true })); }
  }
  /* 玩家按出來的一層：照規則收掉其他層，並把這一層占住半秒，收掉別層時排隊的東西不會趁空檔冒出來。 */
  function r84bRequest(kind, byPlayer) {
    const sp = window.FarmSunplay, open = r84bLayersOpen();
    const rule = sp && sp.layerRule ? sp.layerRule({ open, incoming: kind, byPlayer }) : { show: true, close: [] };
    if (rule.show) { r84bHold = { kind, until: Date.now() + 600 }; (rule.close || []).forEach(r84bCloseLayer); }
    return !!rule.show;
  }
  /* 自己跳出來的一層要不要先等：別的主要層開著、剛有一層被玩家按出來、或有整面視窗（.modal.show）開著。 */
  function r84bMustWait(kind) {
    if (r84bHold.until > Date.now() && r84bHold.kind !== kind) return true;
    if (r84bLayersOpen().some((id) => id !== kind)) return true;
    return kind !== "settlement" && hasOpenModal();
  }
  window.FarmLayers = { kinds: Object.keys(R84B_LAYERS), open: r84bLayersOpen, request: r84bRequest, mustWait: r84bMustWait, close: r84bCloseLayer,
    ok: () => (window.FarmSunplay && window.FarmSunplay.layersOk ? window.FarmSunplay.layersOk(r84bLayersOpen()) : r84bLayersOpen().length <= 1) };
  /* 玩家打開手札：開著的對話、結算卡、集章小卡收掉（側邊面板的開關散在很多地方，統一從 class 變化接）。 */
  (function r84bWatchJournal() {
    const panel = typeof document.querySelector === "function" ? document.querySelector(".side-panel") : null;
    if (!panel || typeof MutationObserver !== "function") return;
    let wasOpen = panel.classList.contains("world-panel-open");
    new MutationObserver(() => {
      const isOpen = panel.classList.contains("world-panel-open");
      if (isOpen && !wasOpen) { try { if (r84bLayersOpen().includes("journal")) r84bRequest("journal", true); } catch (e) {} }
      wasOpen = isOpen;
    }).observe(panel, { attributes: true, attributeFilter: ["class"] });
  })();
  /* 提示與結算卡不壓任務卡（圖 106、134）：放好以後量一次，疊到任務卡就挪到任務卡下方；下方被種子欄占住就挪到任務卡右邊（讓開陽光標籤）。 */
  function r84bKeepToastOffDock() {
    const zone = $("toast-zone"), dock = $("questDock");
    if (!zone || !dock || !zone.children || !zone.children.length || !zone.getBoundingClientRect) return;
    const box = (n) => { if (!r84bShown(n)) return null; const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
    const hit = (a, b) => !!a && !!b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const clear = () => { ["top", "left", "right", "bottom", "transform"].forEach((key) => zone.style.removeProperty(key)); delete zone.dataset.r84bMoved; };
    if (zone.dataset.r84bMoved) clear();
    const d = box(dock), z = box(zone);
    if (!z) return;
    // The quick-kitchen button increases the header height on tablets.
    // Recompute against the live header after rotation or dynamic type changes.
    const header = box(document.querySelector('.wrap > header'));
    const toast = box(zone.firstElementChild);
    if (header && toast && hit(header,toast) && window.innerWidth>=760 && window.innerHeight>=560) {
      const bottom = Math.ceil(header.bottom + 7), dy = bottom - toast.top;
      const proposed={left:toast.left,right:toast.right,top:bottom,bottom:toast.bottom+dy};
      if (proposed.bottom<window.innerHeight-18 && !hit(proposed,d)) {
        zone.style.setProperty('top',Math.ceil(z.top+dy)+'px','important');
        zone.style.setProperty('bottom','auto','important');
        zone.dataset.r84bMoved='1';
        return;
      }
    }
    if (!d || !hit(z, d)) return;
    const vw = window.innerWidth || 0, vh = window.innerHeight || 0, w = z.width, h = z.height;
    /* 頂欄本身是一整條透明的框（左邊標誌、右邊資源），只讓開裡面真的看得到的那幾塊。 */
    const others = ["#seedHud", "#sunChip", "#farmDock", "#sceneActionBar", "#mobileControls .dpad", "#actionA", "#r76cStampCard", ".r74a-care-popover", "#worldDialogue"].map((sel) => box(document.querySelector(sel))).concat([...document.querySelectorAll("header > *")].map(box)).filter(Boolean);
    const chip = box($("sunChip"));
    const spots = [
      { left: Math.max(8, d.left), top: d.bottom + 6 },
      { left: Math.max(d.right, chip && chip.top < d.bottom ? chip.right : 0) + 8, top: d.top },
    ];
    for (const spot of spots) {
      const r = { left: spot.left, top: spot.top, right: spot.left + w, bottom: spot.top + h };
      if (r.right > vw - 4 || r.bottom > vh - 4 || hit(r, d) || others.some((o) => hit(r, o))) continue;
      const set = (key, value) => zone.style.setProperty(key, value, "important");
      set("left", Math.round(spot.left) + "px"); set("top", Math.round(spot.top) + "px"); set("right", "auto"); set("bottom", "auto"); set("transform", "none");
      zone.dataset.r84bMoved = "1";
      return;
    }
  }
  /* R84B 第 1 項：任務卡「現在做」那一句（A.nowStep；沒有就寫主線這一步），結算卡的「下一步」讀它。 */
  function r84bNowText() {
    const A = window.AdventureAPI; if (!A || !state) return "";
    const t = now(), step = A.nowStep ? A.nowStep(state, t) : A.nextGuidance ? A.nextGuidance(state, t) : null;
    if (step && step.text) return step.text;
    const g = A.guide ? A.guide(state, t) : null; return g && g.stepText ? g.stepText : "";
  }
  /* ===== R84B 第 2 項結束 ===== */
  var r78bCareHeld = false;
  function r78bFocusTick() {
    try {
      const rule = r78bSyncFocus();
      const care = document.querySelector(".r74a-care-popover");
      const careTile = care && carePopoverTileId ? G.getTileById(state, carePopoverTileId) : null;
      /* 照顧彈窗被結算卡排在後面時先不倒數，輪到它才開始算那 6.5 秒；主要面板開著就照原本的時間收掉，不留到之後才冒出來。 */
      const waiting = !!careTile && !rule.primary && rule.card !== "care";
      if (waiting) { r78bCareHeld = true; if (carePopoverTimer) { clearTimeout(carePopoverTimer); carePopoverTimer = null; } }
      else if (r78bCareHeld) { r78bCareHeld = false; if (careTile) { if (carePopoverTimer) clearTimeout(carePopoverTimer); carePopoverTimer = setTimeout(() => { clearCarePopover(); }, 6500); } }
      if (careTile && !waiting) { r78bRefreshCareRows(care); r78bPlaceCarePopover(care, careTile); }
      const label = $("tileStateLabel");
      const labelTile = label && !label.hidden && label.dataset.tileId ? G.getTileById(state, label.dataset.tileId) : null;
      if (labelTile && r78bLabelKeyFor(labelTile, tileStateLabelText(labelTile)) !== r78bLabelKey) { renderTileStateLabel(labelTile); syncFloatingLabels(); }
      if (state) r80bKeepDecisionVisible(now());
      r82aKeepTileLabelOffPlots();
      if (!r80bCarePopoverVisible()) showNextToast();
      showNextSettlement(); r84bKeepToastOffDock(); /* R84B 第 2 項：排隊的結算卡等畫面空出來就出；任務卡變高變矮時提示跟著讓開 */
    } catch (e) {}
  }
  function plantingCareMode() {
    if (selectedCare !== "compost" || Math.max(0, Number(state.materials && state.materials.compost) || 0) > 0) return selectedCare;
    selectedCare = "water"; state.selectedCare = "water";
    toast("堆肥不足，已改用勤澆水", "compost");
    return "water";
  }

  // ---------- 側欄分頁 ----------
  function switchTab(name) {
    document.querySelectorAll(".side-tab").forEach((b) => {
      const selected = b.dataset.tab === name;
      b.classList.toggle("sel", selected);
      if (b.setAttribute) b.setAttribute("aria-selected", selected ? "true" : "false");
    });
    document.querySelectorAll(".side-pane").forEach((p) => p.classList.toggle("sel", p.dataset.pane === name));
    const sideBody = document.querySelector(".side-body"); if (sideBody) sideBody.scrollTop = 0;
    if (name === "story") renderStory();
    syncPanelScrollHint();
    if (name === "journal") renderJournal();
    if (window.FarmWorld) window.FarmWorld.renderPanels(); schedulePanelFit();
  }
  // R26：面板捲動提示——內容超高且尚未捲到底時，在面板底部顯示「往下還有內容」。
  let panelScrollHintEl = null; // R55: gradient hint only when scrollable, not at bottom, and no show-more.
  function syncPanelScrollHint() {
    const body = (typeof document.querySelector === "function") ? document.querySelector(".side-body") : null;
    if (!body || typeof body.scrollHeight !== "number" || typeof document.createElement !== "function") return;
    const panel = (typeof body.closest === "function" ? body.closest(".side-panel") : null) || body.parentElement;
    if (!panel) return;
    if (panelScrollHintEl && panelScrollHintEl.parentElement && panelScrollHintEl.parentElement !== body) { panelScrollHintEl.remove(); panelScrollHintEl = null; }
    const pane = body.querySelector ? body.querySelector(".side-pane.sel") : null; const hasMore = !!(pane && pane.querySelector && pane.querySelector(".r32-show-more, .r60-show-more, .r81c-later-toggle[aria-expanded=false]")); /* R81C：手札「以後再說（N 項）」收著時，它就是那一種提示，不再另外跳「往下還有」 */ const scrollable = body.scrollHeight > body.clientHeight + 2; const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 2; if (!scrollable || atBottom || hasMore) { if (panelScrollHintEl) { panelScrollHintEl.remove(); panelScrollHintEl = null; } return; } if (!panelScrollHintEl) { panelScrollHintEl = document.createElement("div"); panelScrollHintEl.className = "panel-scroll-hint r55-scroll-hint"; panelScrollHintEl.dataset.audit = "panel-scroll-hint"; panelScrollHintEl.setAttribute("aria-hidden", "true"); panelScrollHintEl.innerHTML = "往下還有"; } if (panelScrollHintEl.parentElement !== body) body.appendChild(panelScrollHintEl); panelScrollHintEl.hidden = false; // R63B（第 9 項）：手札（故事分頁）顯示下方還剩幾項
    if (pane && pane.dataset && pane.dataset.pane === "story" && typeof body.getBoundingClientRect === "function") { const br = body.getBoundingClientRect(); const cards = [...pane.querySelectorAll(".adventure-quest, .r58-card, .story-card, .r61b-card, .quest")]; const below = cards.filter((c) => { const r = c.getBoundingClientRect(); return r.height > 0 && r.top >= br.bottom - 2; }).length; const hiddenN = pane.querySelectorAll(".r32-panel-hidden").length; const n = below + hiddenN; const label = "往下還有 " + n + " 項"; if (n > 0 && panelScrollHintEl.textContent !== label) panelScrollHintEl.textContent = label; } else if (/往下還有 \d+ 項/.test(panelScrollHintEl.textContent || "")) panelScrollHintEl.innerHTML = "往下還有";
    return;
  }
  function setupPanelScrollHint() {
    syncPanelScrollHint();
    if (typeof MutationObserver !== "function") return;
    const body = document.querySelector(".side-body");
    if (body && typeof body.addEventListener === "function") body.addEventListener("scroll", syncPanelScrollHint, { passive: true }); if (body) new MutationObserver(syncPanelScrollHint).observe(body, { childList: true, subtree: true });
    const panel = document.querySelector(".side-panel");
    if (panel) new MutationObserver(syncPanelScrollHint).observe(panel, { attributes: true, attributeFilter: ["class"] });
  }
  // R26：任務卡可收合——點一下收成一行摘要（章節進度＋目前步驟），再點展開。
  let questDockCollapsed = false; let questDockUserToggled = false;
  function setupQuestDockCollapse() {
    const box = $("questDock"); if (!box) return;
    let wasShort = false;
    const syncShortDefault = () => { const short = typeof window !== "undefined" && window.innerHeight <= 600; const mobile = typeof window !== "undefined" && (window.innerWidth <= 859 || (window.matchMedia && window.matchMedia("(any-pointer: coarse) and (max-height: 480px)").matches)); if (!questDockUserToggled && mobile) box.classList.add("quest-auto-collapsed"); if (short && !wasShort) box.classList.add("quest-auto-collapsed"); if (!short && !mobile) box.classList.remove("quest-auto-collapsed"); wasShort = short; }; // R63B（第 5 項）：手機任務卡一律預設收成一行（含今日三件事），點一下展開
    const ensure = () => { syncShortDefault();
      box.classList.toggle("quest-collapsed", questDockCollapsed);
      let btn = box.querySelector("[data-audit='quest-collapse']");
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button"; btn.className = "quest-collapse-btn"; btn.dataset.audit = "quest-collapse";
        btn.onclick = (ev) => { ev.stopPropagation(); const shown = !questDockCollapsed && !box.classList.contains("quest-auto-collapsed"); questDockUserToggled = true; questDockCollapsed = shown; box.classList.remove("quest-auto-collapsed"); if (!shown) box.classList.remove("r80b-decision-compact"); ensure(); setTimeout(r85ClearGuideTarget, 60); /* R85A 第 3 項 */ }; box.onclick = (ev) => { if (ev.target.closest && ev.target.closest("button")) return; if (!questDockCollapsed && !box.classList.contains("quest-auto-collapsed")) return; questDockUserToggled = true; questDockCollapsed = false; box.classList.remove("quest-auto-collapsed", "r80b-decision-compact"); ensure(); setTimeout(r85ClearGuideTarget, 60); /* R85A 第 3 項 */ };
        box.appendChild(btn);
      }
      // R58：自動收合時按鈕也寫「展開」，一按就展開（原本寫「收合」且要按兩次）。
      const folded = questDockCollapsed || box.classList.contains("quest-auto-collapsed");
      const titleEl = box.querySelector(".world-objective-title"); if (titleEl) { const full = (titleEl.textContent || "").trim().replace(/\s+/g, " "); if (full && titleEl.getAttribute("title") !== full) titleEl.setAttribute("title", full); } // R63B（第 7 項）：完整任務名放 title 屬性
      btn.textContent = folded ? "展開" : "收合";
      if (btn.setAttribute) { btn.setAttribute("aria-expanded", folded ? "false" : "true"); btn.setAttribute("aria-label", folded ? "展開任務卡" : "收合任務卡"); }
    };
    ensure();
    if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("resize", syncShortDefault);
    if (typeof MutationObserver === "function") new MutationObserver(ensure).observe(box, { childList: true });
  }
  function setupSideTabs() {
    const mobileTabsQuery = (typeof window.matchMedia === "function")
      ? window.matchMedia("(max-width: 859px), (any-pointer: coarse) and (max-height: 480px)")
      : { matches: false };
    const panel = (typeof document.querySelector === "function") ? document.querySelector(".side-panel") : null;
    document.querySelectorAll(".side-tab").forEach((b) => {
      if (!b.getAttribute || !b.getAttribute("aria-label")) b.setAttribute && b.setAttribute("aria-label", "切換到" + (b.textContent || "").trim() + "分頁");
      b.onclick = () => {
        if (hasOpenModal()) return;
        if (window.FarmWorld && panel) {
          const same = b.classList.contains("sel") && panel.classList.contains("world-panel-open");
          panel.classList.toggle("world-panel-open", !same);
          panel.classList.remove("panes-collapsed");
          switchTab(b.dataset.tab);
          return;
        }
        // R69：手機頁籤為固定底欄——點已選中的頁籤＝收合/展開抽片，保持地圖為主畫面
        if (mobileTabsQuery.matches && panel && b.classList.contains("sel")) {
          panel.classList.toggle("panes-collapsed");
          return;
        }
        if (panel) panel.classList.remove("panes-collapsed");
        switchTab(b.dataset.tab);
      };
    });
    // R69：手機初始收合抽片（地圖優先）；桌機不動
    if (mobileTabsQuery.matches && panel) panel.classList.add("panes-collapsed");
    // R70：點抽片外（地圖等處）收合抽片；捕獲相位吞掉該次點擊，避免收合同時觸發地圖動作
    if (typeof document.addEventListener === "function") document.addEventListener("pointerdown", (ev) => {
      if (window.FarmWorld) return;
      if (!mobileTabsQuery.matches || !panel || panel.classList.contains("panes-collapsed")) return;
      if (hasOpenModal()) return;
      if (ev.target && ev.target.closest && (ev.target.closest(".side-panel") || ev.target.closest(".side-tabs") || ev.target.closest(".toolbar"))) return;
      panel.classList.add("panes-collapsed");
      ev.stopPropagation(); ev.preventDefault();
    }, true);
  }
  function visibleListItems(key, items, limit) {
    const all = Array.isArray(items) ? items : [];
    return sideListExpanded[key] ? all : all.slice(0, limit);
  }
  function sideListMoreHtml(key, total, shown) {
    if (total <= shown) return "";
    return `<button type="button" class="btn ghost small side-list-more" data-list-more="${escapeHtml(key)}" aria-label="顯示更多項目">顯示更多 ${total - shown}</button>`;
  }
  function compactRowsHtml(key, rows, limit) {
    const all = (rows || []).filter(Boolean);
    const visible = visibleListItems(key, all, limit);
    return visible.join("") + sideListMoreHtml(key, all.length, visible.length);
  }
  function bindListMore(container, renderFn) {
    if (!container) return;
    container.querySelectorAll("[data-list-more]").forEach((btn) => {
      btn.onclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        sideListExpanded[btn.dataset.listMore] = true;
        renderFn();
      };
    });
  }
  // R59B：首屏收合納入 .r58-card，會被「再顯示」壓到的卡先收起；按鈕放在清單末尾（故事清單放 pane 末尾，其餘放最後可見卡的容器末尾），不覆蓋任何可見卡。
  const panelFitExpanded = {}; function fitPanelFirstScreen() { try { const body = document.querySelector(".side-body"); const panel = document.querySelector(".side-panel"); if (!body || !panel || !panel.classList || typeof panel.classList.contains !== "function" || !panel.classList.contains("world-panel-open")) return; const pane = body.querySelector(".side-pane.sel"); if (!pane) return; const key = pane.dataset.pane || "pane"; if (panelFitExpanded[key]) { pane.querySelectorAll(".r32-panel-hidden").forEach((c) => c.classList.remove("r32-panel-hidden")); const old = pane.querySelector(".r32-show-more, .r60-show-more"); if (old) old.remove(); return; } const cardSel = key === "orders" ? ".order" : key === "upgrades" ? ".up, .building-upgrade-card" : ".adventure-quest, .quest, .order, .up, .building-upgrade-card, .story-card, .r58-card"; pane.querySelectorAll(".r32-panel-hidden").forEach((c) => c.classList.remove("r32-panel-hidden")); /* R59：先全部展開再量，重複呼叫（手札重繪通知）結果一致，不會把「再顯示」誤刪 */ const cards = [...pane.querySelectorAll(cardSel)].filter((c) => c.offsetParent !== null || c.getBoundingClientRect().height > 0).filter((c) => !(c.closest && c.closest(".r60-later-quests, [data-r81c-tier]"))); /* R60B：「之後的委託」群組不納入首屏收合，避免展開被收合邏輯改掉；R81C：手札分成現在做、今天可做、以後再說三層後，三層裡的卡都不再疊第二層「再顯示」，放不下就捲動 */ const hasAvail60 = key === "story" && !!pane.querySelector(".r60-available-card"); /* R60B：有現在可做委託時不收合故事手札，讓可做委託留在可捲動清單裡完整可見 */ cards.sort((x, y) => x.getBoundingClientRect().top - y.getBoundingClientRect().top); /* R59：可交付卡用 CSS order 排前，DOM 順序≠畫面順序，依畫面位置決定收哪幾張 */ if (cards.length < 2) return; cards.forEach((c) => c.classList.remove("r32-panel-hidden")); let btn = pane.querySelector(".r32-show-more, .r60-show-more"); if (btn) btn.remove(); const bodyRect = body.getBoundingClientRect(); if (!bodyRect.height) return; let visibleCount = cards.length; const over = (c) => c.getBoundingClientRect().bottom > bodyRect.bottom + 1; for (let i = 0; i < cards.length; i++) { if (over(cards[i])) { visibleCount = i; break; } } if (visibleCount >= cards.length) return; const minVisible = key === "orders" ? 1 : 0; visibleCount = Math.max(minVisible, visibleCount); while (visibleCount > minVisible) { const lastVis = cards[visibleCount - 1]; if (!over(lastVis)) break; visibleCount--; } const hiddenCount0 = cards.length - visibleCount; cards.slice(visibleCount).forEach((c) => { if (!c.classList.contains("r60-available-card")) c.classList.add("r32-panel-hidden"); }); /* R60B：現在可做的委託不收合 */ btn = document.createElement("button"); btn.type = "button"; btn.className = hasAvail60 ? "btn ghost small side-list-more r60-show-more" : "btn ghost small side-list-more r32-show-more"; /* R60B：有可做委託時展開鈕留在清單末尾、不黏底覆蓋委託卡 */ btn.dataset.audit = "panel-show-more"; btn.textContent = "再顯示 " + hiddenCount0 + " 項"; btn.setAttribute("aria-label", "再顯示 " + hiddenCount0 + " 項"); btn.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); panelFitExpanded[key] = true; fitPanelFirstScreen(); }; (key === "story" ? pane : ((visibleCount > 0 ? cards[visibleCount - 1].parentElement : pane) || pane)).appendChild(btn); let guard = 0; while ((btn.getBoundingClientRect().bottom > bodyRect.bottom + 1 || (key !== "orders" && visibleCount > (key === "story" ? 0 : 1) && cards[visibleCount - 1].getBoundingClientRect().bottom > btn.getBoundingClientRect().top + 1)) && visibleCount > (btn.getBoundingClientRect().bottom > bodyRect.bottom + 1 ? 0 : minVisible) && guard++ < cards.length) { /* R42：升級／手記面板中，被黏底「再顯示」蓋到的卡也收起（訂單保留首屏兩張） */ const extra = cards[visibleCount - 1]; if (hasAvail60 || extra.classList.contains("r60-available-card")) break; extra.classList.add("r32-panel-hidden"); visibleCount--; btn.textContent = "再顯示 " + (cards.length - visibleCount) + " 項"; btn.setAttribute("aria-label", btn.textContent); } /* 前面的內容比面板還高（解鎖清單很長、只剩一張長卡）：按鈕排在內容後面，不黏在底部蓋住字 */ if (key !== "orders") { btn.classList.add("r94-after-card"); const flowTop = btn.getBoundingClientRect().top; btn.classList.remove("r94-after-card"); if (flowTop > btn.getBoundingClientRect().top + 1) btn.classList.add("r94-after-card"); } if (btn && btn.classList.contains("r60-show-more")) { const hc = pane.querySelectorAll(".r32-panel-hidden").length; if (!hc) btn.remove(); else { btn.textContent = "再顯示 " + hc + " 項"; btn.setAttribute("aria-label", btn.textContent); } } } catch (e) {} } if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("farm-panel-rendered", () => schedulePanelFit()); function schedulePanelFit() { if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => { fitPanelFirstScreen(); syncPanelScrollHint(); }); else fitPanelFirstScreen(); if (typeof setTimeout === "function") setTimeout(() => { if (typeof document.querySelector !== "function") return; const body = document.querySelector(".side-body"); if (!body || body.scrollTop > 0) return; const pane = body.querySelector(".side-pane.sel"); const hidden = pane ? pane.querySelectorAll(".r32-panel-hidden").length : 0; const cut = pane && [...pane.querySelectorAll(".up, .order, .adventure-quest, .story-card, .r58-card")].some((c) => !c.classList.contains("r32-panel-hidden") && c.getBoundingClientRect().height > 0 && c.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom + 1); if (cut || !hidden) { fitPanelFirstScreen(); syncPanelScrollHint(); } }, 320); /* R40 整合：任務卡收合等版面變動後再量一次，避免「再顯示」後方露出半張卡 */ } function appendListMore(container, key, total, shown, renderFn) {
    if (!container || total <= shown) return;
    if (typeof container.insertAdjacentHTML === "function") {
      container.insertAdjacentHTML("beforeend", sideListMoreHtml(key, total, shown));
      bindListMore(container, renderFn);
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn ghost small side-list-more";
    btn.dataset.listMore = key;
    btn.textContent = "顯示更多 " + (total - shown);
    btn.onclick = () => { sideListExpanded[key] = true; renderFn(); };
    container.appendChild(btn);
  }

  // 幫手自動化捷徑：早期隱藏（初期動作必須走到目標執行）；升「稻草人幫手」後才解鎖
  function syncHud() {
    const ga = $("globalActions"); if (!ga) return;
    const unlocked = (state.upgrades && state.upgrades.helperLevel > 0);
    ga.style.display = unlocked ? "flex" : "none";
  }
  // Stage 6：主角性別按鈕標籤
  function syncGenderBtn() {
    const b = $("genderToggle"); if (!b) return;
    const male = state.gender === "m";
    b.innerHTML = `<span class="gender-icon" aria-hidden="true">${px(male ? "face_kai" : "face_miri")}</span><span>${male ? "男主角" : "女主角"}</span>`;
    if (b.setAttribute) b.setAttribute("aria-label", `目前是${male ? "男主角" : "女主角"}，按一下切換`);
  }

  // ---------- 工具列（roadmap：工具模式）----------
  let autoToolStepKey = "";
  let manualToolStepKey = "";
  function currentTool() { return (state.interaction && state.interaction.tool) || "hand"; }
  function currentToolStep() {
    if (window.AdventureAPI && window.FarmWorld) {
      const guide = window.AdventureAPI.guide(state, now());
      if (guide && guide.ok && guide.questId) {
        const type = guide.step && guide.step.type;
        return { key: `${guide.questId}:${type || "report"}`, tool: type === "water" ? "water" : type === "harvest" ? "hand" : null };
      }
    }
    const quest = G.currentQuest(state);
    return quest ? { key: quest.id, tool: quest.objective === "water" ? "water" : quest.objective === "harvest" ? "hand" : null } : { key: "", tool: null };
  }
  function syncQuestTool() {
    const step = currentToolStep();
    if (step.key !== autoToolStepKey) { autoToolStepKey = step.key; manualToolStepKey = ""; }
    if (step.tool && manualToolStepKey !== step.key && currentTool() !== step.tool) { state.interaction.tool = step.tool; return true; }
    return false;
  }
  function setTool(t, options) {
    const seedBeforeBuild = t === "build" && $("seedHud") && $("seedHud").getBoundingClientRect ? $("seedHud").getBoundingClientRect().top : null;
    clearTouchFarmPreview(); hideBuildWheel(); hideObjectBubble();
    state.interaction.tool = t;
    if (!(options && options.automatic)) manualToolStepKey = currentToolStep().key;
    if (t !== "build") state.interaction.buildType = null;
    renderToolbar(); renderQuestDock(); renderSceneActionsForSelection();
    $("farmHint").innerHTML = uiIcon(TOOL_UI_ICONS[t]) + escapeHtml(t === "build" ? "建造工具" : window.TOOLS[t].desc);
    if (t === "build") {
      showBuildCatalog();
      const seed = $("seedHud"), after = seed && seed.getBoundingClientRect ? seed.getBoundingClientRect().top : null;
      if (Number.isFinite(seedBeforeBuild) && Number.isFinite(after) && Math.abs(after - seedBeforeBuild) > 1) {
        const current = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--world-seed-top")) || after;
        document.documentElement.style.setProperty("--world-seed-top", Math.round(current + seedBeforeBuild - after) + "px");
      }
    }
    scheduleSave();
  }
  function renderToolbar() {
    const bar = $("toolBar"); if (!bar) return; bar.innerHTML = "";
    window.TOOL_ORDER.forEach((id) => {
      const t = window.TOOLS[id];
      const el = document.createElement("button");
      el.className = "tool" + (currentTool() === id ? " sel" : "");
      el.type = "button";
      if (el.setAttribute) { el.setAttribute("data-farm-tool-id", id); el.setAttribute("aria-label", t.name); }
      el.title = t.desc;
      el.innerHTML = `<span class="ti">${uiIcon(TOOL_UI_ICONS[id])}</span><span class="tn">${t.name}</span>`;
      el.onclick = () => setTool(id);
      bar.appendChild(el);
    });
  }

  // ---------- 農場 ----------
  function buildFarm() {
    const farm = $("farm"); farm.innerHTML = ""; plotEls.length = 0;
    for (let i = 0; i < window.GAME.maxPlots; i++) {
      const el = document.createElement("div");
      el.className = "plot";
      el.innerHTML = `<div class="crop-sprite" style="display:none"></div><div class="crop-emoji" style="display:none"></div>
        <div class="grow-bar" style="display:none"><div class="grow-fill"></div></div>
        <div class="timer" style="display:none"></div><div class="ready-tag" style="display:none">成熟!</div>`;
      el.addEventListener("click", () => onPlotClick(i));
      farm.appendChild(el);
      plotEls.push(el);
    }
  }
  function emojiForStage(crop, stage) {
    if (stage <= 1) return { e: "sprout", s: stage === 0 ? 0.55 : 0.75 };
    return { e: crop.icon, s: stage === 2 ? 0.7 : stage === 3 ? 0.92 : 1.1 };
  }
  function updateFarm(t) {
    if (!state || plotEls.length === 0) return;
    const active = G.activePlotCount(state);
    for (let i = 0; i < plotEls.length; i++) {
      const el = plotEls[i];
      const sprite = el.querySelector(".crop-sprite");
      const emoji = el.querySelector(".crop-emoji");
      const bar = el.querySelector(".grow-bar");
      const fill = el.querySelector(".grow-fill");
      const timer = el.querySelector(".timer");
      const readyTag = el.querySelector(".ready-tag");

      // 鎖定格
      if (i >= active) {
        el.className = "plot locked";
        sprite.style.display = emoji.style.display = bar.style.display = timer.style.display = readyTag.style.display = "none";
        continue;
      }
      const plot = state.plots[i];
      if (!plot || !plot.cropId) {
        el.className = "plot empty";
        resetCropMatureCue("plot:" + i);
        sprite.style.display = emoji.style.display = bar.style.display = timer.style.display = readyTag.style.display = "none";
        continue;
      }
      const crop = window.CROPS[plot.cropId];
      const prog = G.getCropProgress(state, plot, t);
      if (prog.ready) cropMatureCue("plot:" + i, null, el);
      else resetCropMatureCue("plot:" + i);
      el.className = "plot" + (prog.ready ? " ready" : " growing") + (prog.wet && !prog.ready ? " wet" : "");
      // 濕土水滴標記
      let wd = el.querySelector(".wet-drop");
      if (prog.wet && !prog.ready) { if (!wd) { wd = document.createElement("div"); wd.className = "wet-drop"; addIcon(wd, "drop"); el.appendChild(wd); } wd.style.display = "block"; }
      else if (wd) wd.style.display = "none";

      if (state.useSprites && spritesReady && !crop.sheet && !crop.emojiOnly && Number.isFinite(crop.spriteRow)) {
        sprite.style.display = "block"; emoji.style.display = "none";
        const x = (prog.stage / (CROP_SHEET.cols - 1)) * 100;
        const y = (crop.spriteRow / (CROP_SHEET.rows - 1)) * 100;
        sprite.style.backgroundPosition = x + "% " + y + "%";
      } else {
        sprite.style.display = "none"; emoji.style.display = "flex";
        const em = emojiForStage(crop, prog.stage);
        if (emoji.dataset.icon !== em.e) { emoji.dataset.icon = em.e; emoji.textContent = ""; addIcon(emoji, em.e); } emoji.style.transform = "scale(" + em.s + ")";
      }
      if (prog.ready) {
        bar.style.display = "none"; timer.style.display = "none"; readyTag.style.display = "block";
      } else {
        bar.style.display = "block"; readyTag.style.display = "none";
        fill.style.width = (prog.ratio * 100).toFixed(1) + "%";
        timer.style.display = "block"; timer.textContent = fmtTime(prog.remainingMs);
      }
    }
  }
  function onPlotClick(i) {
    const t = now();
    if (i >= G.activePlotCount(state)) { toast("升級「開墾農地」解鎖更多格", "lock"); return; }
    const plot = state.plots[i];
    const rect = plotEls[i].getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const tool = currentTool();

    // 工具路由：查看 / 澆水 / 清除·建造（農地不適用）
    if (tool === "inspect") {
      if (!plot.cropId) { toast("空農地，選「手」種植", "ground"); return; }
      const prog = G.getCropProgress(state, plot, t); const crop = window.CROPS[plot.cropId];
      toast(`${crop.name}・${prog.ready ? "可以收了" : "還要 " + fmtTime(prog.remainingMs)}${prog.wet ? "・土還濕，長得比較快" : ""}`, crop.icon);
      return;
    }
    if (tool === "water") {
      const r = G.waterPlot(state, i, t);
      if (r.ok) { playAction("water"); playSound("water"); screenBurst(cx, cy, ["drop"], { count: 7, distance: 36, className: "water-drop-particle" }); floatText(cx, cy, "", "#bfe6f7", "drop"); afterChange(false); }
      else if (r.reason === "empty") toast("只有種了作物的乾土需要澆水", "drop");
      else if (r.reason === "ready") toast("已成熟，不需澆水");
      else if (r.reason === "already_wet") toast("這格已是濕土", "drop");
      return;
    }
    if (tool === "clear" || tool === "build") { toast("這裡是農地，「" + window.TOOLS[tool].name + "」請用在右下方擴張地圖"); return; }

    // hand（預設）：種植 / 收成
    if (!plot.cropId) {
      const r = G.plant(state, i, selectedSeed, t, G.firstRoundCare(state) || plantingCareMode());
      if (!r.ok) {
        if (r.reason === "no_coins") toast("金幣不足，先賣點作物", "coin");
        else if (r.reason === "no_compost") toast("堆肥不足，換一種照顧方式吧", "compost");
        else if (r.reason === "locked_crop") toast("此作物尚未解鎖", "lock");
        return;
      }
      playAction("sow");
      playSound("plant");
      afterChange(true);
    } else {
      const prog = G.getCropProgress(state, plot, t);
      if (!prog.ready) { toast("還要 " + fmtTime(prog.remainingMs) + "，再等一下", "hourglass"); return; }
      const crop = window.CROPS[plot.cropId];
      const r = G.harvest(state, i, t);
      if (r.ok) {
        enqueueResultFeedback(r);
        playAction("harvest");
        playSound("harvest"); screenBurst(cx, cy, [crop.icon], { count: Math.min(12, 5 + r.added), distance: 58 }); flyCoinsToHud(cx, cy, 4); harvestComboText(cx, cy);
        floatText(cx, cy, "+" + r.added, "#dff5c8", crop.icon);
        if (r.lost > 0) toast("倉庫滿了，有 " + r.lost + " 份" + crop.name + "放不下", "storage");
        if (r.leveled > 0) { levelUpFx(plotEls[i]); playSound("level"); }
        afterChange(true);
      }
    }
  }

  // ---------- 訂單 ----------
  // Use actual shortfalls after reserving stock for quests and other orders.
  function orderErrand(row) {
    if (!row || row.ready) return null;
    const at = now(), active = G.activePlotCount(state), choices = [];
    const fields = state.map.tiles.filter(tile => tile.plotIndex != null && tile.plotIndex < active);
    const empty = fields.find(t => !state.plots[t.plotIndex]?.cropId);
    for (const id of Object.keys(row.missing)) {
      const crop = window.CROPS[id];
      if (!crop) {
        const animal = state.animals.find(a => window.ANIMALS[a.type]?.product === id);
        const home = animal && state.buildings.find(b => b.id === animal.homeId);
        if (home) choices.push({priority:3,kind:"animal",id,tileId:home.tileId,label:"去看"+window.ANIMALS[animal.type].name});
        continue;
      }
      const planted = fields.filter(t => state.plots[t.plotIndex]?.cropId === id);
      for (const tile of planted) {
        const prog = G.getCropProgress(state, state.plots[tile.plotIndex], at);
        const target = {id,tileId:tile.id};
        if (prog.ready && !heldReadyTile(tile)) choices.push({...target,priority:0,kind:"harvest",label:"收"+crop.name});
        else if (!prog.ready && !prog.wet) choices.push({...target,priority:1,kind:"water",label:"幫"+crop.name+"澆水"});
        else choices.push({...target,priority:4,kind:"check",label:"看"+crop.name+"進度",time:prog.remainingMs});
      }
      if (!planted.length && empty && G.isCropUnlocked(state,id)) {
        choices.push({priority:2,kind:"seed",id,tileId:empty.id,label:"帶我種"+crop.name});
      }
    }
    choices.sort((a,b) => a.priority-b.priority || (a.time||0)-(b.time||0));
    return choices[0] || null;
  }
  function followOrder(id,shown) {
    const next = orderErrand(G.orderAllocationFor(state,id));
    if (!next || next.kind!==shown.kind || next.id!==shown.id) {
      renderOrders(); toast("田裡有變化，已更新這張訂單。"); return;
    }
    const tile = G.getTileById(state,next.tileId);
    if (!tile || !G.planMoveTo(state,tile.id)) { toast("先清出一條路，再去那裡。"); return; }
    document.querySelector(".side-panel")?.classList.remove("world-panel-open");
    selectedTileId=tile.id; state.interaction.selectedTileId=tile.id;
    if (next.kind==="harvest" || next.kind==="water") {
      clearCameraFocus();
      runSceneAction(next.kind,tile.id);
      return;
    }
    if (next.kind==="seed") {
      setTool("hand"); chooseSeed(next.id);
      toast("已選好"+window.CROPS[next.id].name+"，點這塊空地播種。");
    } else if (next.kind==="animal") toast("到住處看看，收成後再來交貨。");
    else toast(next.time>0 ? "再等"+fmtTime(next.time)+"就能收了。" : "這畦正在等陽光。");
    focusCameraOnTile(tile.id);
    renderSceneActionsForSelection();
  }
  let latestDelivery = "";
  function deliveryPreview(farmState, order, time) {
    // The game increments the streak before calculating the actual payout.
    const quality = G.orderQualityBonus(farmState, order);
    const next = { ...farmState, orderStreak: (farmState.orderStreak || 0) + 1 };
    const pay = G.orderPayout(next, order, time, quality);
    const stock = Object.fromEntries(Object.entries(order.wants).map(([id,qty]) => {
      const premium = farmState.storage.quality?.[id] || 0;
      const count = (farmState.storage.items[id] || 0) + premium;
      return [id, {count, qty, left:count-qty, premium:Math.min(premium,qty)}];
    }));
    return {stock, gold:farmState.coins, coins:pay.coins, xp:pay.xp, quality};
  }
  function seedBudget(errand) {
    if (errand?.kind !== "seed") return "";
    const packs = state.adventure?.r58?.r59?.seedPacks?.[errand.id] || 0;
    const cost = window.CROPS[errand.id].seedCost;
    if (packs > 0) return "先帶路，不扣錢。播種用 1 包種子，剩 " + fmtNum(packs-1) + " 包。";
    return "帶路免費。播種才扣 " + fmtNum(cost) + " 金，" +
      (state.coins >= cost ? "會剩 " + fmtNum(state.coins-cost) + " 金。" : "還差 " + fmtNum(cost-state.coins) + " 金。");
  }
  function orderSig() {
    // 田裡直接收割也會改變訂單優先順序，即使訂單編號完全沒變。
    const stock = state.storage;
    const moment = now();
    const fieldState = state.plots.slice(0,G.activePlotCount(state)).map(plot => {
      if (!plot?.cropId) return "";
      const progress = G.getCropProgress(state,plot,moment);
      return plot.cropId+(progress.ready?"r":progress.wet?"w":"d");
    }).join(",");
    return fieldState + "#" + state.coins + "#" + state.orders.map(o => o.id + ":" + Object.keys(o.wants).map(id =>
      [id,stock.items[id] || 0,stock.quality?.[id] || 0,G.mainStoryReserve(state,id)].join("/")
    ).join(",")).join("|") + "#" + state.orderStreak + "#" + G.orderBonusLeft(state);
  }
  function clearPendingOrderTrash(orderId, rerender) {
    if (orderId && pendingTrashOrderId !== orderId) return;
    if (pendingTrashTimer) clearTimeout(pendingTrashTimer);
    pendingTrashTimer = null;
    pendingTrashOrderId = null;
    pendingTrashUntil = 0;
    if (rerender) renderOrders();
  }
  function requestOrderTrash(orderId) {
    clearPendingOrderTrash();
    pendingTrashOrderId = orderId;
    pendingTrashUntil = now() + ORDER_TRASH_CONFIRM_MS;
    pendingTrashTimer = setTimeout(() => clearPendingOrderTrash(orderId, true), ORDER_TRASH_CONFIRM_MS);
    renderOrders();
    toast("要丟棄這張訂單嗎？5 秒內按「確認丟棄」", "orders");
  }
  function renderOrders() {
    const box = $("orders"); box.innerHTML = "";
    if (pendingTrashOrderId && !state.orders.some((order) => order.id === pendingTrashOrderId)) clearPendingOrderTrash();
    const streakMul = 1 + Math.min(window.ORDER_STREAK_CAP, state.orderStreak * window.ORDER_STREAK_BONUS);
    $("streakHint").innerHTML = state.orderStreak > 0
      ? `<span class="streak-badge">${px("flame")}連單 ${state.orderStreak}（獎金 ×${streakMul.toFixed(2)}）</span>` : "";
    if (state.orders.length === 0) {
      const marketUnlocked = !!(state.adventure && state.adventure.claimed && state.adventure.claimed.c1_first_harvest);
      box.innerHTML = marketUnlocked
        ? `<div style="font-size:12px;color:var(--ink-soft)">尚無訂單…</div>`
        : `<div class="order-market-locked" data-audit="order-market-locked">
          <p><b>市集預告</b><span class="market-preview-state">預覽・還沒開放</span>：把 2 份小麥交給老農班伯後開放。下面是開放後第一批會出現的訂單。</p>
          <button style="margin:0 0 8px" type="button" class="btn buy small" data-order-main-go>${escapeHtml(G.marketPreviewAction(state).label)}</button>
          <!-- R46：主要行動放在預告卡上方，手機首屏不再蓋住訂單 -->
          ${(G.previewMarketOrders ? G.previewMarketOrders(state, now()) : []).slice(0, 1).map((o) => { const [cid, qty] = Object.entries(o.wants)[0]; const def = (window.CROPS && window.CROPS[cid]) || { name: cid, icon: "" }; return `<div class="order preview" data-audit="preview-order"><div class="o-body"><b>${escapeHtml(o.narrative.npcName)}｜${escapeHtml(o.narrative.npcTitle)}</b><div class="o-wants">${px(def.icon)} ${escapeHtml(def.name)} ${qty} 份</div><div class="o-reward">報酬 ${fmtNum(o.rewardCoins)} 金・${o.rewardXp} 經驗（未含加成）</div><div class="o-meta">市集開放後可接${o.lockNote ? `・${escapeHtml(o.lockNote)}` : ""}</div></div></div>`; }).join("")}
          <p class="market-preview-more" data-audit="market-preview-more">開放後還有 2 張。</p>
        </div>`;
      const go = box.querySelector("[data-order-main-go]");
      if (go) go.onclick = () => { const action = G.marketPreviewAction(state); const target = action.target === "field" ? (state.map.tiles || []).find((tile) => tile.plotIndex === 0) : (state.map.tiles || []).find((tile) => tile.npc === "elder"); if (target) focusCameraOnTile(target.id); };
      return;
    }
    // R51／R52：第一個選擇還在時，把任務卡提到的蘿拉 4 份大單排在最前面；直接調整 state.orders，
    // 讓畫面順序、共用作物分配、「還差幾份」文字與實際交付判定用同一個順序
    const firstChoice = window.AdventureAPI && window.AdventureAPI.firstChoiceStatus ? window.AdventureAPI.firstChoiceStatus(state) : null;
    if (firstChoice && firstChoice.available && !firstChoice.orderCompleted && firstChoice.selected !== "meal") { const k = state.orders.findIndex((o) => o.id === "beginner_wheat_4"); if (k > 0) state.orders.unshift(state.orders.splice(k, 1)[0]); }
    const ordered = state.orders.slice();
    const allocationById = Object.fromEntries((G.orderAllocation ? G.orderAllocation(state, ordered) : []).map((row) => [row.orderId, row]));
    const visibleOrders = visibleListItems("orders", ordered, 4);
    if (latestDelivery) {
      const receipt = document.createElement("div");
      receipt.className = "delivery-result";
      receipt.setAttribute("role","status");
      receipt.textContent = latestDelivery;
      box.appendChild(receipt);
    }
    const sharedNeeds = {};
    const sharedCounts = {};
    state.orders.forEach((order) => Object.entries(order.wants || {}).forEach(([id, qty]) => {
      sharedNeeds[id] = (sharedNeeds[id] || 0) + qty;
      sharedCounts[id] = (sharedCounts[id] || 0) + 1;
    }));
    visibleOrders.forEach((o) => {
      const rarity = window.ORDER_RARITY[o.rarity];
      const pay = deliveryPreview(state, o, now());
      const qualityBonus = pay.quality;
      const can = allocationById[o.id] ? allocationById[o.id].ready : G.canFulfill(state, o);
      const errand = !can && orderErrand(allocationById[o.id]);
      const narrative = G.orderNarrative ? G.orderNarrative(state, o) : null;
      const storyImpact = G.orderStoryImpact ? G.orderStoryImpact(state, o) : null;
      const wantsHtml = Object.entries(o.wants).map(([cid, q]) => {
        const item = allocationById[o.id] && allocationById[o.id].items && allocationById[o.id].items[cid];
        const available = item ? item.available : (state.storage.items[cid] || 0);
        const ok = available >= q;
        const stock = pay.stock[cid];
        if (can) {
          const quality = stock.premium ? "（優質 " + fmtNum(stock.premium) + " 份先交）" : "";
          return `<span class="w have">${px(itemIconId(cid))} ${escapeHtml(itemName(cid))} ${fmtNum(stock.count)} 份，交 ${fmtNum(q)} 份後剩 ${fmtNum(stock.left)} 份${quality}</span>`;
        }
        const allocationText = G.orderItemStatusText ? G.orderItemStatusText(state, o, cid) : item && item.missing ? "還要 " + fmtNum(item.missing) + " 份" : "已經夠了";
        return `<span class="w ${ok ? "have" : "miss"}">${px(itemIconId(cid))} ${allocationText}</span>`;
      }).join("");
      const sharedHtml = Object.keys(o.wants).filter((cid) => sharedCounts[cid] > 1 && sharedNeeds[cid] > (state.storage.items[cid] || 0)).map((cid) => {
        const item = window.getItemDef ? window.getItemDef(cid) : window.CROPS[cid];
        return `<div class="o-shared" data-audit="order-shared">與其他訂單共用${escapeHtml(item ? item.name : cid)}</div>`;
      }).join("");
      const el = document.createElement("div");
      const isFestival = o.rarity === "festival";
      const confirmingTrash = pendingTrashOrderId === o.id && pendingTrashUntil > now();
      el.className = "order" + (isFestival ? " festival" : "");
      el.dataset.orderId = o.id;
      if (narrative) el.dataset.npc = narrative.npcId;
      el.innerHTML = `
        <div class="o-rarity" style="background:${rarity.color}"></div>
        <div class="o-body">
          ${isFestival ? `<div class="festival-tag">${px("lantern")}四季物產</div>` : ""}
          ${narrative ? `<div class="o-client" data-audit="order-npc">${escapeHtml(narrative.npcName)}｜${escapeHtml(narrative.npcTitle)}</div>
          ${sharedHtml ? "" : `<div class="o-flavor">${escapeHtml(narrative.offer)}</div>`}` : ""}
          <div class="o-wants">${wantsHtml}</div>
          ${sharedHtml}
          <div class="o-reward">${px("coin")} ${fmtNum(pay.coins)}${pay.coins > o.rewardCoins ? `<small class="o-bonus">（含加成 +${fmtNum(pay.coins - o.rewardCoins)}）</small>` : ""} · <span class="xp">${px("xp")} ${pay.xp}</span><small class="r72a-quality-premium" data-audit="quality-premium">${px("sparkle")}交優質可多拿 ${fmtNum(Math.round(o.rewardCoins * 0.5))} 金${qualityBonus ? `・現有 +${fmtNum(qualityBonus)}` : ""}</small></div>
          ${can ? `<div class="order-balance">現有 ${fmtNum(pay.gold)} 金，交貨後 ${fmtNum(pay.gold+pay.coins)} 金</div>` : errand?.kind==="seed" ? `<div class="order-balance">${escapeHtml(seedBudget(errand))}</div>` : ""}
          <div class="o-meta">${o.firstBatch ? "首批不限時" : `${rarity.label} · ${px("hourglass")} ${fmtOrderCountdown(Math.max(0, o.expiresAt - now()))}`}</div>
          ${storyImpact && storyImpact.storyNeed > 0 && can ? `<div class="o-story-impact${storyImpact.risky ? " risky" : ""}" data-audit="order-story-impact">${escapeHtml(storyImpact.text)}</div>` : ""}
          ${G.orderPriorityAdvice && G.orderPriorityAdvice(state, o) ? `<div class="o-story-impact" data-audit="order-priority-advice">${escapeHtml(G.orderPriorityAdvice(state, o))}</div>` : ""}
          ${!can && G.orderLockText && G.orderLockText(state, o) ? `<div class="o-lock" data-audit="order-lock">${px("lock")} ${escapeHtml(G.orderLockText(state, o))}，升級後再種</div>` : ""}
        </div>
        <div class="o-actions">
          ${confirmingTrash
            ? `<button class="btn ghost small trash-cancel">保留</button>
          <button class="btn small trash-confirm">確認丟棄</button>`
            : `<button class="btn buy small ful" ${can ? "" : "disabled"}>${can ? (storyImpact && storyImpact.risky ? "交付前請確認" : "交付") : escapeHtml(allocationById[o.id] && !allocationById[o.id].ready ? `還差 ${Object.values(allocationById[o.id].missing || {}).reduce((x, y) => x + y, 0)} 份` : G.orderAllocationText ? G.orderAllocationText(state, o) : G.orderMissingText ? G.orderMissingText(state, o) : "缺少作物")}</button>
          ${errand ? `<button class="btn ghost small order-go" data-errand="${errand.kind}" style="min-height:44px">${escapeHtml(errand.label)}</button>` : ""}
          <button class="btn ghost small trash">丟棄</button>`}
        </div>`;
      const fulfill = el.querySelector(".ful");
      if (fulfill) fulfill.onclick = (event) => {
        // Rebuilding removes this button. The outer click handler must not mistake it for a tap outside.
        event.stopPropagation();
        const current = state.orders.find(row => row.id===o.id);
        if (!current || !G.orderAllocationFor(state,o.id)?.ready ||
            JSON.stringify(deliveryPreview(state,current,now()))!==JSON.stringify(pay)) {
          renderOrders(); toast("庫存或報酬變了，請看更新後的數量。"); return;
        }
          if (storyImpact && storyImpact.risky && fulfill.dataset.confirmed !== "true") {
            fulfill.dataset.confirmed = "true";
            fulfill.textContent = "仍要交付";
            toast(`${storyImpact.warning} ${storyImpact.text}`);
            return;
          }
          const r = G.fulfillOrder(state, o.id, now());
          if (r.ok) {
          clearPendingOrderTrash(); G.advanceStory(state,"deliver");
          const left = Object.keys(pay.stock).map(cid => itemName(cid)+"剩 "+fmtNum((state.storage.items[cid]||0)+(state.storage.quality?.[cid]||0))+" 份");
          latestDelivery = "上筆實收 "+fmtNum(r.coins)+" 金，交貨後 "+fmtNum(state.coins)+" 金。"+left.join("、")+"。";
          orderCompleteFx(el,r.coins); playSound("order"); enqueueResultFeedback(r); afterChange(true); renderOrders();
        }
          else {
            renderOrders();
            toast(r.reason==="gone" ? "這張訂單已結束，請看看新訂單。" : "庫存有變動，請看更新後的需求。");
          }
        };
      const trash = el.querySelector(".trash");
      if (trash) trash.onclick = () => requestOrderTrash(o.id);
      const orderGo = el.querySelector(".order-go");
      if (orderGo) orderGo.onclick = () => followOrder(o.id, errand);
      const cancelTrash = el.querySelector(".trash-cancel");
      if (cancelTrash) cancelTrash.onclick = () => { clearPendingOrderTrash(o.id, true); toast("已保留訂單"); };
      const confirmTrash = el.querySelector(".trash-confirm");
      if (confirmTrash) confirmTrash.onclick = () => {
        if (pendingTrashOrderId !== o.id || pendingTrashUntil <= now()) { clearPendingOrderTrash(o.id, true); return; }
        clearPendingOrderTrash(o.id);
        G.trashOrder(state, o.id, now()); toast("已確認丟棄（連單中斷）", "orders"); afterChange(true); renderOrders();
      };
      box.appendChild(el);
    });
    appendListMore(box, "orders", ordered.length, visibleOrders.length, renderOrders);
    lastOrderSig = orderSig();
  }

  // ---------- 升級 ----------
  function buildingInstanceName(building) {
    const def = window.BUILDINGS[building.type];
    const same = (state.buildings || []).filter((b) => b.type === building.type);
    const index = same.findIndex((b) => b.id === building.id);
    return (def ? def.name : building.type) + (same.length > 1 ? " #" + (index + 1) : "");
  }
  function buildingResourceAmount(key) {
    return key === "coins" ? state.coins : ((state.materials && state.materials[key]) || 0);
  }
  function buildingCostChipsHtml(cost) {
    return Object.entries(cost || {}).map(([key, need]) => {
      const have = buildingResourceAmount(key);
      const icon = px(key === "coins" ? "coin" : (window.MATERIALS[key] && window.MATERIALS[key].icon) || "unknown");
      return `<span class="cost-chip ${have >= need ? "" : "miss"}" title="持有 ${fmtNum(have)}">${icon} ${fmtNum(need)}</span>`;
    }).join("");
  }
  function buildingCostShortfall(cost) {
    const missing = Object.entries(cost || {}).map(([key, need]) => {
      const short = Math.max(0, need - buildingResourceAmount(key));
      if (!short) return "";
      return key === "coins" ? `還差 ${fmtNum(short)} 金` : `還差 ${fmtNum(short)} ${(window.MATERIALS[key] && window.MATERIALS[key].name) || key}`;
    }).filter(Boolean);
    return missing.join("、");
  }
  function buildingUpgradeCardHtml(building, context) {
    const def = window.BUILDINGS[building.type];
    if (!def) return "";
    const level = G.buildingLevel(building);
    const max = G.buildingMaxLevel(building.type);
    const current = G.buildingLevelData(building) || {};
    const next = G.nextBuildingUpgrade(state, building.id);
    const affordable = !!next && G.canAffordCost(state, next.cost);
    const steps = Array.from({ length: max }, (_, idx) => `<i class="${idx < level ? "on" : ""}"></i>`).join("");
    return `<section class="building-upgrade-card ${context ? "context" : ""} ${next ? "" : "maxed"}" data-building-upgrade-card="${escapeHtml(building.id)}">
      <span class="bu-icon" aria-hidden="true">${px(def.icon)}</span>
      <div class="bu-main">
        <div class="bu-title">${escapeHtml(buildingInstanceName(building))} <span class="bu-level">Lv ${level}/${max}</span>
          ${next ? `<span class="afford-badge ${affordable ? "" : "miss"}">${affordable ? "可負擔" : escapeHtml(buildingCostShortfall(next.cost))}</span>` : ""}
        </div>
        <span class="bu-meter" aria-label="建物等級 ${level} / ${max}">${steps}</span>
        <div class="bu-effect"><b>目前</b> ${escapeHtml(current.effectLabel || def.desc || "")}</div>
        <div class="bu-effect bu-next">${next ? `<b>下一級</b> ${escapeHtml(next.effectLabel || "效果提升")}` : "已達最高效果"}</div>
      </div>
      ${next
        ? `<button type="button" class="btn buy small building-upgrade-btn" data-building-id="${escapeHtml(building.id)}" aria-label="升級${escapeHtml(buildingInstanceName(building))}到 Lv ${next.level}" ${affordable ? "" : "disabled"}>升到 Lv ${next.level}</button>`
        : `<span class="u-maxed">滿級</span>`}
      ${next ? `<div class="bu-costs"><span class="bu-cost-label">升級成本</span>${buildingCostChipsHtml(next.cost)}</div>` : ""}
    </section>`;
  }
  function performBuildingUpgrade(buildingId, anchorEl) {
    const r = G.upgradeBuilding(state, buildingId);
    if (r.ok) {
      const def = window.BUILDINGS[r.building.type];
      levelUpFx(anchorEl); playSound("level");
      spawnVfx(r.building.tileId, "quality_sparkle", { scale: 1.15, sheet: "care_vfx" });
      toast(def.name + " 升到 Lv " + r.level + "・" + (r.current.effectLabel || "效果提升"), def.icon);
      afterChange(true);
      renderTileContext();
      updateMap(now());
    } else if (r.reason === "cost") {
      toast("升級資源不足");
      renderUpgrades(); renderTileContext();
    } else if (r.reason === "maxed") toast("這棟建物已滿級");
  }
  function bindBuildingUpgradeButtons(root) {
    (root || document).querySelectorAll(".building-upgrade-btn").forEach((btn) => {
      btn.onclick = () => performBuildingUpgrade(btn.dataset.buildingId, btn.closest(".building-upgrade-card"));
    });
  }
  function renderBuildingUpgrades() {
    const box = $("buildingUpgrades"); if (!box) return;
    // 最近放置的建物優先，讓玩家蓋完後進升級分頁立刻看見剛才那一棟；同時維持既有建物相對順序。
    const buildings = (state.buildings || []).filter((b) => window.BUILDINGS[b.type]).map((b, index) => ({ b, index }))
      .sort((a, b) => ((b.b.builtAt || 0) - (a.b.builtAt || 0)) || a.index - b.index).map((entry) => entry.b);
    box.innerHTML = buildings.length
      ? buildings.map((b) => buildingUpgradeCardHtml(b, false)).join("")
      : `<div class="building-upgrade-empty">在草地放置建物後，這裡會出現它的等級與升級路線。</div>`;
    bindBuildingUpgradeButtons(box);
  }
  function renderUpgrades() {
    const box = $("upgrades"); box.innerHTML = "";
    const newUpgrades = G.unseenLevelUnlocks ? G.unseenLevelUnlocks(state, "upgrades") : [];
    if (newUpgrades.length) {
      const note = document.createElement("div");
      note.className = "upgrade-unlock-banner new-unlock-summary"; // R43：解鎖通知改成細橫幅，不再像一張升級卡
      note.innerHTML = `<span class="new-unlock-badge">新</span> 這一級解鎖：${newUpgrades.map((entry) => escapeHtml(entry.name)).join("、")}`;
      box.appendChild(note);
    }
    const orderRewardEstimate = 18;
    const upgradeBand = (key, next) => !next ? 3 : G.canBuyUpgrade(state, key) ? 0 : G.upgradeShortfall(state, key) <= orderRewardEstimate ? 1 : 2;
    const upgradeKeys = window.UPGRADE_ORDER.slice().sort((a, b) => {
      const na = G.nextUpgrade(state, a), nb = G.nextUpgrade(state, b);
      return upgradeBand(a, na) - upgradeBand(b, nb) || (na ? na.cost : Infinity) - (nb ? nb.cost : Infinity);
    });
    const firstChapterComplete = !!(state.adventure && state.adventure.claimed && state.adventure.claimed.c1_first_meal);
    /* R79C 第 3 項：第一章還沒走完時，第一屏也先放三個能追的目標（各自寫效果），其餘接在後面（R80C：同一層「再顯示 N 項」）。 */
    const firstShown = upgradeKeys.filter((key) => !!G.nextUpgrade(state, key)).concat(upgradeKeys.filter((key) => !G.nextUpgrade(state, key))).slice(0, 3);
    /* R80C 第 6 項：升級面板只留一層收合——原本第一章沒走完時另有「之後的目標」折疊，再疊上第一屏的「再顯示 N 項」，兩層並存。
       改成同一張清單：三個能追的目標排最前面，其餘接在後面，超出第一屏的一律收進「再顯示 N 項」。 */
    const laterCards = [];
    const visibleUpgrades = upgradeKeys;
    visibleUpgrades.forEach((key) => {
      const def = window.UPGRADES[key];
      const lv = state.upgrades[key];
      const max = G.upgradeMaxLevel(key);
      const next = G.nextUpgrade(state, key);
      const cardInfo = G.upgradeCardInfo(state, key);
      const band = upgradeBand(key, next);
      const marketUnlocked = !!(state.adventure && state.adventure.claimed && state.adventure.claimed.c1_first_harvest);
      const bandLabel = band === 0 && G.upgradeCardInfo && G.upgradeCardInfo(state, key).reserveRisk ? "留種提醒" : ["現在買得起", "差一點", "長期目標", "已滿級"][band];
      const shortfall = G.upgradeShortfall(state, key);
      const nextStep = next ? cardInfo.nextStep : "";
      const el = document.createElement("div");
      el.className = "up";
      el.dataset.affordability = ["affordable", "near", "long-term", "maxed"][band];
      el.innerHTML = `
        <div class="u-ic">${key === "plotCount" ? uiIcon("tool_plant") : px(def.icon)}</div>
        <div class="u-body">
          <div class="u-name">${def.name} <span class="lv">Lv ${lv}/${max}</span></div>
          <div class="u-desc">${escapeHtml(cardInfo.effect)}・${bandLabel}${nextStep ? `<br><span class="u-next">下一步：${escapeHtml(nextStep)}</span>` : ""}</div>
        </div>
        ${next
          ? `<div class="u-action"><button class="btn ${cardInfo.reserveRisk ? "ghost" : "buy"} small" ${G.canBuyUpgrade(state, key) ? "" : "disabled"}>${G.canBuyUpgrade(state, key) ? (cardInfo.reserveRisk ? `${fmtNum(next.cost)} 金<small class="u-confirm-note">留種提醒</small>` : `${fmtNum(next.cost)} 金`) : `${fmtNum(next.cost)} 金<small class="u-short-note">（還差 ${fmtNum(shortfall)}）</small>`}</button></div>${cardInfo.reserveRisk ? `<div class="u-next u-spend-all" data-audit="upgrade-spend-all">提醒：升級後剩 ${fmtNum(Math.max(0, state.coins - next.cost))} 金，買一輪種子要 ${fmtNum(cardInfo.roundSeedCost)} 金；仍可開墾。</div>` : ""}`
          : `<span class="u-maxed">滿級</span>`}`;
      if (next) {
        el.querySelector("button").onclick = async () => {
          // R35：會把金幣花到 0 時先確認一次。
          if (cardInfo.reserveRisk && !await window.Farm90.askPlayer("買了「" + def.name + "」，剩下的金幣就不夠再買一輪種子。還要買嗎？", "照樣買")) return;
          const r = G.buyUpgrade(state, key);
          if (r.ok) {
            enqueueSettlement(r.settlement);
            levelUpFx(el); playSound("level");
            if (key === "plotCount") { playSound("hoe"); buildFarm(); }
            afterChange(true); renderUpgrades(); renderSeeds();
          } else if (r.reason === "no_coins") toast("金幣不足", "coin");
        };
      }
      if (!firstChapterComplete && !firstShown.includes(key)) laterCards.push(el); else box.appendChild(el);
    });
    // R75 整合：手鏡與蓄光瓶的升級跟其他升級卡同一種畫法（原本每 250ms 硬塞一塊在最前面，把「再顯示 N 項」擠出首屏）。
    // 玩家折過光或接過陽光才出現；第一章沒走完時排在三個目標後面，買得起的排到其他長期目標前面。
    const sunplay = window.FarmSunplay, sunOwn = state.r75Sunplay || {};
    if (sunplay && sunplay.upgradeCards && (sunOwn.firstRefracted || sunOwn.firstCaught || sunOwn.mirrorLevel || sunOwn.bottleLevel)) {
      sunplay.upgradeCards(state).forEach((card) => {
        const el = document.createElement("div");
        el.className = "up r75a-up";
        el.dataset.affordability = card.affordability;
        el.dataset.r75aUpgrade = card.id;
        el.innerHTML = `
        <div class="u-ic"><img src="${card.icon}${window.FARM_VERSION_QUERY || ""}" alt=""></div>
        <div class="u-body">
          <div class="u-name">${escapeHtml(card.name)}</div>
          <div class="u-desc">${escapeHtml(card.effect)}・${escapeHtml(card.status)}</div>
        </div>
        ${card.done ? `<span class="u-maxed">已完成</span>` : `<div class="u-action"><button class="btn buy small" ${card.canBuy ? "" : "disabled"}>${escapeHtml(card.buttonText)}</button></div>`}`;
        if (!card.done) {
          el.querySelector("button").onclick = () => {
            const r = card.buy();
            if (r.ok) { levelUpFx(el); playSound("level"); afterChange(true); renderUpgrades(); }
            else toast(r.reason === "coins" ? "金幣不足" : r.reason === "level" ? `等級 ${card.level} 才能升級` : "已經升級過了", r.reason === "coins" ? "coin" : r.reason === "level" ? "lock" : "check");
          };
        }
        const anchor = card.canBuy ? Array.from(box.children).find((node) => node.classList.contains("up") && node.dataset.affordability !== "affordable") : null;
        if (anchor) box.insertBefore(el, anchor); else if (!firstChapterComplete) laterCards.push(el); else box.appendChild(el);
      });
    }
    laterCards.forEach((el) => box.appendChild(el));
    renderBuildingUpgrades();
    if (newUpgrades.length && G.markLevelUnlocksSeen) { G.markLevelUnlocksSeen(state, "upgrades"); scheduleSave(); }
  }

  // ---------- 故事 / 任務（地圖驅動：state.story 任務鏈）----------
  // 第一章＝序章 6 關（主完成度面板 0/6→6/6）；第二章＝Stage 5 探索 2 關；第三章＝Stage 7 動物照護 5 關，各自另計。
  const QUEST_ORDER = ["intro_reopen_farm", "plant_wheat", "first_water", "first_harvest", "first_delivery", "clear_old_path"];
  const CHAPTER2_ORDER = (typeof window !== "undefined" && window.CHAPTER2_QUESTS) || ["repair_bridge", "explore_new_area"];
  const CHAPTER3_ORDER = (typeof window !== "undefined" && window.CHAPTER3_QUESTS) ||
    ["learn_animal_care", "feed_care_animal", "raise_affinity_happy", "collect_quality_product", "deliver_quality_order"];
  const CHAPTER4_ORDER = (typeof window !== "undefined" && window.CHAPTER4_QUESTS) ||
    ["prepare_four_seasons", "welcome_ducks", "finish_festival_order"];
  const CHAPTER5_LETTER_ORDER = (typeof window !== "undefined" && window.CHAPTER5_LETTERS) || [];
  function questStepProgress(id, completed) {
    if (completed[id]) return { done: 1, total: 1 };
    const harvested = (state.stats && state.stats.harvested) || {};
    const flags = state.flags || {};
    if (id === "plant_wheat") return { done: state.plots.some((p) => p && p.cropId === "wheat") ? 1 : 0, total: 1 };
    if (id === "first_water") return { done: state.plots.some((p) => p && p.cropId === "wheat" && (p.wateredAt || 0) >= (p.plantedAt || 1)) ? 1 : 0, total: 1 };
    if (id === "first_harvest") return { done: (harvested.wheat || 0) > 0 ? 1 : 0, total: 1 };
    if (id === "first_delivery") return { done: (state.stats && state.stats.fulfilledOrders || 0) > 0 ? 1 : 0, total: 1 };
    if (id === "clear_old_path") return { done: (state.stats && state.stats.cleared || 0) > 0 ? 1 : 0, total: 1 };
    if (id === "repair_bridge") return { done: flags.bridgeRepaired ? 1 : 0, total: 1 };
    if (id === "explore_new_area") return { done: (flags.eventsClaimed && flags.eventsClaimed.east_clearing) ? 1 : 0, total: 1 };
    if (id === "discover_east_forage") return { done: flags.eastForageDiscovered ? 1 : 0, total: 1 };
    if (id === "collect_east_forage") {
      const st = G.eastForageStatus ? G.eastForageStatus(state, now()) : null;
      const done = st ? Object.keys(st.wants).filter((k) => (st.found[k] || 0) >= st.wants[k]).length : 0;
      return { done, total: st ? Object.keys(st.wants).length : 2 };
    }
    if (id === "report_east_forage") return { done: flags.eastForageReported ? 1 : 0, total: 1 };
    if (id === "raise_affinity_happy") return { done: (state.animals || []).some((a) => Math.max(a.bestAffinity || 0, G.animalAffinity(state, a, now())) >= window.AFFINITY_HAPPY_THRESHOLD) ? 1 : 0, total: 1 };
    if (id === "collect_quality_product") return { done: G.hasCollectedQuality(state) ? 1 : 0, total: 1 };
    if (id === "deliver_quality_order") return { done: (state.stats && state.stats.qualitySold || 0) > 0 ? 1 : 0, total: 1 };
    if (id === "prepare_four_seasons") return { done: G.harvestedSeasonCount ? G.harvestedSeasonCount(state) : 0, total: 4 };
    if (id === "welcome_ducks") return { done: G.hasCollectedDuckEgg && G.hasCollectedDuckEgg(state) ? 1 : 0, total: 1 };
    if (id === "finish_festival_order") return { done: (state.stats && state.stats.festivalOrders || 0) > 0 ? 1 : 0, total: 1 };
    return { done: 0, total: 1 };
  }
  function questRow(id, completed, cur) {
    const q = window.QUESTS[id]; const done = !!completed[id]; const active = cur && cur.id === id;
    const step = questStepProgress(id, completed);
    const title = id === "first_delivery" && done ? "已交給老農班伯" : q.title;
    return `<div class="quest ${done ? "done" : ""} ${active ? "active" : ""}">
      <span class="qmark">${done ? px("check") : active ? px("flag") : px("note")}</span>
      <span class="qtext"><span>${title}</span><em>${step.done}/${step.total}</em></span></div>`;
  }
  function currentQuestFirst(ids, cur) {
    const rows = (ids || []).slice();
    if (!cur) return rows;
    const index = rows.indexOf(cur.id);
    if (index > 0) rows.unshift(rows.splice(index, 1)[0]);
    return rows;
  }
  function chapter5Letters() {
    const byId = {};
    (window.LETTERS || []).forEach((l) => { byId[l.id] = l; });
    return CHAPTER5_LETTER_ORDER.map((id) => byId[id]).filter(Boolean);
  }
  function mailboxLetters() {
    return (window.LETTERS || []).slice();
  }
  function unreadLetterCount() {
    const mail = state.mail || {};
    const unlocked = mail.unlocked || {};
    const read = mail.read || {};
    return mailboxLetters().filter((l) => unlocked[l.id] && !read[l.id]).length;
  }
  function updateMailBadges() {
    const n = unreadLetterCount();
    const badge = $("storyBadge");
    if (badge) {
      badge.textContent = n > 0 ? String(n) : "";
      badge.hidden = n <= 0;
    }
    document.querySelectorAll('.ob[data-station="mailbox"]').forEach((el) => {
      el.classList.toggle("mail-unread", n > 0);
    });
  }
  // R72（D-1 收成→升級回饋閉環）：升級分頁徽章＝目前買得起的升級數。
  // R74：同一徽章也納入逐棟建物升級，維持「看到數字就有可負擔動作」的既有語言。
  // 手機抽片預設收合看不到升級清單，靠徽章把「收成賺到錢→該升級了」的時機帶到常駐頁籤欄。
  function updateUpgradesBadge() {
    const badge = $("upgradesBadge");
    if (!badge) return;
    let n = 0;
    try {
      (window.UPGRADE_ORDER || []).forEach((key) => {
        const next = G.nextUpgrade(state, key);
        if (next && state.coins >= next.cost) n++;
      });
      (state.buildings || []).forEach((building) => {
        const next = G.nextBuildingUpgrade(state, building.id);
        if (next && G.canAffordCost(state, next.cost)) n++;
      });
    } catch (e) { n = 0; }
    badge.textContent = n > 0 ? String(n) : "";
    badge.hidden = n <= 0;
  }
  function r85KeepFieldInView(mailboxId) {
    try {
      if (r78bTileOnScreen(mailboxId, false)) return false;
      if (document.querySelector(".npc-bubble")) return true; /* 1.2.1：鄰居正在說話時只跳提示，不把鏡頭帶走 */
      const act = state.player && state.player.action;
      if (act && act !== "idle" && act !== "walk") return true;
      if (document.querySelector(".r78b-sun-pop")) return true;
      const sel = state.interaction && state.interaction.selectedTileId ? G.getTileById(state, state.interaction.selectedTileId) : null;
      const here = state.player ? G.getTileById(state, state.player.tileId) : null;
      return !!(sel && sel.plotIndex != null && here && Math.abs(sel.x - here.x) + Math.abs(sel.y - here.y) <= 2 && r78bTileOnScreen(sel.id, false));
    } catch (e) { return false; }
  }
  function checkNewLetters(t, notify) {
    if (!G.evaluateLetters || !state) return [];
    const ids = G.evaluateLetters(state, t);
    if (ids.length && notify) {
      const first = letterById(ids[0]);
      toast((first && first.from ? first.from : "信箱") + "寄來一封信…", "mailbox");
      mailArriveFx(); playSound("mail");
      const mailbox = stationTileOf("mailbox");
      /* R85A 第 3 項：剛在田裡收成、澆水或種下（圖 93：手機在光裡收成後鏡頭被拉去信箱，田離開畫面），來信只跳提示、鏡頭留在田上；
         信箱本來就在畫面上、或玩家沒在田裡忙時照舊帶過去。 */
      if (mailbox && !r85KeepFieldInView(mailbox)) focusCameraOnTile(mailbox);
    }
    if (ids.length) { renderStory(); renderJournal(); scheduleSave(); }
    updateMailBadges();
    return ids;
  }
  function letterById(id) {
    return (window.LETTERS || []).find((l) => l.id === id) || null;
  }
  function letterBodyHtml(letter) {
    const body = Array.isArray(letter.body) ? letter.body : [letter.body || ""];
    return body.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
  }
  function selectLetter(id) {
    selectedLetterId = id;
    if (G.readLetter) {
      const r = G.readLetter(state, id);
      if (r && r.collectibleId === "grandma_hat") toast("取得收藏：祖母的草帽", "hat");
    }
    renderLettersModal();
    renderStory(); renderJournal(); updateMailBadges(); scheduleSave();
  }
  function sendLetterReply() {
    if (!G.replyLetter) return;
    const r = G.replyLetter(state);
    if (r.ok) {
      toast(r.wasReplied ? "回信已放在信箱裡" : "你把回信放進祖母留下的信箱", "mailbox");
      if (r.collectibleId === "seed_pouch") toast("取得收藏：祖母的種子布袋", "pouch");
      renderLettersModal(); renderStory(); renderJournal(); updateMailBadges(); renderQuestDock(); scheduleSave();
    } else {
      toast("還有信沒有讀完");
    }
  }
  function seasonEventCardHtml() {
    if (!G.seasonEventStatus) return "";
    const status = G.seasonEventStatus(state, now());
    if (!status || !status.event) return "";
    const ev = status.event;
    const missing = (status.missing || []).map((m) => {
      if (m.id) return itemName(m.id) + " " + (m.have || 0) + "/" + m.need;
      if (m.anySeasonCrop) return m.anySeasonCrop + "季作物 0/" + m.need;
      if (m.any) return m.any.map(itemName).join("或");
      return "材料不足";
    }).join("、");
    const stateText = status.claimed ? "本季已完成" : status.canClaim ? "可完成" : "需要：" + (missing || "物資不足");
    return `
      <section class="season-event-card ${status.claimed ? "done" : ""}" data-audit="season-event" data-event-id="${ev.id}" data-season="${escapeHtml(ev.season || "春")}">
        <div>
          <b>${px(ev.icon || "signpost")} ${escapeHtml(ev.name)}</b>
          <p>${escapeHtml(ev.desc || "")}</p>
          <em>${escapeHtml(stateText)}</em>
        </div>
        <button type="button" class="btn buy small" id="seasonEventClaimBtn" data-event-id="${ev.id}" ${status.canClaim ? "" : "disabled"}>${escapeHtml(ev.actionLabel || "完成")}</button>
      </section>`;
  }
  function bindSeasonEventCard() {
    const btn = $("seasonEventClaimBtn");
    if (!btn || !G.claimSeasonEvent) return;
    btn.onclick = () => {
      const r = G.claimSeasonEvent(state, btn.dataset.eventId, now());
      if (r.ok) {
        toast(r.message + (r.xp ? "・經驗 +" + r.xp : "") + (r.coins ? "・金幣 +" + r.coins : ""), r.collectibleId ? itemIconId(r.collectibleId) : "gift");
        renderLettersModal();
        afterChange(true);
      } else if (r.reason === "requirements") {
        toast("季節事件需要的物資不足");
        renderLettersModal();
      } else if (r.reason === "claimed") {
        toast("本季已完成這件事");
        renderLettersModal();
      }
    };
  }
  function renderLettersModal() {
    const box = $("lettersBody"); if (!box) return;
    const mail = state.mail || { unlocked: {}, read: {}, replied: false };
    const unlocked = mail.unlocked || {};
    const read = mail.read || {};
    const letters = mailboxLetters();
    const firstReadable = letters.find((l) => unlocked[l.id]) || null;
    if (!selectedLetterId || !letterById(selectedLetterId) || !unlocked[selectedLetterId]) {
      selectedLetterId = (letters.find((l) => unlocked[l.id] && !read[l.id]) || firstReadable || letters[0] || {}).id || null;
    }
    const selected = selectedLetterId ? letterById(selectedLetterId) : null;
    const selectedUnlocked = selected && unlocked[selected.id];
    const allRead = CHAPTER5_LETTER_ORDER.length > 0 && CHAPTER5_LETTER_ORDER.every((id) => read[id]);
    const rows = letters.map((l, idx) => {
      const isUnlocked = !!unlocked[l.id];
      const isRead = !!read[l.id];
      return `<button type="button" class="letter-list-item ${selectedLetterId === l.id ? "sel" : ""} ${isUnlocked ? "" : "locked"}" data-letter-id="${l.id}" ${isUnlocked ? "" : "disabled"}>
        <span>${isUnlocked ? (isRead ? px("check") : px("letter")) : px("lock")}</span>
        <b>${idx + 1}. ${escapeHtml(l.title)}</b>
        <em>${isUnlocked ? escapeHtml(l.season || "四季") : "尚未送達"}</em>
      </button>`;
    }).join("");
    const paper = selectedUnlocked ? `
      <article class="letter-paper" data-audit="letter-paper">
        <div class="letter-meta">${escapeHtml(selected.season || "四季")} · ${escapeHtml(selected.from || "祖母")}</div>
        <h3>${escapeHtml(selected.title)}</h3>
        ${letterBodyHtml(selected)}
      </article>` : `
      <article class="letter-paper locked" data-audit="letter-paper">
        <div class="letter-meta">信箱還在等農場甦醒</div>
        <h3>尚未送達的信</h3>
        <p>修好更多地方、照顧動物、迎接四季與豐年祭，鎮長就會把祖母留下的信交到你手上。</p>
      </article>`;
    box.innerHTML = `
      ${seasonEventCardHtml()}
      <div class="letters-layout">
        <div class="letters-list" data-audit="letter-list">${rows}</div>
        <div class="letters-reader">
          ${paper}
          <div class="letters-footer">
            <span>${CHAPTER5_LETTER_ORDER.filter((id) => read[id]).length}/${CHAPTER5_LETTER_ORDER.length} 已讀${mail.replied ? " · 已回信" : ""}</span>
            <button type="button" class="btn buy small" id="letterReplyBtn" ${allRead && !mail.replied ? "" : "disabled"}>寫下回信</button>
          </div>
        </div>
      </div>`;
    box.querySelectorAll("[data-letter-id]").forEach((btn) => {
      btn.onclick = () => selectLetter(btn.dataset.letterId);
    });
    const reply = $("letterReplyBtn");
    if (reply) reply.onclick = sendLetterReply;
    bindSeasonEventCard();
  }
  function openLettersModal() {
    checkNewLetters(now(), false);
    const mail = state.mail || {};
    const unlocked = mail.unlocked || {};
    const read = mail.read || {};
    const first = mailboxLetters().find((l) => unlocked[l.id] && !read[l.id]) ||
      mailboxLetters().find((l) => unlocked[l.id]);
    if (first) {
      selectedLetterId = first.id;
      if (G.readLetter) G.readLetter(state, first.id);
    }
    renderLettersModal();
    renderStory(); renderJournal(); updateMailBadges(); scheduleSave();
    openModal("lettersModal", "[data-letter-id]:not([disabled])");
  }
  function bridgeMaterialRowsHtml(compact) {
    if (!G.bridgeMaterialStatus) return "";
    const st = G.bridgeMaterialStatus(state);
    const names = { wood: "木料", stone: "石頭" };
    const rows = Object.keys(st.cost).map((k) => {
      const ready = (st.missing[k] || 0) <= 0;
      const src = (st.sources[k] || []).map((s) => window.OBSTACLES[s.object].name).filter((v, i, arr) => arr.indexOf(v) === i).join("、");
      return `<div class="bm-row ${ready ? "ready" : "miss"}" data-material="${k}" data-missing="${st.missing[k]}">
        <span>${px(window.MATERIALS[k].icon)} ${names[k] || window.MATERIALS[k].name}</span>
        <b>${st.have[k]}/${st.cost[k]}${ready ? " 完成" : " 缺 " + st.missing[k]}</b>
        ${compact ? "" : `<span class="bm-src">${ready ? "已備齊" : "來源：" + (src || "已無可清障礙")}</span>`}
      </div>`;
    }).join("");
    return `<div class="bridge-materials" data-audit="bridge-materials" data-ready="${st.ready}">${rows}</div>`;
  }
  function forageRowsHtml(compact) {
    if (!G.eastForageStatus) return "";
    const st = G.eastForageStatus(state, now());
    const rows = Object.keys(st.wants).map((k) => {
      const def = itemDef(k) || { name: k, icon: "" };
      const done = (st.found[k] || 0) >= st.wants[k];
      return `<div class="bm-row ${done ? "ready" : "miss"}" data-forage-item="${k}">
        <span>${px(def.icon)} ${def.name}</span><b>${st.found[k] || 0}/${st.wants[k]}</b>
        ${compact ? "" : `<span class="bm-src">${done ? "已採樣" : "東林採集點"}</span>`}
      </div>`;
    }).join("");
    return `<div class="bridge-materials forage-status" data-audit="forage-status" data-ready="${st.collectedAll}">${rows}</div>`;
  }
  function eastDeepCostRowsHtml(compact) {
    if (!G.eastDeepStatus) return "";
    const st = G.eastDeepStatus(state);
    const label = { coins: "金幣", wood: "木料", stone: "石頭", compost: "堆肥" };
    const icon = { coins: "coin" };
    const rows = Object.keys(st.cost).map((k) => {
      const have = st.have[k] || 0;
      const ready = (st.missing[k] || 0) <= 0;
      const mat = window.MATERIALS[k];
      return `<div class="bm-row ${ready ? "ready" : "miss"}" data-deep-cost="${k}" data-missing="${st.missing[k]}">
        <span>${px(icon[k] || (mat && mat.icon) || "")} ${label[k] || (mat && mat.name) || k}</span>
        <b>${have}/${st.cost[k]}${ready ? " 完成" : " 缺 " + st.missing[k]}</b>
        ${compact ? "" : `<span class="bm-src">${ready ? "已備齊" : "清障與經營取得"}</span>`}
      </div>`;
    }).join("");
    return `<div class="bridge-materials deep-status" data-audit="east-deep-cost" data-ready="${st.ready}" data-unlocked="${st.unlocked}">${rows}</div>`;
  }
  function questActionText(cur) {
    if (!cur) return "自由經營：繼續種植、接訂單、照顧動物。";
    if (cur.id === "intro_reopen_farm") return "主動作：點金色箭頭旁的告示牌，走過去閱讀。";
    if (cur.id === "plant_wheat") return "主動作：選手工具，點空農土種下小麥。";
    if (cur.id === "first_water") return "主動作：走到水井，或選澆水工具點麥田。";
    if (cur.id === "first_harvest") return `主動作：交給老農班伯 2 份小麥（已收 ${Math.min(2, (state.storage.items && state.storage.items.wheat) || 0)}/2）。`;
    if (cur.id === "first_delivery") return "主動作：把 2 份小麥交給老農班伯。";
    if (cur.id === "clear_old_path") return "主動作：選清除工具，點金色箭頭標示的樹樁。";
    if (cur.id === "repair_bridge") {
      const st = G.bridgeMaterialStatus ? G.bridgeMaterialStatus(state) : null;
      return st && st.ready ? "主動作：材料已齊，點斷橋走過去修復。" : "主動作：跟著金色箭頭清障，補齊修橋材料。";
    }
    if (cur.id === "explore_new_area") return "主動作：過橋走到東林古樹。";
    if (cur.id === "discover_east_forage") return "主動作：前往東林採集點，先辨認可採的藥草或菇木。";
    if (cur.id === "collect_east_forage") return "主動作：各採一份東林藥草與螢光菇。";
    if (cur.id === "report_east_forage") return "主動作：回到商人身邊交付東林樣品。";
    if (cur.id === "learn_animal_care") return "主動作：找老農班伯交談。";
    if (cur.id === "feed_care_animal") return "主動作：走到雞舍，餵食、澆水或梳理動物。";
    if (cur.id === "raise_affinity_happy") return "主動作：持續照護同一隻動物到開心。";
    if (cur.id === "collect_quality_product") return "主動作：親密度高時收集優質或頂級產物。";
    if (cur.id === "deliver_quality_order") return "主動作：把優質產物賣到市集或交付訂單。";
    if (cur.id === "prepare_four_seasons") return "主動作：春夏秋冬各收成至少一種作物。";
    if (cur.id === "welcome_ducks") return "主動作：照顧鴨舍並收集一枚鴨蛋。";
    if (cur.id === "finish_festival_order") return "主動作：完成一張豐年祭四季物產訂單。";
    return "主動作：" + cur.desc;
  }
  function earlyChoiceRoutes(farmState) {
    const status = window.AdventureAPI && window.AdventureAPI.firstChoiceStatus(farmState);
    if (!status || !status.available) return [];
    return [
      { id: "meal", title: "先做農家麥餅", reward: "推進故事", next: "用 2 份小麥做餅：先拿經驗、第 1 章更快完成；剩下的小麥留著接小單。", selected: status.selected === "meal", tracked: status.tracked === "meal" },
      { id: "order", title: "先接蘿拉的 4 份大單", reward: "先賺金幣", next: status.orderCompleted ? "訂單已完成，已回到主線。" : `交出 4 份小麥：馬上 +${(() => { const o = (farmState.orders || []).find((x) => x.id === "beginner_wheat_4"); return o && G.orderPayout ? deliveryPreview(farmState, o, now()).coins : 28; })()} 金（現有 ${(farmState && farmState.coins) || 0} 金），但要再種一輪小麥才能做餅。`, selected: status.selected === "order", tracked: status.tracked === "order", disabled: status.orderCompleted },
    ];
  }
  function earlyChoiceRoutesHtml(farmState) {
    const routes = earlyChoiceRoutes(farmState);
    if (!routes.length) return "";
    const chosen = routes.some((route) => route.selected);
    return `<div class="world-objective-routes" data-audit="early-choice-routes" aria-label="市集開放後的路線"><strong>${chosen ? "切換任務列追蹤" : "你想先做哪一件事？"}</strong>${routes.map((route) => `<button type="button" data-first-choice="${route.id}" class="world-objective-hint route${route.tracked ? " tracked" : ""}" ${route.disabled ? "disabled" : ""}><b>${escapeHtml(route.title)}・${escapeHtml(route.reward)}</b><span>${escapeHtml(route.next)}</span></button>`).join("")}</div>`;
  }
  window.FarmEarlyChoiceRoutes = earlyChoiceRoutes;
  window.FarmEarlyChoiceRoutesHtml = earlyChoiceRoutesHtml;
  function renderQuestDock() {
    const box = $("questDock"); if (!box) return;
    if (syncQuestTool()) renderToolbar(); // R38 整合：步驟自動換工具時，工具列選取框一起更新
    if (window.FarmWorld && window.FarmWorld.renderObjective(state)) return;
    if (G.syncStoryProgress) G.syncStoryProgress(state);
    const cur = G.currentQuest(state);
    const targetId = G.questMarkerTile ? G.questMarkerTile(state, now()) : null;
    const title = cur ? cur.title : "自由經營";
    const action = questActionText(cur);
    const progress = cur ? questStepProgress(cur.id, (state.story && state.story.completed) || {}) : { done: 0, total: 0 };
    const isFestivalQuest = cur && cur.id === "finish_festival_order";
    box.dataset.quest = cur ? cur.id : "free";
    box.dataset.targetId = targetId || "";
    box.classList.toggle("festival", !!isFestivalQuest);
    box.classList.toggle("expanded", questDockExpanded);
    box.innerHTML = `<div class="qd-body">
        <div class="qd-title"><span>${px("flag")}</span><span>${title}</span>${cur ? `<em class="qd-progress" data-audit="quest-progress">${progress.done}/${progress.total}</em>` : ""}<span class="qd-summary">${action} ${cur ? `${progress.done}/${progress.total}` : ""}</span>${isFestivalQuest ? `<em class="festival-tag">${px("lantern")}四季物產</em>` : ""}</div>
        <div class="qd-action">${action}</div>
        ${cur && cur.id === "repair_bridge" ? bridgeMaterialRowsHtml(true) : ""}
        ${cur && (cur.id === "collect_east_forage") ? forageRowsHtml(true) : ""}
      </div>
      <div class="qd-actions">
        <button class="qd-meta qd-toggle" data-audit="quest-dock-toggle" aria-label="${questDockExpanded ? "收合任務詳情" : "展開任務詳情"}">${questDockExpanded ? "收" : "詳"}</button>
        <button class="qd-meta qd-go" data-audit="quest-dock-go" aria-label="${targetId ? "前往目前任務目標" : "目前任務沒有可前往目標"}" ${targetId ? "" : "disabled"}>${targetId ? "前往" : "探索"}</button>
      </div>`;
    const toggle = box.querySelector(".qd-toggle");
    if (toggle) toggle.onclick = (ev) => { ev.stopPropagation(); questDockExpanded = !questDockExpanded; renderQuestDock(); };
    const go = box.querySelector(".qd-go");
    if (go && targetId) go.onclick = (ev) => { ev.stopPropagation(); focusCameraOnTile(targetId); };
  }
  function ensureSettings() {
    if (!state) return {};
    if (!state.settings) state.settings = {};
    if (state.settings.smartAssistant == null) state.settings.smartAssistant = true;
    if (state.settings.smartAssistantCollapsed == null) state.settings.smartAssistantCollapsed = true;
    if (state.settings.offlineSummary == null) state.settings.offlineSummary = true;
    if (state.settings.soundEnabled == null) state.settings.soundEnabled = true; if (state.settings.showDpad == null) state.settings.showDpad = false;
    state.settings.soundVolume = clamp01(state.settings.soundVolume, 0.55);
    // 舊版只有一個音量。原本靜音的存檔，升級時也要保持安靜。
    if (state.settings.musicVolume == null && state.settings.soundEnabled === false) state.settings.musicEnabled = false;
    if (state.settings.musicEnabled == null) state.settings.musicEnabled = true;
    state.settings.musicVolume = clamp01(state.settings.musicVolume ?? state.settings.soundVolume, 0.55);
    if (!["auto", "high", "low"].includes(state.settings.performanceMode)) state.settings.performanceMode = "auto";
    if (!["small", "medium", "large"].includes(state.settings.textSize)) state.settings.textSize = "medium";
    if (!["fit", "natural"].includes(state.settings.mapViewMode)) state.settings.mapViewMode = "natural";
    if (state.lastOfflineSummary === undefined) state.lastOfflineSummary = null;
    return state.settings;
  }
  function settingRowHtml(key, title, desc, enabled) {
    return `<div class="setting-row" data-audit="setting-row" data-setting-row="${escapeHtml(key)}">
      <div>
        <div class="setting-title">${escapeHtml(title)}</div>
        <div class="setting-desc">${escapeHtml(desc)}</div>
      </div>
      <button class="setting-toggle" data-audit="setting-toggle" data-setting-key="${escapeHtml(key)}" data-enabled="${enabled ? "true" : "false"}" aria-label="${escapeHtml(title)}${enabled ? "已開啟" : "已關閉"}">目前：${enabled ? "開" : "關"}</button>
    </div>`;
  }
  function volumeSliderHtml(channel, label, volume, enabled) {
    const pct = Math.round(volume * 100);
    return `<div class="setting-row" data-audit="setting-${channel}-volume">
      <div class="setting-title">${label}</div>
      <label class="setting-slider" aria-label="${label}">
        <input type="range" min="0" max="100" step="5" value="${pct}" data-channel="${channel}" data-audit="${channel}-volume" aria-label="${label}" ${enabled ? "" : "disabled"}>
        <output id="${channel}VolumeValue" data-audit="${channel}-volume-value">${pct}%</output>
      </label>
    </div>`;
  }
  function performanceModeHtml(mode) {
    const labels = { auto: "自動", high: "精緻", low: "流暢" };
    const desc = { auto: "平常開精緻，手機跑不順就先換成流暢，順了再換回來。", high: "天氣、光影全部開好開滿，最好看。", low: "手機會燙、會卡就選這個，天氣動畫少一點，也比較省電。" };
    return `<div class="setting-row" data-audit="setting-performance">
      <div>
        <div class="setting-title">畫面</div>
        <div class="setting-desc" data-audit="performance-desc">${escapeHtml(desc[mode] || desc.auto)}</div>
      </div>
      <div class="setting-mode-group">
        ${["auto", "high", "low"].map((m) => `<button class="setting-mode ${mode === m ? "sel" : ""}" data-audit="performance-mode" data-performance-mode="${m}" aria-pressed="${mode === m}">${labels[m]}</button>`).join("")}
      </div>
    </div>`;
  }
  function textSizeHtml(size) {
    const labels = { small: "小", medium: "中", large: "大" };
    return `<div class="setting-row" data-audit="setting-text-size">
      <div>
        <div class="setting-title">文字大小</div>
        <div class="setting-desc">字看得吃力就調大一點，選單和按鈕都會跟著變。</div>
      </div>
      <div class="setting-mode-group">
        ${["small", "medium", "large"].map((m) => `<button class="setting-mode ${size === m ? "sel" : ""}" data-audit="text-size-mode" data-text-size="${m}" aria-label="文字大小${labels[m]}">${labels[m]}</button>`).join("")}
      </div>
    </div>`;
  }
  function appVersionHtml() {
    return `<div class="setting-row"><div class="setting-title">陽光農場 ${escapeHtml(APP_VERSION)}</div></div>`;
  }
  /* 畫面自動切換的紀錄只留給本機開發時查，玩家設定裡不放。 */
  function recordPerformanceEvent(type, reason) {
    perfEventHistory.unshift({ type, at: now(), reason: reason || type });
    if (perfEventHistory.length > 5) perfEventHistory.length = 5;
  }
  function backupSaveKey() {
    return ((window.GAME && window.GAME.saveKey) || "pixel_idle_farm_save_v1") + SAVE_BACKUP_SUFFIX;
  }
  function saveManagerHtml() {
    const hasBackup = typeof localStorage !== "undefined" && !!localStorage.getItem(backupSaveKey());
    return `<div class="save-manager" data-audit="save-manager">
      <div class="save-manager-title">存檔管家</div>
        <p>換手機時，可以用代碼帶走農場進度和免費擺飾的位置。花瓣幣、外觀和裝飾的解鎖紀錄、廣告獎勵會留在原本的裝置。</p>
      <textarea class="save-code" id="saveCodeBox" data-audit="save-code" placeholder="按「匯出存檔」取得代碼，或在這裡貼上代碼。"></textarea>
      <div class="save-actions">
        <button class="btn ghost" id="exportSaveBtn" data-audit="save-export">匯出存檔</button>
        <button class="btn buy" id="importSaveBtn" data-audit="save-import">匯入存檔</button>
        <button class="btn ghost" id="restoreBackupBtn" data-audit="save-restore" ${hasBackup ? "" : "disabled"}>還原備份</button>
      </div>
      <div class="save-status" id="saveStatus" data-audit="save-status"></div>
    </div>`;
  }
  function settingsSeriesLinksHtml() {
    return `<section class="farm-privacy" aria-labelledby="farmPrivacyTitle">
      <div class="settings-series-title" id="farmPrivacyTitle">農場與你的資料</div>
      <nav class="settings-series-links" id="settingsSeriesLinks" aria-label="資料說明"><a href="#farmPrivacyStorage">存檔放哪裡</a><a href="#farmPrivacyCollection">資料用途</a><a href="#farmPrivacyOffline">離線遊玩</a></nav>
      <p class="settings-series-copy shown" id="farmPrivacyStorage">遊戲會自動存檔。清除裝置資料前，請先備份農場。匯出的存檔代碼不含花瓣幣、外觀和廣告紀錄，請自己收好。</p>
      <p class="settings-series-copy" id="farmPrivacyCollection">不用註冊就能玩。花瓣幣與收藏存在這台裝置。App 裡的廣告都是你自己選要不要看，不會依個人資料投放。動物救援隊是遊戲裡的活動，送出去的是農場小麥，不會扣款，也不是真的捐款。</p>
      <p class="settings-series-copy" id="farmPrivacyOffline">沒網路也能種田、收成。想看廣告領獎勵時，才需要連上網路。</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap"><a style="display:inline-flex;align-items:center;min-height:44px;color:#30532a;font-weight:700" target="_blank" rel="noopener noreferrer" href="https://mars-tw.github.io/pixel-idle-farm-skill/privacy.html">隱私政策</a><a style="display:inline-flex;align-items:center;min-height:44px;color:#30532a;font-weight:700" target="_blank" rel="noopener noreferrer" href="https://mars-tw.github.io/pixel-idle-farm-skill/support.html">遊戲支援</a></div>
    </section>`;
  }
  // R31：三段資料說明一次只顯示一段（點哪個看哪個），設定面板不再超出一屏。
  if (typeof document !== "undefined" && !window.__farmPrivacyTabs) {
    window.__farmPrivacyTabs = true;
    document.addEventListener("click", (ev) => {
      const link = ev.target && ev.target.closest && ev.target.closest("#settingsSeriesLinks a");
      if (!link) return;
      ev.preventDefault();
      const id = (link.getAttribute("href") || "").slice(1);
      document.querySelectorAll(".farm-privacy .settings-series-copy").forEach((p) => p.classList.toggle("shown", p.id === id));
      document.querySelectorAll("#settingsSeriesLinks a").forEach((a) => a.classList.toggle("on", a === link));
    });
  }
  function setSaveStatus(msg, ok) {
    const box = $("saveStatus"); if (!box) return;
    box.textContent = msg;
    box.style.color = ok ? "#2f6525" : "#9b3b25";
  }
  function encodeSaveText(text) {
    if (typeof btoa !== "function") throw new Error("no_btoa");
    return btoa(unescape(encodeURIComponent(text)));
  }
  function decodeSaveText(code) {
    if (typeof atob !== "function") throw new Error("no_atob");
    return decodeURIComponent(escape(atob(String(code || "").trim())));
  }
  /* 換農場之前先拿複本把開場要算的跑一遍，算不動就不換，原本的農場不會被蓋掉。 */
  function rehearseSave(save) {
    const s = JSON.parse(JSON.stringify(save)), t = now();
    G.applyOffline(s, t); G.refreshOrders(s, t); G.updateWeather(s, t); if (G.updateSeason) G.updateSeason(s, t);
    for (let i = 0; i < G.activePlotCount(s); i++) G.getCropProgress(s, s.plots[i], t);
    for (const a of s.animals) G.animalProgress(s, a, t);
  }
  function validateImportedSaveText(raw) {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.version || typeof parsed.coins !== "number" || !parsed.storage) throw new Error("bad_save_shape");
    if (parsed?.farmSchema > 91 || parsed?.version > window.GAME.version || parsed?.r90Rewards?.v > 1) throw new Error("newer_save");
    const migrated = window.migrate(parsed);
    if (!migrated || typeof migrated !== "object" || !migrated.version || !Array.isArray(migrated.plots) || !migrated.map || !Array.isArray(migrated.map.tiles)) throw new Error("bad_migrated_save");
    rehearseSave(migrated);
    return migrated;
  }
  async function exportSaveCode() {
    try {
      ensureSettings();
      state.lastSeenAt = now();
      window.save(state);
      const raw = localStorage.getItem(window.GAME.saveKey) || JSON.stringify(state);
      const portable = JSON.parse(raw);
      delete portable.r90Rewards;
      delete portable.adsRewarded;
      const code = encodeSaveText(JSON.stringify(portable));
      const box = $("saveCodeBox"); if (box) { box.value = code; box.focus(); box.select && box.select(); }
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        try { await navigator.clipboard.writeText(code); } catch (e) {}
      }
      setSaveStatus("存檔代碼好了，也幫你複製了。", true);
      return code;
    } catch (e) {
      setSaveStatus("匯出失敗，請稍後再試。", false);
      return null;
    }
  }
  function importSaveCode() {
    try {
      const box = $("saveCodeBox");
      const raw = decodeSaveText(box ? box.value : "");
      const migrated = validateImportedSaveText(raw);
      window.FarmRewards90?.prepareImport?.(migrated, state);
      const currentRaw = localStorage.getItem(window.GAME.saveKey);
      if (currentRaw) localStorage.setItem(backupSaveKey(), currentRaw);
      window.importPending?.(true);
      const saved = window.safeSave ? window.safeSave(migrated) : null;
      if (!saved || saved.ok === false) throw new Error("save_failed");
      Object.keys(state).forEach((k) => delete state[k]);
      Object.assign(state, migrated);
      window.FarmDecor90?.init?.(state);
      setSaveStatus("進度匯入好了，正在打開農場。", true);
      setTimeout(() => window.location.reload(), 80);
      return true;
    } catch (e) {
      window.importPending?.(false);
      setSaveStatus("匯入失敗，這串代碼讀不出來。你原本的農場沒有動到。", false);
      return false;
    }
  }
  function restoreBackupSave() {
    try {
      const raw = localStorage.getItem(backupSaveKey());
      if (!raw) throw new Error("no_backup");
      const migrated = validateImportedSaveText(raw);
      window.FarmRewards90?.prepareImport?.(migrated, state);
      const saved = window.safeSave ? window.safeSave(migrated) : null;
      if (!saved || saved.ok === false) throw new Error("save_failed");
      Object.keys(state).forEach((k) => delete state[k]);
      Object.assign(state, migrated);
      window.FarmDecor90?.init?.(state);
      setSaveStatus("備份還原好了，正在打開農場。", true);
      setTimeout(() => window.location.reload(), 80);
      return true;
    } catch (e) {
      setSaveStatus("還原失敗：找不到可用備份。", false);
      return false;
    }
  }
  function applyTextSize() {
    if (!state) return;
    const settings = ensureSettings();
    const size = settings.textSize || "medium";
    const root = document.documentElement;
    root.classList.toggle("text-small", size === "small");
    root.classList.toggle("text-medium", size === "medium");
    root.classList.toggle("text-large", size === "large");
    root.dataset.textSize = size;
  }
  function performanceInfo() {
    const tier = document.documentElement.dataset.performanceTier || "high";
    return {
      mode: ensureSettings().performanceMode,
      avgFps: perfAvgFps,
      autoLow: perfAutoLow,
      tier,
      history: perfEventHistory.slice(),
    };
  }
  function applyPerformanceMode() {
    if (!state) return;
    const settings = ensureSettings();
    const mode = settings.performanceMode || "auto";
    const low = mode === "low" || (mode === "auto" && perfAutoLow);
    document.documentElement.dataset.performanceMode = mode;
    document.documentElement.dataset.performanceTier = low ? "low" : "high";
    document.documentElement.classList.toggle("perf-low", low);
    const layer = $("weatherLayer");
    if (layer) layer.dataset.performanceTier = low ? "low" : "high";
  }
  function isLowPerformanceTier() {
    return document.documentElement.dataset.performanceTier === "low";
  }
  function startPerformanceMonitor() {
    if (perfMonitorStarted) return;
    perfMonitorStarted = true;
    applyPerformanceMode();
    if (typeof requestAnimationFrame !== "function") return;
    const perf = (typeof performance !== "undefined" && performance.now) ? performance : { now: () => now() };
    let last = perf.now();
    const frame = (ts) => {
      const t = typeof ts === "number" ? ts : perf.now();
      if (document.hidden || perfNeedsBaseline) {
        last = t;
        perfNeedsBaseline = false;
        requestAnimationFrame(frame);
        return;
      }
      const dt = Math.max(1, t - last);
      last = t;
      const fps = Math.min(120, 1000 / dt);
      perfAvgFps = perfAvgFps * 0.92 + fps * 0.08;
      const mode = state ? ensureSettings().performanceMode : "auto";
      if (mode === "auto") {
        if (perfAvgFps < 45) { perfLowFrames++; perfStableFrames = 0; }
        else if (perfAvgFps > 53) { perfStableFrames++; perfLowFrames = 0; }
        else { perfLowFrames = 0; perfStableFrames = 0; }
        if (!perfAutoLow && perfLowFrames >= 30) {
          perfAutoLow = true;
          const reason = "auto-low " + Math.round(perfAvgFps);
          applyPerformanceMode();
          recordPerformanceEvent("downgrade", reason);
          renderSettingsPanel();
        }
        if (perfAutoLow && perfStableFrames >= 120) {
          perfAutoLow = false;
          const reason = "auto-high " + Math.round(perfAvgFps);
          applyPerformanceMode();
          recordPerformanceEvent("restore", reason);
          renderSettingsPanel();
        }
      } else if (perfAutoLow || perfLowFrames || perfStableFrames) {
        perfAutoLow = false; perfLowFrames = 0; perfStableFrames = 0; applyPerformanceMode();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  function compactOfflineSummary(summary) {
    const forageCount = summary.forageReadyCount || (summary.forageReady || []).length || 0;
    return {
      recordedAt: now(),
      offlineMs: summary.offlineMs || 0,
      cappedFromMs: summary.cappedFromMs || 0,
      minutes: Math.max(5, Math.round((summary.offlineMs || 0) / 60000)),
      coins: summary.coins || 0,
      xp: summary.xp || 0,
      readyPlots: summary.readyPlots || 0,
      forageReadyCount: forageCount,
      perCrop: Object.assign({}, summary.perCrop || {}),
      pendingCrops: Object.assign({}, summary.pendingCrops || {}),
      products: Object.assign({}, summary.products || {}),
      replanted: summary.replanted || 0,
      lost: summary.lost || 0,
      seasonsAdvanced: summary.seasonsAdvanced || 0,
      seasonsReached: (summary.seasonsReached || []).slice(0, 8),
      skippedSeasonEvents: (summary.skippedSeasonEvents || []).slice(0, 8),
    };
  }
  function recordOfflineSummary(summary) {
    if (!state || !summary || summary.offlineMs < OFFLINE_SUMMARY_MIN_MS) return false;
    state.lastOfflineSummary = compactOfflineSummary(summary);
    return true;
  }
  function offlineReviewHtml(summary) {
    if (!summary) {
      return `<div class="offline-review" data-audit="offline-review">
        <div class="offline-review-title">最近一次離線回顧</div>
        <div class="offline-review-body" data-audit="offline-review-empty">還沒有離開過農場的紀錄。</div>
      </div>`;
    }
    const forageCount = summary.forageReadyCount || 0;
    const lines = [
      `離開 ${Math.round((summary.cappedFromMs||summary.offlineMs)/60000)} 分鐘，結算 ${summary.minutes} 分鐘`,
      `金幣變化 ${summary.coins>0?"+":""}${summary.coins||0} 金`,
      `田裡待收 ${summary.readyPlots || 0} 畦`,
      `可以再採的地方 ${forageCount} 處`,
    ];
    const crops = Object.entries(summary.perCrop || {});
    if (crops.length) lines.push(`自動收成 ${crops.map(([cid, n]) => `${itemName(cid)}×${n}`).join("、")}`);
    const products = Object.entries(summary.products || {});
    if (products.length) lines.push(`動物產出 ${products.map(([pid, n]) => `${itemName(pid)}×${n}`).join("、")}`);
    if (summary.replanted > 0) lines.push(`幫手補種 ${summary.replanted} 次`);
    if (summary.lost > 0) lines.push(`倉庫滿了，${summary.lost} 份放不下`);
    if (summary.seasonsAdvanced > 0) lines.push(`季節推進 ${summary.seasonsAdvanced} 次`);
    if ((summary.skippedSeasonEvents || []).length) lines.push(`已結束節慶 ${summary.skippedSeasonEvents.length} 個`);
    return `<div class="offline-review" data-audit="offline-review">
      <div class="offline-review-title">最近一次離線回顧</div>
      <div class="offline-review-body" data-audit="offline-review-summary">${lines.map((line) => `<div>${escapeHtml(line)}</div>`).join("")}</div>
    </div>`;
  }
  function renderSettingsPanel() {
    const box = $("settingsList"); if (!box || !state) return;
    const settings = ensureSettings();
    box.innerHTML = [
      window.FarmWorld ? `<div class="setting-row farm-save-actions"><button type="button" class="btn ghost" id="settingGenderButton">切換主角（${state.gender === "m" ? "凱" : "米莉"}）</button><button type="button" class="btn ghost" id="settingResetButton">重置農場存檔</button></div>` : "",
      settingRowHtml("smartAssistant", "智慧農務助手", "在地圖角落顯示即時行動建議與一鍵前往。", settings.smartAssistant !== false),
      settingRowHtml("offlineSummary", "離線摘要", "離開超過 5 分鐘再回來，會告訴你這段時間長了什麼。", settings.offlineSummary !== false),
      settingRowHtml("soundEnabled", "音效", "農活、動物叫聲和按鈕聲。", settings.soundEnabled !== false),
      volumeSliderHtml("sound", "音效音量", settings.soundVolume, settings.soundEnabled !== false),
      settingRowHtml("musicEnabled", "配樂", "晚上和下雨時，農場會換一首曲子。", settings.musicEnabled !== false),
      volumeSliderHtml("music", "配樂音量", settings.musicVolume, settings.musicEnabled !== false),
      settingRowHtml("showDpad", "顯示方向鍵", "點地圖即可移動；需要方向鍵時再開啟顯示。", settings.showDpad === true),
      textSizeHtml(settings.textSize || "medium"),
      // 隱私選項直接可見，畫面、版本與離線回顧收在進階。
      settingsSeriesLinksHtml(),
      `<details class="settings-advanced" data-audit="settings-advanced"><summary>進階</summary>${performanceModeHtml(settings.performanceMode || "auto")}${appVersionHtml()}${offlineReviewHtml(state.lastOfflineSummary)}</details>`,
      `<details class="settings-advanced settings-save" data-audit="settings-save"><summary>存檔管理・匯出與匯入</summary>${saveManagerHtml()}</details>`,
    ].join("");
    box.querySelectorAll("[data-setting-key]").forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const key = btn.dataset.settingKey;
        ensureSettings();
        state.settings[key] = state.settings[key] === false; if (key === "showDpad") applyShowDpad();
        if (key === "smartAssistant" && state.settings.smartAssistant) state.settings.smartAssistantCollapsed = true;
        window.FarmAudio?.sync();
        playSound("ui_tap");
        renderSettingsPanel();
        renderSmartAssistant(true);
        scheduleSave();
      };
    });
    box.querySelectorAll(".setting-slider input[data-channel]").forEach((slider) => {
      const key = slider.dataset.channel + "Volume";
      const update = (preview) => {
        ensureSettings();
        state.settings[key] = clamp01(Number(slider.value) / 100, 0.55);
        const out = $(key + "Value");
        if (out) out.textContent = Math.round(state.settings[key] * 100) + "%";
        window.FarmAudio?.sync();
        if (preview && key === "soundVolume") playSound("ui_tap");
        scheduleSave();
      };
      slider.oninput = () => update(false);
      slider.onchange = () => update(true);
    });
    box.querySelectorAll("[data-text-size]").forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        ensureSettings();
        state.settings.textSize = btn.dataset.textSize || "medium";
        applyTextSize();
        renderSettingsPanel();
        scheduleSave();
      };
    });
    box.querySelectorAll("[data-performance-mode]").forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        ensureSettings();
        const beforeTier = document.documentElement.dataset.performanceTier || "high";
        const nextMode = btn.dataset.performanceMode || "auto";
        state.settings.performanceMode = nextMode;
        perfAutoLow = false; perfLowFrames = 0; perfStableFrames = 0;
        applyPerformanceMode();
        const afterTier = document.documentElement.dataset.performanceTier || "high";
        if (beforeTier !== afterTier) {
          recordPerformanceEvent(afterTier === "low" ? "downgrade" : "restore", "player-" + nextMode);
        }
        renderSettingsPanel();
        scheduleSave();
      };
    });
    const exportBtn = $("exportSaveBtn"); if (exportBtn) exportBtn.onclick = (ev) => { ev.stopPropagation(); exportSaveCode(); };
    const genderBtn = $("settingGenderButton"); if (genderBtn) genderBtn.onclick = () => { $("genderToggle").click(); renderSettingsPanel(); };
    const resetBtn = $("settingResetButton"); if (resetBtn) resetBtn.onclick = () => { $("resetBtn").click(); renderSettingsPanel(); };
    const importBtn = $("importSaveBtn"); if (importBtn) importBtn.onclick = (ev) => { ev.stopPropagation(); importSaveCode(); };
    const restoreBtn = $("restoreBackupBtn"); if (restoreBtn) restoreBtn.onclick = (ev) => { ev.stopPropagation(); restoreBackupSave(); };
  }
  function renderSmartAssistant(force) {
    const box = $("smartAssistant"); if (!box || !state || !G.farmActionSuggestions) return;
    const settings = ensureSettings();
    const enabled = settings.smartAssistant !== false;
    if (!enabled) {
      box.className = "smart-assistant hidden";
      box.innerHTML = "";
      lastAssistantSig = "off";
      return;
    }
    const collapsed = !!settings.smartAssistantCollapsed;
    const suggestions = G.farmActionSuggestions(state, now(), { limit: 3 });
    const primary = suggestions[0] || null;
    const assistantSkin = !primary ? "idle" : primary.priority >= 100 ? "alert" : "tip";
    const assistantStatus = assistantSkin === "alert" ? "有可立即處理的農務" : assistantSkin === "tip" ? "有一則農務建議" : "農場狀態安穩";
    const sig = [collapsed ? "c" : "o", assistantSkin].concat(suggestions.map((s) => [s.id, s.type, s.tileId, Math.round((s.valueScore || 0) * 10), s.reason].join(":"))).join("|");
    if (!force && sig === lastAssistantSig) return;
    lastAssistantSig = sig;
    box.className = "smart-assistant assistant-" + assistantSkin + (collapsed ? " collapsed" : "");
    box.dataset.assistantSkin = assistantSkin;
    const rows = suggestions.length ? suggestions.map((s, idx) => `
      <div class="sa-row" data-audit="assistant-row" data-rank="${idx + 1}" data-suggestion-id="${escapeHtml(s.id)}" data-suggestion-type="${escapeHtml(s.type)}" data-target-id="${escapeHtml(s.tileId)}" data-value-score="${escapeHtml(Math.round((s.valueScore || 0) * 10) / 10)}">
        <div>
          <div class="sa-title">${escapeHtml(s.title)}</div>
          <div class="sa-detail">${escapeHtml(s.detail || "")}</div>
          <div class="sa-reason" data-audit="assistant-reason">${escapeHtml(s.reason || "")}</div>
        </div>
        <button class="sa-go" data-audit="assistant-go" data-target-id="${escapeHtml(s.tileId)}" data-suggestion-type="${escapeHtml(s.type)}" aria-label="前往建議目標：${escapeHtml(s.title)}">${escapeHtml(s.actionLabel || "前往")}</button>
      </div>`).join("")
      : `<div class="sa-row" data-audit="assistant-empty"><div><div class="sa-title">目前沒有急件</div><div class="sa-detail">可以整理倉庫、探索地圖或等待作物成熟。</div></div></div>`;
    box.innerHTML = `
      <div class="sa-head">
        <span class="sa-skin sa-skin-${assistantSkin}" aria-hidden="true"></span>
        <span class="sa-copy"><b>智慧農務助手</b><small>${assistantStatus}</small></span>
        <button class="sa-icon-btn" data-audit="assistant-collapse" title="${collapsed ? "展開" : "收合"}" aria-label="${collapsed ? "展開智慧農務助手" : "收合智慧農務助手"}">${collapsed ? "展開" : "收合"}</button>
        <button class="sa-icon-btn" data-audit="assistant-close" title="關閉" aria-label="關閉智慧農務助手">×</button>
      </div>
      <div class="sa-list">${rows}</div>`;
    const collapse = box.querySelector('[data-audit="assistant-collapse"]');
    if (collapse) collapse.onclick = (ev) => {
      ev.stopPropagation();
      ensureSettings();
      state.settings.smartAssistantCollapsed = !state.settings.smartAssistantCollapsed;
      scheduleSave();
      renderSmartAssistant(true);
    };
    const close = box.querySelector('[data-audit="assistant-close"]');
    if (close) close.onclick = (ev) => {
      ev.stopPropagation();
      ensureSettings();
      state.settings.smartAssistant = false;
      scheduleSave();
      renderSmartAssistant(true);
      renderSettingsPanel();
    };
    box.querySelectorAll(".sa-go").forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        focusCameraOnTile(btn.dataset.targetId);
      };
    });
  }
  function renderStory() {
    const box = $("storyPanel"); if (!box) return;
    if (G.syncStoryProgress) G.syncStoryProgress(state);
    const cur = G.currentQuest(state);
    const completed = (state.story && state.story.completed) || {};
    const doneCount = QUEST_ORDER.filter((id) => completed[id]).length;
    const donePct = Math.round(doneCount / QUEST_ORDER.length * 100);
    const ch1Done = doneCount >= QUEST_ORDER.length;
    const ch2Done = CHAPTER2_ORDER.filter((id) => completed[id]).length;
    const ch2Pct = Math.round(ch2Done / CHAPTER2_ORDER.length * 100);
    const ch2AllDone = ch2Done >= CHAPTER2_ORDER.length;
    const ch3Done = CHAPTER3_ORDER.filter((id) => completed[id]).length;
    const ch3Pct = Math.round(ch3Done / CHAPTER3_ORDER.length * 100);
    const ch3AllDone = ch3Done >= CHAPTER3_ORDER.length;
    const ch4Done = CHAPTER4_ORDER.filter((id) => completed[id]).length;
    const ch4Pct = Math.round(ch4Done / CHAPTER4_ORDER.length * 100);
    const ch4AllDone = ch4Done >= CHAPTER4_ORDER.length;
    const mail = state.mail || {};
    const mailRead = mail.read || {};
    const letterDone = CHAPTER5_LETTER_ORDER.filter((id) => mailRead[id]).length;
    const letterPct = CHAPTER5_LETTER_ORDER.length ? Math.round(letterDone / CHAPTER5_LETTER_ORDER.length * 100) : 0;
    const ch5AllDone = CHAPTER5_LETTER_ORDER.length > 0 && letterDone >= CHAPTER5_LETTER_ORDER.length && !!mail.replied;
    const kicker = doneCount === 0 ? "序章" : ch5AllDone ? "第五章" : ch4AllDone ? "第五章" : ch3AllDone ? "第四章" : ch2AllDone ? "第三章" : ch1Done ? "第二章" : "第一章";
    const title = cur ? cur.title : "陽光農場的新篇章";
    const copy = cur ? cur.desc
      : "農場重新熱鬧了起來。東林已通，繼續照顧田地與動物，把收穫留進鄰居的餐籃。";
    const quests = compactRowsHtml("story-main", currentQuestFirst(QUEST_ORDER, cur).map((id) => questRow(id, completed, cur)), 4);
    const adventureSummary = window.AdventureAPI && window.AdventureAPI.summary ? window.AdventureAPI.summary(state, now()) : null;
    const adventureChapter = adventureSummary && adventureSummary.currentQuest
      ? adventureSummary.chapters.find((row) => row.number === adventureSummary.currentQuest.chapter)
      : adventureSummary && adventureSummary.chapters ? adventureSummary.chapters[adventureSummary.chapters.length - 1] : null;
    const adventureProgressHtml = adventureChapter
      ? `<div class="story-progress r55-adventure-progress" data-audit="story-chapter-progress"><div class="story-progress-head"><span>第 ${adventureChapter.number} 章已交付</span><b>${adventureChapter.claimed}/${adventureChapter.total}</b></div></div>`
      : "";
    // 第二章：序章 6/6 後才顯示，獨立完成度（不影響主面板 0/6 讀值）
    const ch2Html = ch1Done ? `
      <div class="chapter2">
        <div class="story-kicker">第二章 · 世界可探索</div>
        <div class="story-progress chapter2-progress" data-progress2="${ch2Done}/${CHAPTER2_ORDER.length}">
          <div class="story-progress-head"><span>探索完成度</span><b>${ch2Done}/${CHAPTER2_ORDER.length}</b></div>
          <div class="story-progress-track"><i style="width:${ch2Pct}%"></i></div>
        </div>
        <div class="quest-list">${compactRowsHtml("story-ch2", currentQuestFirst(CHAPTER2_ORDER, cur).map((id) => questRow(id, completed, cur)), 3)}</div>
      </div>` : "";
    // 第三章：第二章 2/2 後才顯示，獨立完成度（Stage 7 動物照護）
    const ch3Html = ch2AllDone ? `
      <div class="chapter2 chapter3">
        <div class="story-kicker">第三章 · 動物照護</div>
        <div class="story-progress chapter3-progress" data-progress3="${ch3Done}/${CHAPTER3_ORDER.length}">
          <div class="story-progress-head"><span>照護完成度</span><b>${ch3Done}/${CHAPTER3_ORDER.length}</b></div>
          <div class="story-progress-track"><i style="width:${ch3Pct}%"></i></div>
        </div>
        <div class="quest-list">${compactRowsHtml("story-ch3", currentQuestFirst(CHAPTER3_ORDER, cur).map((id) => questRow(id, completed, cur)), 3)}</div>
      </div>` : "";
    const ch4Html = ch3AllDone ? `
      <div class="chapter2 chapter4">
        <div class="story-kicker">第四章 · 四季物產</div>
        <div class="story-progress chapter4-progress" data-progress4="${ch4Done}/${CHAPTER4_ORDER.length}">
          <div class="story-progress-head"><span>四季完成度</span><b>${ch4Done}/${CHAPTER4_ORDER.length}</b></div>
          <div class="story-progress-track"><i style="width:${ch4Pct}%"></i></div>
        </div>
        <div class="quest-list">${compactRowsHtml("story-ch4", currentQuestFirst(CHAPTER4_ORDER, cur).map((id) => questRow(id, completed, cur)), 3)}</div>
      </div>` : "";
    const letterRows = chapter5Letters().map((l) => {
      const unlocked = !!((mail.unlocked || {})[l.id]);
      const read = !!mailRead[l.id];
      return `<div class="quest ${read ? "done" : ""} ${unlocked && !read ? "active" : ""}">
        <span class="qmark">${read ? px("check") : unlocked ? px("letter") : px("lock")}</span>
        <span class="qtext"><span>${escapeHtml(l.title)}</span><em>${unlocked ? (read ? "已讀" : "新信") : "未送達"}</em></span></div>`;
    }).join("");
    const ch5Html = ch4AllDone ? `
      <div class="chapter2 chapter5">
        <div class="story-kicker">第五章 · 祖母的季節信箋</div>
        <div class="story-progress chapter5-progress" data-progress5="${letterDone}/${CHAPTER5_LETTER_ORDER.length}">
          <div class="story-progress-head"><span>信箋完成度</span><b>${letterDone}/${CHAPTER5_LETTER_ORDER.length}${mail.replied ? "・已回信" : ""}</b></div>
          <div class="story-progress-track"><i style="width:${letterPct}%"></i></div>
        </div>
        <div class="quest-list">${compactRowsHtml("story-ch5", chapter5Letters().map((l) => {
          const unlocked = !!((mail.unlocked || {})[l.id]);
          const read = !!mailRead[l.id];
          return `<div class="quest ${read ? "done" : ""} ${unlocked && !read ? "active" : ""}">
            <span class="qmark">${px(read ? "check" : unlocked ? "mailbox" : "lock")}</span>
            <span class="qtext"><span>${escapeHtml(l.title)}</span><em>${unlocked ? (read ? "已讀" : "未讀") : "未解鎖"}</em></span></div>`;
        }), 3)}</div>
        <button type="button" class="btn ghost small story-mail-btn" id="openLettersFromStory">打開信箱</button>
      </div>` : "";
    const activeQuestHtml = cur ? `<div class="quest active story-current" data-audit="story-current"><span class="qmark">${px("flag")}</span><span class="qtext"><span>${escapeHtml(cur.title)}</span><em>${questStepProgress(cur.id, completed).done}/${questStepProgress(cur.id, completed).total}</em></span></div><button type="button" class="btn buy small story-next-go" data-audit="story-next-go">前往下一段劇情</button>` : "";
    box.innerHTML = `<div class="story-card">
      <div class="story-kicker">${kicker}</div>
      <div class="story-title">${title}</div>
      <div class="story-copy">${copy}</div>
      ${adventureProgressHtml}
      ${activeQuestHtml}
      <div class="story-progress" data-progress="${doneCount}/${QUEST_ORDER.length}">
        <div class="story-progress-head"><span>任務完成度</span><b>${doneCount}/${QUEST_ORDER.length}</b></div>
        <div class="story-progress-track"><i style="width:${donePct}%"></i></div>
      </div>
      <div class="quest-list">${quests}</div>
      ${ch2Html}
      ${ch3Html}
      ${ch4Html}
      ${ch5Html}
      ${cur ? `<div class="quest-hint">${px("flag")} ${cur.desc}　地圖上的 <b>金色箭頭</b> 會指向目標。${cur.id === "repair_bridge" ? bridgeMaterialRowsHtml(false) : ""}${cur.id === "collect_east_forage" ? forageRowsHtml(false) : ""}</div>` : ""}
      ${dialogueLogHtml()}
    </div>`;
    const openMail = $("openLettersFromStory");
    if (openMail) openMail.onclick = openLettersModal;
    const nextStory = box.querySelector(".story-next-go");
    if (nextStory) nextStory.onclick = () => { const target = G.questMarkerTile && G.questMarkerTile(state, now()); if (target) focusCameraOnTile(target); };
    bindListMore(box, renderStory);
  }
  // Stage 6：側欄對話記錄（走近 NPC 交談後累積）
  function dialogueLogHtml() {
    const log = (state.story && state.story.dialogueLog) || [];
    if (!log.length) return "";
    const rows = log.slice(-8).reverse().map((e) =>
      `<div class="dlg-row"><span class="dlg-name">${escapeHtml(e.name)}</span><span class="dlg-line">${escapeHtml(e.line)}</span></div>`).join("");
    return `<div class="dialogue-log"><div class="story-kicker">${px("talk")}對話記錄</div>${rows}</div>`;
  }

  // Stage 11：農場圖鑑——唯讀彙總層，畫面只是把 G.journalSummary() 的資料換個角度顯示，
  // 不在這裡重新判斷任何「有沒有發現」，一律照 journalSummary 給的 discovered/unlocked/met 顯示。
  function renderJournal() {
    const box = $("journalPanel"); if (!box) return;
    const j = G.journalSummary(state, now());
    const item = (discovered, html, category, id) =>
      `<button type="button" class="journal-item ${discovered ? "found" : "undiscovered"}" data-audit="journal-item" data-category="${category}" data-journal-id="${id || ""}" data-discovered="${discovered}">${html}</button>`;
    const head = (label, key) => {
      const c = j.completion && j.completion[key];
      return `<div class="story-kicker">${label}${c ? ` <span class="journal-pct" data-audit="journal-completion" data-category="${key}">${c.done}/${c.total} · ${c.pct}%</span>` : ""}</div>`;
    };
    const findEntry = (category, id) => {
      const map = { crop: j.crops, product: j.products, forage: j.forage, collectible: j.collectibles };
      return ((map[category] || []).find((x) => x.id === id)) || null;
    };
    const detailHtml = () => {
      if (!journalDetailSelection) return `<div class="journal-detail muted" data-audit="journal-detail">點作物或採集物查看來源、季節、用途與首次發現時間。</div>`;
      const entry = findEntry(journalDetailSelection.category, journalDetailSelection.id);
      if (!entry) return "";
      const discovered = entry.discovered !== false && entry.unlocked !== false;
      if (journalDetailSelection.category === "collectible") {
        return `<div class="journal-detail" data-audit="journal-detail" data-category="collectible" data-discovered="${entry.unlocked}">
          <div class="jd-title">${entry.unlocked ? px(entry.icon) + " " + entry.name : px("unknown") + " 還沒拿到"}</div>
          <div class="jd-row"><b>來源</b><span>${entry.source}</span></div>
          <div class="jd-row"><b>用途</b><span>純收藏，不產生收益</span></div>
          <div class="jd-note">${entry.unlocked ? entry.desc : "先完成對應探索。"} </div>
        </div>`;
      }
      if (!discovered) {
        return `<div class="journal-detail undiscovered" data-audit="journal-detail" data-category="${journalDetailSelection.category}" data-discovered="false">
          <div class="jd-title">${px("unknown")} 還沒發現</div>
          <div class="jd-row"><b>來源提示</b><span>${entry.sourceHint || "繼續探索農場"}</span></div>
        </div>`;
      }
      return `<div class="journal-detail" data-audit="journal-detail" data-category="${journalDetailSelection.category}" data-discovered="true">
        <div class="jd-title">${px(entry.icon)} ${entry.name}</div>
        <div class="jd-row"><b>來源</b><span>${entry.source || entry.sourceHint || "農場"}</span></div>
        <div class="jd-row"><b>季節</b><span>${entry.season || "全年"}</span></div>
        <div class="jd-row"><b>用途</b><span>${(entry.usage || []).join("／") || "收藏"}</span></div>
        ${entry.lightTrait && entry.lightTrait.id !== "neutral" ? `<div class="jd-row r75a-journal-light"><b>喜歡的光</b><span>${px(entry.lightTrait.icon)}${escapeHtml(entry.lightTrait.name + "：" + entry.lightTrait.text)}</span></div>` : ""}
        ${entry.flavor ? `<div class="jd-row jd-flavor" data-audit="journal-flavor"><b>手札</b><span>${entry.flavor}</span></div>` : ""}
        <div class="jd-row"><b>首次發現</b><span data-audit="journal-first-seen">${fmtDate(entry.firstDiscoveredAt)}</span></div>
      </div>`;
    };
    const cropRows = compactRowsHtml("journal-crops", j.crops.map((c) => {
      if (!c.unlocked) return item(false, px("lock") + " 還沒解鎖", "crop", c.id);
      if (!c.discovered) return item(false, px("unknown") + " 還沒種過", "crop", c.id);
      return item(true, `${px(c.icon)} ${c.name}`, "crop", c.id);
    }), 5);
    const productRows = compactRowsHtml("journal-products", j.products.map((p) =>
      item(p.discovered, p.discovered ? `${px(p.icon)} ${p.name}` : px("unknown") + " 還沒拿到", "product", p.id)), 5);
    const forageRows = compactRowsHtml("journal-forage", (j.forage || []).map((f) =>
      item(f.discovered, f.discovered ? `${px(f.icon)} ${f.name}${f.season ? "・" + f.season : ""}` : px("unknown") + " 還沒採過", "forage", f.id)), 5);
    const npcMetCount = j.npcs.filter((n) => n.met).length;
    const npcRows = compactRowsHtml("journal-npcs", j.npcs.map((n) => item(n.met,
      n.met ? `${px("talk")} ${n.name}・${n.title}${n.requestsCompleted > 0 ? "・已完成 " + n.requestsCompleted + " 次委託" : ""}${n.sideQuest && n.sideQuest.completed ? "・支線完成" : ""}` : px("unknown") + " 還沒見過面", "npc", n.id)), 5);
    // discovered 要用 everGood||everHappy，不能只看 everHappy——不然「曾達良好」的文字
    // 顯示了，但 CSS class/data-discovered 卻標成 undiscovered，兩者互相矛盾
    const animalRows = compactRowsHtml("journal-animals", j.animals.map((a) => item(a.everGood || a.everHappy,
      `${px(a.everHappy || a.everGood ? "heart" : "heart_empty")} ${a.name}${a.everHappy ? "・曾達開心" : a.everGood ? "・曾達良好" : "・尚未達標"}`, "animal", a.id)), 5);
    const achRows = compactRowsHtml("journal-achievements", j.achievements.map((a) => item(a.unlocked,
      a.unlocked ? `${px(a.icon)} ${a.name}` : px("lock") + " 還沒達成", "achievement", a.id)), 5);
    const collectibleRows = compactRowsHtml("journal-collectibles", (j.collectibles || []).map((c) => item(c.unlocked,
      c.unlocked ? `${px(c.icon)} ${c.name}` : px("unknown") + " 還沒拿到", "collectible", c.id)), 5);
    const grandmaLetterRows = compactRowsHtml("journal-grandma-letters", (j.grandmaLetters || []).map((l) => item(l.read, l.read ? `${px("letter")} ${l.title}・已收進手記` : l.unlocked ? `${px("mailbox")} ${l.title}・還沒讀` : px("lock") + " 祖母的信・還沒寄到", "grandma-letter", l.id)), 5);
    const npcSideRows = compactRowsHtml("journal-npc-sidequests", j.npcs.map((n) => {
      const sq = n.sideQuest;
      const lore = sq && sq.loreUnlocked ? `<span class="sq-lore">・${sq.lore}</span>` : "";
      return item(!!(sq && sq.completed), sq ? `${px(sq.completed ? "check" : sq.status === "active" ? "flag" : sq.status === "available" ? "mailbox" : "lock")} ${n.name}・${sq.chainTitle || sq.title} ${sq.completedSteps}/${sq.totalSteps}${lore}` : px("unknown") + " 還沒有要幫忙的事", "npc-sidequest", n.id);
    }), 5);
    const chapterLine = (label, ch) => ch.unlocked
      ? `<div>${label} ${ch.done}/${ch.total}${ch.replied ? "・已回信" : ""}</div>`
      : `<div>${px("lock")} ${label}還沒開始</div>`;
    box.innerHTML = `<div class="story-card journal-card">
      <div class="story-kicker">章節完成度</div>
      <div class="journal-chapters">
        ${chapterLine("第一章", j.chapters.chapter1)}
        ${chapterLine("第二章", j.chapters.chapter2)}
        ${chapterLine("第三章", j.chapters.chapter3)}
        ${chapterLine("第四章", j.chapters.chapter4)}
        ${chapterLine("第五章", j.chapters.chapter5)}
      </div>
      ${detailHtml()}
      ${head(px("crop_wheat") + "作物圖鑑", "crops")}<div class="journal-grid">${cropRows}</div>
      ${head(px("item_egg") + "動物送的東西", "products")}<div class="journal-grid">${productRows}</div>
      ${head(px("pine") + "東林採集", "forage")}<div class="journal-grid" data-audit="journal-forage">${forageRows}</div>
      ${head(px("talk") + "鎮民名錄（" + npcMetCount + "/" + j.npcs.length + "）", "npcs")}<div class="journal-grid">${npcRows}</div>
      ${head(px("mailbox") + "鎮民拜託的事", "npcSideQuests")}<div class="journal-grid">${npcSideRows}</div>
      ${head(px("heart") + "跟動物有多熟", "animals")}<div class="journal-grid">${animalRows}</div>
      ${head(px("signpost") + "走過的地方", "world")}
      <div class="journal-grid">
        ${item(j.world.bridgeRepaired, j.world.bridgeRepaired ? px("check") + " 東橋修好了" : px("lock") + " 東橋還斷著", "world", "bridge")}
        ${item(j.world.eastClearingClaimed, j.world.eastClearingClaimed ? px("check") + " 東林空地走過了" : px("lock") + " 東林空地還沒去過", "world", "east_clearing")}
        ${item(j.world.eastDeepUnlocked, j.world.eastDeepUnlocked ? px("check") + " 東林深處的小路開了" : px("lock") + " 東林深處還進不去", "world", "east_deep")}
      </div>
      ${head(px("scroll") + "收藏品", "collectibles")}<div class="journal-grid" data-audit="journal-collectibles">${collectibleRows}</div>
      ${head(px("letter") + "祖母的信", "grandmaLetters")}<div class="journal-grid" data-audit="journal-grandma-letters">${grandmaLetterRows}</div>
      ${head(px("trophy") + "成就", "achievements")}
      <div class="journal-grid">${achRows}</div>
    </div>`;
    box.querySelectorAll("[data-journal-id]").forEach((el) => {
      const cat = el.dataset.category;
      if (!["crop", "product", "forage", "collectible"].includes(cat)) return;
      el.addEventListener("click", () => {
        journalDetailSelection = { category: cat, id: el.dataset.journalId };
        renderJournal();
      });
    });
    bindListMore(box, renderJournal);
  }

  // ====================================================================
  // 地圖 / 障礙 / 建築 / 動物 UI
  // ====================================================================
  // ===== v3 frame 對應 =====
  const STAGE_NAME = ["seed", "sprout", "young", "mature", "ready"];
  // 遊戲建築 type → 圖集裡的格子
  const BUILDING_FRAME = { chickenCoop: "chicken_coop", barn: "barn", compostHeap: "compost_heap", festival_stall: "shop", memory_garden: "flower_bed" };
  /* 筒倉、鴨舍、溫室、蜂箱有自己的圖，不再借用木箱和堆肥場。 */
  const BUILDING_ART = { silo: "silo", duckPen: "duck_pen", greenhouse: "greenhouse", beeBox: "bee_box" };
  const BUILDING_SHEET = { festival_stall: "buildings", memory_garden: "structures" };
  // 障礙 → props frame（同名）
  const OBSTACLE_FRAME = { rock: "rock", stump: "stump", bush: "bush" };
  // ===== Stage 4：像素世界 + camera + 分層 y-sort 渲染器 =====
  const BASE_TILE = window.TILE_PX || 48;
  const MIN_READABLE_TILE = 14;
  const MAX_FIT_TILE = 72;
  const FIT_OVERFLOW_GUTTER = 24;
  let TILE = BASE_TILE;
  let worldEl = null, groundEl = null;
  const obStatic = [], obDyn = [];   // 物件層 sprite（靜態：建築/障礙/站點；動態：作物/動物/狀態）
  const canopyDecor = [];
  let canopySignature = '';
  const pxv = (n) => n + "px";

  function mapViewMode() {
    const settings = ensureSettings();
    return settings.mapViewMode === "natural" ? "natural" : "fit";
  }
  function fitTileForScene(scene) {
    if (!scene || !state || !state.map) return BASE_TILE;
    const vw = Math.max(1, (scene.clientWidth || scene.getBoundingClientRect().width || 1) - FIT_OVERFLOW_GUTTER);
    const vh = Math.max(1, (scene.clientHeight || scene.getBoundingClientRect().height || 1) - FIT_OVERFLOW_GUTTER - (window.innerWidth >= 1100 && window.innerHeight <= 660 ? 24 : 0));
    const raw = Math.min(vw / state.map.width, vh / state.map.height);
    if (!Number.isFinite(raw) || raw <= 0) return BASE_TILE;
    return Math.max(10, Math.min(MAX_FIT_TILE, Math.floor(raw)));
  }
  function syncMapModeUi(fitTile) {
    const scene = $("mapScene");
    const btn = $("mapFitToggle");
    const mode = mapViewMode();
    if (scene) {
      scene.dataset.mapMode = mode;
      scene.dataset.fitTile = mode === "fit" && fitTile < MIN_READABLE_TILE ? "tiny" : "ok";
      scene.style.setProperty("--map-tile-px", pxv(TILE));
    }
    if (btn) {
      const natural = mode === "natural";
      btn.textContent = natural ? "縮放看整張地圖" : "用原尺寸逛地圖";
      btn.title = natural ? "切換為整張地圖完整顯示" : "切換為原尺寸場景內捲動";
      if (btn.setAttribute) {
        btn.setAttribute("aria-pressed", natural ? "true" : "false");
        btn.setAttribute("aria-label", btn.title);
      }
    }
  }
  function applyMapViewSizing(force) {
    const scene = $("mapScene");
    if (!scene || !state || !state.map) return false;
    const mode = mapViewMode();
    const fitTile = fitTileForScene(scene);
    const naturalTile = window.FarmWorld ? Math.ceil(Math.max(64, scene.clientHeight / state.map.height, scene.clientWidth / 18) / 8) * 8 : BASE_TILE;
    const nextTile = mode === "natural" ? naturalTile : fitTile;
    const sig = [mode, nextTile, scene.clientWidth, scene.clientHeight].join("|");
    const changed = force || nextTile !== TILE || sig !== lastMapFitSig;
    TILE = nextTile;
    lastMapFitSig = sig;
    syncMapModeUi(fitTile);
    return changed;
  }
  function rebuildMapForView() {
    applyMapViewSizing(true);
    buildMap();
    updateMap(now());
    positionPlayer(false);
  }
  function toggleMapViewMode() {
    ensureSettings();
    state.settings.mapViewMode = mapViewMode() === "natural" ? "fit" : "natural";
    lastMapFitSig = "";
    rebuildMapForView();
    scheduleSave();
  }

  function buildMap() { buildScene(); }          // 相容舊呼叫名
  function buildScene() {
    const scene = $("mapScene"); if (!scene) return;
    worldEl = $("mapWorld"); groundEl = $("groundLayer");
    if (!worldEl || !groundEl) return;
    applyMapViewSizing(false);
    const W = state.map.width * TILE, H = state.map.height * TILE;
    scene.style.setProperty("--map-world-width", pxv(W));
    scene.style.setProperty("--map-world-height", pxv(H));
    worldEl.style.width = pxv(W); worldEl.style.height = pxv(H);
    groundEl.style.width = pxv(W); groundEl.style.height = pxv(H);
    scene.style.setProperty("--tile-size",pxv(TILE));
    groundEl.innerHTML = ""; tileEls.length = 0;
    for(const [gx,gy] of [[-1.8,-2.8],[5.3,.4]]){
      const garden=document.createElement('div');garden.className='farm-garden';garden.ariaHidden='true';
      Object.assign(garden.style,{left:pxv(gx*TILE),top:pxv(gy*TILE),width:pxv(9.5*TILE),height:pxv(9.5*TILE)});
      groundEl.appendChild(garden);
    }
    for (const tile of state.map.tiles) {
      const el = document.createElement("div");
      el.className = "gtile " + tile.terrain + (tile.plotIndex != null ? " farm-plot" : "");
      el.dataset.tileId = tile.id;
      el.dataset.audit = "ground-tile"; el.dataset.terrain = tile.terrain;
      el.dataset.garden=String(tile.x<8 && tile.y<7);
      el.style.left = pxv(tile.x * TILE); el.style.top = pxv(tile.y * TILE);
      el.style.width = pxv(TILE); el.style.height = pxv(TILE);
      el.addEventListener("pointerdown", (ev) => {
        if (!ev.pointerType) return;
        lastMapPointer = { pointerType: ev.pointerType, tileId: tile.id, at: now() };
      }, { passive: true });
      el.addEventListener("touchend", () => { lastTouchMapAt = now(); }, { passive: true });
      el.addEventListener("click", (ev) => handleMapClick(tile.id, mapActivationType(ev, tile.id)));
      groundEl.appendChild(el);
      tileEls.push({ el, tileId: tile.id });
    }
    paintGround();
    buildStaticObjects();
    document.documentElement.style.setProperty("--move-ms", window.MOVE_MS + "ms");
    updateMap(now());
    positionPlayer(false);
  }
  // 地面 terrain 圖（含 wet/locked/sel class）
  function paintGround() {
    if (!atlasReady) return;
    const active = G.activePlotCount(state);
    for (const cell of tileEls) {
      const tile = G.getTileById(state, cell.tileId);
      const plot = tile.plotIndex != null ? state.plots[tile.plotIndex] : null;
      const prog = plot && plot.cropId ? G.getCropProgress(state, plot, now()) : null;
      const locked = tile.plotIndex != null && tile.plotIndex >= active;
      const lockedArea = (tile.region === "east" && !(state.flags && state.flags.bridgeRepaired))
        || (tile.region === "east_deep" && !(state.flags && state.flags.eastDeepUnlocked)); // 東林/深處封鎖區
      let cls = "gtile " + tile.terrain;
      if (tile.plotIndex != null) cls += " farm-plot";
      if (locked) cls += " locked";
      if (lockedArea) cls += " locked-area";
      if (prog && prog.wet && !prog.ready) cls += " wet";
      if (tile.plotIndex != null && !locked) cls += " state-" + (!plot || !plot.cropId ? "empty" : prog.ready ? "ready" : prog.wet ? "watered" : prog.stage <= 0 ? "seeded" : "growing");
      if (cell.tileId === selectedTileId) cls += " sel";
      if (pendingTouchFarmAction && cell.tileId === pendingTouchFarmAction.tileId) cls += " touch-pending";
      const buildable = currentTool() === "build" && !!state.interaction.buildType && G.canBuildOn(state, tile);
      if (buildable) cls += " build-target";
      const kind = lockedArea ? "locked-area" : "";
      const frame = terrainFrame(tile, prog);
      const bankSides = tile.terrain === "water" ? edgeSidesFor(tile) : [];
      // A turn shares two full road edges. Feather the missing diagonal only, so no grid appears on straight roads.
      if (tile.terrain === "path") {
        const edges = edgeSidesFor(tile);
        cell.el.dataset.verge = edges.join("");
        const masks = [];
        for (const side of edges) {
          const origin = {n:"bottom",s:"top",e:"left",w:"right"}[side];
          masks.push("linear-gradient(to "+origin+",transparent,#000 36%)");
        }
        for (const ns of ["n","s"]) for (const ew of ["e","w"]) {
          if (edges.includes(ns) || edges.includes(ew)) continue;
          if (terrainKind(G.getTileXY(state, tile.x+DIR4[ew][0], tile.y+DIR4[ns][1])) === "path") continue;
          const corner = (ns==="n"?"top":"bottom")+" "+(ew==="e"?"right":"left");
          masks.push("radial-gradient(circle farthest-side at "+corner+",transparent,#000 36%)");
        }
        cell.el.style.setProperty("--snow-verge",masks.join(",") || "none");
      } else {
        delete cell.el.dataset.verge;
        cell.el.style.removeProperty("--snow-verge");
      }
      if (bankSides.length) cls += bankSides.map((d) => " bank-" + d).join("");
      const sig = cls + "|" + kind + "|" + frame;
      if (cell.groundSig === sig) continue;
      cell.groundSig = sig;
      cell.el.className = cls;
      cell.el.dataset.kind = kind;
      if (tile.terrain === "water") { cell.el.dataset.bank = bankSides.join(""); const mud = "rgba(133,102,62,.92)", grassEdge = "rgba(104,148,74,.88)", stone = "rgba(146,138,118,.85)"; const shadows = []; if (bankSides.includes("n")) shadows.push("inset 0 3px 0 " + stone, "inset 0 9px 0 " + mud, "inset 0 13px 0 " + grassEdge); if (bankSides.includes("s")) shadows.push("inset 0 -3px 0 " + stone, "inset 0 -9px 0 " + mud, "inset 0 -13px 0 " + grassEdge); if (bankSides.includes("w")) shadows.push("inset 3px 0 0 " + stone, "inset 9px 0 0 " + mud, "inset 13px 0 0 " + grassEdge); if (bankSides.includes("e")) shadows.push("inset -3px 0 0 " + stone, "inset -9px 0 0 " + mud, "inset -13px 0 0 " + grassEdge); shadows.push("inset 0 0 16px rgba(18,66,102,.38)"); cell.el.style.boxShadow = shadows.join(", "); }
      cell.el.dataset.buildable = buildable ? "true" : "false";
      cell.el.style.outline = buildable ? "2px dashed #fff1a8" : "";
      cell.el.style.outlineOffset = buildable ? "-3px" : "";
      cell.el.dataset.plotState = tile.plotIndex == null || locked ? "" : (!plot || !plot.cropId ? "empty" : prog.ready ? "ready" : prog.wet ? "watered" : prog.stage <= 0 ? "seeded" : "growing");
      window.Atlas.applyTo(cell.el, "terrain", frame);
    }
  }
  // 以「像素中心 + 腳底 baseline」放一個物件 sprite；依 frame 真實長寬比，z=baseline 做遮擋
  // kind：穩定稽核標籤（crop/animal/structure/obstacle/station），對外掛 data-* 屬性
  function addObjectPx(arr, sheet, frame, cx, baselineY, wPx, cls, zAdjust, kind) {
    if (!worldEl) return null;
    const f = atlasReady ? window.Atlas.getFrame(sheet, frame) : null;
    const ratio = f ? (f.h / f.w) : 1;
    const w = wPx, h = wPx * ratio;
    const el = document.createElement("div");
    el.className = "ob " + (cls || "");
    el.dataset.audit = "object"; el.dataset.kind = kind || "object";
    el.dataset.sheet = sheet; el.dataset.frame = frame;
    el.style.left = pxv(Math.round(cx - w / 2)); el.style.top = pxv(Math.round(baselineY - h));
    el.style.width = pxv(w); el.style.height = pxv(h);
    el.style.zIndex = Math.round(baselineY + (zAdjust || 0));
    if (f) { const st = window.Atlas.frameStyleFor(sheet, frame, w, h);
      if (st) { el.style.backgroundImage = st.backgroundImage; el.style.backgroundSize = st.backgroundSize; el.style.backgroundPosition = st.backgroundPosition; } }
    worldEl.appendChild(el); if (arr) arr.push(el);
    return el;
  }
  function addIconObjectPx(arr, emoji, cx, baselineY, sizePx, cls, zAdjust, kind) {
    if (!worldEl) return null;
    const size = sizePx || TILE * 0.8;
    const el = document.createElement("div");
    el.className = "ob icon-ob " + (cls || "");
    el.dataset.audit = "object"; el.dataset.kind = kind || "object";
    addIcon(el, emoji || "sprout");
    el.style.left = pxv(Math.round(cx - size / 2)); el.style.top = pxv(Math.round(baselineY - size));
    el.style.width = pxv(size); el.style.height = pxv(size);
    el.style.zIndex = Math.round(baselineY + (zAdjust || 0));
    worldEl.appendChild(el); if (arr) arr.push(el);
    return el;
  }
  // 單張圖的建築：腳底對齊格子下緣，跟圖集裡的建築用同一種擺法。
  function addPicturePx(arr, url, cx, baselineY, sizePx, cls, kind) {
    if (!worldEl) return null;
    const el = document.createElement("div");
    el.className = "ob " + (cls || ""); el.dataset.audit = "object"; el.dataset.kind = kind || "object";
    el.style.left = pxv(Math.round(cx - sizePx / 2)); el.style.top = pxv(Math.round(baselineY - sizePx)); el.style.width = pxv(sizePx); el.style.height = pxv(sizePx);
    el.style.zIndex = Math.round(baselineY); el.style.backgroundImage = 'url("' + url + (window.FARM_VERSION_QUERY || "") + '")'; el.style.backgroundSize = "100% 100%"; el.style.imageRendering = "pixelated";
    worldEl.appendChild(el); if (arr) arr.push(el);
    return el;
  }
  // 多格建築：寬=footprint 寬，底=footprint 底，sprite 依 frame 比例自然向上延伸（遮擋）
  function addStructure(s) {
    const cx = (s.x + s.w / 2) * TILE;
    const baselineY = (s.y + s.h) * TILE;
    const frame = s.sheet === "structures" ? seasonalStructureFrame(s.frame) : s.frame;
    // Roof/eave overhang extends beyond the blocked footprint; feet stay anchored.
    const eave=(s.id==='shop'||s.id==='barn')?.25:0;
    const el = addObjectPx(obStatic, s.sheet, frame, cx, baselineY, (s.w+eave) * TILE, "shadowed", 0, "structure");
    if (el) {
      el.dataset.structureId = s.id;
      // R73 FARM-R1-02：大型結構圖像也必須指向 footprint 代表磚，否則 touch click 會沿用上次選取。
      const tile = state.map.tiles.find((item) => item.structureId === s.id);
      if (tile) el.dataset.tileId = tile.id;
    }
  }
  const OBSTACLE_SHEET = { rock: "props", stump: "props", bush: "structures", tree: "structures" };
  const OBSTACLE_FRAME2 = { rock: "rock", stump: "stump", bush: "bush_big", tree: "oak" };
  const OBSTACLE_SCALE = { rock: 1.05, stump: 1.0, bush: 1.35, tree: 1.8 };
  const SEASON_FRAME_SUFFIX = { "春": "spring", "秋": "autumn", "冬": "winter" };
  function seasonalStructureFrame(frame, t) {
    const season = G.currentSeason ? G.currentSeason(state, t || now()) : "春";
    const suffix = SEASON_FRAME_SUFFIX[season];
    const candidate = suffix ? frame + "_" + suffix : frame;
    return suffix && window.Atlas && window.Atlas.hasFrame("structures", candidate) ? candidate : frame;
  }
  // 靜態物件：多格建築 / 障礙 / 站點（buildScene 與清障時重建）
  function buildStaticObjects() {
    for (const e of obStatic) e.remove(); obStatic.length = 0;
    if (!atlasReady || !worldEl) return;
    for (const s of (window.STRUCTURES || [])) addStructure(s);
    for (const tile of state.map.tiles) {
      if (!tile.object) continue;
      const sheet = OBSTACLE_SHEET[tile.object] || "props";
      const baseFrame = OBSTACLE_FRAME2[tile.object] || tile.object;
      const frame = sheet === "structures" ? seasonalStructureFrame(baseFrame) : baseFrame;
      const el = addObjectPx(obStatic, sheet, frame, (tile.x + 0.5) * TILE, (tile.y + 1) * TILE, TILE * (OBSTACLE_SCALE[tile.object] || 1), "shadowed", 0, "obstacle");
      if (el) { el.dataset.object = tile.object; el.dataset.tileId = tile.id; }
    }
    for (const tile of state.map.tiles) {
      if (!tile.station) continue;
      const stn = window.STATIONS[tile.station];
      const el = addObjectPx(obStatic, (stn && stn.sheet) || "props", stn ? stn.frame : "order_board", (tile.x + 0.5) * TILE, (tile.y + 1) * TILE, TILE * 1.1, "shadowed", 0, "station");
      if (el) { el.dataset.station = tile.station; el.dataset.tileId = tile.id; }
    }
    // Stage 5：斷橋（橫跨河；未修＝broken 半透明、修好＝完整木橋）
    const repaired = !!(state.flags && state.flags.bridgeRepaired);
    for (const tile of state.map.tiles) {
      if (!tile.bridge) continue;
      const el = addObjectPx(obStatic, "terrain", "bridge_h", (tile.x + 0.5) * TILE, (tile.y + 1) * TILE, TILE, repaired ? "" : "broken", 0, "bridge");
      if (el) { el.dataset.tileId = tile.id; el.dataset.repaired = repaired ? "1" : "0"; }
    }
    // Stage 5：事件點（東林古樹，地標）
    for (const tile of state.map.tiles) {
      if (!tile.event) continue;
      const el = addObjectPx(obStatic, "structures", seasonalStructureFrame("oak"), (tile.x + 0.5) * TILE, (tile.y + 1) * TILE, TILE * 2.0, "shadowed", 0, "event-point");
      if (el) { el.dataset.event = tile.event; el.dataset.tileId = tile.id; }
    }
    for (const tile of state.map.tiles) {
      if (!tile.forage) continue;
      const node = (window.FORAGE_NODES || []).find((n) => n.id === tile.forage);
      const frame = node && node.itemId === "glow_mushroom" ? "bush" : "bush";
      const el = addObjectPx(obStatic, "props", frame, (tile.x + 0.5) * TILE, (tile.y + 1) * TILE, TILE * 0.9, "shadowed", 0, "forage");
      if (el) { el.dataset.forage = tile.forage; el.dataset.item = node ? node.itemId : ""; el.dataset.tileId = tile.id; }
    }
    addObjectPx(obStatic,'keepsakes','garden_bucket',4.85*TILE,3.35*TILE,TILE*.6,'garden-prop',0,'garden-bucket');
    addObjectPx(obStatic,'keepsakes','garden_fence',3.2*TILE,.05*TILE,TILE*1.6,'garden-prop',0,'garden-fence');
    addObjectPx(obStatic,'keepsakes','garden_flowers',1.5*TILE,2.8*TILE,TILE*.6,'garden-prop',0,'garden-flowers');
  }
  // ---- 地形 autotile：依鄰格選 center/edge/corner，破除方塊感 ----
  // 鎖定（未解鎖）的農土視為荒草未開墾區，而非耕土 → 不再是整塊深棕方格
  function isLockedPlot(tile) {
    return !!(tile && tile.plotIndex != null && tile.plotIndex >= G.activePlotCount(state));
  }
  function terrainKind(tile) {
    if (!tile) return "grass";
    if (tile.terrain === "soil") return isLockedPlot(tile) ? "grass" : "soil"; // 鎖定農土＝荒草
    if (tile.terrain === "water") return "water";
    if (tile.terrain === "path") return "path";
    return "grass"; // grass / 障礙 / 建築 / 站點底層皆視為草
  }
  const DIR4 = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
  // 此磚四向「鄰格不同類」的邊（n/s/e/w）
  function edgeSidesFor(tile) {
    const kind = terrainKind(tile); const sides = [];
    for (const d of ["n", "s", "e", "w"]) {
      const nt = G.getTileXY(state, tile.x + DIR4[d][0], tile.y + DIR4[d][1]);
      if (terrainKind(nt) !== kind) sides.push(d);
    }
    return sides;
  }
  // 邊集合 → frame 後綴：0→c、1→單邊、2相鄰→角、對邊/3邊→取首單邊近似
  function autoSuffix(sides) {
    if (sides.length === 0) return "c";
    if (sides.length === 1) return sides[0];
    const has = (a, b) => sides.includes(a) && sides.includes(b);
    if (has("n", "e")) return "ne"; if (has("n", "w")) return "nw";
    if (has("s", "e")) return "se"; if (has("s", "w")) return "sw";
    return sides[0];
  }
  function hash2(x, y) { return Math.abs((x * 73856093) ^ (y * 19349663)); }
  // 地形 → v3 terrain frame（autotile）
  function terrainFrame(tile, prog) {
    const kind = terrainKind(tile);
    if (kind === "grass") {
      // 未開墾的鎖定農土：呈現高叢荒草，讓「等待開墾」一眼可辨（非深棕封死格）
      if (isLockedPlot(tile)) return "grass_clump_01";
      const h = hash2(tile.x, tile.y);
      if (h % 9 === 0) return "grass_flower_01";
      if (h % 9 === 1) return "grass_flower_02";
      if (h % 13 === 0) return "grass_clump_01";
      return "grass_center_0" + (1 + (h % 4));
    }
    const sfx = autoSuffix(edgeSidesFor(tile));
    if (kind === "soil") return ((prog && prog.wet && !prog.ready) ? "soil_wet_" : "soil_dry_") + sfx;
    if (kind === "water") return "water_" + sfx;
    if (kind === "path") return "path_" + sfx;
    return "grass_center_01";
  }
  // 動態物件（作物 + 狀態、動物、任務標記）每 tick 重建；地面/靜態物件另管。
  // 季節是常駐底調：同步到 html（天空）與 mapScene（地圖 tint），不靠轉場動畫表意。
  function updateSeasonAmbient(t) {
    if (!state) return;
    const sId = G.currentSeason ? G.currentSeason(state, t) : "春";
    document.documentElement.dataset.season = sId;
    const scene = $("mapScene");
    if (scene) {
      const changed = !!scene.dataset.season && scene.dataset.season !== sId;
      scene.dataset.season = sId;
      if (changed && atlasReady && worldEl) buildStaticObjects();
    }
  }
  // Stage 9：天氣視覺化——只在天氣真的變了才切 class，避免每個 tick 重啟 CSS 動畫
  function updateWeatherLayer(t) {
    const el = $("weatherLayer"); if (!el || !state) return;
    const wId = G.currentWeather(state, t);
    const scene = $("mapScene");
    if (scene) scene.dataset.weather = wId;
    if (el.dataset.weather === wId) return;
    el.dataset.weather = wId;
    el.className = wId === "clear" ? "" : wId;
    // 每次換天候才重新排一次。每一粒都從四格圖集中播放，低效能時減少密度。
    el.replaceChildren();
    if (!["rain", "storm", "snow"].includes(wId)) return;
    const snow = wId === "snow";
    const count = wId === "storm" ? 46 : snow ? 22 : 29;
    const motes = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const mote = document.createElement("i");
      const period = snow ? 3.6 + Math.random() * 2.1 : (wId === "storm" ? .46 : .74) + Math.random() * .24;
      mote.style.left = ((i * 61.803) % 100).toFixed(1) + "%";
      mote.style.top = (Math.random() * (snow ? 55 : 70)).toFixed(1) + "%";
      mote.style.setProperty("--period", period.toFixed(2) + "s");
      mote.style.setProperty("--delay", (-period * Math.random()).toFixed(2) + "s");
      motes.appendChild(mote);
    }
    el.appendChild(motes);
  }
  function updateMap(t) {
    updateSeasonAmbient(t);
    updateWeatherLayer(t);
    if (!state.map || tileEls.length === 0) return;
    paintGround();
    for (const e of obDyn) e.remove(); obDyn.length = 0;
    if (atlasReady && worldEl) {
      // Decorative story props use the world coordinate system; no collision or save mutation.
      const shared = !!(state.heirloom && state.heirloom.delivered);
      const gift=addObjectPx(obDyn,'keepsakes',shared?'basket_empty':'basket_full',9.0*TILE,5.9*TILE,TILE*1.2,'world-keepsake',0,'sunbasket');
      if(gift)gift.dataset.delivered=String(shared);
      addObjectPx(obDyn,'keepsakes','porch',12.5*TILE,6.2*TILE,TILE*2.1,'world-keepsake',0,'tea-porch');
      // Shadows sit on the ground, below crops and character visual roots.
      const trees=[...worldEl.querySelectorAll('.ob[data-frame^="fruit_tree"],.ob[data-frame="oak"],.ob[data-frame="oak_spring"]')];
      const nextCanopy=trees.map(t=>[t.style.left,t.style.top,t.style.width,t.style.height].join(',')).join('|');
      if(nextCanopy!==canopySignature || canopyDecor.some(n=>n.parentNode!==worldEl)){
       canopySignature=nextCanopy;
       for(const n of canopyDecor)n.remove();canopyDecor.length=0;
       for(const tree of trees) {
        const x=parseFloat(tree.style.left)+parseFloat(tree.style.width)*.5;
        const y=parseFloat(tree.style.top)+parseFloat(tree.style.height)*.94;
        const shadow=addObjectPx(canopyDecor,'keepsakes','canopy',x+TILE*.9,y+TILE*.92,TILE*2.2,'canopy-shadow',0,'canopy-shadow');
        if(shadow){shadow.dataset.treeBase=`${x},${y}`;shadow.dataset.lightDirection='upper-right';shadow.style.left=pxv(x-TILE*3.1);shadow.style.top=pxv(y-TILE*.12);shadow.style.width=pxv(TILE*3.1);shadow.style.height=pxv(TILE*2.0);}
      }
      }
      const active = G.activePlotCount(state);
      // 作物（在 soil 磚，略低於角色 z）
      for (const tile of state.map.tiles) {
        if (tile.plotIndex == null || tile.plotIndex >= active) continue;
        const plot = state.plots[tile.plotIndex];
        if (!plot.cropId) { resetCropMatureCue("map:" + tile.plotIndex); continue; }
        const prog = G.getCropProgress(state, plot, t);
        const crop = window.CROPS[plot.cropId];
        const sheet = (crop && crop.sheet) || "crops";
        const frame = plot.cropId + "_" + STAGE_NAME[prog.stage];
        const hasFrame = crop && !crop.emojiOnly && window.Atlas.getFrame(sheet, frame);
        const el = hasFrame
          ? addObjectPx(obDyn, sheet, frame, (tile.x + 0.5) * TILE, (tile.y + 1) * TILE, TILE * 0.92, "crop", -2, "crop")
          : addIconObjectPx(obDyn, prog.stage <= 1 ? "sprout" : crop.icon, (tile.x + 0.5) * TILE, (tile.y + 1) * TILE, TILE * (prog.ready ? 0.8 : 0.68), "crop", -2, "crop");
        if (el) {
          el.dataset.crop = plot.cropId; el.dataset.tileId = tile.id; el.classList.toggle('sun-grown',plot.sunGrown===true); el.classList.toggle('sunlit-crop',!!(G.isSunlit && G.isSunlit(state,tile.plotIndex,t)));
          el.classList.toggle('ripe-crop',!!prog.ready);
          const mode = G.FARM_CARE && G.FARM_CARE[plot.careMode];
          if (mode) { const careHint = r78bCareSummary(mode, false); const badge = document.createElement("span"); badge.className = "r72a-plot-care"; addIcon(badge, mode.icon); badge.title = careHint; badge.dataset.careDescription = careHint; badge.setAttribute("aria-label", careHint); el.appendChild(badge); }
        }
        if (prog.ready) {
          cropMatureCue("map:" + tile.plotIndex, tile.id, el);
          addDot((tile.x + 0.5) * TILE, tile.y * TILE + 2, "ready-crop");
        } else {
          resetCropMatureCue("map:" + tile.plotIndex);
          addBar(tile.x * TILE + TILE * 0.12, (tile.y + 1) * TILE - 6, TILE * 0.76, prog.ratio);
        }
      }
      for (const b of (state.buildings || [])) {
        if (!b || b.structureId || !b.tileId) continue;
        const tile = G.getTileById(state, b.tileId); if (!tile) continue;
        const baseFrame = BUILDING_FRAME[b.type] || "storage_crate";
        const sheet = BUILDING_SHEET[b.type] || "props";
        const frame = sheet === "structures" ? seasonalStructureFrame(baseFrame, t) : baseFrame;
        const el = BUILDING_ART[b.type] ? addPicturePx(obDyn, "assets/generated/r93/build/" + BUILDING_ART[b.type] + ".png", (tile.x + 0.5) * TILE, (tile.y + 1) * TILE, TILE * 1.3, "shadowed", "building")
          : addObjectPx(obDyn, sheet, frame, (tile.x + 0.5) * TILE, (tile.y + 1) * TILE, TILE * 1.08, "shadowed", 0, "building");
        if (el) { el.dataset.buildingId = b.id; el.dataset.buildingType = b.type; el.dataset.tileId = tile.id; }
      }
      renderAnimals(t);
      renderNpcs(t);
      renderMarkers(t);
      if (window.FarmWorld) window.FarmWorld.paintWorld(state, TILE, t);
    }
    positionPlayer(true);
    window.FarmDecor90?.refresh?.();
  }
  function addBar(left, top, w, ratio) {
    const el = document.createElement("div"); el.className = "ob-bar";
    el.style.left = pxv(left); el.style.top = pxv(top); el.style.width = pxv(w);
    el.innerHTML = '<i style="width:' + (ratio * 100).toFixed(0) + '%"></i>';
    worldEl.appendChild(el); obDyn.push(el);
  }
  function addDot(cx, top, variant) {
    const el = document.createElement("div"); el.className = "ob-dot" + (variant ? " ob-dot-" + variant : "");
    const dotSize = variant === "ready-crop" ? 7 : 11;
    if (variant === "ready-crop") { el.style.width = "7px"; el.style.height = "7px"; }
    el.style.left = pxv(Math.round(cx - dotSize / 2)); el.style.top = pxv(top);
    worldEl.appendChild(el); obDyn.push(el);
    return el;
  }
  // R26：名牌錨在 NPC 頭頂——以 NPC 圖片的實際中心與頂緣為準，跟著 NPC 移動。
  function npcCenterX(tile) {
    const sprite = obDyn.find((el) => el.dataset.kind === "npc" && el.dataset.tileId === tile.id);
    if (sprite) {
      const l = parseFloat(sprite.style.left), w = parseFloat(sprite.style.width);
      if (Number.isFinite(l) && Number.isFinite(w) && w > 0) return l + w / 2;
    }
    return (tile.x + 0.5) * TILE;
  }
  function npcIndicatorTop(tile) {
    const sprite = obDyn.find((el) => el.dataset.kind === "npc" && el.dataset.tileId === tile.id);
    const frame = window.Atlas.getFrame("npcs", tile.npc + "_idle_a");
    const spriteTop = sprite ? parseFloat(sprite.style.top) : Math.round((tile.y + 1) * TILE - TILE * (frame ? frame.h / frame.w : 4 / 3));
    return spriteTop - Math.max(14, Math.round(TILE * .18));
  }
  // R30：名牌避讓——名牌與玩家或其他 NPC 重疊時自動上移，直到交集為 0 或達上限；
  // 位移量記在 data-plate-shift 供量測。anchor 是名牌所屬 NPC 本人，不列入障礙。
  function shiftNameplateAbove(el, anchor) {
    if (!el || !worldEl) return;
    const rectOverlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) > 0;
    const obstacles = [];
    const player = $("player");
    if (player) obstacles.push(player);
    worldEl.querySelectorAll('.ob[data-kind="npc"], .ob[data-kind="animal"]').forEach((n) => { if (n !== anchor) obstacles.push(n); });
    if (!obstacles.length) return;
    const isMarker = el.classList && el.classList.contains("qmarker"); const plate = isMarker ? el.querySelector(".npc-nameplate") : el; if (!plate) return; const baseLeft = parseFloat(el.style.left); const clearSide = (t) => { t.classList.remove("plate-side-left", "plate-side-right"); if (t.dataset) { delete t.dataset.plateSide; delete t.dataset.plateShift; } if (t !== el && t.style) t.style.transform = ""; }; clearSide(el); if (plate !== el) clearSide(plate); const hitsSide = () => { const r = plate.getBoundingClientRect(); return obstacles.some((o) => rectOverlap(r, o.getBoundingClientRect())); }; if (!hitsSide()) return; const anchorRect = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null; const playerRect = player && player.getBoundingClientRect ? player.getBoundingClientRect() : null; const npcCx = anchorRect ? anchorRect.left + anchorRect.width / 2 : plate.getBoundingClientRect().left + plate.getBoundingClientRect().width / 2; const preferRight = playerRect ? (playerRect.left + playerRect.width / 2) <= npcCx : true; const order = preferRight ? ["right", "left"] : ["left", "right"]; const pw = plate.getBoundingClientRect().width || 64;
    for (const side of order) {
      const r = el.getBoundingClientRect();
      const shift = Math.round(pw / 2 + (anchorRect ? anchorRect.width / 2 : 24) + 10); if (isMarker) plate.style.transform = "translateX(" + (side === "right" ? shift : -shift) + "px)"; else { if (!Number.isFinite(baseLeft)) continue; el.style.left = pxv(baseLeft + (side === "right" ? shift : -shift)); } const rr = plate.getBoundingClientRect(); if (rr.left >= -4 && rr.right <= window.innerWidth + 4 && !hitsSide()) { el.classList.add(side === "right" ? "plate-side-right" : "plate-side-left"); el.dataset.plateSide = side; el.dataset.plateShift = String(shift); if (plate !== el) { plate.classList.add(side === "right" ? "plate-side-right" : "plate-side-left"); plate.dataset.plateSide = side; plate.dataset.plateShift = String(shift); } return; }
      // 此側仍重疊或出界，試另一側。
      void 0;
      void 0;
      void 0;
    }
    if (isMarker) plate.style.transform = ""; else if (Number.isFinite(baseLeft)) el.style.left = pxv(baseLeft);
  }
  function strHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  // Stage 7：地圖上動物頭上的照護狀態小圖示（hungry/thirsty/needs_groom 才顯示，happy 不額外標，
  // 因為 happy 已經用 animals_care 的開心姿態表現，避免畫面太吵）
  const STATUS_ICON_ROW = { hungry: "hungry", thirsty: "thirsty", needs_groom: "needs_groom" };
  function addStatusIcon(cx, top, status) {
    const row = STATUS_ICON_ROW[status]; if (!row || !atlasReady) return;
    const size = TILE * 0.34;
    const el = document.createElement("div"); el.className = "ob-status-icon";
    el.dataset.audit = "object"; el.dataset.kind = "animal-status"; el.dataset.status = status;
    el.style.left = pxv(Math.round(cx - size / 2)); el.style.top = pxv(Math.round(top));
    el.style.width = pxv(size); el.style.height = pxv(size);
    const stl = window.Atlas.frameStyleFor("animal_status", row + "_00", size, size);
    if (stl) { el.style.backgroundImage = stl.backgroundImage; el.style.backgroundSize = stl.backgroundSize; el.style.backgroundPosition = stl.backgroundPosition; }
    worldEl.appendChild(el); obDyn.push(el);
  }
  // 動物實體：每隻動物在 home 結構前方草地緩慢 roam 漫遊（Lissajous），走動時用 walk 幀並依朝向翻轉，
  // 靜止時依親密度用開心/待機幀；頭上顯示照護提示圖示、可收集時放亮點。每隻掛 data-audit/animal-id 供稽核。
  function renderAnimals(t) {
    for (const home of state.buildings) {
      const animals = G.animalsInHome(state, home.id); if (!animals.length) continue;
      const s = (window.STRUCTURES || []).find((x) => x.id === home.structureId);
      let baseX, baseY;
      if (s) { baseX = s.x + s.w / 2; baseY = s.y + s.h + 0.9; } // 地圖常駐多格結構：結構正下方草地帶
      else {
        // Stage 7.1 修正：玩家自建的建築（buildBuilding，如額外雞舍/畜舍/蜂箱）沒有 structureId，
        // 原本會被 continue 跳過導致動物在地圖上永遠不可見。改用建築自己所在的單格磚當錨點。
        const tile = G.getTileById(state, home.tileId); if (!tile) continue;
        baseX = tile.x + 0.5; baseY = tile.y + 1.15;
      }
      animals.forEach((a, i) => {
        const seed = (strHash(a.id) % 1000) / 1000;        // 每隻獨立相位/速度
        const ph = seed * Math.PI * 2, sp = 0.00035 + seed * 0.00025;
        const rx = Math.sin(t * sp + ph) * 1.1 + Math.sin(t * sp * 0.5 + ph * 2) * 0.35;
        const ry = Math.cos(t * sp * 0.8 + ph) * 0.45;
        const spread = (i - (animals.length - 1) / 2) * 0.7; // 多隻橫向錯開
        const cx = (baseX + spread + rx) * TILE, baselineY = (baseY + ry) * TILE;
        const vx = Math.cos(t * sp + ph);                  // x 速度方向
        const moving = Math.abs(vx) > 0.45;
        if (moving && (a.type === "cow" || a.type === "sheep")) window.FarmAudio?.bell();
        const status = G.animalStatus(state, a, t);
        const col = Math.floor(t / 320) % 2 === 0 ? "a" : "b";
        // 移動中沿用基礎 walk 幀；靜止時開心用 animals_care 開心姿態，其餘用基礎 idle 幀
        const adef = window.ANIMALS[a.type] || {};
        const baseSheet = adef.sheet || "animals";
        const careSheet = adef.careSheet || "animals_care";
        const sheet = (!moving && status === "happy") ? careSheet : baseSheet;
        const frame = a.type + "_" + (moving ? "walk_" : (status === "happy" ? "happy_" : "idle_")) + col;
        const el = addObjectPx(obDyn, sheet, frame, cx, baselineY, TILE * 0.82, "shadowed", 0, "animal");
        if (el) {
          el.dataset.animalId = a.id; el.dataset.animalType = a.type;
          el.dataset.homeId = home.id; el.dataset.status = status;
          if (vx < 0) el.style.transform = "scaleX(-1)"; // 朝左翻轉（源圖朝右）
        }
        addStatusIcon(cx, baselineY - TILE * 1.6, status);
        if (G.animalProgress(state, a, t).ready) addDot(cx, baselineY - TILE * 1.05);
      });
    }
  }
  // Stage 6：NPC 鎮民 — 固定站位、front-facing 呼吸 idle；交談中切 talk 幀；掛 data-audit=npc
  let activeTalk = null; // { npcId, until }
  function renderNpcs(t) {
    const questTarget = window.FarmWorld ? window.FarmWorld.markerTile(state) : G.questMarkerTile(state, t);
    for (const tile of state.map.tiles) {
      if (!tile.npc) continue;
      const npc = window.NPCS[tile.npc]; if (!npc) continue;
      const talking = activeTalk && activeTalk.npcId === tile.npc && t < activeTalk.until;
      const col = Math.floor(t / 420) % 2 === 0 ? "a" : "b";
      const frame = tile.npc + (talking ? "_talk_" : "_idle_") + col;
      // Visual staging only: keep the child above the movement pad; physics/click target ID stays on its original tile.
      const cx = (tile.x + 0.5) * TILE, baselineY = (tile.y + 1 - (tile.npc==='child' ? 1.1 : 0)) * TILE;
      const el = addObjectPx(obDyn, "npcs", frame, cx, baselineY, TILE * 1.0, "shadowed", 0, "npc");
      if (el) {
        el.dataset.npc = tile.npc; el.dataset.tileId = tile.id;
        if(tile.npc==='mayor'){
          const w=Math.min(64,TILE), h=Math.round(w*86/64);
          Object.assign(el.style,{width:pxv(w),height:pxv(h),left:pxv(cx-w/2),top:pxv(baselineY-h),
            backgroundImage:'url(assets/generated/content-r81/mayor-map.png'+(window.FARM_VERSION_QUERY||'')+')',
            backgroundSize:'100% 100%',backgroundPosition:'0 0'});
        }
        // Staging offset must not put the foreground child behind the orchard canopy.
        if(tile.npc==='child')el.style.zIndex=Math.round(baselineY);
      }
      // R25：靠近或選取時顯示名字（任務目標名牌由 renderMarkers 負責）
      const playerTile = G.getTileById(state, state.player.tileId);
      const nearNpc = playerTile && Math.abs(playerTile.x - tile.x) + Math.abs(playerTile.y - tile.y) <= 2;
      if ((nearNpc || selectedTileId === tile.id) && tile.id !== questTarget && worldEl) {
        const plate = document.createElement("div");
        plate.className = "npc-nameplate npc-nameplate-near";
        plate.dataset.audit = "npc-nameplate"; plate.dataset.npc = tile.npc; plate.dataset.tileId = tile.id;
        plate.textContent = npc.name;
        plate.style.left = pxv(npcCenterX(tile)); plate.style.top = pxv(npcIndicatorTop(tile) - 4);
        plate.style.zIndex = Math.round(baselineY + 30);
        worldEl.appendChild(plate); obDyn.push(plate);
        shiftNameplateAbove(plate, el);
      } else if (tile.id !== questTarget && worldEl) {
        // R41：遠處 NPC 腳下常駐小名字，避免被誤認成玩家（不參與名牌避讓量測）
        const foot = document.createElement("div");
        foot.className = "npc-footname"; foot.dataset.audit = "npc-footname"; foot.dataset.npc = tile.npc; foot.setAttribute("aria-hidden", "true");
        foot.textContent = String(npc.name || "").split(" ").pop();
        foot.style.left = pxv(npcCenterX(tile)); foot.style.top = pxv(baselineY + 2);
        foot.style.zIndex = Math.round(baselineY + 2);
        worldEl.appendChild(foot); obDyn.push(foot);
      }
      // Stage 10：委託可交付時放綠點（優先）；否則首次見面尚未對話過時放金點
      const req = state.npcRequests && state.npcRequests[tile.npc];
      const sq = G.npcSideQuestStatus ? G.npcSideQuestStatus(state, tile.npc) : null;
      if (tile.id === questTarget) continue; // The quest arrow is the single indicator for this NPC.
      const ready = req && G.canFulfillNpcRequest(state, tile.npc);
      if (ready || (sq && sq.status === "available") || !(state.story.dialogueSeen && state.story.dialogueSeen[tile.npc])) {
        const dot = ready ? addDot(cx, baselineY - TILE * 0.18, null) : addDot(cx, npcIndicatorTop(tile) - 11, null);
        if (ready) { dot.classList.add("ob-dot-ground-ring"); dot.dataset.audit = "npc-ground-ring"; dot.style.width = Math.round(TILE * 0.92) + "px"; dot.style.height = Math.round(TILE * 0.3) + "px"; dot.style.left = pxv(Math.round(cx - TILE * 0.46)); }
        dot.dataset.npc = tile.npc; dot.dataset.tileId = tile.id; dot.dataset.kind = "npc-indicator";
      }
    }
  }
  // 任務標記：目前任務目標磚上方浮動箭頭
  function renderMarkers(t) {
    const mEl = $("markerLayer"); if (!mEl) return; mEl.innerHTML = "";
    const targetId = window.FarmWorld ? window.FarmWorld.markerTile(state) : G.questMarkerTile(state, t); if (!targetId) return;
    const tile = G.getTileById(state, targetId); if (!tile) return;
    const m = document.createElement("div"); m.className = "qmarker";
    m.dataset.audit = "quest-marker";
    m.dataset.quest = window.FarmWorld ? ($("questDock").dataset.quest || "") : ((state.story && state.story.questId) || "");
    m.dataset.tileId = targetId;
    const feetTop = (tile.y + 1) * TILE;
    const markerTop = tile.npc ? npcIndicatorTop(tile) : tile.y * TILE;
    m.innerHTML = tile.npc && window.NPCS[tile.npc] ? `<span class="npc-nameplate" data-audit="quest-npc-nameplate" data-npc="${tile.npc}">！${window.NPCS[tile.npc].name}</span><div class="qdot"></div><div class="qpin"></div><span class="qring" data-audit="quest-ground-ring" style="top:${Math.round(feetTop - markerTop - TILE * 0.16)}px;width:${Math.round(TILE * 0.92)}px;height:${Math.round(TILE * 0.3)}px"></span>` : '<div class="qdot"></div><div class="qpin"></div>';
    m.style.left = pxv(tile.npc ? npcCenterX(tile) : (tile.x + 0.5) * TILE);
    m.style.top = pxv(tile.npc ? npcIndicatorTop(tile) : tile.y * TILE);
    if (tile.npc) {
      m.dataset.npc = tile.npc;
      const req = state.npcRequests && state.npcRequests[tile.npc];
      if (req && G.canFulfillNpcRequest(state, tile.npc)) m.classList.add("qmarker-ready");
    }
    mEl.appendChild(m);
    const qring = m.querySelector(".qring"); if (qring) qring.style.top = Math.round(feetTop - markerTop + m.offsetHeight - TILE * 0.18) + "px";
    if (tile.npc) { const plateAnchor = obDyn.find((n) => n.dataset.kind === "npc" && n.dataset.tileId === tile.id) || null; shiftNameplateAbove(m, plateAnchor); [260, 520].forEach((ms) => setTimeout(() => { if (m.isConnected) shiftNameplateAbove(m, plateAnchor); }, ms)); } // R38 整合：玩家走位過場結束後再判一次，避免名牌壓到剛走到的玩家
  }
  // ---- 動作 VFX 疊層（地圖可見回饋）----
  const ACTION_VFX = { water: "water_droplets", hoe: "soil_dust", clear: "soil_dust", build: "soil_dust",
    sow: "seed_scatter", plant: "seed_scatter", harvest: "harvest_pop", collect: "product_pop" };
  let vfxSpawnCount = 0;
  function spawnVfx(tileId, vfxRow, opts) {
    if (!shouldUseJuiceFx()) return;
    if (!atlasReady || !vfxRow) return;
    const layer = $("vfxLayer"); const el = tileElOf(tileId); if (!layer || !el) return;
    const sheet = (opts && opts.sheet) || "vfx"; // Stage 7：動物照護 VFX 用獨立的 care_vfx sheet
    vfxSpawnCount++;
    const size = el.offsetWidth * ((opts && opts.scale) || 0.95);
    const sp = document.createElement("div"); sp.className = "map-vfx";
    sp.style.width = size + "px"; sp.style.height = size + "px";
    sp.style.left = (el.offsetLeft + el.offsetWidth / 2) + "px";
    sp.style.top = (el.offsetTop + el.offsetHeight * ((opts && opts.yf) || 0.5)) + "px";
    trimFxLayer(layer, 1);
    layer.appendChild(sp);
    let f = (opts && opts.startFrame) || 0; // R38 整合：光圈可略過實心白圓的前兩格
    const paint = () => { const stl = window.Atlas.frameStyleFor(sheet, vfxRow + "_" + String(f).padStart(2, "0"), size, size);
      if (stl) { sp.style.backgroundImage = stl.backgroundImage; sp.style.backgroundSize = stl.backgroundSize; sp.style.backgroundPosition = stl.backgroundPosition; } };
    paint();
    const iv = setInterval(() => { f++; if (f > 5) { clearInterval(iv); sp.remove(); return; } paint(); }, 75);
    setTimeout(() => { clearInterval(iv); sp.remove(); }, 650);
  }
  function spawnRing(tileId, valid) { if (!valid) playSound("ui_error"); spawnVfx(tileId, valid ? "valid_ring" : "invalid_ring", { scale: 1, startFrame: valid ? 2 : 0 }); } // R38 整合：valid_ring 第 0、1 格是實心白圓，截圖看起來像缺圖
  function stationTileOf(type) { const t = state.map.tiles.find((x) => x.station === type); return t ? t.id : null; }

  // ---------- 玩家定位 / camera / 移動 ----------
  function tileElOf(tileId) { const r = tileEls.find((x) => x.tileId === tileId); return r ? r.el : null; }
  function clearCameraFocus() {
    if (!state.camera) state.camera = {};
    state.camera.focusTileId = null; state.camera.focusUntil = 0; state.camera.followPlayer = true;
  }
  function deliveryPlan(fromId,targetId,standId) {
    const target=G.getTileById(state,targetId);if(!target)return null;
    const roofs=[...document.querySelectorAll('.ob[data-kind="structure"],.ob[data-kind="tea-porch"],.ob[data-kind="building"]')];
    const covered=t=>{const cx=(t.x+.5)*TILE,feet=(t.y+.92)*TILE,bounds={left:cx-30,right:cx+30,top:feet-86,bottom:feet};return roofs.some(e=>{const x=parseFloat(e.style.left),y=parseFloat(e.style.top);return +e.style.zIndex>feet&&window.ContentR17.overlaps(bounds,{left:x,top:y,right:x+parseFloat(e.style.width),bottom:y+parseFloat(e.style.height)});});};
    const tableWorld=$('mapWorld'),tableWorldRect=tableWorld.getBoundingClientRect(),tableScale=tableWorldRect.width/tableWorld.offsetWidth||1;
    const tables=[...tableWorld.querySelectorAll('.world-site[data-project-id="picnic_table"],.farm-gathering .meal-table')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return !e.hidden&&s.visibility!=='hidden'&&s.display!=='none'&&r.width>0&&r.height>0;}).map(e=>{const r=e.getBoundingClientRect();return {left:(r.left-tableWorldRect.left)/tableScale,top:(r.top-tableWorldRect.top)/tableScale,right:(r.right-tableWorldRect.left)/tableScale,bottom:(r.bottom-tableWorldRect.top)/tableScale};});
    const hardMap=window.ContentR23.deliveryTableMap(state,tables,TILE);
    const clearMap={...hardMap,map:{...hardMap.map,tiles:hardMap.map.tiles.map(t=>covered(t)?{...t,blocked:true}:t)}};
    // Roof windows may remain a soft fallback. Solid tables never are.
    const pathFor=id=>G.bfsPath(clearMap,fromId,id)||G.bfsPath(hardMap,fromId,id);
    if(standId){const path=pathFor(standId);return path?{tileId:standId,path}:null;}
    // Side-by-side feet keep full bodies and the exchange visible.
    // The child's existing north-cell stance is beside its visually staged
    // position; keep the collider and click target on their original cells.
    const offsets=target.npc==='child'&&G.isWalkable(state,G.getTileXY(state,target.x,target.y-1))?[[0,-1]]:[[-1,0],[1,0]];
    const candidates=offsets.map(([dx,dy])=>G.getTileXY(state,target.x+dx,target.y+dy)).filter(t=>G.isWalkable(state,t));
    const choices=candidates.map(t=>{
      const path=pathFor(t.id);if(!path)return null;
      const cx=(t.x+.5)*TILE-(target.npc==='child'&&t.y===target.y-1?TILE*.8:0),feet=(t.y+.92)*TILE;
      const bounds={left:cx-34,right:cx+34,top:feet-90,bottom:feet};
      const hidden=roofs.some(e=>{const x=parseFloat(e.style.left),y=parseFloat(e.style.top);return +e.style.zIndex>feet&&window.ContentR17.overlaps(bounds,{left:x,top:y,right:x+parseFloat(e.style.width),bottom:y+parseFloat(e.style.height)});});
      return {tileId:t.id,path,hidden};
    }).filter(Boolean).sort((a,b)=>Number(a.hidden)-Number(b.hidden)||a.path.length-b.path.length);
    return choices[0]||null;
  }
  function focusCameraOnTile(tileId) {
    const tile = G.getTileById(state, tileId);
    if (!tile) return false;
    if (!state.camera) state.camera = {};
    state.camera.focusTileId = tileId;
    // A book or letter selecting an actual landmark takes priority over the crop hint.
    const relic = window.StoryR76?.R82_RELICS?.some(r => r.anchor === "tile:" + tile.x + "," + tile.y);
    if (relic) window.StoryR76.r84FocusHoldUntil = now() + 2600;
    state.camera.focusUntil = now() + 2600;
    state.camera.followPlayer = false;
    spawnRing(tileId, true);
    updateCamera(true);
    if (typeof setTimeout === "function") {
      setTimeout(() => nudgeFocusedTileFromQuestDock(tileId), 220);
      setTimeout(() => nudgeFocusedTileFromQuestDock(tileId), 380);
    }
    // No residual camera toast over the crops.
    scheduleSave();
    return true;
  }
  /* R80B：跟某一格田有關的決定存在多久，鏡頭就保住那一格多久。這裡不產生提示、不存檔，
     只延長既有 camera focus；決定消失後仍回到原本的玩家跟隨。 */
  let r80bDecisionFocusKey = "", r80bDecisionCameraHeld = false;
  function r80bDecisionTarget(t) {
    try {
      const step = window.AdventureAPI && window.AdventureAPI.nextFarmStep ? window.AdventureAPI.nextFarmStep(state, t) : null;
      const queued = G.lightHarvestQueue ? G.lightHarvestQueue(state) : null;
      let plotIndex = null, phase = "";
      if (queued && !queued.autoHarvest && G.isSunlit && G.isSunlit(state, queued.plotIndex, t)) { plotIndex = queued.plotIndex; phase = "manual-harvest"; }
      else if (step && step.action === "refract" && step.plotIndex != null) { plotIndex = step.plotIndex; phase = "refract"; }
      else if (step && step.action === "catch_sun" && step.plotIndex != null && !(queued && queued.plotIndex === step.plotIndex)) { plotIndex = step.plotIndex; phase = "harvest-choice"; }
      const tile = plotIndex == null ? null : (state.map && state.map.tiles || []).find((row) => row.plotIndex === plotIndex);
      return tile ? { tile, plotIndex, phase } : null;
    } catch (e) { return null; }
  }
  function r80bNudgeDecisionTile(targetBox, hudBoxes, view) {
    if (!targetBox || !worldEl) return false;
    const xs = [0], ys = [0];
    const rack = window.innerWidth >= 1100 ? r78bBox($("r75aRackNode")) : null;
    if (view && rack) xs.push(view.right - rack.right - 6);
    if (view) {
      if (targetBox.left < view.left + 4) xs.push(view.left + 4 - targetBox.left);
      if (targetBox.right > view.right - 4) xs.push(view.right - 4 - targetBox.right);
      if (targetBox.top < view.top + 4) ys.push(view.top + 4 - targetBox.top);
      if (targetBox.bottom > view.bottom - 4) ys.push(view.bottom - 4 - targetBox.bottom);
    }
    hudBoxes.forEach((hud) => {
      xs.push(hud.right + 32 - targetBox.left, hud.left - 32 - targetBox.right);
      ys.push(hud.bottom + 32 - targetBox.top, hud.top - 32 - targetBox.bottom);
    });
    let best = null;
    /* R85A 第 3 項：先把每個候選位移限制在鏡頭到得了的範圍內再評分。原本選完才夾回邊界，靠地圖邊的田（祖母手記那株小麥）會選到一個到不了的位移，夾回去後又被任務卡蓋住。 */
    const scene0 = $("mapScene"), scale0 = worldEl.offsetWidth ? worldEl.getBoundingClientRect().width / worldEl.offsetWidth : 1, bound0 = scene0 ? r85CamBounds(scene0.clientWidth, scene0.clientHeight) : null;
    const cam0 = state.camera || {}, room0 = bound0 ? { minX: (bound0.minX - (cam0.x || 0)) * scale0, maxX: (bound0.maxX - (cam0.x || 0)) * scale0, minY: (bound0.minY - (cam0.y || 0)) * scale0, maxY: (bound0.maxY - (cam0.y || 0)) * scale0 } : null;
    for (let x of xs) for (let y of ys) {
      if (room0) { x = Math.min(room0.maxX, Math.max(room0.minX, x)); y = Math.min(room0.maxY, Math.max(room0.minY, y)); }
      const box = { left: targetBox.left + x, right: targetBox.right + x, top: targetBox.top + y, bottom: targetBox.bottom + y };
      const outside = view ? Math.max(0, view.left + 4 - box.left) + Math.max(0, box.right - view.right + 4) + Math.max(0, view.top + 4 - box.top) + Math.max(0, box.bottom - view.bottom + 4) : 0;
      const overlap = hudBoxes.reduce((sum, hud) => sum + Math.max(0, Math.min(box.right, hud.right) - Math.max(box.left, hud.left)) * Math.max(0, Math.min(box.bottom, hud.bottom) - Math.max(box.top, hud.top)), 0);
      const distance = Math.abs(y) + Math.abs(x) * (window.innerWidth >= 860 ? 1.35 : 1);
      // If the field stays usable, keep the drying rack reachable on short desktops.
      const rackCut = view && rack ? Math.max(0,rack.right+x+6-view.right) : 0;
      const score = outside * 1000000000 + overlap * 100000 + distance + rackCut * 30;
      if (!best || score < best.score) best = { x, y, score };
    }
    const dx = best ? best.x : 0, dy = best ? best.y : 0;
    if (!dx && !dy) return false;
    const scale = worldEl.offsetWidth ? worldEl.getBoundingClientRect().width / worldEl.offsetWidth : 1;
    let x = (state.camera && state.camera.x || 0) + dx / (scale || 1), y = (state.camera && state.camera.y || 0) + dy / (scale || 1);
    const scene = $("mapScene"), bound = scene ? r85CamBounds(scene.clientWidth, scene.clientHeight) : null; /* R85A：跟評分時同一個範圍 */
    if (bound) {
      x = Math.min(bound.maxX, Math.max(bound.minX, x));
      y = Math.min(bound.maxY, Math.max(bound.minY, y));
    }
    if (!state.camera) state.camera = {};
    state.camera.x = x; state.camera.y = y;
    worldEl.style.transition = "none";
    worldEl.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    void worldEl.offsetWidth; worldEl.style.transition = ""; syncFloatingLabels();
    return true;
  }
  /* R85A 第 3 項：要做決定的那一格連同它頭上的名牌一起留在畫面內（圖 103：早市取捨那一格貼著左緣，名牌被切掉一半）。
     只把名牌的寬度算進去（名牌以田格為中心），高度照田格算，鏡頭不會因為名牌上下換位而來回跳。 */
  function r85WithLabelWidth(box, tileId) {
    if (!box) return box;
    try {
      const lab = $("tileStateLabel");
      if (!lab || lab.hidden || lab.dataset.tileId !== tileId) return box;
      const scale = worldEl && worldEl.offsetWidth ? worldEl.getBoundingClientRect().width / worldEl.offsetWidth : 1;
      const half = Math.max(box.width, (lab.offsetWidth || 0) * (scale || 1)) / 2, cx = (box.left + box.right) / 2;
      return Object.assign({}, box, { left: Math.min(box.left, cx - half), right: Math.max(box.right, cx + half), width: Math.max(box.width, half * 2) });
    } catch (e) { return box; }
  }
  /* R85A 第 3 項：任務卡「現在做」那一格已在畫面上卻被任務卡、祖母手記卡、種子欄或其他固定介面蓋住、或貼在畫面邊緣被切掉時，
     鏡頭只做最小位移把它讓出來（玩家展開任務卡、光正照著那一格時都適用）；走路中鏡頭照常跟人，不在這裡搶。 */
  /* 送餐籃與交籃時任務卡已收起，鏡頭只跟著提籃的人；這時把任務目標讓出來，會把主角推到上方送餐列後面（橫向手機送給圖圖時）。 */
  function r85Delivering() { const d = document.body && document.body.dataset; return !!(d && (d.delivering || d.handover)); }
  function r85ClearGuideTarget() {
    try {
      if (r85Delivering() || moveTimer || !worldEl || document.querySelector("#worldDialogue:not([hidden])")) return false;
      const id = r85GuideTileId();
      if (!id || !G.getTileById(state, id)) return false;
      const focusing = state.camera && state.camera.focusTileId && now() < (state.camera.focusUntil || 0);
      if (focusing && state.camera.focusTileId !== id) return false; /* 鏡頭正帶去看別的東西（信箱、鎮誌舊物）時不搶 */
      const box = r85WithLabelWidth(r78bBox(tileElOf(id)), id), view = r78bSceneBox();
      if (!box || !view) return false;
      const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2;
      if (cx < view.left || cx > view.right || cy < view.top || cy > view.bottom) return false; /* 不在畫面上的交給任務卡按鈕帶過去 */
      const hudBoxes = ["#questDock", ".seed-hud", "#worldMinimap", "header", ".tool-bar", ".side-tabs", "#farmDock", "#mobileControls", "#sceneActionBar", ".sun-chip"]
        .flatMap((sel) => [...document.querySelectorAll(sel)]).filter((node) => !node.hidden && getComputedStyle(node).display !== "none" && getComputedStyle(node).visibility !== "hidden").map(r78bBox).filter(Boolean);
      const scene = $("mapScene"), scale = worldEl.offsetWidth ? worldEl.getBoundingClientRect().width / worldEl.offsetWidth : 1;
      const camX = state.camera && state.camera.x || 0, camY = state.camera && state.camera.y || 0;
      const b0 = scene ? r85CamBounds(scene.clientWidth, scene.clientHeight) : null;
      const room = b0 ? { minX: (b0.minX - camX) * scale, maxX: (b0.maxX - camX) * scale, minY: (b0.minY - camY) * scale, maxY: (b0.maxY - camY) * scale } : null;
      const best = r85BestShift(box, hudBoxes, view, r78bBox($("player")), room);
      if (!best) return false;
      if (!state.camera) state.camera = {};
      state.camera.x = camX + best.x / (scale || 1); state.camera.y = camY + best.y / (scale || 1);
      worldEl.style.transition = "none";
      worldEl.style.transform = `translate(${Math.round(state.camera.x)}px,${Math.round(state.camera.y)}px)`;
      void worldEl.offsetWidth; worldEl.style.transition = ""; syncFloatingLabels();
      return true;
    } catch (e) { return false; }
  }
  function r80bKeepDecisionVisible(t) {
    if (window.StoryR76?.r84FocusHoldUntil > t && state.camera?.focusTileId) return;
    const target = r80bDecisionTarget(t), dock = $("questDock");
    if (!target) {
      r80bDecisionFocusKey = "";
      if (document.documentElement) delete document.documentElement.dataset.r80Decision;
      if (r80bDecisionCameraHeld) { r80bDecisionCameraHeld = false; if (state.camera) state.camera.followPlayer = true; updateCamera(false); }
      if (dock) dock.classList.remove("r80b-decision-compact");
      return;
    }
    if (document.documentElement) document.documentElement.dataset.r80Decision = target.phase;
    const sunChip = $("sunChip");
    if (sunChip && window.innerWidth >= 860) {
      const head = r78bBox(document.querySelector("header"));
      sunChip.style.left = Math.max(8, window.innerWidth - (sunChip.offsetWidth || 210) - 12) + "px";
      sunChip.style.top = Math.round((head ? head.bottom : 80) + 8) + "px";
    }
    if (dock) {
      const userExpanded = questDockUserToggled && !questDockCollapsed && !dock.classList.contains("quest-auto-collapsed");
      const keepDailyGoals = dock.dataset.quest === "early_free_choice";
      dock.classList.toggle("r80b-decision-compact", !userExpanded && !keepDailyGoals);
    }
    const key = `${target.phase}|${target.tile.id}|${(state.sun && (state.sun.previewAt || state.sun.startsAt)) || 0}`;
    const changed = key !== r80bDecisionFocusKey;
    if (state.camera && state.camera.focusTileId) { clearCameraFocus(); updateCamera(false); }
    if (!state.camera) state.camera = {};
    r80bDecisionCameraHeld = true;
    if (changed) {
      r80bDecisionFocusKey = key;
      selectedTileId = target.tile.id;
      if (!state.interaction) state.interaction = {};
      state.interaction.selectedTileId = target.tile.id;
      renderTileContext();
      renderSceneActionsForSelection();
    }
    const targetBox = r85WithLabelWidth(r78bBox(tileElOf(target.tile.id)), target.tile.id);
    if (!targetBox) return;
    const hudBoxes = ["#questDock", ".seed-hud", "#worldMinimap", "header", ".tool-bar", ".side-tabs", "#farmDock", "#mobileControls", "#sceneActionBar", ".sun-chip"]
      .flatMap((sel) => [...document.querySelectorAll(sel)]).filter((node) => !node.hidden && getComputedStyle(node).display !== "none" && getComputedStyle(node).visibility !== "hidden").map(r78bBox).filter(Boolean);
    const view = r78bSceneBox();
    const outside = !targetBox || !view || targetBox.left < view.left || targetBox.right > view.right || targetBox.top < view.top || targetBox.bottom > view.bottom;
    const covered = targetBox && hudBoxes.some((box) => r78bHit(targetBox, box, 2));
    if (outside || covered) r80bNudgeDecisionTile(targetBox, hudBoxes, view);
  }
  function nudgeFocusedTileFromQuestDock(tileId) {
    if (window.innerWidth < 860 || !worldEl) return;
    const dock = $("questDock"), target = tileElOf(tileId), scene = $("mapScene");
    if (!dock || !target || !scene || dock.hidden) return;
    const d = dock.getBoundingClientRect(), t = target.getBoundingClientRect();
    if (!(t.left < d.right + 8 && t.right > d.left - 8 && t.top < d.bottom + 8 && t.bottom > d.top - 8)) return;
    const dx = d.right + 12 - t.left, dy = d.bottom + 12 - t.top;
    if (mapViewMode() === "natural" && !window.FarmWorld) {
      if (dx <= dy) scene.scrollLeft = Math.max(0, scene.scrollLeft - dx); else scene.scrollTop = Math.max(0, scene.scrollTop - dy);
      return;
    }
    const scale = worldEl.offsetWidth ? worldEl.getBoundingClientRect().width / worldEl.offsetWidth : 1;
    if (dx <= dy) state.camera.x = (state.camera.x || 0) + dx / (scale || 1); else state.camera.y = (state.camera.y || 0) + dy / (scale || 1);
    worldEl.style.transition = "none";
    worldEl.style.transform = `translate(${Math.round(state.camera.x || 0)}px,${Math.round(state.camera.y || 0)}px)`;
    void worldEl.offsetWidth;
    worldEl.style.transition = "";
    syncFloatingLabels();
  }
  function positionPlayer(animate) {
    const pl = $("player"); if (!pl) return;
    const tile = G.getTileById(state, state.player.tileId); if (!tile) return;
    if (pl.dataset.audit !== "player") { pl.dataset.audit = "player"; }
    pl.classList.toggle('sunlit-player', !!(G.isSunlit && tile.plotIndex!=null && G.isSunlit(state,tile.plotIndex,now())));
    pl.dataset.tileId = tile.id; pl.dataset.facing = state.player.facing || "down";
    // One visual height for Miri across idle/walk/actions and camera modes.
    // Physics stays on the original tile; the extra action canvas is visual only.
    const w = state.gender === 'm' ? TILE*1.18 : Math.max(Math.min(TILE,64),Math.round(TILE*.85/8)*8), h = w * (64 / 48);
    // Visual stance only: the physics tile and interaction/impact target never move.
    const northOfChild=state.map.tiles.some(t=>t.npc==='child'&&t.x===tile.x&&t.y===tile.y+1);
    const besideNpc=state.map.tiles.some(t=>t.npc&&t.x===tile.x&&Math.abs(t.y-tile.y)===1);
    pl.style.setProperty('--stance-x',northOfChild ? pxv(-TILE*.8) : besideNpc ? pxv(-TILE*.7) : tile.plotIndex!=null ? pxv(-TILE*.66) : '0px');
    pl.style.width = pxv(w); pl.style.height = pxv(h);
    if (!animate) pl.style.transition = "none"; else pl.style.transition = "";
    const cx = (tile.x + 0.5) * TILE, baselineY = (tile.y + 1) * TILE - TILE * 0.08;
    pl.style.left = pxv(cx); pl.style.top = pxv(baselineY);
    if(!document.body?.dataset?.delivering) pl.style.zIndex = Math.round(baselineY);             // y-sort：與物件/建築互相遮擋
    // Keep foot-depth order. Open only a local sight window in the roof and its
    // attached porch; never fade an entire building behind an opaque second image.
    const actorBounds={left:cx-w/2,right:cx+w/2,top:baselineY-h,bottom:baselineY};
    let homeBehind=false,actorBehind=false;
    const occlude=(el,behind)=>{
      el.classList.toggle('actor-behind',behind);
      if(behind)actorBehind=true;
      if(!document.body?.dataset?.delivering||!el.dataset.deliveryCutaway)el.style.maskImage='';
    };
    document.querySelectorAll('.ob[data-kind="structure"][data-structure-id]').forEach(el=>{
      const left=parseFloat(el.style.left),top=parseFloat(el.style.top),ew=parseFloat(el.style.width),eh=parseFloat(el.style.height);
      const behind=+el.style.zIndex>baselineY&&actorBounds.right>left&&actorBounds.left<left+ew&&actorBounds.bottom>top&&actorBounds.top<top+eh;
      if(el.dataset.structureId==='farmhouse')homeBehind=behind;
      occlude(el,behind);
    });
    document.querySelectorAll('.ob[data-kind="tea-porch"]').forEach(el=>occlude(el,homeBehind));
    // A duplicate of the current articulated frame is a locator, never a faded roof.
    pl.dataset.occluded=String(actorBehind);
    if (!animate) { void pl.offsetWidth; pl.style.transition = ""; }
    updateCamera(animate);
  }
  /* 鏡頭可以移動的範圍。平常跟人時世界外留四格邊；為了讓出任務目標最多可到六格（地圖外圍的草地本來就畫了六格，不會露出底色）。 */
  function r85CamBounds(vw, vh) {
    if (mapViewMode() !== "natural") return null;
    const f = TILE * 6;
    return { minX: vw - state.map.width * TILE - f, maxX: f, minY: vh - state.map.height * TILE - f, maxY: f };
  }
  /* 在鏡頭能到的範圍內找最小位移，讓 box 不碰任何 hud、留在 view 內；keep 也要留在 view 內、不被蓋住。找不到更好的就回 null。 */
  function r85BestShift(box, huds, view, keep, room) {
    const hitArea = (r) => huds.reduce((sum, h) => sum + Math.max(0, Math.min(r.right, h.right + 4) - Math.max(r.left, h.left - 4)) * Math.max(0, Math.min(r.bottom, h.bottom + 4) - Math.max(r.top, h.top - 4)), 0);
    const out = (r) => Math.max(0, view.left + 4 - r.left) + Math.max(0, r.right - view.right + 4) + Math.max(0, view.top + 4 - r.top) + Math.max(0, r.bottom - view.bottom + 4);
    const move = (r, x, y) => ({ left: r.left + x, right: r.right + x, top: r.top + y, bottom: r.bottom + y });
    const xs = [0, view.left + 6 - box.left, view.right - 6 - box.right], ys = [0, view.top + 6 - box.top, view.bottom - 6 - box.bottom];
    huds.forEach((h) => { xs.push(h.right + 10 - box.left, h.left - 10 - box.right); ys.push(h.bottom + 10 - box.top, h.top - 10 - box.bottom); });
    const score = (x, y) => { const r = move(box, x, y), k = keep ? move(keep, x, y) : null; return out(r) * 1e9 + hitArea(r) * 1e5 + (k ? out(k) * 20 : 0) + Math.abs(x) + Math.abs(y); };
    if (!out(box) && !hitArea(box)) return null; /* 目標本身沒被蓋、沒被切就不動 */
    const base = score(0, 0); let best = null;
    for (let x of xs) for (let y of ys) {
      if (room) { x = Math.min(room.maxX, Math.max(room.minX, x)); y = Math.min(room.maxY, Math.max(room.minY, y)); }
      const s = score(x, y); if (!best || s < best.s) best = { x, y, s };
    }
    return best && best.s + 0.5 < base && (best.x || best.y) ? best : null;
  }
  /* 要讓出來的那一格：玩家正在身旁照顧的那一格田（剛收成、澆水、種下，圖 93）優先，其次是任務卡「現在做」帶去的那一格。 */
  function r85GuideTileId() {
    try {
      const sel = state.interaction && state.interaction.selectedTileId ? G.getTileById(state, state.interaction.selectedTileId) : null;
      const here = state.player ? G.getTileById(state, state.player.tileId) : null;
      if (sel && sel.plotIndex != null && here && Math.abs(sel.x - here.x) + Math.abs(sel.y - here.y) <= 1) return sel.id;
      const dock = $("questDock"); return dock && dock.dataset ? dock.dataset.targetId || "" : "";
    } catch (e) { return ""; }
  }
  /* R85A 第 3 項：鏡頭跟著人走時，正在照顧的那一格田或任務卡現在帶玩家去的那一格（田或鄰居）已經在畫面上卻被任務卡、祖母手記卡或其他固定介面蓋住，
     就再挪一點把它讓出來（圖 158、159、162：展開的祖母手記卡蓋住要看的田）；人盡量留在畫面內，挪不開就維持原樣。 */
  function r85AvoidGuideTarget(camX, camY, ownRect, hudRects, vw, vh) {
    const keep = { x: camX, y: camY };
    if (window.StoryR76?.r84FocusHoldUntil > now() && state.camera?.focusTileId) return keep;
    if (r85Delivering() || document.querySelector("#worldDialogue:not([hidden]),.npc-bubble")) return keep;
    try {
      const id = r85GuideTileId();
      const t = id ? G.getTileById(state, id) : null;
      if (!t || !ownRect) return keep;
      const gx = (t.x + 0.5) * TILE, gy = (t.y + 0.5) * TILE;
      const r = { left: gx - TILE / 2 + camX, right: gx + TILE / 2 + camX, top: gy - TILE / 2 + camY, bottom: gy + TILE / 2 + camY };
      const view = { left: 0, top: 0, right: vw, bottom: vh };
      const visible = (r.left + r.right) / 2 >= 0 && (r.left + r.right) / 2 <= vw && (r.top + r.bottom) / 2 >= 0 && (r.top + r.bottom) / 2 <= vh;
      if (!visible) return keep;
      const b0 = r85CamBounds(vw, vh), room = b0 ? { minX: b0.minX - camX, maxX: b0.maxX - camX, minY: b0.minY - camY, maxY: b0.maxY - camY } : null;
      const best = r85BestShift(r, hudRects, view, ownRect, room);
      return best ? { x: camX + best.x, y: camY + best.y } : keep;
    } catch (e) { return keep; }
  }
  // camera：跟隨玩家置中，clamp 到世界邊界（世界比視口大才平移）
  // 鏡頭動畫（180ms）結束後只重算浮動標籤位置，不再呼叫 updateCamera、不移動鏡頭。
  let cameraLabelTimer = 0;
  // The order board is taller than its navigation tile. Keep the entire sign clear of the quest card.
  function clearOrderBoard(camX, camY, dock, playerRect, hud, scene, vw, vh) {
    if (!dock || !window.FarmWorld || !dock.height || mapViewMode() !== "natural") return { x: camX, y: camY };
    const sign = worldEl.querySelector('[data-station="order_board"]');
    if (!sign || sign.hidden || !sign.offsetWidth) return { x: camX, y: camY };
    const x = scene.left + sign.offsetLeft + camX, y = scene.top + sign.offsetTop + camY;
    const box = { left:x, right:x + sign.offsetWidth, top:y, bottom:y + sign.offsetHeight };
    const hit = (a,b) => a.left < b.right + 6 && a.right > b.left - 6 && a.top < b.bottom + 6 && a.bottom > b.top - 6;
    if (!hit(box,dock) || box.right < 0 || box.bottom < 0) return { x:camX, y:camY };
    const shifts = [[dock.right+12-x,0],[0,dock.bottom+12-y]].sort((a,b)=>a[0]+a[1]-b[0]-b[1]);
    const move = (r,dx,dy) => ({left:r.left+dx,right:r.right+dx,top:r.top+dy,bottom:r.bottom+dy});
    for (const [dx,dy] of shifts) {
      if (camX+dx>TILE*4 || camY+dy>TILE*4 || dx+dy>TILE*2.5) continue;
      const board = move(box,dx,dy), hero = move(playerRect,dx,dy);
      if (board.right>vw || board.bottom>vh || hero.right>vw || hero.bottom>vh) continue;
      if (hud.some(h=>hit(board,h)||hit(hero,h))) continue;
      return { x:camX+dx, y:camY+dy };
    }
    return {x:camX,y:camY};
  }
  function updateCamera(animate) {
    if (animate && typeof setTimeout === "function") { clearTimeout(cameraLabelTimer); cameraLabelTimer = setTimeout(() => { try { syncFloatingLabels(); } catch (e) {} }, 240); }
    if (!worldEl) return;
    const scene = $("mapScene"); if (!scene) return;
    const vw = scene.clientWidth, vh = scene.clientHeight;
    const worldW = state.map.width * TILE, worldH = state.map.height * TILE;
    if (r80bDecisionCameraHeld && state.camera && !state.camera.focusTileId) {
      worldEl.style.transform = "translate(" + Math.round(state.camera.x || 0) + "px," + Math.round(state.camera.y || 0) + "px)";
      syncFloatingLabels(); return;
    }
    let tile = null;
    // Sitting at the farm table is a held view; return to player follow when leaving it.
    if (state.camera && state.camera.focusTileId && (now() < (state.camera.focusUntil || 0) || document.body.dataset.reunion === 'true' || document.body.dataset.handover === 'true')) {
      tile = G.getTileById(state, state.camera.focusTileId);
    } else if (state.camera && state.camera.focusTileId) {
      clearCameraFocus();
    }
    if (!tile) tile = G.getTileById(state, state.player.tileId);
    if (!tile) return;
    const px0 = (tile.x + 0.5) * TILE, py0 = (tile.y + 0.5) * TILE;
    const desktopQuestDock = window.innerWidth >= 860 ? $("questDock") : null;
    const questDockRect = desktopQuestDock && !desktopQuestDock.hidden && getComputedStyle(desktopQuestDock).display !== "none" ? desktopQuestDock.getBoundingClientRect() : null;
    const sceneRect = scene.getBoundingClientRect();
    const avoidDesktopQuestDock = (cx, cy) => {
      if (!questDockRect || !questDockRect.width || !questDockRect.height) return { x: cx, y: cy };
      const rect = { left: sceneRect.left + px0 - TILE / 2 + cx, right: sceneRect.left + px0 + TILE / 2 + cx, top: sceneRect.top + py0 - TILE / 2 + cy, bottom: sceneRect.top + py0 + TILE / 2 + cy };
      if (rect.left >= questDockRect.right + 8 || rect.top >= questDockRect.bottom + 8 || rect.right <= questDockRect.left - 8 || rect.bottom <= questDockRect.top - 8) return { x: cx, y: cy };
      const shiftRight = questDockRect.right + 12 - rect.left;
      const shiftDown = questDockRect.bottom + 12 - rect.top;
      return shiftRight <= shiftDown ? { x: cx + shiftRight, y: cy } : { x: cx, y: cy + shiftDown };
    };
    if (mapViewMode() === "natural" && !window.FarmWorld) {
      const maxX = Math.max(0, worldW - vw), maxY = Math.max(0, worldH - vh);
      const centered = avoidDesktopQuestDock(vw / 2 - px0, vh / 2 - py0);
      const left = Math.min(maxX, Math.max(0, -centered.x));
      const top = Math.min(maxY, Math.max(0, -centered.y));
      state.camera.x = -left; state.camera.y = -top;
      if (!animate) scene.scrollTo(left, top);
      else scene.scrollTo({ left, top, behavior: "smooth" });
      if (!animate) worldEl.style.transition = "none";
      worldEl.style.transform = "translate(0px,0px)";
      if (!animate) { void worldEl.offsetWidth; worldEl.style.transition = ""; }
      return;
    }
    let camX = vw / 2 - px0, camY = vh / 2 - py0;
    ({ x: camX, y: camY } = avoidDesktopQuestDock(camX, camY));
    if (window.FarmWorld && mapViewMode() === "natural") {
      const fringe = TILE * 4;
      camX = Math.min(fringe, Math.max(vw - worldW - fringe, camX));
      camY = Math.min(fringe, Math.max(vh - worldH - fringe, camY));
    } else {
      camX = worldW <= vw ? (vw - worldW) / 2 : Math.min(0, Math.max(vw - worldW, camX));
      camY = worldH <= vh ? (vh - worldH) / 2 : Math.min(0, Math.max(vh - worldH, camY));
    }
    if (window.FarmWorld) { const hudSels = ["#questDock", ".seed-hud", "#worldMinimap", "header", ".tool-bar", ".side-tabs", "#farmDock", "#mobileControls", "#sceneActionBar", ".sun-chip", "#worldDialogue:not([hidden])"]; const hudRects = hudSels.flatMap((sel) => [...document.querySelectorAll(sel)]).filter((n) => !n.hidden && getComputedStyle(n).display !== "none" && getComputedStyle(n).visibility !== "hidden").map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0); const tileRectAt = (cx, cy) => ({ left: px0 - TILE / 2 + cx, right: px0 + TILE / 2 + cx, top: py0 - TILE / 2 + cy, bottom: py0 + TILE / 2 + cy }); const hitHud = (rect) => hudRects.find((h) => rect.left < h.right + 4 && rect.right > h.left - 4 && rect.top < h.bottom + 4 && rect.bottom > h.top - 4); for (let i = 0; i < 6; i++) { const rect = tileRectAt(camX, camY); const h = hitHud(rect); if (!h) break; const dxR = h.right + 8 - rect.left, dxL = h.left - 8 - rect.right, dyD = h.bottom + 8 - rect.top, dyU = h.top - 8 - rect.bottom; const opts = [{ d: Math.abs(dxR), x: dxR, y: 0 }, { d: Math.abs(dxL), x: dxL, y: 0 }, { d: Math.abs(dyD), x: 0, y: dyD }, { d: Math.abs(dyU), x: 0, y: dyU }].sort((a, b) => a.d - b.d); camX += opts[0].x; camY += opts[0].y; } const fringe2 = TILE * 4; if (mapViewMode() === "natural") { camX = Math.min(fringe2, Math.max(vw - worldW - fringe2, camX)); camY = Math.min(fringe2, Math.max(vh - worldH - fringe2, camY)); } ({ x: camX, y: camY } = r85AvoidGuideTarget(camX, camY, tileRectAt(camX, camY), hudRects, vw, vh));
      // 直式手機也有任務卡。只避開畫面上實際可見的卡片，不讓隱藏的新手卡影響鏡頭。
      const orderDock = $("questDock");
      const signDock = orderDock && !orderDock.hidden && getComputedStyle(orderDock).visibility === "visible"
        ? orderDock.getBoundingClientRect() : null;
      ({ x:camX, y:camY }=clearOrderBoard(camX,camY,signDock,tileRectAt(camX,camY),hudRects,sceneRect,vw,vh));
    }
    state.camera.x = camX; state.camera.y = camY;
    if (!animate) worldEl.style.transition = "none";
    worldEl.style.transform = "translate(" + Math.round(camX) + "px," + Math.round(camY) + "px)";
    if (!animate) { void worldEl.offsetWidth; worldEl.style.transition = ""; }
    window.ContentR6?.fitMapLabels(); syncFloatingLabels(); } function syncFloatingLabels() { try { keepTreasureReachable(); const hud2 = ["#questDock", ".seed-hud", "#worldMinimap", "header", ".tool-bar", ".sun-chip"].flatMap((sel) => [...document.querySelectorAll(sel)]).filter((n) => !n.hidden && getComputedStyle(n).display !== "none" && getComputedStyle(n).visibility !== "hidden").map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0); const worldScale = worldEl.offsetWidth ? worldEl.getBoundingClientRect().width / worldEl.offsetWidth : 1; worldEl.querySelectorAll(".ob-bar, .ob-dot-ready-crop, .tile-state-label").forEach((lab) => { let r = lab.getBoundingClientRect(); if (lab.classList.contains("tile-state-label")) { /* R75：標籤多了光性說明變高，鏡頭停好後原位仍撞到任務卡等 HUD 時也改掛田格下方（下方同樣被擋就維持原樣；鏡頭還在移動時不判斷，等 240ms 後那次同步）。 */ const hitsHud = (b) => hud2.some((h) => b.left < h.right && b.right > h.left && b.top < h.bottom && b.bottom > h.top); const downTop = r.bottom + (TILE + 12) * worldScale; const downFree = !hitsHud({ left: r.left, right: r.right, top: downTop, bottom: downTop + r.height }) && downTop + r.height <= window.innerHeight - 4; let camMoving = false; try { const tm = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(worldEl.style.transform || ""); const cm = tm ? new DOMMatrixReadOnly(getComputedStyle(worldEl).transform) : null; camMoving = !!cm && (Math.abs(cm.m41 - Number(tm[1])) > 0.5 || Math.abs(cm.m42 - Number(tm[2])) > 0.5); } catch (e) { camMoving = false; } if (lab.dataset.labelBelow !== "true" && (r.top < 4 || (!camMoving && hitsHud(r) && downFree)) && Number.isFinite(parseFloat(lab.style.top))) { lab.dataset.labelBelow = "true"; lab.dataset.labelTop = lab.style.top; lab.classList.add("tile-state-label-below"); lab.style.top = (parseFloat(lab.style.top) + TILE + 12) + "px"; let r2 = lab.getBoundingClientRect(); let need = 4; for (const hd of hud2) { if (r2.left < hd.right && r2.right > hd.left && r2.top < hd.bottom && r2.bottom > hd.top) need = Math.max(need, hd.bottom + 4); } let shift = TILE + 12; if (r2.top < need) { const dy = (need - r2.top) / (worldScale || 1); lab.style.top = (parseFloat(lab.style.top) + dy) + "px"; shift += dy; } lab.dataset.labelShift = String(shift); } else if (lab.dataset.labelBelow === "true") { const upBottom = r.top - (parseFloat(lab.dataset.labelShift) || (TILE + 12)) * worldScale; if (upBottom - r.height >= 4 && !hitsHud({ left: r.left, right: r.right, top: upBottom - r.height, bottom: upBottom })) { lab.classList.remove("tile-state-label-below"); if (lab.dataset.labelTop) lab.style.top = lab.dataset.labelTop; delete lab.dataset.labelBelow; delete lab.dataset.labelTop; delete lab.dataset.labelShift; } else { let need = 4; for (const hd of hud2) { if (r.left < hd.right && r.right > hd.left && r.top < hd.bottom && r.bottom > hd.top) need = Math.max(need, hd.bottom + 4); } if (r.top < need && Number.isFinite(parseFloat(lab.style.top))) { const dy = (need - r.top) / (worldScale || 1); lab.style.top = (parseFloat(lab.style.top) + dy) + "px"; lab.dataset.labelShift = String((parseFloat(lab.dataset.labelShift) || (TILE + 12)) + dy); } } } /* R77A：改掛田格下方時若蓋到田格動作列（折光、澆水鈕），整張標籤往左或往右移到動作列旁邊（不出畫面、不撞 HUD；兩邊都放不下就維持原位）；標籤回到上方或重畫時移回原位。 */ if (lab.dataset.labelBelow === "true" && Number.isFinite(parseFloat(lab.style.left))) { const baseLeft = lab.dataset.labelLeft != null ? parseFloat(lab.dataset.labelLeft) : parseFloat(lab.style.left); const cur = lab.getBoundingClientRect(), off = (parseFloat(lab.style.left) - baseLeft) * (worldScale || 1); const base = { left: cur.left - off, right: cur.right - off, top: cur.top, bottom: cur.bottom }; const sab = document.getElementById("sceneActionBar"), sabRect = sab && !sab.hidden ? sab.getBoundingClientRect() : null; let dx = 0; if (sabRect && sabRect.width > 0 && base.left < sabRect.right && base.right > sabRect.left && base.top < sabRect.bottom && base.bottom > sabRect.top) { const side = [sabRect.right + 6 - base.left, sabRect.left - 6 - base.right].filter((d) => base.left + d >= 4 && base.right + d <= window.innerWidth - 4 && !hitsHud({ left: base.left + d, right: base.right + d, top: base.top, bottom: base.bottom })).sort((a, b) => Math.abs(a) - Math.abs(b)); if (side.length) dx = side[0]; } if (dx) { lab.dataset.labelLeft = String(baseLeft); lab.style.left = (baseLeft + dx / (worldScale || 1)) + "px"; } else if (lab.dataset.labelLeft != null) { lab.style.left = baseLeft + "px"; delete lab.dataset.labelLeft; } } else if (lab.dataset.labelLeft != null) { lab.style.left = lab.dataset.labelLeft + "px"; delete lab.dataset.labelLeft; } r = lab.getBoundingClientRect(); } const hit = hud2.some((h) => r.left < h.right && r.right > h.left && r.top < h.bottom && r.bottom > h.top); lab.style.visibility = hit ? "hidden" : ""; lab.dataset.hudHidden = hit ? "true" : "false"; }); } catch (e) {}
    queueMapNameFit();
  }
  // 既有鏡頭更新及停穩回呼共用。等本輪語言替換完才量字寬，避免用中文寬度判斷英文字。
  let mapNameFitPending = false;
  function queueMapNameFit() {
    if (mapNameFitPending || !worldEl) return;
    mapNameFitPending = true;
    Promise.resolve().then(() => {
      mapNameFitPending = false;
      const scene = $("mapScene");
      if (!scene || !worldEl || !worldEl.offsetWidth) return;
      const view = scene.getBoundingClientRect();
      const viewX = view.left + scene.clientLeft, viewY = view.top + scene.clientTop;
      const left = Math.max(0, viewX), right = Math.min(innerWidth, viewX + scene.clientWidth);
      const top = Math.max(0, viewY), bottom = Math.min(innerHeight, viewY + scene.clientHeight);
      const world = worldEl.getBoundingClientRect();
      const scale = world.width / worldEl.offsetWidth || 1;
      // 鏡頭平移前先收起將被截斷的字，停穩後再以實際位置恢復，不逐幀量測。
      const target = /^translate\((-?\d+)px,\s*(-?\d+)px\)$/.exec(worldEl.style.transform);
      const panX = target ? viewX + Number(target[1]) - world.left : 0;
      const panY = target ? viewY + Number(target[2]) - world.top : 0;
      const changes = [];
      // 只調整不接收點擊的文字，保留人物、任務標記、方向箭頭和設施按鈕。
      for (const label of worldEl.querySelectorAll(".npc-nameplate,.npc-footname,.world-site-label")) {
        const box = label.getBoundingClientRect();
        if (!box.width) continue;
        // 任務名牌是相對定位，其他名牌是絕對定位。扣回上次補償，保留避讓人物的原位。
        const prop = label.parentElement.classList.contains("qmarker") ? "left" : "marginLeft";
        const x = box.left - (parseFloat(label.style[prop]) || 0) * scale;
        const center = x + box.width / 2;
        const leaving = (Math.abs(panX) > 1 && (x + panX < left || x + box.width + panX > right))
          || (Math.abs(panY) > 1 && (box.top + panY < top || box.bottom + panY > bottom));
        const hide = leaving || center <= left || center >= right || box.top < top || box.bottom > bottom || box.width > right - left;
        const dx = hide ? 0 : Math.max(left, Math.min(right - box.width, x)) - x;
        const offset = dx ? dx / scale + "px" : "";
        const visibility = hide ? "hidden" : "";
        if (label.style[prop] !== offset || label.style.visibility !== visibility) {
          changes.push({ label, prop, offset, visibility });
        }
      }
      for (const { label, prop, offset, visibility } of changes) {
        label.style[prop] = offset;
        label.style.visibility = visibility;
      }
    });
  }
  window.addEventListener("play-language", queueMapNameFit);
  // Re-evaluate against the unshifted marker after camera moves. Never shift
  // the actual map tile or the player's path when keeping a tap target clear.
  function keepTreasureReachable() {
    const marker = document.querySelector("[data-r66b-treasure]");
    const dock = $("farmDock");
    if (!marker || !dock) return;
    const r = marker.getBoundingClientRect(), d = dock.getBoundingClientRect();
    const last = Number(marker.dataset.dockShift || 0);
    const bottom = r.bottom - last, top = r.top - last;
    const clash = r.left < d.right && d.left < r.right && bottom > d.top - 6 && top < d.bottom;
    const shift = clash ? Math.max(-Math.ceil(r.height), Math.floor(d.top - bottom - 7)) : 0;
    if (last !== shift) {
      marker.dataset.dockShift = String(shift);
      marker.style.translate = shift ? "0 " + shift + "px" : "";
    }
  }
  function walkPath(path, onArrive) {
    if (moveTimer) { clearTimeout(moveTimer); moveTimer = null; }
    window.__farmJourney = null;
    player.oneShot = false;
    clearCameraFocus();
    if (!path || path.length === 0) { if (onArrive) onArrive(); else setPlayerIdle(); return; }
    state.player.action = "walk";
    let i = 0;
    const step = () => {
      if (i >= path.length) {
        moveTimer = null; state.player.action = "idle";
        if (onArrive) onArrive(); else setPlayerIdle();
        scheduleSave(); return;
      }
      const nextId = path[i++];
      const nt = G.getTileById(state, nextId);
      const cur = G.getTileById(state, state.player.tileId);
      state.player.facing = G.facingTo(cur, nt);
      state.player.tileId = nextId; state.player.x = nt.x; state.player.y = nt.y;
      positionPlayer(true);
      moveTimer = setTimeout(step, window.MOVE_MS);
    };
    step();
  }
  function mapActivationType(ev, tileId) {
    if (!ev) return "direct";
    if (ev.pointerType) {
      lastMapPointer = null;
      return ev.pointerType;
    }
    if (typeof window.PointerEvent === "function") {
      const pointer = lastMapPointer;
      lastMapPointer = null;
      if (pointer && pointer.tileId === tileId && now() - pointer.at <= MAP_POINTER_SEQUENCE_MAX_AGE_MS) {
        return pointer.pointerType;
      }
      if (ev.sourceCapabilities && ev.sourceCapabilities.firesTouchEvents) return "touch";
      return "mouse";
    }
    if (ev.sourceCapabilities && ev.sourceCapabilities.firesTouchEvents) return "touch";
    if (now() - lastTouchMapAt <= LEGACY_TOUCH_CLICK_WINDOW_MS) return "touch";
    return "mouse";
  }
  function touchFarmActionText(action) {
    if (action === "plant") {
      const crop = window.CROPS[selectedSeed];
      return `種${crop.name}（${crop.seedCost} 金）`;
    }
    if (action === "harvest") return "收成這格作物";
    if (action === "water") return "澆水這格作物";
    return "執行農作";
  }
  function renderTouchFarmPreview() {
    const el = $("touchActionPreview"); if (!el) return;
    if (!pendingTouchFarmAction) { el.hidden = true; el.textContent = ""; return; }
    el.hidden = false;
    el.textContent = "預覽：" + touchFarmActionText(pendingTouchFarmAction.action) + " · 再點同格確認";
  }
  function clearTouchFarmPreview(repaint) {
    if (!pendingTouchFarmAction) return;
    pendingTouchFarmAction = null;
    renderTouchFarmPreview();
    if (repaint !== false) paintGround();
  }
  function hideBuildWheel() {
    const el = $("buildWheel"); if (!el) return;
    el.hidden = true; el.innerHTML = "";
    clearBuildPreview();
  }
  function hideObjectBubble() {
    const el = $("objectBubble"); if (!el) return;
    el.hidden = true; el.innerHTML = "";
  }
  function hideSceneActions(keepActiveCare = false) {
    const el = $("sceneActionBar"); if (!el) return;
    el.hidden = true; el.innerHTML = "";
    if (keepActiveCare !== true) clearCarePopover();
  }
  let buildPreviewEl = null;
  function clearBuildPreview() { if (buildPreviewEl) { buildPreviewEl.hidden = true; delete buildPreviewEl.dataset.tileId; delete buildPreviewEl.dataset.state; } }
  function renderBuildPreview(tile) {
    if (!worldEl || !tile || currentTool() !== "build" || !state.interaction.buildType) { clearBuildPreview(); return; }
    const def = window.BUILDINGS[state.interaction.buildType]; if (!def) { clearBuildPreview(); return; }
    if (!buildPreviewEl) {
      buildPreviewEl = document.createElement("div");
      buildPreviewEl.className = "build-preview";
      buildPreviewEl.dataset.audit = "build-preview";
      buildPreviewEl.innerHTML = '<span class="build-preview-cost"></span>';
      worldEl.appendChild(buildPreviewEl);
    }
    const ok = !!(G.canBuildOn && G.canBuildOn(state, tile) && G.buildingUnlocked(state, def.id) && G.canAffordCost(state, def.cost) && !(G.buildingAtMaxCount && G.buildingAtMaxCount(state, def.id)));
    buildPreviewEl.className = "build-preview " + (ok ? "is-ok" : "is-blocked");
    buildPreviewEl.dataset.tileId = tile.id;
    buildPreviewEl.dataset.state = ok ? "ok" : "blocked";
    buildPreviewEl.dataset.buildType = def.id;
    buildPreviewEl.style.left = pxv(tile.x * TILE); buildPreviewEl.style.top = pxv(tile.y * TILE);
    buildPreviewEl.style.width = pxv(TILE); buildPreviewEl.style.height = pxv(TILE);
    buildPreviewEl.style.zIndex = 9400;
    const costText = buildCostText(def);
    const remain = Object.entries(def.cost || {}).map(([k, v]) => {
      const have = k === "coins" ? state.coins : ((state.materials && state.materials[k]) || 0);
      const name = k === "coins" ? "金" : ((window.MATERIALS[k] && window.MATERIALS[k].name) || k);
      return (have - v) + " " + name;
    }).join("、");
    const label = buildPreviewEl.querySelector(".build-preview-cost");
    if (label) label.textContent = "花費 " + costText + "・剩 " + remain;
    buildPreviewEl.hidden = false;
  }
  function tileViewportPoint(tileId, yf) {
    const scene = $("mapScene"), el = tileElOf(tileId);
    if (!scene || !el) return null;
    const sr = scene.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - sr.left + r.width / 2, y: r.top - sr.top + r.height * (yf == null ? 0.25 : yf) };
  }
  function elementViewportPoint(el, yf) {
    const scene = $("mapScene");
    if (!scene || !el) return null;
    const sr = scene.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - sr.left + r.width / 2, y: r.top - sr.top + r.height * (yf == null ? 0.2 : yf) };
  }
  function placeSceneOverlay(el, pt) {
    const scene = $("mapScene");
    if (!scene || !el || !pt) return;
    const pad = 12;
    const x = Math.max(pad, Math.min(scene.clientWidth - pad, pt.x));
    const y = Math.max(74, Math.min(scene.clientHeight - pad, pt.y));
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.style.maxHeight = "";
    // R72 P0：先錨點、後全框夾擠——原本只夾錨點，輪盤全框可被推出
    // 「場景可視範圍 ∩（視口 − 固定底欄）」外（橫式 844×390 建造輪 7 格僅 1 格可點；
    // #mapScene overflow:hidden 也會直接裁掉出界格）。
    if (typeof el.getBoundingClientRect !== "function" || typeof scene.getBoundingClientRect !== "function") return;
    const clampBox = () => {
      const sr = scene.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (!sr || !r || !r.width || !r.height) return null;
      const viewW = window.innerWidth || sr.right;
      const viewH = window.innerHeight || sr.bottom;
      const inset = measureFixedBottomInset().inset;
      const minLeft = Math.max(sr.left, 0) + 6;
      const maxRight = Math.min(sr.right, viewW) - 6;
      const minTop = Math.max(sr.top, 0) + 6;
      const maxBottom = Math.min(sr.bottom, viewH - inset) - 6;
      let dx = 0, dy = 0;
      if (r.right > maxRight) dx = maxRight - r.right;
      if (r.left + dx < minLeft) dx = minLeft - r.left; // 左緣優先：寬度放不下時保住左上可點
      if (r.bottom > maxBottom) dy = maxBottom - r.bottom;
      if (r.top + dy < minTop) dy = minTop - r.top;   // 上緣優先：高度不足時走捲動/限高保底
      if (dx || dy) {
        const curLeft = parseFloat(el.style.left) || 0;
        const curTop = parseFloat(el.style.top) || 0;
        el.style.left = (curLeft + dx) + "px";
        el.style.top = (curTop + dy) + "px";
      }
      return { fits: r.height <= (maxBottom - minTop), avail: maxBottom - minTop };
    };
    let res = clampBox();
    // 場景大半在摺疊外時（橫式常見），先把場景捲進視野再夾一次
    // （#mapScene 的 scroll-margin-bottom 已含 --fixed-bottom-inset，不會捲到固定底欄後面）
    if (res && !res.fits && typeof scene.scrollIntoView === "function") {
      try { scene.scrollIntoView({ block: "nearest" }); } catch (e) { scene.scrollIntoView(); }
      res = clampBox();
    }
    // 仍放不下：限高 + 內捲（CSS overflow-y:auto）保證每格可捲入可點
    if (res && !res.fits && res.avail > 60) {
      el.style.maxHeight = Math.floor(res.avail) + "px";
      clampBox();
    }
    // Fixed quest / thumb HUD can cover an otherwise viewport-clamped bubble.
    if (window.FarmWorld && (el.id === "objectBubble" || (el.classList && el.classList.contains("r74a-care-popover")))) {
      const r = el.getBoundingClientRect();
      const blocks = [...document.querySelectorAll("#farmDock, #farmMenu, #questDock, .seed-hud, header, .toolbar, .tool-bar, .side-tabs, #worldMinimap, #mobileControls button")]
        .filter((n) => !n.hidden && getComputedStyle(n).display !== "none" && getComputedStyle(n).visibility !== "hidden")
        .map((n) => n.getBoundingClientRect()).filter((b) => b.width && b.height);
      const xs = [r.left, 8, window.innerWidth - r.width - 8, ...blocks.flatMap((b) => [b.right + 8, b.left - r.width - 8])];
      const ys = [r.top, 8, window.innerHeight - r.height - 8, ...blocks.flatMap((b) => [b.bottom + 8, b.top - r.height - 8])];
      let best = null, distance = Infinity;
      for (const left of xs) for (const top of ys) {
        if (left < 6 || top < 6 || left + r.width > window.innerWidth - 6 || top + r.height > window.innerHeight - 6) continue;
        if (blocks.some((b) => left < b.right && left + r.width > b.left && top < b.bottom && top + r.height > b.top)) continue;
        const delta = (left - r.left) ** 2 + (top - r.top) ** 2;
        if (delta < distance) { distance = delta; best = { left, top }; }
      }
      if (best) {
        el.style.left = ((parseFloat(el.style.left) || 0) + best.left - r.left) + "px";
        el.style.top = ((parseFloat(el.style.top) || 0) + best.top - r.top) + "px";
      }
    }
  }
  function buildCostHtml(def) { return Object.entries(def.cost || {}).map(([k, v]) => `<span class="bw-cost">${escapeHtml(k === "coins" ? v + " 金" : v + " " + ((window.MATERIALS[k] && window.MATERIALS[k].name) || k))}</span>`).join("、"); }
  function buildCostText(def) {
    return Object.entries(def.cost || {}).map(([k, v]) => k === "coins" ? v + " 金" : v + " " + ((window.MATERIALS[k] && window.MATERIALS[k].name) || k)).join("、");
  }
  function buildCatalogStatus(type) {
    const def = window.BUILDINGS[type];
    if (!def) return { enabled: false, text: "找不到這個建物" };
    // R68B（第 5 項）：等級缺口與金幣（建材）缺口分開寫，兩者都滿足才顯示可建。
    const levelGap = Math.max(0, (def.unlockLevel || 1) - (state.level || 1));
    const costGap = buildingCostShortfall(def.cost);
    if (levelGap > 0 || costGap) return { enabled: false, text: [levelGap > 0 ? `需要 Lv ${def.unlockLevel}（還差 ${levelGap} 級）` : "", costGap].filter(Boolean).join("、") };
    if (G.buildingAtMaxCount && G.buildingAtMaxCount(state, type)) return { enabled: false, text: "數量已滿" };
    if (!G.canAffordCost(state, def.cost)) return { enabled: false, text: buildingCostShortfall(def.cost) || "資源不足" };
    return { enabled: true, text: "可以建造" };
  }
  function visibleBuildingCatalogTypes() {
    const unlocked = window.BUILDING_ORDER.filter((type) => G.buildingUnlocked(state, type));
    const next = window.BUILDING_ORDER.find((type) => !G.buildingUnlocked(state, type));
    return next ? unlocked.concat(next) : unlocked;
  }
  function placeBuildCatalog(box) {
    const scene = $("mapScene");
    box.style.left = "50%";
    box.style.transform = "translate(-50%, 0)";
    if (!scene || typeof scene.getBoundingClientRect !== "function") { box.style.top = "86px"; return; }
    const sr = scene.getBoundingClientRect();
    const header = document.querySelector("header");
    const toolbar = $("toolBar");
    const hr = header && typeof header.getBoundingClientRect === "function" ? header.getBoundingClientRect() : null;
    const tr = toolbar && typeof toolbar.getBoundingClientRect === "function" ? toolbar.getBoundingClientRect() : null;
    let top = hr ? Math.max(6, hr.bottom - sr.top + 8) : 86;
    let bottom = tr && tr.top > sr.top ? tr.top - sr.top - 8 : sr.height - 8;
    if (bottom <= top + 60) { top = 6; bottom = sr.height - 6; }
    box.style.maxHeight = Math.max(60, Math.floor(bottom - top)) + "px";
    box.style.top = Math.floor(top) + "px";
  }
  function avoidPlayerForBuild(box) { const playerEl = $("player"); if (!playerEl || typeof box.getBoundingClientRect !== "function") return; const scene0 = $("mapScene"); const sr0 = scene0 && typeof scene0.getBoundingClientRect === "function" ? scene0.getBoundingClientRect() : { top: 0 }; const questEl = $("questDock"); if (questEl) { const qb = box.getBoundingClientRect(), qr = questEl.getBoundingClientRect(); if (qr.width && qb.left < qr.right && qb.right > qr.left && qb.top < qr.bottom && qb.bottom > qr.top) box.style.top = Math.floor(qr.bottom - sr0.top + 8) + "px"; } const br = box.getBoundingClientRect(), pr = playerEl.getBoundingClientRect(); if (!pr.width || !(br.left < pr.right && br.right > pr.left && br.top < pr.bottom && br.bottom > pr.top)) return; const scene = $("mapScene"); const sr = scene && typeof scene.getBoundingClientRect === "function" ? scene.getBoundingClientRect() : { left: 0, right: window.innerWidth, top: 0 }; const dxRight = pr.right + 12 - br.left, dxLeft = pr.left - 12 - br.right; if (br.right + dxRight <= Math.min(sr.right, window.innerWidth) - 6) { box.style.left = (br.left - sr.left + br.width / 2 + dxRight) + "px"; return; } if (br.left + dxLeft >= Math.max(sr.left, 0) + 6) { box.style.left = (br.left - sr.left + br.width / 2 + dxLeft) + "px"; return; } const belowTop = pr.bottom + 8; const needH = box.scrollHeight || br.height; if (belowTop + needH <= window.innerHeight - 64) { box.style.top = Math.floor(belowTop - sr.top) + "px"; box.style.maxHeight = Math.floor(window.innerHeight - 64 - belowTop) + "px"; return; } box.style.maxHeight = Math.max(120, Math.floor(pr.top - 12 - br.top)) + "px"; }
  function showBuildCatalog() {
    const box = $("buildWheel"); if (!box) return;
    hideObjectBubble(); hideSceneActions();
    box.innerHTML = `<div class="build-catalog-hint">選一個建物，再點地面放置</div><button type="button" class="build-close" data-audit="build-close" aria-label="關閉建造選單" title="關閉建造選單">×</button>`;
    box.querySelector(".build-close").onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); setTool("hand"); };
    visibleBuildingCatalogTypes().forEach((type) => {
      const def = window.BUILDINGS[type]; if (!def) return;
      const status = buildCatalogStatus(type);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "build-wheel-btn" + (state.interaction.buildType === type ? " selected" : "");
      b.dataset.type = type;
      b.disabled = !status.enabled;
      b.title = `${def.name}・${buildCostText(def)}・${status.text}`;
      const effect = (def.levels && def.levels[0] && def.levels[0].effectLabel) || def.desc || ""; // R47：建造卡寫出效果，不再盲買
      b.innerHTML = `<span class="bw-ic">${px(def.icon)}</span><span class="bw-t">${escapeHtml(def.name)}${effect ? `<em class="bw-effect">${escapeHtml(effect)}</em>` : ""}<small><span class="bw-costs">${buildCostHtml(def)}</span><span class="bw-status">${escapeHtml(status.text)}</span></small></span>`;
      b.onclick = (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        state.interaction.buildType = type;
        $("farmHint").innerHTML = uiIcon(TOOL_UI_ICONS.build) + escapeHtml(`已選${def.name}，請點亮起的草地放置`);
        showBuildCatalog(); paintGround(); scheduleSave();
      };
      box.appendChild(b);
    });
    box.hidden = false;
    box.style.left = "50%";
    placeBuildCatalog(box); avoidPlayerForBuild(box);
    /* R75：避開任務卡往下移之後重算高度，選單下緣不伸到工具列後面或畫面外（內容可捲）。 */
    if (typeof box.getBoundingClientRect === "function") {
      const br = box.getBoundingClientRect(); const dock = $("farmDock"); const dr = dock && typeof dock.getBoundingClientRect === "function" ? dock.getBoundingClientRect() : null;
      const limit = Math.min(window.innerHeight - 8, dr && dr.height && dr.top > br.top + 120 && dr.left < br.right && dr.right > br.left ? dr.top - 8 : Infinity);
      /* 中期設施的卡片是稍後才補進來的，這裡不能量當下的高度，直接把上限壓到可用空間。 */
      const cap = Math.max(120, Math.floor(limit - br.top)); if (!(parseFloat(box.style.maxHeight) <= cap)) box.style.maxHeight = cap + "px";
    }
    /* R28：面板內已有「選一個建物」提示，浮動提示不重複顯示。 */
  }
  function buildOptionsForTile(tile) {
    if (!tile || tile.terrain !== "grass" || tile.object || tile.buildingId || tile.structureId || tile.blocked || tile.station || tile.npc) return [];
    return window.BUILDING_ORDER.filter((type) => {
      const def = window.BUILDINGS[type];
      return def && G.buildingUnlocked(state, type) && G.canAffordCost(state, def.cost) &&
        !(G.buildingAtMaxCount && G.buildingAtMaxCount(state, type));
    });
  }
  function showBuildWheel(tile) {
    const box = $("buildWheel"); if (!box || !tile) return;
    hideObjectBubble(); hideSceneActions();
    if (state.interaction.buildType) {
      buildFromWheel(tile.id, state.interaction.buildType);
      return;
    }
    const opts = buildOptionsForTile(tile);
    if (!opts.length) { toast("沒有可直接建造的項目"); hideBuildWheel(); return; }
    box.innerHTML = "";
    box.innerHTML = `<button type="button" class="build-close" data-audit="build-close" aria-label="關閉建造選單" title="關閉建造選單">×</button>`;
    box.querySelector(".build-close").onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); setTool("hand"); };
    opts.forEach((type) => {
      const def = window.BUILDINGS[type];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "build-wheel-btn";
      b.dataset.type = type;
      b.title = def.name + " " + buildCostText(def);
      b.innerHTML = `<span class="bw-ic">${px(def.icon)}</span><span class="bw-t">${escapeHtml(def.name)}</span>`;
      b.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); buildFromWheel(tile.id, type); };
      box.appendChild(b);
    });
    box.hidden = false;
    box.style.transform = ""; box.style.maxHeight = "";
    placeSceneOverlay(box, tileViewportPoint(tile.id, 0.15));
    onceHint("build_wheel", "點選項即建造；點空白處取消", "build");
  }
  function buildFromWheel(tileId, type) {
    const def = window.BUILDINGS[type];
    const r = G.buildBuilding(state, tileId, type, now());
    if (r.ok) {
      playAction("hoe");
      playSound("build");
      spawnVfx(tileId, "soil_dust");
      toast(def.name + "蓋好了", def.icon);
      state.interaction.buildType = null;
      hideBuildWheel();
      afterChange(true);
      buildMap();
      renderTileContext();
      showBuildCatalog();
    } else {
      spawnRing(tileId, false);
      toast(r.reason === "cost" ? "資源不足" : r.reason === "locked" ? "等級不足" : r.reason === "max_count" ? "數量已滿" : "不能建造");
    }
  }
  const SCENE_ACTION_META = {
    plant: ["plant", "種植"], harvest: ["harvest", "收成"], water: ["water", "澆水"], clear: ["clear", "清除"],
    build: ["build", "建造"], collect: ["basket", "收集"], use: ["glove", "使用"], deliver: ["check", "交付"],
    sell: ["coin", "賣出"], talk: ["talk", "交談"],
    refract: ["sun", "把光折到這裡"], ripen: ["sun", "催熟・用 2 點陽光"], wait_light: ["sun", "等光再收"],
  };
  function tileReadyCrop(tile) {
    if (!tile || tile.plotIndex == null || tile.plotIndex >= G.activePlotCount(state)) return false;
    const plot = state.plots[tile.plotIndex];
    return !!(plot && plot.cropId && G.getCropProgress(state, plot, now()).ready);
  }
  function sceneActionsForTile(tile) {
    if (!tile) return [];
    const actions = [];
    const add = (action, enabled) => {
      if (!actions.some((a) => a.action === action)) actions.push({ action, enabled: enabled !== false });
    };
    if (currentTool() === "build" && buildOptionsForTile(tile).length) add("build");
    const active = G.activePlotCount(state);
    if (tile.plotIndex != null && tile.plotIndex < active) {
      const plot = state.plots[tile.plotIndex];
      if (!plot || !plot.cropId) add("plant");
      else {
        const prog = G.getCropProgress(state, plot, now());
        if (prog.ready) add("harvest");
        else if (!prog.wet) add("water");
      }
    }
    if (tile.object) add("clear", currentTool() === "clear" || state.coins >= ((window.OBSTACLES[tile.object] || {}).clearCost || 0));
    if (tile.buildingId) add("collect");
    if (tile.station) {
      if (tile.station === "order_board" && state.orders.some((o) => G.canFulfill(state, o))) add("deliver");
      if (tile.station === "storage") add("sell", G.storageUsed(state) > 0);
      add("use");
    }
    if (tile.structureId && !tile.buildingId) add("use");
    if (tile.bridge || tile.event || tile.forage) add("use");
    if (tile.npc) add("talk");
    return actions.slice(0, 3);
  }
  function tileStateLabelText(tile) {
    if (!tile || tile.plotIndex == null) return "";
    const active = G.activePlotCount(state);
    if (tile.plotIndex >= active) return "未開墾・待解鎖";
    const plot = state.plots[tile.plotIndex];
    const sunlit = !!(G.isSunlit && G.isSunlit(state, tile.plotIndex, now()));
    const lightInfo = plot && plot.cropId && window.FarmSunplay ? window.FarmSunplay.traitInfo(plot.cropId) : null;
    const lightPreview = plot && plot.cropId && window.FarmSunplay && window.FarmSunplay.harvestPreview ? window.FarmSunplay.harvestPreview(state, plot, sunlit).text : "";
    const sunEffect = lightInfo && lightInfo.id === "sun" ? "在光裡：生長加速・收成多 1 份＋陽光 2" : "在光裡：生長加速";
    /* R78B：光快落在這一格時，標籤不再寫「還沒照到」（下面折光說明會接著寫「這格本來就會照到光」，兩句打架），改成講同一件事。 */
    const lightSoon = !sunlit && !!(plot && plot.cropId) && !!(G.sunpatchStatus && (G.sunpatchStatus(state, now()).previewPlots || []).includes(tile.plotIndex));
    const lightLine = !lightSoon || lightPreview.indexOf("・還沒照到：") < 0 ? lightPreview
      : lightInfo && lightInfo.id === "shade" ? lightPreview.replace(/・還沒照到：.*$/, "・光快落在這格了：照到就沒有陰涼加成")
      : lightPreview.replace("・還沒照到：", "・光快落在這格了：");
    const sunSuffix = lightLine ? `\n${lightLine}` : sunlit ? `\n${sunEffect}` : "";
    if (!plot || !plot.cropId) return "空地・可種植" + sunSuffix;
    const crop = window.CROPS[plot.cropId];
    const name = crop ? crop.name : "作物";
    const prog = G.getCropProgress(state, plot, now());
    const planted = state.map.tiles.filter((row) => row.plotIndex != null && row.plotIndex < active && state.plots[row.plotIndex] && state.plots[row.plotIndex].cropId).length;
    const nextStep = window.AdventureAPI && window.AdventureAPI.nextFarmStep ? window.AdventureAPI.nextFarmStep(state, now()) : null;
    const heldForLight = nextStep && ((nextStep.plotIndex === tile.plotIndex && (nextStep.action === "catch_sun" || nextStep.action === "refract")) || nextStep.holdPlotIndex === tile.plotIndex);
    const nextForPlot = nextStep && (nextStep.plotIndex === tile.plotIndex || nextStep.holdPlotIndex === tile.plotIndex);
    /* R82C 第 3 項：早市二選一還沒選時，田上只寫「現在收或等光」，不先替玩家寫「等光再收」；選了等光才寫已選。 */
    const r82cChoice = prog.ready && heldForLight ? r78bChoiceFor(tile) : null, r82cQueued = r82cChoice && r82cChoice.hasTradeoff && G.lightHarvestQueue ? G.lightHarvestQueue(state) : null;
    if (prog.ready && r82cChoice && r82cChoice.ok && r82cChoice.hasTradeoff) return (r82cQueued && r82cQueued.plotIndex === tile.plotIndex ? `已選等光・${name}` : `${name}・現在收或等光`) + sunSuffix;
    /* R84C 第 1 項：田上只寫狀態「留著等光」；「等光再收」與秒數、收益只在田邊動作列。 */
    if (prog.ready) return (nextForPlot && nextStep.action === "refract" ? `折光・${name}` : heldForLight ? `${name}・留著等光` : `${name}・可收成`) + sunSuffix;
    if (prog.wet) return name + "・已澆水" + sunSuffix;
    if (sunlit) return name + "・" + `已種 ${planted}／3 格` + sunSuffix;
    /* 光快落在這一格：任務卡教的是「在光裡澆水」（R83C 統一說法），標籤跟著講同一件事，不再寫「種滿再澆水」。 */
    if (nextForPlot && nextStep.action === "refract") return `折光・${name}` + sunSuffix;
    if (G.sunpatchStatus && (G.sunpatchStatus(state, now()).previewPlots || []).includes(tile.plotIndex)) return `在光裡澆水・${name}` + "\n光快落在這格了";
    return name + "・" + (planted < 3 ? `已種 ${planted}／3 格・種滿再澆水` : "待澆水");
  }
  /* R77A 第 1 項：這一格的折光說明。「這格本來就會照到」只在標籤還沒講到光的時候才補，免得同一件事寫兩次。 */
  function refractNoteForTile(tile, labelText) {
    try {
      if (!tile || tile.plotIndex == null || tile.plotIndex >= G.activePlotCount(state) || !window.FarmSunplay || !window.FarmSunplay.refractPreview) return "";
      const preview = window.FarmSunplay.refractPreview(state, tile.plotIndex, now());
      if (!preview.text) return "";
      if (preview.reason === "lit" && (G.isSunlit(state, tile.plotIndex, now()) || String(labelText || "").indexOf("光快落在這格了") >= 0)) return "";
      return preview.text;
    } catch (e) { return ""; }
  }
  function renderTileStateLabel(tile) {
    let label = $("tileStateLabel");
    const text = tileStateLabelText(tile);
    if (!text) { if (label) label.hidden = true; return; }
    if (!label) {
      label = document.createElement("div");
      label.id = "tileStateLabel"; label.className = "tile-state-label"; label.dataset.audit = "tile-state-label";
      const world = $("mapWorld"); if (!world) return;
      world.appendChild(label);
    }
    /* R81B：田上只留一行名稱；秒數與收成結果改由田邊動作列承擔。 */
    label.textContent = String(text).split("\n")[0];
    /* R81 整合：第二行（光性成果、光快落下）不再畫在田上，但留在提示文字裡，滑鼠停留或讀屏時仍讀得到。 */
    label.title = String(text).replace(/\n/g, "・");
    /* R77A 第 1 項：折光之前先寫出折過來會怎樣；不能折也寫原因。句子全部來自 FarmSunplay.refractPreview（跟動作列的折光鈕同一份規則）。 */
    /* R78B 第 2 項：熟了又有光要來的那一格，改寫成有數字的二選一（現在收幾份｜等幾秒收幾份＋陽光），這時不再疊折光說明。 */
    r78bLabelKey = r78bLabelKeyFor(tile, text);
    const waitChoice = r78bWaitChoiceRow(label, tile, text);
    const refractNote = waitChoice ? "" : refractNoteForTile(tile, text);
    if (refractNote) { label.textContent = String(text).split("\n")[0]; const note = document.createElement("span"); note.className = "r77a-refract-note"; note.dataset.audit = "r77a-refract-note"; note.setAttribute("aria-hidden", "true"); note.textContent = "\n" + refractNote; label.appendChild(note); }
    label.dataset.tileId = tile.id;
    label.classList.remove("tile-state-label-below");
    delete label.dataset.labelBelow; delete label.dataset.labelTop; delete label.dataset.labelShift; delete label.dataset.labelLeft;
    label.style.left = ((tile.x + 0.5) * TILE) + "px";
    label.style.top = (tile.y * TILE - 6) + "px";
    label.hidden = false;
  }
  function renderSceneActionsForSelection() {
    const bar = $("sceneActionBar"); if (!bar) return;
    const tile = selectedTileId ? G.getTileById(state, selectedTileId) : null; renderTileStateLabel(tile); renderSeeds(true);
    const toolActions = { hand: ["plant", "harvest"], water: ["water"], build: ["build"], clear: ["clear"], inspect: [] }[currentTool()] || [];
    const actions = sceneActionsForTile(tile);
    // R75 整合：光可以折到這一格、或蓄光瓶夠催熟時，把「把光折到這裡」「催熟」接在動作列後面（原本是每 250ms 重建的浮動泡泡，會被田格標籤蓋住）。
    const sunActions = tile && tile.plotIndex != null && tile.plotIndex < G.activePlotCount(state) && window.FarmSunplay && window.FarmSunplay.plotActions ? window.FarmSunplay.plotActions(state, tile.plotIndex, now()) : [];
    if (!tile || (!actions.length && !sunActions.length)) { hideSceneActions(!!tile && tile.id === carePopoverTileId); return; }
    const lightChoice = tile && tile.plotIndex != null ? r78bChoiceFor(tile) : null;
    const queuedLight = G.lightHarvestQueue ? G.lightHarvestQueue(state) : null;
    if (tile && tile.plotIndex != null) {
      const nextStep = window.AdventureAPI && window.AdventureAPI.nextFarmStep ? window.AdventureAPI.nextFarmStep(state, now()) : null;
      /* R80B：第一次折光只由任務卡教學鈕執行；田邊先不混入澆水等另一顆動作，
         也不建立「把光折到這裡」預覽。第一次光裡收成後才交回一般田格動作列。 */
      const firstRefractLesson = nextStep && nextStep.action === "refract" && nextStep.plotIndex === tile.plotIndex && !sunActions.some((row) => row.action === "refract");
      if (firstRefractLesson) { hideSceneActions(!!tile && tile.id === carePopoverTileId); return; }
      const heldForLight = nextStep && ((nextStep.plotIndex === tile.plotIndex && (nextStep.action === "catch_sun" || nextStep.action === "refract")) || nextStep.holdPlotIndex === tile.plotIndex);
      let filtered = actions.filter((a) => toolActions.includes(a.action));
      if (lightChoice && lightChoice.ok) {
        if (!lightChoice.hasTradeoff) filtered = filtered.filter((a) => a.action !== "harvest");
        filtered = filtered.slice(0, 1);
        filtered.push({ action: "wait_light", enabled: !(queuedLight && queuedLight.plotIndex === tile.plotIndex) });
      } else filtered = filtered.filter((a) => !(heldForLight && a.action === "harvest")).slice(0, 1);
      actions.splice(0, actions.length, ...filtered, ...sunActions); if (!actions.length) { hideSceneActions(!!tile && tile.id === carePopoverTileId); return; }
    }
    const made = [];
    actions.forEach((entry) => {
      const meta = SCENE_ACTION_META[entry.action] || ["glove", entry.action];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "scene-action-btn";
      b.dataset.action = entry.action;
      b.disabled = entry.enabled === false;
      b.title = meta[1];
      b.setAttribute("aria-label", meta[1]);
      const icon = {plant:'r89/sprout-32.png',water:'r89/water-32.png',harvest:'r89/wheat-32.png',collect:'r89/basket-32.png',deliver:'r89/basket-32.png',talk:'r84/face-32.png',use:'r89/note-32.png',sell:'r66/native/system_coin-32.png',clear:'r66/native/tool_clear-32.png',build:'r66/native/tool_build-32.png',refract:'content-r75/sun_mirror.png',ripen:'content-r75/sun_jar.png'}[entry.action];
      let actionLabel = meta[1], actionDetail = "";
      /* R82C 第 3 項：兩顆鈕都寫最後拿到什麼（幾份作物、幾金、陽光、錯過早市），數字跟規則同一份。 */
      if (lightChoice && lightChoice.ok && entry.action === "harvest") { actionLabel = "現在收"; actionDetail = lightChoice.nowShort; }
      if (lightChoice && lightChoice.ok && entry.action === "wait_light") {
        const selectedWait = queuedLight && queuedLight.plotIndex === tile.plotIndex;
        actionLabel = selectedWait ? (queuedLight.autoHarvest ? "等光中" : "已選等光") : "等光再收";
        actionDetail = lightChoice.hasTradeoff
          ? `等 ${lightChoice.seconds} 秒・${lightChoice.waitShort}`
          : `等 ${lightChoice.seconds} 秒・${lightChoice.waitQty} 份＋陽光 ${lightChoice.waitSunlight}・光到自動收成`;
      }
      b.innerHTML = `<span class="sab-ic">${icon?`<img src="assets/generated/${icon}${window.FARM_VERSION_QUERY||''}" width="28" height="28" alt="">`:px(meta[0])}</span><span class="sab-t">${actionLabel}${actionDetail ? `<small class="r79b-action-detail">${actionDetail}</small>` : ""}</span>`;
      if (actionDetail) {
        if (lightChoice && lightChoice.hasTradeoff) b.dataset.r79bTradeoff = entry.action;
        else b.dataset.r81bDetail = entry.action;
        b.title = `${actionLabel}・${actionDetail}`; b.setAttribute("aria-label", b.title);
      }
      /* R77A 第 1 項：折光鈕多一行「手鏡還能折 N 次」，完整的結果寫進按鈕說明。 */
      if (entry.action === "refract" && window.FarmSunplay && window.FarmSunplay.refractPreview) {
        const preview = window.FarmSunplay.refractPreview(state, tile.plotIndex, now());
        if (preview.buttonText) {
          const sub = document.createElement("small"); sub.className = "r77a-refract-left"; sub.dataset.audit = "r77a-refract-left"; sub.textContent = preview.buttonText;
          const textNode = b.querySelector(".sab-t"); if (textNode) textNode.appendChild(sub);
          const full = `${meta[1]}・${preview.buttonText}${preview.text ? "。" + preview.text : ""}`;
          b.title = full; b.setAttribute("aria-label", full);
        }
      }
      b.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); runSceneAction(entry.action, tile.id); };
      made.push(b);
    });
    /* 1.2.1：內容一樣就不重建。畫面每秒會重算好幾次，手指按著的那顆鈕如果剛好被換掉，那一下就白按了。 */
    const signature = [tile.id].concat(made.map((b) => [b.dataset.action, b.disabled, b.title, b.innerHTML].join("|"))).join("\n");
    if (bar.hidden || bar.dataset.signature !== signature || bar.children.length !== made.length) { bar.innerHTML = ""; made.forEach((b) => bar.appendChild(b)); bar.dataset.signature = signature; }
    bar.hidden = false;
    syncSceneActionBarInset(); avoidPlayerWithSceneBar(bar); const avoidUntil = performance.now() + 1600; const avoidTrack = () => { if (bar.hidden) return; avoidPlayerWithSceneBar(bar); if (performance.now() < avoidUntil) requestAnimationFrame(avoidTrack); }; requestAnimationFrame(avoidTrack);
  }
  // 主角走路時持續避讓：每次先回到預設位置再量，交集才抬到主角上方（R58：只在出現瞬間判斷會被走過來的主角蓋到）。
  function avoidPlayerWithSceneBar(bar) {
    try { const playerEl = $("player"); if (!playerEl || typeof bar.getBoundingClientRect !== "function") return; bar.style.bottom = ""; const br = bar.getBoundingClientRect(), pr = playerEl.getBoundingClientRect(); const hit = Math.max(0, Math.min(br.right, pr.right) - Math.max(br.left, pr.left)) * Math.max(0, Math.min(br.bottom, pr.bottom) - Math.max(br.top, pr.top)); bar.classList.toggle("scene-action-avoid-player", hit > 0); if (hit > 0) bar.style.bottom = sceneBarLift(br, pr) + "px"; } catch (e) {}
  }
  // 矮手機（320×568、360×640）主角上方緊貼任務卡，動作列抬上去會躲到卡片後面點不到：改放主角腳下，仍在工具列上方。
  function sceneBarLift(br, pr) {
    const vh = window.innerHeight, above = Math.max(8, vh - pr.top + 10);
    const rectOf = (id) => { const node = $(id), r = node && !node.hidden && typeof node.getBoundingClientRect === "function" ? node.getBoundingClientRect() : null; return r && r.width && r.height ? r : null; };
    const quest = rectOf("questDock"), dock = rectOf("farmDock"), top = vh - above - br.height;
    const covered = !!quest && br.left < quest.right && br.right > quest.left && top < quest.bottom + 4 && top + br.height > quest.top - 4;
    const chip = rectOf("sunChip"), chipLow = chip && br.left < chip.right && br.right > chip.left ? chip.bottom + 6 : 0; // 陽光提示籤也在這一帶，一起讓開
    const below = Math.max(pr.bottom + 8, chipLow);
    return covered && below + br.height <= (dock ? dock.top : vh) - 4 ? vh - below - br.height : above;
  }
  function runSceneAction(action, tileId) {
    const tile = G.getTileById(state, tileId); if (!tile) return;
    hideBuildWheel(); hideObjectBubble(); clearTouchFarmPreview(false);
    // R75 整合：折光與催熟不用走過去，手鏡與蓄光瓶帶在身上，按了就生效。
    if (action === "wait_light") {
      const result = G.queueLightHarvest ? G.queueLightHarvest(state, tile.plotIndex, now()) : { ok: false };
      toast(result.ok ? result.choice.helpText : "這道光已經不能等了，直接收成吧。");
      if (result.ok) { scheduleSave(); renderSceneActionsForSelection(); updateQuickHarvest(); }
      return;
    }
    if (action === "refract" || action === "ripen") { if (window.FarmSunplay && window.FarmSunplay.runPlotAction) window.FarmSunplay.runPlotAction(action, tile.plotIndex); return; }
    if (action === "build") { showBuildWheel(tile); return; }
    if (action === "deliver") { deliverOrderAtBoard(tile); return; }
    if (action === "sell") { sellAtStorage(tile); return; }
    if (action === "use" || action === "talk") {
      if (tile.station) useStation(tile);
      else if (tile.structureId) useStructure(tile);
      else if (tile.bridge) useBridge(tile);
      else if (tile.event) useEvent(tile);
      else if (tile.forage) useForage(tile);
      else if (tile.npc) useNpc(tile);
      return;
    }
    spawnRing(tileId, true);
    moveAndAct(tileId, action);
  }
  function deliverOrderAtBoard(tile) {
    const order = state.orders.find((o) => G.canFulfill(state, o));
    if (!order) { useStation(tile); return; }
    const impact = G.orderStoryImpact ? G.orderStoryImpact(state, order) : null;
    if (impact && impact.risky) {
      switchTab("orders");
      document.querySelector(".side-panel").classList.add("world-panel-open");
      renderOrders();
      toast(`${impact.warning} 請在訂單卡確認後再交付。`);
      return;
    }
    const plan = G.planMoveTo(state, tile.id);
    if (!plan) { toast("走不到交付點"); return; }
    spawnRing(tile.id, true);
    walkPath(plan.path, () => {
      const stand = G.getTileById(state, plan.standId);
      state.player.facing = G.facingTo(stand, tile);
      playAction("station", state.player.facing);
      const r = G.fulfillOrder(state, order.id, now());
      if (r.ok) {
        G.advanceStory(state, "deliver");
        spawnVfx(tile.id, "product_pop");
        playSound("order");
        enqueueResultFeedback(r);
        afterChange(true); renderOrders();
      } else toast("交付條件不足");
    });
  }
  function sellAtStorage(tile) {
    const plan = G.planMoveTo(state, tile.id);
    if (!plan) { toast("走不到出貨箱"); return; }
    spawnRing(tile.id, true);
    walkPath(plan.path, () => {
      const stand = G.getTileById(state, plan.standId);
      state.player.facing = G.facingTo(stand, tile);
      playAction("carry", state.player.facing);
      const r = G.sellAll(state, now());
      if (r.coins > 0) { spawnVfx(tile.id, "product_pop"); playSound("coin"); toast("賣出 +" + fmtNum(r.coins)); afterChange(true); renderOrders(); }
      else toast("沒有可賣出的物品");
    });
  }
  function homeTileIdForAnimal(a) {
    const b = a && state.buildings.find((x) => x.id === a.homeId);
    return b ? b.tileId : state.player.tileId;
  }
  function showBuildingBubble(buildingId, anchorEl) {
    const bld = state.buildings.find((x) => x.id === buildingId); if (!bld) return;
    const def = window.BUILDINGS[bld.type], box = $("objectBubble"); if (!def || !box) return;
    const side = document.querySelector(".side-panel");
    if (window.FarmWorld && side) side.classList.remove("world-panel-open");
    hideBuildWheel(); hideSceneActions();
    box.innerHTML = "";
    const add = (action, icon, label, enabled) => {
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "object-bubble-btn"; btn.dataset.action = action; btn.disabled = enabled === false;
      btn.title = label; btn.innerHTML = `<span class="obb-ic">${px(icon)}</span><span class="obb-t">${label}</span>`;
      btn.onclick = (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (action === "collect") collectBuildingFromBubble(bld.id);
        if (action === "use") {
          const tile = G.getTileById(state, bld.tileId);
          if (tile && tile.structureId) useStructure(tile);
          hideObjectBubble();
        }
        if (action === "upgrade") {
          const tile = G.getTileById(state, bld.tileId);
          if (tile) {
            selectedTileId = tile.id;
            state.interaction.selectedTileId = tile.id;
            const panel = document.querySelector(".side-panel");
            if (panel) { panel.classList.remove("panes-collapsed"); if (window.FarmWorld) panel.classList.add("world-panel-open"); }
            switchTab("tile");
            renderTileContext();
          }
          hideObjectBubble();
        }
      };
      box.appendChild(btn);
    };
    const isHome = G.buildingEffect(bld).unlockAnimal;
    add(isHome ? "collect" : "use", isHome ? "basket" : "glove", isHome ? "收集" : "使用", true);
    add("upgrade", "upgrade", "升級", true);
    box.hidden = false;
    placeSceneOverlay(box, elementViewportPoint(anchorEl, 0.08));
  }
  function collectBuildingFromBubble(buildingId) {
    const bld = state.buildings.find((x) => x.id === buildingId); if (!bld) return;
    const tileId = bld.tileId || state.player.tileId;
    const r = G.collectHome(state, bld.id, now());
    if (r.total > 0) {
      playAction("collect"); playSound("collect"); spawnVfx(tileId, "product_pop"); toast("收集 " + r.total);
      hideObjectBubble(); afterChange(true);
    } else toast("尚無可收集產物");
  }
  function showAnimalBubble(animalId, anchorEl) {
    const a = state.animals.find((x) => x.id === animalId); if (!a) return;
    const def = window.ANIMALS[a.type], box = $("objectBubble"); if (!def || !box) return;
    hideBuildWheel(); hideSceneActions();
    const t = now();
    const prog = G.animalProgress(state, a, t);
    const canFeed = Object.keys(def.feedCost || {}).every((k) => (state.storage.items[k] || 0) >= def.feedCost[k]) && t - (a.lastFedAt || 0) >= window.CARE_COOLDOWN_MS;
    const buttons = [
      { action: "collect", icon: "basket", label: "收集", enabled: prog.ready },
      { action: "feed", icon: "bowl", label: "餵食", enabled: canFeed },
      { action: "water", icon: "drop", label: "澆水", enabled: t - (a.lastWateredAt || 0) >= window.CARE_COOLDOWN_MS },
      { action: "groom", icon: "brush", label: "梳理", enabled: t - (a.lastGroomedAt || 0) >= window.CARE_COOLDOWN_MS },
    ];
    box.innerHTML = "";
    buttons.forEach((cfg) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "object-bubble-btn"; b.dataset.action = cfg.action; b.disabled = !cfg.enabled;
      b.title = cfg.label; b.innerHTML = `<span class="obb-ic">${px(cfg.icon)}</span><span class="obb-t">${cfg.label}</span>`;
      b.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); careAnimalFromBubble(animalId, cfg.action); };
      box.appendChild(b);
    });
    box.hidden = false;
    placeSceneOverlay(box, elementViewportPoint(anchorEl, 0.1));
  }
  function careAnimalFromBubble(animalId, action, arrived) {
    const a = state.animals.find((x) => x.id === animalId); if (!a) return;
    const tileId = homeTileIdForAnimal(a);
    if (window.FarmWorld && !arrived) {
      hideObjectBubble();
      const animation = action === "water" ? "water" : action === "feed" ? "sow" : "collect";
      if (!window.__farm.travelAndDo(tileId, animation, () => careAnimalFromBubble(animalId, action, true))) toast("先走完這段路，再照顧動物。");
      return;
    }
    let r = null;
    if (action === "collect") r = G.collectAnimal(state, animalId, now());
    else if (action === "feed") r = G.feedAnimal(state, animalId, now());
    else if (action === "water") r = G.waterAnimal(state, animalId, now());
    else if (action === "groom") r = G.groomAnimal(state, animalId, now());
    if (!r || !r.ok) { toast("現在不能執行"); renderSceneActionsForSelection(); return; }
    if (action === "collect") { playAction("carry"); playSound(r.product === "milk" ? "milk" : "collect"); spawnVfx(tileId, "product_pop"); toast("收集 " + (r.added || 0) + " " + itemName(r.product)); }
    if (action === "feed") { playAction("sow"); playSound("feed"); if (r.product === "egg") playSound("hen_scared", {delay: .2}); spawnVfx(tileId, "feed_bits", { sheet: "care_vfx" }); toast("餵食 +" + itemName(r.product)); G.advanceStory(state, "care_animal", now()); }
    if (action === "water") { playAction("water"); playSound("water"); spawnVfx(tileId, "water_splash", { sheet: "care_vfx" }); toast("澆水"); G.advanceStory(state, "care_animal", now()); }
    if (action === "groom") { playAction("build"); playSound("groom"); spawnVfx(tileId, "groom_sparkle", { sheet: "care_vfx" }); toast("梳理"); G.advanceStory(state, "care_animal", now()); }
    hideObjectBubble();
    afterChange(true);
  }
  // 點地圖磚：桌機保留點擊即操作；觸控先給地圖內 action dock。
  function handleMapClick(tileId, activationType) {
    if (hasOpenModal()) return;
    const isTouch = activationType === "touch";
    if (pendingTouchFarmAction && (!isTouch || pendingTouchFarmAction.tileId !== tileId)) clearTouchFarmPreview(false);
    hideBuildWheel(); hideObjectBubble();
    selectedTileId = tileId; state.interaction.selectedTileId = tileId;
    const tile = G.getTileById(state, tileId);
    const tool = currentTool();
    if (tile && tile.adventureSite && window.FarmWorld) { window.FarmWorld.visitSite(tile.adventureSite); return; }
    renderTileContext();
    if (!window.FarmWorld) switchTab("tile");
    renderSceneActionsForSelection();
    if (tool === "inspect") { updateMap(now()); inspectTile(tile); return; }
    // R74A follow-up：空田維持一鍵播種；照顧方式面板在播種完成後短暫出現。
    if (carePopoverTileId && carePopoverTileId !== tileId) clearCarePopover();

    // 站點：任何工具點站點都走過去 + 播站點動作 + 觸發效果
    if (tile.station) {
      // Reading orders is free. Walking up to the board must never submit or spend anything.
      if (isTouch && tile.station !== "order_board") { spawnRing(tile.id, true); updateMap(now()); return; }
      useStation(tile); updateMap(now()); return;
    }
    // 多格建築/結構：走過去互動（雞舍/畜舍收集、市集賣出、農舍歇息）
    if (tile.structureId) { if (isTouch) { spawnRing(tile.id, true); updateMap(now()); return; } useStructure(tile); updateMap(now()); return; }
    // Stage 5：斷橋（走過去修橋 / 過橋）、事件點（走過去觸發）
    if (tile.bridge) { if (isTouch) { spawnRing(tile.id, true); updateMap(now()); return; } useBridge(tile); updateMap(now()); return; }
    if (tile.event) { if (isTouch) { spawnRing(tile.id, true); updateMap(now()); return; } useEvent(tile); updateMap(now()); return; }
    if (tile.forage) { if (isTouch) { spawnRing(tile.id, true); updateMap(now()); return; } useForage(tile); updateMap(now()); return; }
    // Stage 6：NPC（走過去交談）
    if (tile.npc) { if (isTouch) { spawnRing(tile.id, true); updateMap(now()); return; } useNpc(tile); updateMap(now()); return; }

    if (tileReadyCrop(tile)) {
      clearTouchFarmPreview(false);
      spawnRing(tileId, true); moveAndAct(tileId, "harvest"); updateMap(now()); return;
    }

    const act = actionTargetFor(tool, tile);
    if (act.invalid && isTouch && sceneActionsForTile(tile).length) {
      clearTouchFarmPreview(false); spawnRing(tileId, true); renderSceneActionsForSelection(); updateMap(now()); return;
    }
    if (act.invalid) { clearTouchFarmPreview(false); if (tile.plotIndex != null) renderTileStateLabel(tile); toast(act.invalid); state.interaction.lastInvalidReason = act.invalid; spawnRing(tileId, false); updateMap(now()); return; }
    if (act.action) {
      if (act.action === "build") { clearTouchFarmPreview(false); showBuildWheel(tile); updateMap(now()); return; }
      if (isTouch && tile.plotIndex != null) {
        if (act.action !== "plant" && act.action !== "harvest") { clearTouchFarmPreview(false); spawnRing(tileId, true); renderSceneActionsForSelection(); updateMap(now()); return; }
      }
      clearTouchFarmPreview(false);
      spawnRing(tileId, true); moveAndAct(tileId, act.action); updateMap(now()); return;
    }
    // 無動作：若可走就走過去
    if (G.isWalkable(state, tile)) {
      const path = G.bfsPath(state, state.player.tileId, tileId);
      if (path) { spawnRing(tileId, true); walkPath(path); } else toast("走不到那裡");
    } else {
      spawnRing(tileId, false); toast(blockedReason(tile));
    }
    updateMap(now());
  }
  // 站點：走到相鄰 → 面向站點 → 播動作 → 觸發效果
  function useStation(tile) {
    const st = window.STATIONS[tile.station]; if (!st) return;
    const plan = G.planMoveTo(state, tile.id);
    if (!plan) { toast("走不到 " + st.name); return; }
    spawnRing(tile.id, true);
    walkPath(plan.path, () => {
      const stand = G.getTileById(state, plan.standId);
      state.player.facing = G.facingTo(stand, tile);
      playAction(st.action, state.player.facing);
      resolveStation(st);
    });
  }
  // 多格結構：走到相鄰 → 面向 → 動作 → 效果
  function useStructure(tile) {
    const s = G.structureAt(state, tile.id); if (!s) return;
    const plan = G.planMoveToStructure(state, s.id);
    if (!plan) { toast("走不到 " + s.name); return; }
    spawnRing(tile.id, true);
    walkPath(plan.path, () => {
      const stand = G.getTileById(state, plan.standId);
      state.player.facing = G.facingTo(stand, { x: s.x + s.w / 2, y: s.y + s.h / 2 });
      resolveStructure(s);
    });
  }
  function resolveStructure(s) {
    const t = now();
    if (s.interaction === "coop" || s.interaction === "barn") {
      const b = state.buildings.find((x) => x.structureId === s.id);
      if (b) {
        const r = G.collectHome(state, b.id, t);
        if (r.total > 0) { playAction("collect"); playSound("collect"); spawnVfx(state.player.tileId, "product_pop"); toast("收集 " + r.total + " 份產物", "basket"); afterChange(true); }
        else { playAction("use"); toast("現在沒東西可以收，先買隻動物或餵餵牠們吧"); }
      }
    } else if (s.interaction === "shop") {
      playAction("collect");
      if (window.FarmWorld) { window.FarmWorld.openMarket(); return; }
      const r = G.sellAll(state, t);
      if (r.coins > 0) { spawnVfx(state.player.tileId, "product_pop"); const c = tileCenter(state.player.tileId); flyCoinsToHud(c.x, c.y, 6); playSound("coin"); toast("市集賣出 " + r.qty + " 個 → +" + fmtNum(r.coins) + " 金", "coin"); afterChange(true); renderOrders(); }
      else toast("倉庫沒有可賣的東西");
    } else { // home（農舍）
      playAction("use");
      if (window.FarmWorld) { window.FarmWorld.openKitchen(); return; }
      const cap = G.storageCapacity(state), used = G.storageUsed(state);
      toast("農舍・Lv " + state.level + "・金幣 " + fmtNum(state.coins) + "・倉庫 " + used + "/" + cap, "house");
    }
    updateMap(now());
  }
  // Stage 5：斷橋 — 已修好則過橋；未修則走到橋邊，條件足夠就修橋（消耗木材/石頭）
  function useBridge(tile) {
    if (state.flags.bridgeRepaired) {
      const path = G.bfsPath(state, state.player.tileId, tile.id);
      if (path) { spawnRing(tile.id, true); walkPath(path); } else toast("走不到橋上");
      return;
    }
    const plan = G.planMoveTo(state, tile.id); // 橋未修不可走 → 走到西岸相鄰磚
    if (!plan) { toast("走不到斷橋邊"); return; }
    spawnRing(tile.id, true);
    walkPath(plan.path, () => {
      const stand = G.getTileById(state, plan.standId);
      state.player.facing = G.facingTo(stand, tile);
      const chk = G.canRepairBridge(state);
      if (!chk.ok) {
        if (chk.reason === "chapter") toast(window.FarmWorld ? "先把第一餐帶給老農班伯，再來修橋。" : "先完成序章任務（清開舊路 6/6）才能修橋", window.FarmWorld ? "" : "lock");
        else if (chk.reason === "materials") toast("修橋的木料石頭還不夠，跟著任務清大樹和巨石", "wood");
        else toast("目前無法修橋");
        spawnRing(tile.id, false); renderTileContext(); renderQuestDock(); return;
      }
      playAction("build", state.player.facing); spawnVfx(state.player.tileId, "soil_dust");
      const r = G.repairBridge(state, now());
      if (r.ok) { playSound("build"); toast("斷橋修好了！東林空地解鎖", "bridge"); buildStaticObjects(); paintGround(); afterChange(true); renderTileContext(); renderQuestDock(); }
    });
  }
  // Stage 5：事件點 — 走過去觸發，首次給一次性獎勵 + 推進故事
  function useEvent(tile) {
    const plan = G.planMoveTo(state, tile.id);
    if (!plan) { toast("先修好斷橋才能過去東林"); spawnRing(tile.id, false); return; }
    spawnRing(tile.id, true);
    walkPath(plan.path, () => {
      const ev = window.EVENTS[tile.event];
      if (tile.event === "east_deep_gate") {
        const st = G.eastDeepStatus ? G.eastDeepStatus(state) : null;
        if (st && st.unlocked) {
          playAction("use", state.player.facing);
          toast("東林深處小徑已開通", "pine");
          renderTileContext(); updateMap(now()); return;
        }
        const r = G.unlockEastDeep ? G.unlockEastDeep(state, now()) : { ok: false, reason: "unknown" };
        if (r.ok) {
          playAction("build", state.player.facing);
          spawnVfx(tile.id, "valid_ring");
          toast("東林深處開通，收藏「東林年輪拓印」", "pine");
          buildStaticObjects(); paintGround(); afterChange(true); renderTileContext(); return;
        }
        if (r.reason === "story") toast("先完成東林採集回報，再整理深處小徑。");
        else if (r.reason === "cost") toast("東林深處材料不足，查看缺口清單。");
        else toast("目前無法整理東林深處。");
        renderTileContext(); renderQuestDock(); return;
      }
      const r = G.triggerEvent(state, tile.event, now());
      if (!r.ok) return;
      if (!r.already && r.reward) {
        playAction("collect", state.player.facing); spawnVfx(state.player.tileId, "product_pop");
        const gains = [];
        if (r.reward.coins) gains.push("金幣 +" + fmtNum(r.reward.coins));
        if (r.reward.materials) for (const k in r.reward.materials) gains.push(window.MATERIALS[k].name + " +" + r.reward.materials[k]);
        toast(ev.name + "：" + gains.join("、"), "tree");
      } else { playAction("use", state.player.facing); toast(ev.name + "：" + ev.desc, "tree"); }
      afterChange(true); renderTileContext();
    });
  }
  function useForage(tile) {
    const node = (window.FORAGE_NODES || []).find((n) => n.id === tile.forage);
    if (!node) return;
    const plan = G.planMoveTo(state, tile.id);
    if (!plan) { toast("要先修好橋才能靠近採集點"); spawnRing(tile.id, false); return; }
    spawnRing(tile.id, true);
    walkPath(plan.path, () => {
      const cur = G.currentQuest(state);
      if (!node.starter && ((cur && cur.id === "discover_east_forage") || window.FarmWorld) && !state.flags.eastForageDiscovered) {
        const r = G.discoverForage(state, tile.forage, now());
        if (r.ok) {
          playAction("use", state.player.facing);
          spawnVfx(tile.id, "valid_ring");
          toast("已記下採集點：" + node.name, "flag");
          afterChange(true); renderTileContext(); return;
        }
      }
      const r = G.gatherForage(state, tile.forage, now());
      if (r.ok) {
        playAction("collect", state.player.facing);
        spawnVfx(tile.id, "product_pop");
        toast("採集 +" + r.added + " " + itemName(node.itemId) + (r.lost ? "（倉庫滿了，" + r.lost + " 份帶不回來）" : ""), itemIconId(node.itemId));
        afterChange(true); renderTileContext();
      } else if (r.reason === "undiscovered") {
        toast("先辨認這個採集點。");
      } else if (r.reason === "cooldown") {
        toast("採集點還在恢復，稍後再來。");
      } else if (r.reason === "locked_deep") {
        toast("先整理東林深處小徑，才能採這裡。");
      } else {
        toast("現在還不能採集。");
      }
    });
  }
  // Stage 6：NPC 對話 — 走到相鄰 → 面向 → 主角互動動作 + NPC talk 動畫 + 地圖泡泡 + 側欄記錄
  const npcLineIdx = {};
  let bubbleTimer = null;
  /* 1.2.1：泡泡停多久看字數。16 字以內照舊 2.8 秒，之後每多一字加 0.09 秒，最多 6 秒。 */
  const BUBBLE_MIN_MS = 2800, BUBBLE_MAX_MS = 6000, BUBBLE_SHORT_CHARS = 16, BUBBLE_MS_PER_CHAR = 90;
  function bubbleHoldMs(line) {
    const chars = Array.from(String(line == null ? "" : line).replace(/\s/g, "")).length;
    return Math.min(BUBBLE_MAX_MS, BUBBLE_MIN_MS + Math.max(0, chars - BUBBLE_SHORT_CHARS) * BUBBLE_MS_PER_CHAR);
  }
  function closeNpcBubble() {
    if (bubbleTimer) { clearTimeout(bubbleTimer); bubbleTimer = null; }
    const old = worldEl && worldEl.querySelector(".npc-bubble"); if (old) old.remove();
  }
  function useNpc(tile) {
    const npc = window.NPCS[tile.npc]; if (!npc) return;
    const plan = G.planMoveTo(state, tile.id);
    if (!plan) { toast("走不到 " + npc.name); return; }
    spawnRing(tile.id, true);
    walkPath(plan.path, () => {
      const stand = G.getTileById(state, plan.standId);
      state.player.facing = G.facingTo(stand, tile);
      // Stage 10：走到 NPC 時，若目前沒有委託且冷卻已過，自動生成一張新委託（走近即觸發，非按鈕）；
      // 放在 npcDialogue() 之前，這樣這次的台詞就會是新委託的 flavorOffer。
      G.ensureNpcRequestState(state);
      if (G.ensureEastForageReportRequest) G.ensureEastForageReportRequest(state, now());
      if (!state.npcRequests[tile.npc] && G.ensureNpcSideQuestRequest) G.ensureNpcSideQuestRequest(state, tile.npc, now());
      if (!state.npcRequests[tile.npc]) {
        const chk = G.canRequestFrom(state, tile.npc, now());
        if (chk.ok) G.generateNpcRequest(state, tile.npc, now(), Math.random);
      }
      const storyChoice = window.AdventureAPI && window.AdventureAPI.mainStoryChoice ? (window.AdventureAPI.mainStoryChoice(state, tile.npc, now()) || (tile.npc === "merchant" && window.AdventureAPI.r61MarketChoice ? window.AdventureAPI.r61MarketChoice(state, now()) : null)) : null;
      /* R76B：第 8、9 項——開場選擇改逐句對話框，回訪對白優先播出，不再被固定台詞蓋掉。 */
      if (storyChoice && storyChoice.available && storyChoice.id !== "c4_market_flag" && window.StoryR76 && window.StoryR76.openOpeningChoice) {
        if (window.AdventureAPI) window.AdventureAPI.record(state, { type: "talk", npcId: tile.npc }, now());
        if (window.FarmDaily) window.FarmDaily.record(state, "talk", 1, now()); /* 劇情對話也算「向鎮民問早」 */
        window.StoryR76.openOpeningChoice(state, tile.npc, storyChoice, { onResolve: (result) => { if (result && result.message) toast(result.message); afterChange(true); } });
        playAction("use", state.player.facing);
        return;
      }
      if (window.StoryR76 && window.StoryR76.noteTalk) {
        const followDue = window.StoryR76.noteTalk(state, tile.npc, now());
        if (followDue && window.StoryR76.openFollowup) {
          if (window.AdventureAPI) window.AdventureAPI.record(state, { type: "talk", npcId: tile.npc }, now());
          if (window.FarmDaily) window.FarmDaily.record(state, "talk", 1, now());
          window.StoryR76.openFollowup(state, tile.npc, {});
          playAction("use", state.player.facing);
          afterChange(true);
          return;
        }
      }
      const recall = window.AdventureAPI && window.AdventureAPI.mainStoryRecall ? (tile.npc === "merchant" && window.AdventureAPI.r61MarketRecall && window.AdventureAPI.r61MarketRecall(state, now()) || window.AdventureAPI.mainStoryRecall(state, tile.npc, now())) : "";
      const d = G.npcDialogue(state, tile.npc, npcLineIdx[tile.npc] || 0);
      if (storyChoice && storyChoice.available) { d.line = storyChoice.lines.join(" "); d.storyChoice = storyChoice; }
      else if (recall) d.line = recall;
      if (window.FarmWorld && d) d.line = window.FarmWorld.dialogue(tile.npc, d.line);
      if (window.AdventureAPI) window.AdventureAPI.record(state, { type: "talk", npcId: tile.npc }, now());
      if (window.FarmDaily) window.FarmDaily.record(state, "talk", 1, now());
      if (window.FarmWorld && tile.npc === "mayor") G.advanceStory(state, "read_sign");
      npcLineIdx[tile.npc] = (npcLineIdx[tile.npc] || 0) + 1;
      activeTalk = { npcId: tile.npc, until: now() + 2600 };
      if (!state.story.dialogueSeen) state.story.dialogueSeen = {};
      state.story.dialogueSeen[tile.npc] = true;
      showDialogueBubble(tile, d);
      if (window.FarmWorld && window.AdventureAPI && window.AdventureAPI.neighbors(state, now()).some((n) => n.id === tile.npc && n.deliveries)) window.FarmWorld.speak(d.name, d.line);
      pushDialogueLog(d);
      playAction("use", state.player.facing);
      if (tile.npc === "elder") G.advanceStory(state, "npc_elder", now()); // Stage 7：跟老農對話開啟第三章
      renderTileContext(); afterChange(true);
    });
  }
  /* 1.2.1：手機橫放時，說話的人頭上常常就是任務卡，泡泡會整個躲到卡片後面。先照舊放頭上；
     有被卡片、按鈕或畫面邊緣遮到，就改放人的右邊、左邊或腳下，挑遮得最少的位置。 */
  function placeNpcBubble(bubble, tile) {
    if (!bubble || !bubble.isConnected || !worldEl.offsetWidth || typeof document.elementFromPoint !== "function") return;
    const world = worldEl.getBoundingClientRect(), k = world.width / worldEl.offsetWidth || 1, w = bubble.offsetWidth * k, h = bubble.offsetHeight * k;
    const left = world.left + tile.x * TILE * k, right = left + TILE * k, head = world.top + npcIndicatorTop(tile) * k, foot = world.top + (tile.y + 1) * TILE * k, mid = (left + right) / 2;
    const hidden = (x, y) => { let n = 0; for (const fy of [.08, .36, .64, .92]) for (const fx of [.04, .35, .65, .96]) { const px = x + w * fx, py = y + h * fy, top = px > 4 && py > 4 && px < innerWidth - 4 && py < innerHeight - 4 ? document.elementFromPoint(px, py) : null; if (!top || !(worldEl.contains(top) || top.contains(worldEl))) n++; } return n; };
    const spots = [["", mid - w / 2, head - h]];
    for (const y of [foot - h, head + 8, foot - h / 2, head + 8 + h / 2]) spots.push(["right", right + 10, y], ["left", left - 10 - w, y]);
    spots.push(["below", mid - w / 2, foot + 12]);
    let best = null;
    for (const [side, x, y] of spots) { const n = hidden(x, y); if (!best || n < best.n) best = { side, x, y, n }; if (!n) break; }
    if (best.side) { bubble.dataset.side = best.side; bubble.style.left = pxv((best.x - world.left) / k); bubble.style.top = pxv((best.y - world.top) / k); }
    else { delete bubble.dataset.side; bubble.style.left = pxv((tile.x + 0.5) * TILE); bubble.style.top = pxv(npcIndicatorTop(tile)); }
  }
  function showDialogueBubble(tile, d) {
    if (!worldEl || !d) return;
    closeNpcBubble();
    const b = document.createElement("div");
    b.className = "npc-bubble"; b.dataset.audit = "dialogue-bubble"; b.dataset.npc = d.id;
    b.innerHTML = `<div class="nb-name">${d.name}</div><div class="nb-line">${d.line}</div>${d.storyChoice ? `<div class="r60a-story-choices">${d.storyChoice.options.map((option) => `<button type="button" data-r60-story-choice="${escapeHtml(option.id)}"><b>${escapeHtml(option.label)}</b><small>${escapeHtml(option.result)}</small></button>`).join("")}</div>` : ""}`;
    b.style.left = pxv((tile.x + 0.5) * TILE); b.style.top = pxv(npcIndicatorTop(tile));
    /* 1.2.1：看完可以點泡泡提早關掉；只收泡泡自己這一下，旁邊的田、按鈕和走路照常。要選答案的泡泡不收。 */
    if (!d.storyChoice) { b.classList.add("npc-bubble-tap"); b.onclick = closeNpcBubble; }
    worldEl.appendChild(b);
    /* 1.2.1：開口那一刻鏡頭如果還停在別的地方（被蓋住的田、信箱），先回到說話的人這邊。 */
    if (state.camera && state.camera.focusTileId && state.camera.focusTileId !== tile.id) { clearCameraFocus(); updateCamera(true); }
    placeNpcBubble(b, tile); setTimeout(() => placeNpcBubble(b, tile), 260); // 鏡頭滑回來要 0.18 秒，停住後再量一次
    b.querySelectorAll("[data-r60-story-choice]").forEach((button) => { button.onclick = () => {
      const result = d.storyChoice && d.storyChoice.id === "c4_market_flag" ? window.AdventureAPI.chooseR61MarketFlag(state, button.dataset.r60StoryChoice, now()) : window.AdventureAPI.resolveMainStoryChoice(state, d.id, button.dataset.r60StoryChoice, now());
      toast(result.message); if (result.ok) { d.line = result.journalText; delete d.storyChoice; pushDialogueLog({ name: d.name, line: result.journalText }); afterChange(true); }
      closeNpcBubble();
    }; });
    bubbleTimer = setTimeout(closeNpcBubble, d.storyChoice ? 12000 : bubbleHoldMs(d.line));
  }
  function pushDialogueLog(d) {
    if (!d) return;
    if (!state.story.dialogueLog) state.story.dialogueLog = [];
    state.story.dialogueLog.push({ name: d.name, line: d.line });
    if (state.story.dialogueLog.length > 12) state.story.dialogueLog.shift();
    renderStory(); // 側欄故事分頁的對話記錄即時更新
  }
  function resolveStation(st) {
    const t = now();
    if (st.effect === "orders") {
      switchTab("orders"); renderOrders(); toast(st.name + "：查看市集訂單", "orders");
      if (window.FarmWorld) window.FarmWorld.openPanel("orders");
    } else if (st.effect === "sell") {
      const r = G.sellAll(state, t);
      if (r.coins > 0) { const sid = stationTileOf("storage"); spawnVfx(sid, "product_pop"); const c = tileCenter(sid); flyCoinsToHud(c.x, c.y, 6); playSound("coin"); toast("賣出 " + r.qty + " 個 → +" + fmtNum(r.coins) + " 金", "coin"); afterChange(true); renderOrders(); }
      else toast("倉庫沒有可賣的東西");
    } else if (st.effect === "mail") {
      G.advanceStory(state, "read_sign");
      checkNewLetters(t, true);
      openLettersModal();
      renderStory(); renderQuestDock(); updateMap(now());
    } else if (st.effect === "story") {
      // 告示牌：推進序章任務
      const adv = G.advanceStory(state, "read_sign");
      const q = window.QUESTS[adv.completed === "intro_reopen_farm" ? "plant_wheat" : (state.story.questId || "intro_reopen_farm")];
      toast("告示牌：" + (q ? q.title : "陽光農場的近況"), "story");
      renderStory(); renderQuestDock(); updateMap(now());
    } else if (st.effect === "well") {
      let n = 0;
      for (let i = 0; i < G.activePlotCount(state); i++) if (G.waterPlot(state, i, t).ok) n++;
      // 對地圖上每個新濕土作物磚噴水滴
      for (const c of tileEls) {
        const tl = G.getTileById(state, c.tileId);
        if (tl.plotIndex != null && tl.plotIndex < G.activePlotCount(state)) {
          const p = state.plots[tl.plotIndex];
          if (p && p.cropId && G.isWet(p)) spawnVfx(c.tileId, "water_droplets", { scale: 0.8 });
        }
      }
      toast(n > 0 ? "水井替 " + n + " 格作物澆水" : "目前沒有需要澆水的作物", n > 0 ? "drop" : "");
      let seasonEventClaimed = false;
      if (G.seasonEventStatus && G.claimSeasonEvent) {
        const ev = G.seasonEventStatus(state, t);
        if (ev && ev.eventId === "summer_well_bless" && ev.canClaim) {
          const r = G.claimSeasonEvent(state, "summer_well_bless", t);
          if (r.ok) { seasonEventClaimed = true; toast(r.message + (r.watered ? "，額外濕潤 " + r.watered + " 格" : ""), "drop"); }
        }
      }
      if (n > 0 || seasonEventClaimed) { if (n > 0) G.advanceStory(state, "water"); afterChange(false); }
    }
    updateMap(now());
  }
  function blockedReason(tile) {
    if (tile.terrain === "water") return "前面是水，過不去";
    if (tile.region === "east_deep" && !(state.flags && state.flags.eastDeepUnlocked)) return "東林深處還進不去";
    if (tile.object) return window.OBSTACLES[tile.object].name + "擋在路上，用「清除」工具搬開";
    if (tile.buildingId) return "這裡有建築";
    if (G.isRoofBlocked && G.isRoofBlocked(state, tile)) return "屋頂上不能站，繞到建物前面吧";
    return "無法前往";
  }
  function inspectTile(tile) {
    const terr = window.TERRAIN[tile.terrain];
    if (tile.plotIndex != null) {
      const plot = state.plots[tile.plotIndex];
      if (tile.plotIndex >= G.activePlotCount(state)) { toast("升級「開墾農地」解鎖此農土", "lock"); return; }
      if (!plot.cropId) { toast("農土・空地，用手種植", "ground"); return; }
      const prog = G.getCropProgress(state, plot, now()); const crop = window.CROPS[plot.cropId];
      toast(`${crop.name}・${prog.ready ? "可以收了" : "還要 " + fmtTime(prog.remainingMs)}${prog.wet ? "・土還濕" : ""}`, crop.icon);
    } else if (tile.station) { const s = window.STATIONS[tile.station]; toast(s.name + "・" + s.desc, "signpost"); }
    else if (tile.structureId) { const s = G.structureAt(state, tile.id); toast((s ? s.name : "建築") + "・點一下走過去互動", "house"); }
    else if (tile.npc) { const n = window.NPCS[tile.npc]; toast(n.name + "・" + n.title + "・走過去交談", "talk"); }
    else if (tile.bridge) { toast(state.flags.bridgeRepaired ? "木橋・通往東林空地" : "斷橋・走過去用木料石頭修復", "bridge"); }
    else if (tile.event) { const ev = window.EVENTS[tile.event]; toast(ev.name + "・" + ev.desc, "tree"); }
    else if (tile.forage) {
      const node = (window.FORAGE_NODES || []).find((n) => n.id === tile.forage);
      toast((node ? node.name : "採集點") + "・走過去採集", node ? itemIconId(node.itemId) : "basket");
    }
    else if (tile.region === "east_deep" && !(state.flags && state.flags.eastDeepUnlocked)) { toast("東林深處未開通・先整理入口小徑", "pine"); }
    else if (tile.region === "east" && !state.flags.bridgeRepaired) { toast("東林封鎖中・先修好斷橋才能進入", "lock"); }
    else if (tile.object) { const o = window.OBSTACLES[tile.object]; toast(`${o.name}・${o.desc}`, o.icon); }
    else { toast(`${terr.name}・${terr.desc}`); }
  }
  // 判斷某工具在某磚的動作 / 無效原因
  function actionTargetFor(tool, tile) {
    const active = G.activePlotCount(state);
    if (tool === "hand") {
      if (tile.plotIndex != null) {
        if (tile.plotIndex >= active) return { invalid: "這格還沒開墾，先升級「開墾農地」" };
        const plot = state.plots[tile.plotIndex];
        if (!plot.cropId) return { action: "plant" };
        return G.getCropProgress(state, plot, now()).ready ? { action: "harvest" } : { invalid: "還沒成熟" };
      }
      if (tile.buildingId) return { action: "collect" };
      return {}; // 草地/步道 → 移動
    }
    if (tool === "water") {
      if (tile.plotIndex != null && tile.plotIndex < active && state.plots[tile.plotIndex].cropId) {
        const prog = G.getCropProgress(state, state.plots[tile.plotIndex], now());
        if (prog.ready) return { invalid: "已成熟，不需澆水" };
        if (prog.wet) return { invalid: "土還是濕的，不用再澆" };
        return { action: "water" };
      }
      return { invalid: "這裡沒種東西，不用澆" };
    }
    if (tool === "clear") {
      if (tile.object) return { action: "clear" };
      return { invalid: "這裡沒有障礙可清除" };
    }
    if (tool === "build") {
      if (tile.buildingId) return { invalid: "這裡已有建築" };
      if (tile.object) return { invalid: "先清除障礙才能蓋" };
      if (tile.terrain !== "grass") return { invalid: "只能蓋在草地" };
      if (!state.interaction.buildType) return { invalid: "先從可建清單選一個建物" };
      return { action: "build" };
    }
    return {};
  }
  // 走到目標（或相鄰）後播動作 + 結算
  function moveAndAct(tileId, action) {
    const plan = G.planMoveTo(state, tileId);
    if (!plan) { toast("走不到那裡"); return; }
    const target = G.getTileById(state, tileId);
    walkPath(plan.path, () => {
      const stand = G.getTileById(state, plan.standId);
      state.player.facing = G.facingTo(stand, target);
      if (!window.FarmWorld) { resolveAction(action, tileId); return; }
      const token = {};
      window.__farmJourney = token;
      const animation = { plant: "sow", harvest: "harvest", water: "water", clear: "hoe", build: "hoe", collect: "collect" }[action];
      playAction(animation || "collect", state.player.facing);
      setTimeout(() => {
        if (window.__farmJourney !== token) return;
        resolveAction(action, tileId, true);
      }, 430);
    });
  }
  function resolveAction(action, tileId, animationStarted) {
    const tile = G.getTileById(state, tileId);
    const t = now();
    const face = state.player.facing;
    if (action === "plant") {
      const r = G.plant(state, tile.plotIndex, selectedSeed, t, G.firstRoundCare(state) || plantingCareMode());
      if (r.ok) { if (!animationStarted) playAction("sow", face); playSound("plant"); spawnVfx(tileId, "seed_scatter"); G.advanceStory(state, "plant"); if (r.sun) { sunCatchFx(tileId, r.sun); toast("在光裡種下：" + sunGrowthResultText(r.sun), "sprout"); } afterChange(true); if (G.careIntroOpen(state)) showCarePopover(tileId, tile.plotIndex); }
      else { spawnRing(tileId, false); toast(r.reason === "no_coins" ? "金幣不足" : r.reason === "no_compost" ? "堆肥不足，換一種照顧方式吧" : r.reason === "locked_crop" ? "作物未解鎖" : "無法種植", r.reason === "no_coins" ? "coin" : r.reason === "no_compost" ? "compost" : r.reason === "locked_crop" ? "lock" : ""); }
    } else if (action === "harvest") {
      if (quickHarvestTarget === tileId) {
        const crop = window.CROPS[state.plots[tile.plotIndex].cropId];
        const need = crop ? G.harvestSize(state, tile.plotIndex, t) : 0;
        if (G.storageCapacity(state) - G.storageUsed(state) < need) { quickHarvestTarget = null; toast("倉庫空間不足，先交付餐籃或賣出一些作物。"); return; }
      }
      const r = G.harvest(state, tile.plotIndex, t);
      if (!r.ok && r.reason === "full") { quickHarvestTarget = null; toast("倉庫裝不下這一畦，作物會留在田裡。"); return; }
      if (r.ok) { if (!animationStarted) playAction("harvest", face); spawnVfx(tileId, "harvest_pop"); G.advanceStory(state, "harvest"); const crop = window.CROPS[r.cropId];
        cropHarvestFx(tileId, crop, r.added); playSound("harvest"); if (r.sun) sunCatchFx(tileId, r.sun);
        toast("收成 " + r.added + " " + (r.quality ? "優質" : "") + crop.name + (r.seedBack ? "・帶回 " + r.seedBack + " 包種子" : "") + (r.marketBonus ? "・趕上收購，多得 " + r.marketBonus + " 金" : "") + (r.sun ? "・" + sunHarvestResultText(r.sun, crop.name) : ""), "basket"); if (r.lost) toast("倉庫滿了，有 " + r.lost + " 份放不下", "storage"); if (r.leveled) { levelUpFx(tileElOf(tileId)); playSound("level"); } afterChange(true); enqueueResultFeedback(r); }
    } else if (action === "water") {
      const r = G.waterPlot(state, tile.plotIndex, t);
      if (r.ok) { if (!animationStarted) playAction("water", face); spawnVfx(tileId, "water_droplets"); waterSplashFx(tileId); playSound("water"); G.advanceStory(state, "water"); if (r.sun) sunCatchFx(tileId, r.sun); toast(r.sun ? "在光裡澆水：" + sunGrowthResultText(r.sun) : "澆水變濕土加速", "drop"); afterChange(false); }
    } else if (action === "clear") {
      const r = G.clearObstacle(state, tileId);
      if (r.ok) { if (!animationStarted) playAction("hoe", face); playSound(r.cleared === "rock" ? "rock" : "chop"); spawnVfx(tileId, "soil_dust"); G.advanceStory(state, "clear"); toast("清除 " + window.OBSTACLES[r.cleared].name + "，得建材", "clear"); afterChange(true); buildStaticObjects(); paintGround(); renderTileContext(); }
      else if (r.reason === "no_coins") { spawnRing(tileId, false); toast("金幣不足", "coin"); }
    } else if (action === "build") {
      const type = state.interaction.buildType;
      const def = window.BUILDINGS[type];
      const r = type ? G.buildBuilding(state, tileId, type, t) : { ok: false, reason: "missing_type" };
      if (r.ok) {
        if (!animationStarted) playAction("hoe", face);
        spawnVfx(tileId, "soil_dust"); playSound("build");
        toast(`${def.name}蓋好了`, def.icon);
        state.interaction.buildType = null;
        afterChange(true); buildMap(); renderTileContext(); showBuildCatalog();
      } else {
        spawnRing(tileId, false);
        toast(r.reason === "cost" ? "資源不足" : r.reason === "max_count" ? "數量已滿" : r.reason === "missing_type" ? "先選一個建物" : "這裡不能建造");
        showBuildCatalog();
      }
    } else if (action === "collect") {
      const b = state.buildings.find((x) => x.id === tile.buildingId);
      if (b) { const r = G.collectHome(state, b.id, t); // 只收「這一家」（per-building）
        if (r.total > 0) { playAction("collect", face); playSound("collect"); spawnVfx(tileId, "product_pop"); toast("收集 " + r.total + " 份產物", "basket"); afterChange(true); }
        else { spawnRing(tileId, false); toast("這裡還沒有可收集的產物"); } renderTileContext(); }
    }
    updateMap(now());
  }
  function renderTileContext() {
    const box = $("tileContext"); if (!box) return;
    if (!selectedTileId) { box.innerHTML = `<div class="tc-empty">點地圖上任何一格看看</div>`; return; }
    const tile = state.map.tiles.find((x) => x.id === selectedTileId);
    const terr = window.TERRAIN[tile.terrain];

    // 0) 站點 → 走過去使用
    if (tile.station) {
      const st = window.STATIONS[tile.station];
      box.innerHTML = `<div class="tc-title">${px("signpost")} ${st.name}</div><div class="tc-desc">${st.desc}</div>
        <div class="tc-actions"><button class="btn buy small" id="useStBtn">走過去使用</button></div>`;
      $("useStBtn").onclick = () => useStation(tile);
      return;
    }
    // 0.5) 多格結構（農舍/市集，無動物）→ 走過去互動
    if (tile.structureId && !tile.buildingId) {
      const s = G.structureAt(state, tile.id);
      box.innerHTML = `<div class="tc-title">${px("house")} ${s ? s.name : "建築"}</div>
        <div class="tc-desc">${s && s.interaction === "shop" ? "走過去把庫存賣給市集攤。" : "走過去看看農場概況、稍作歇息。"}</div>
        <div class="tc-actions"><button class="btn buy small" id="useStrBtn">走過去</button></div>`;
      $("useStrBtn").onclick = () => useStructure(tile);
      return;
    }
    // 0.6) Stage 6：NPC 鎮民（走過去交談）；Stage 10：若有進行中委託，附交付卡
    if (tile.npc) {
      const npc = window.NPCS[tile.npc];
      if (G.ensureEastForageReportRequest) G.ensureEastForageReportRequest(state, now());
      const d = G.npcDialogue(state, tile.npc, (npcLineIdx[tile.npc] || 1) - 1);
      const seen = state.story.dialogueSeen && state.story.dialogueSeen[tile.npc];
      const req = d && d.request && d.request.wants ? d.request : null; // 只有進行中委託才有 wants
      const log = (state.npcRequestLog || {})[tile.npc];
      const doneCount = (log && log.fulfilledCount) || 0;
      const sq = G.npcSideQuestStatus ? G.npcSideQuestStatus(state, tile.npc) : null;
      const sqProg = sq && sq.totalSteps ? `（${sq.status === "done" ? sq.totalSteps : sq.stepIndex}/${sq.totalSteps}）` : "";
      const sqText = sq ? (sq.status === "done" ? "支線完成：" + (sq.chainTitle || sq.title) + sqProg
        : sq.status === "active" ? "支線進行中：" + sq.title + sqProg
        : sq.status === "available" ? "支線可接：" + sq.title + sqProg
        : "支線未解鎖：" + sq.title + sqProg) : "";
      const reqHtml = req ? `<div class="npc-request" data-audit="npc-request" data-npc="${tile.npc}">
          <div class="nr-wants">${Object.entries(req.wants).map(([id, q]) => {
            const have = state.storage.items[id] || 0;
            return `<span class="w ${have >= q ? "have" : "miss"}">${px(itemIconId(id))} ${have}/${q}</span>`;
          }).join("")}</div>
          <div class="nr-reward">${px("coin")} ${fmtNum(req.rewardCoins)} · ${px("xp")} ${req.rewardXp}</div>
          <div class="nr-actions">
            <button class="btn buy small" id="fulfillReqBtn" ${req.canDeliver ? "" : "disabled"}>交付委託</button>
            <button class="btn small ghost" id="declineReqBtn">放棄</button>
          </div>
        </div>` : "";
      box.innerHTML = `<div class="tc-title">${px("talk")} ${npc.name}</div>
        <div class="tc-desc">${npc.title}${seen && d ? "：「" + d.line + "」" : "・走過去聽聽他要說什麼"}</div>
        ${sq ? `<div class="nr-history" data-audit="npc-sidequest" data-status="${sq.status}">${sqText}</div>` : ""}
        ${reqHtml}
        ${doneCount > 0 ? `<div class="nr-history">已幫忙完成 ${doneCount} 次委託</div>` : ""}
        <div class="tc-actions"><button class="btn buy small" id="talkNpcBtn">${seen ? "再聊一句" : "走過去交談"}</button></div>`;
      $("talkNpcBtn").onclick = () => useNpc(tile);
      if (req) {
        $("fulfillReqBtn").onclick = () => {
          const r = G.fulfillNpcRequest(state, tile.npc, now());
          if (r.ok) {
            const cfg = (window.NPC_REQUESTS || {})[tile.npc];
            const doneLine = r.doneLine || (cfg && cfg.flavorDone && cfg.flavorDone[0]) || "謝謝你！";
            orderCompleteFx($("tileContext"), r.coins); playSound("order");
            toast(npc.name + "：「" + doneLine + "」金幣 +" + fmtNum(r.coins), "gift");
            pushDialogueLog({ name: npc.name, line: doneLine });
            playAction("use", state.player.facing); afterChange(true); renderTileContext();
          } else toast("作物/產物不足，無法交付");
        };
        $("declineReqBtn").onclick = () => {
          G.declineNpcRequest(state, tile.npc, now());
          toast("已放棄這張委託");
          afterChange(true); renderTileContext();
        };
      }
      return;
    }
    // 0.7) Stage 5：斷橋（修橋 / 過橋）
    if (tile.bridge) {
      if (state.flags.bridgeRepaired) {
        box.innerHTML = `<div class="tc-title">${px("bridge")} 木橋</div><div class="tc-desc">已修復，通往東林空地。點一下走過去。</div>
          <div class="tc-actions"><button class="btn buy small" id="useBridgeBtn">走過去</button></div>`;
      } else {
        const chk = G.canRepairBridge(state);
        const cost = window.BRIDGE_COST;
        const costTxt = `木料 ${cost.wood}、石材 ${cost.stone}`;
        const why = chk.ok ? "" : chk.reason === "chapter" ? "（需先完成序章 6/6）" : chk.reason === "materials" ? "（建材不足）" : "";
        box.innerHTML = `<div class="tc-title">${px("bridge")} 斷橋</div>
          <div class="tc-desc">河上的橋斷了。走過去用建材修復，打通東林封鎖區。需 ${costTxt}${why}</div>
          ${bridgeMaterialRowsHtml(false)}
          <div class="tc-actions"><button class="btn buy small" id="useBridgeBtn" ${chk.ok ? "" : "disabled"}>走過去修橋（${costTxt}）</button></div>`;
      }
      $("useBridgeBtn").onclick = () => useBridge(tile);
      return;
    }
    // 0.8) Stage 5：事件點（東林古樹）
    if (tile.event) {
      const ev = window.EVENTS[tile.event];
      if (tile.event === "east_deep_gate") {
        const st = G.eastDeepStatus ? G.eastDeepStatus(state) : null;
        const lockedWhy = st && !st.prerequisites ? "（需先完成東林採集回報）" : "";
        box.innerHTML = `<div class="tc-title">${px("pine")} ${ev.name}</div>
          <div class="tc-desc">${ev.desc}${st && st.unlocked ? "（已開通）" : lockedWhy}</div>
          ${st && !st.unlocked ? eastDeepCostRowsHtml(false) : `<div class="nr-history">稀有採集點已開放，收藏品已登錄。</div>`}
          <div class="tc-actions"><button class="btn buy small" id="useEventBtn" ${st && (st.ready || st.unlocked) ? "" : "disabled"}>${st && st.unlocked ? "走過去" : "整理小徑"}</button></div>`;
        $("useEventBtn").onclick = () => useEvent(tile);
        return;
      }
      const claimed = state.flags.eventsClaimed && state.flags.eventsClaimed[tile.event];
      box.innerHTML = `<div class="tc-title">${px("tree")} ${ev.name}</div><div class="tc-desc">${ev.desc}${claimed ? "（已探索）" : ""}</div>
        <div class="tc-actions"><button class="btn buy small" id="useEventBtn">走過去</button></div>`;
      $("useEventBtn").onclick = () => useEvent(tile);
      return;
    }
    // 0.85) Stage 12：東林採集點
    if (tile.forage) {
      const node = (window.FORAGE_NODES || []).find((n) => n.id === tile.forage);
      const status = G.forageNodeStatus ? G.forageNodeStatus(state, tile.forage, now()) : null;
      const def = node ? itemDef(node.itemId) : null;
      const locked = !(state.flags && state.flags.bridgeRepaired);
      const deepLocked = status && status.unlocked === false;
      const undiscovered = !locked && !(state.flags && state.flags.eastForageDiscovered);
      const desc = locked ? "先修好斷橋才能靠近東林採集點。"
        : deepLocked ? "這是東林深處的稀有採集點，先整理深處入口。"
        : undiscovered ? "先辨認這處採集點，之後就能定期採樣。"
        : status && !status.ready ? "採集點正在恢復，還要 " + fmtTime(status.remainingMs) + "。"
        : "可採集 " + (def ? def.name : "東林材料") + "，帶回去講一聲，鎮上的人就會來要這樣東西。";
      box.innerHTML = `<div class="tc-title">${px(def ? def.icon : "basket")} ${node ? node.name : "東林採集點"}</div>
        <div class="tc-desc">${desc}</div>
        <div class="tc-actions"><button class="btn buy small" id="useForageBtn" ${locked || deepLocked ? "disabled" : ""}>${undiscovered ? "走過去辨認" : "走過去採集"}</button></div>`;
      $("useForageBtn").onclick = () => useForage(tile);
      return;
    }
    // 0.9) Stage 5：東林封鎖區（未修橋）
    if (tile.region === "east_deep" && !(state.flags && state.flags.eastDeepUnlocked)) {
      box.innerHTML = `<div class="tc-title">${px("pine")} 東林深處（未開通）</div>
        <div class="tc-desc">枝葉和舊踏板擋住路線，先到深處入口整理小徑。</div>
        ${eastDeepCostRowsHtml(false)}`;
      return;
    }
    if (tile.region === "east" && !state.flags.bridgeRepaired) {
      box.innerHTML = `<div class="tc-title">${px("lock")} 東林（封鎖中）</div>
        <div class="tc-desc">這片東邊的林地被河隔開了。先修好斷橋才能進入探索。</div>`;
      return;
    }
    // 1) 有建築（雞舍/畜舍）→ 建築/動物管理
    if (tile.buildingId) { renderBuildingContext(box, tile); return; }
    // 2) 有障礙 → 清除
    if (tile.object) {
      const ob = window.OBSTACLES[tile.object];
      const canClear = state.coins >= ob.clearCost;
      const grantsTxt = Object.entries(ob.grants).map(([k, v]) => `${window.MATERIALS[k].name} +${v}`).join("、");
      const bridgeNeed = G.currentQuest(state) && G.currentQuest(state).id === "repair_bridge"
        && Object.keys(ob.grants || {}).some((k) => ((G.bridgeMaterialStatus(state).missing || {})[k] || 0) > 0);
      box.innerHTML = `
        <div class="tc-title">${px(ob.icon)} ${ob.name}</div>
        <div class="tc-desc">${ob.desc}。清除後變草地可興建。${bridgeNeed ? "這是目前修橋材料來源。" : ""}</div>
        ${bridgeNeed ? bridgeMaterialRowsHtml(false) : ""}
        <div class="tc-actions">
          <button class="btn buy small" id="clearBtn" ${canClear ? "" : "disabled"}>花 ${ob.clearCost} 金清掉（${grantsTxt}）</button>
        </div>`;
      $("clearBtn").onclick = () => {
        const r = G.clearObstacle(state, tile.id);
        if (r.ok) {
          playAction("hoe");
          const gained = Object.entries(r.grants || ob.grants || {}).map(([k, v]) => `＋${v} ${k === "wood" ? "木料" : (window.MATERIALS[k] && window.MATERIALS[k].name) || k}`).join("、");
          toast(gained || "已取得材料"); afterChange(true); renderTileContext(); renderQuestDock();
        }
        else if (r.reason === "no_coins") toast("金幣不足", "coin");
      };
      return;
    }
    // 3) 水域 → 說明
    if (tile.terrain === "water") {
      box.innerHTML = `<div class="tc-title">${px("drop")} ${terr.name}</div><div class="tc-desc">河水從這裡流過去。想到對岸要走橋。</div>`;
      return;
    }
    // 4) 空草地 → 建築選單
    renderBuildMenu(box, tile);
  }
  function renderBuildMenu(box, tile) {
    const opts = visibleBuildingCatalogTypes().map((type) => {
      const def = window.BUILDINGS[type];
      const unlocked = G.buildingUnlocked(state, type);
      const afford = G.canAffordCost(state, def.cost);
      const atMax = G.buildingAtMaxCount && G.buildingAtMaxCount(state, type);
      const costTxt = Object.entries(def.cost).map(([k, v]) => k === "coins" ? `${v} 金` : `${window.MATERIALS[k].name} ${v}`).join("、");
      return `
        <div class="build-opt ${unlocked && afford && !atMax ? "" : "locked"}">
          <span class="bo-ic">${px(def.icon)}</span>
          <span class="bo-body"><span class="bo-name">${def.name}</span><br>
            <span class="bo-cost">${def.desc} · ${costTxt}${atMax ? " · 已達上限" : unlocked ? "" : " · 農場 " + def.unlockLevel + " 級才能蓋"}</span></span>
          <button class="btn buy small bbtn" data-type="${type}" ${unlocked && afford && !atMax ? "" : "disabled"}>蓋</button>
        </div>`;
    }).join("");
    box.innerHTML = `<div class="tc-title">${px("ground")} ${window.TERRAIN.grass.name}</div>
      <div class="tc-desc">這塊草地空著，可以蓋東西。</div>
      <div class="tc-actions">${opts}</div>`;
    box.querySelectorAll(".bbtn").forEach((b) => {
      b.onclick = () => {
        const r = G.buildBuilding(state, tile.id, b.dataset.type, now());
        if (r.ok) { playAction("hoe"); playSound("build"); toast(window.BUILDINGS[b.dataset.type].name + "蓋好了", window.BUILDINGS[b.dataset.type].icon); afterChange(true); buildMap(); renderTileContext(); }
        else if (r.reason === "cost") toast("資源不足");
        else if (r.reason === "locked") toast("等級不足", "lock");
        else if (r.reason === "max_count") toast("這種建築已達上限");
      };
    });
  }
  // Stage 7：動物照護狀態顯示文案
  const ANIMAL_STATUS_ICON = { happy: "heart", hungry: "bowl", thirsty: "drop", needs_groom: "brush" };
  const ANIMAL_STATUS_LABEL = { happy: "開心", hungry: "飢餓", thirsty: "口渴", needs_groom: "待梳理" };
  function renderBuildingContext(box, tile) {
    const b = state.buildings.find((x) => x.id === tile.buildingId);
    const def = window.BUILDINGS[b.type];
    const effect = G.buildingEffect(b);
    const isHome = effect.unlockAnimal;
    let html = `<div class="tc-title">${px(def.icon)} ${def.name} <span class="bu-level">Lv ${G.buildingLevel(b)}/${G.buildingMaxLevel(b.type)}</span></div><div class="tc-desc">${def.desc}</div>`;
    html += buildingUpgradeCardHtml(b, true);
    if (isHome) {
      const animals = G.animalsInHome(state, b.id);
      const cap = G.animalCapacity(state, b.id);
      html += `<div class="tc-actions">`;
      animals.forEach((a) => {
        const adef = window.ANIMALS[a.type];
        const prog = G.animalProgress(state, a, now());
        const affinity = G.animalAffinity(state, a, now());
        const status = G.animalStatus(state, a, now());
        const canFeed = now() - (a.lastFedAt || 0) >= window.CARE_COOLDOWN_MS;
        const canWater = now() - (a.lastWateredAt || 0) >= window.CARE_COOLDOWN_MS;
        const canGroom = now() - (a.lastGroomedAt || 0) >= window.CARE_COOLDOWN_MS;
        html += `
          <div class="animal-row">
            <span class="a-ic">${px(adef.icon)}</span>
            <span class="a-body"><b>${adef.name}</b> → ${px(itemIconId(adef.product))}
              <div class="a-prog"><div class="a-fill" style="width:${(prog.ratio * 100).toFixed(0)}%"></div></div>
              <span class="bo-cost">${prog.ready ? px("check") + " 可以收了" : px("hourglass") + " " + fmtTime(prog.remainingMs)}</span>
              <div class="a-affinity" title="親密度 ${affinity.toFixed(0)}/100"><div class="a-affinity-fill" style="width:${affinity.toFixed(0)}%"></div></div>
              <span class="bo-cost">${px(ANIMAL_STATUS_ICON[status])} ${ANIMAL_STATUS_LABEL[status]}・親密度 ${affinity.toFixed(0)}</span></span>
            <span class="a-actions-col">
              <button class="btn buy small acol" data-id="${a.id}" ${prog.ready ? "" : "disabled"}>收集</button>
              <button class="btn ghost small afeed" data-id="${a.id}" ${canFeed ? "" : "disabled"}>餵食</button>
              <button class="btn ghost small awater" data-id="${a.id}" ${canWater ? "" : "disabled"}>澆水</button>
              <button class="btn ghost small agroom" data-id="${a.id}" ${canGroom ? "" : "disabled"}>梳理</button>
            </span>
          </div>`;
      });
      // 買動物：Stage 6.5 起畜舍/雞舍地圖常駐不代表解鎖，仍需等級（ANIMALS[type].unlockLevel）；
      // Stage 7.1 修正：畜舍可養牛「和」羊，逐一列出 unlockAnimal 全部類型，不只 [0]（原本羊在 UI 上永遠買不到）
      if (animals.length < cap) {
        html += (effect.unlockAnimal || []).map((animalType) => {
          const adef = window.ANIMALS[animalType];
          if (state.level >= adef.unlockLevel) {
            return `<button class="btn buy small abuy" data-bid="${b.id}" data-type="${animalType}">＋ 買一隻${adef.name}（${adef.cost} 金）</button>`;
          }
          return `<div class="bo-cost">${px("lock")} ${px(adef.icon)} ${adef.name}・${adef.unlockLevel} 級才能養</div>`;
        }).join("");
      } else {
        html += `<div class="bo-cost">已達容量上限 ${cap} 隻</div>`;
      }
      html += `</div>`;
    }
    box.innerHTML = html;
    bindBuildingUpgradeButtons(box);
    box.querySelectorAll(".acol").forEach((btn) => btn.onclick = () => {
      const r = G.collectAnimal(state, btn.dataset.id, now());
      if (r.ok) {
        playAction("carry");
        playSound(r.product === "milk" ? "milk" : "collect");
        if (r.tier !== "normal") spawnVfx(tile.id, "quality_sparkle", { scale: 1.1, sheet: "care_vfx" });
        toast("收集 " + r.added + " " + itemName(r.product), itemIconId(r.product));
        afterChange(true); renderTileContext(); updateMap(now());
      }
    });
    box.querySelectorAll(".afeed").forEach((btn) => btn.onclick = () => {
      const r = G.feedAnimal(state, btn.dataset.id, now());
      if (r.ok) {
        playAction("sow"); playSound("feed"); if (r.product === "egg") playSound("hen_scared", {delay: .2}); spawnVfx(tile.id, "feed_bits", { sheet: "care_vfx" });
        const extra = r.collectedFirst && r.collectedFirst.added ? "（另收 " + r.collectedFirst.added + " 份已成熟的）" : "";
        toast("餵飽了，" + itemName(r.product) + " +1" + extra + "・親密度 " + r.affinity.toFixed(0), "bowl");
        G.advanceStory(state, "care_animal", now());
        afterChange(true); renderTileContext();
      } else if (r.reason === "cooldown") toast("剛餵過，牠還吃得很飽（稍後再來）");
      else toast("飼料不足（需作物）");
    });
    box.querySelectorAll(".awater").forEach((btn) => btn.onclick = () => {
      const r = G.waterAnimal(state, btn.dataset.id, now());
      if (r.ok) {
        playAction("water"); playSound("water"); spawnVfx(tile.id, "water_splash", { sheet: "care_vfx" });
        toast("喝到水了・親密度 " + r.affinity.toFixed(0), "drop");
        G.advanceStory(state, "care_animal", now());
        afterChange(true); renderTileContext();
      } else if (r.reason === "cooldown") toast("這隻剛澆過水，等一下再來");
    });
    box.querySelectorAll(".agroom").forEach((btn) => btn.onclick = () => {
      const r = G.groomAnimal(state, btn.dataset.id, now());
      if (r.ok) {
        playAction("build"); playSound("groom"); spawnVfx(tile.id, "groom_sparkle", { sheet: "care_vfx" });
        toast("毛梳順了・親密度 " + r.affinity.toFixed(0), "brush");
        G.advanceStory(state, "care_animal", now());
        afterChange(true); renderTileContext();
      } else if (r.reason === "cooldown") toast("這隻剛梳理過，等一下再來");
    });
    box.querySelectorAll(".abuy").forEach((btn) => btn.onclick = () => {
      const r = G.buyAnimal(state, btn.dataset.bid, btn.dataset.type, now());
      if (r.ok) { playSound("collect"); toast("新動物入住！", "chick"); afterChange(true); renderTileContext(); }
      else if (r.reason === "no_coins") toast("金幣不足", "coin");
      else if (r.reason === "full") toast("已達容量上限");
      else if (r.reason === "locked") { toast("尚未達到解鎖等級", "lock"); renderTileContext(); }
    });
  }

  // ====================================================================
  // 玩家 Miri（v3）：走路 4 列×6 幀 + 動作 12 列×6 幀，腳底錨點 [0.5,0.86]
  // ====================================================================
  const pad2 = (n) => String(n).padStart(2, "0");
  const WALK_ROW = { down: "walk_down", left: "walk_left", right: "walk_right", up: "walk_up" };
  // 遊戲動作 → v4 動作基底（四向：down/up/side，左向翻轉 side）
  const ACTION_BASE = { water: "water", hoe: "hoe", clear: "hoe", sow: "sow", plant: "sow",
    harvest: "harvest", carry: "collect", collect: "collect", build: "build", station: "use", use_station: "use" };
  function dirRow(base, facing) {
    const d = facing === "up" ? "up" : facing === "down" ? "down" : "side";
    return base + "_" + d;
  }
  const player = { frame: 0, fps: 6, oneShot: false, actionRow: "use_down", acc: 0, last: 0, flip: false };
  // 畫玩家某 frame（v3 atlas，6 幀/列；side 動作可水平翻轉）
  // 主角性別：男(m)用 walk_m/actions_m，女(f)用 walk/actions（frame 命名相同）
  function pSheet(base) {
    if ((base === "walk" || base === "actions") && state.gender === "m") return base + "_m";
    return base;
  }
  function paintPlayer(sheet, rowName, frame, flip) {
    const sp = $("playerSprite"); if (!sp) return;
    sheet = pSheet(sheet);
    const pe = $("player"); const rootWidth = pe.offsetWidth || 48, eh = pe.offsetHeight || 64;
    const native = atlasReady && window.Atlas.getFrame(sheet, rowName + "_" + pad2(frame));
    const ew = native ? eh * native.w / native.h : rootWidth;
    sp.style.width=pxv(ew);sp.style.height=pxv(eh);sp.style.marginLeft=pxv((rootWidth-ew)/2);
    if (atlasReady) {
      const stl = window.Atlas.frameStyleFor(sheet, rowName + "_" + pad2(frame), ew, eh);
      if (stl) { sp.style.backgroundImage = stl.backgroundImage; sp.style.backgroundSize = stl.backgroundSize; sp.style.backgroundPosition = stl.backgroundPosition; }
    }
    window.FarmDecor90?.stylePlayer?.(sp, sheet, rowName, frame);
    sp.style.transform = flip ? "scaleX(-1)" : "";
    let locator=$("playerLocator");
    if(pe.dataset.occluded==='true'){
      if(!locator){locator=document.createElement('div');locator.id='playerLocator';locator.className='player-locator';locator.dataset.audit='player-locator';locator.dataset.kind='player-outline';locator.innerHTML='<div></div><span></span>';worldEl.appendChild(locator);}
      locator.querySelector('span').textContent=state.gender === "m" ? "凱" : "米莉";
      locator.hidden=false;locator.style.cssText=`left:${pe.style.left};top:${pe.style.top};width:${rootWidth}px;height:${eh}px`;
      locator.firstChild.style.cssText=sp.style.cssText;locator.dataset.kind='partial-monochrome';
    }else if(locator)locator.hidden=true;
  }
  function setPlayerIdle() { state.player.action = "idle"; }
  function paintIdlePlayer() {
    paintPlayer("walk", WALK_ROW[state.player.facing] || "walk_down", 0, false);
  }
  function playAction(type, facing) {
    const base = ACTION_BASE[type]; if (!base) return;
    const f = facing || state.player.facing;
    state.player.action = type; player.actionRow = dirRow(base, f); player.frame = 0; player.oneShot = true;
    player.fps = base === "collect" ? 6 : 7; player.acc = 0;
    player.flip = (f === "left") && player.actionRow.endsWith("_side"); // side 源圖朝右，左向翻轉
  }
  function tickPlayer(t) {
    if (!player.last) player.last = t;
    const dt = (t - player.last) / 1000; player.last = t;
    const action = state.player.action;
    if (action === "walk") {
      const previous = player.frame;
      player.fps = 8; player.acc += dt; const step = 1 / player.fps;
      while (player.acc >= step) { player.acc -= step; player.frame = (player.frame + 1) % 6; }
      if (player.frame !== previous && (player.frame === 1 || player.frame === 4)) {
        const tile = G.getTileById(state, state.player.tileId);
        playSound(tile?.bridge ? "step_wood" : tile?.terrain === "grass" ? "step_grass" : "step_dirt");
      }
      paintPlayer("walk", WALK_ROW[state.player.facing] || "walk_down", player.frame, false);
      return;
    }
    if (player.oneShot) {
      player.acc += dt; const step = 1 / player.fps;
      while (player.acc >= step) {
        player.acc -= step; player.frame++;
        if (player.frame > 5) { player.frame = 5; player.oneShot = false; state.player.action = "idle"; }
      }
      paintPlayer("actions", player.actionRow, Math.min(player.frame, 5), player.flip);
      return;
    }
    // 待機使用 walk sheet 的站立幀，避免 actions sheet 壞列造成面向上時消失與走路色差。
    paintIdlePlayer();
  }
  // 鍵盤一次走一格（WASD / 方向鍵）
  function isTextEntryTarget(target) {
    if (!target) return false;
    const tag = String(target.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable === true;
  }
  function hasOpenModal() {
    if (window.Farm90?.busy?.()) return true;
    return !!(typeof document.querySelector === "function" && document.querySelector(".modal.show"));
  }
  function onKeyMove(e) {
    const dirMap = { ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down",
                     ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };
    const dir = dirMap[e.key]; if (!dir) return;
    if (isTextEntryTarget(e.target) || hasOpenModal()) return;
    e.preventDefault();
    if (moveTimer) return;
    const dd = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    state.player.facing = dir;
    const nt = G.getTileXY(state, state.player.x + dd[0], state.player.y + dd[1]);
    if (nt && G.isWalkable(state, nt)) walkPath([nt.id]);
    else { player.frame = 0; paintPlayer("walk", WALK_ROW[dir], 0, false); } // 撞牆只轉向
  }
  // R72：固定層避讓——實測視口固定底欄（頁籤欄＋直式工具列）總高，
  // 寫回 --fixed-bottom-inset / --tabs-inset 供 modal/sheet/橫幅/浮層統一讓位。
  // mock DOM（ui-smoke）無 matchMedia/querySelector/getComputedStyle：全程守衛式呼叫。
  function measureFixedBottomInset() {
    const gcs = (typeof window.getComputedStyle === "function") ? window.getComputedStyle : null;
    const viewH = window.innerHeight || 0;
    const query = (sel) => (typeof document.querySelector === "function" ? document.querySelector(sel) : null);
    const fixedRect = (el) => {
      if (!el || !gcs || !viewH || typeof el.getBoundingClientRect !== "function") return null;
      let cs = null;
      try { cs = gcs(el); } catch (e) { return null; }
      if (!cs || cs.position !== "fixed" || cs.display === "none" || cs.visibility === "hidden") return null;
      const r = el.getBoundingClientRect();
      return r && r.height > 0 ? r : null;
    };
    const tabsRect = fixedRect(query("#farmDock")) || fixedRect(query(".side-tabs"));
    const toolbarRect = fixedRect(query(".toolbar"));
    const tabsInset = tabsRect ? Math.max(0, Math.round(viewH - tabsRect.top)) : 0;
    let inset = tabsInset;
    if (toolbarRect) inset = tabsInset + Math.max(0, Math.round(toolbarRect.height));
    return { tabsInset, inset };
  }
  function updateFixedBottomInset() {
    const doc = document.documentElement;
    if (!doc || !doc.style || typeof doc.style.setProperty !== "function") return;
    const m = measureFixedBottomInset();
    doc.style.setProperty("--tabs-inset", m.tabsInset + "px");
    doc.style.setProperty("--fixed-bottom-inset", m.inset + "px");
  }
  // R72：橫式 D-pad 固定於視口底時，scene-action-bar 只需讓出「場景底 ∩ 控制盤」的實際交疊，
  // 不再固定抬 158px（曾抬進種子快捷列，蓋住「×全部」）。
  function syncSceneActionBarInset() {
    const bar = $("sceneActionBar"), scene = $("mapScene"), mc = $("mobileControls");
    if (!bar || !scene || !bar.style) return;
    if (window.FarmWorld) { bar.style.bottom = ""; return; }
    const gcs = (typeof window.getComputedStyle === "function") ? window.getComputedStyle : null;
    const doc = document.documentElement;
    const mobileOn = !!(doc && doc.classList && doc.classList.contains && doc.classList.contains("mobile-controls-enabled"));
    if (!gcs || !mobileOn || !mc || typeof scene.getBoundingClientRect !== "function" || typeof mc.getBoundingClientRect !== "function") {
      bar.style.bottom = ""; return;
    }
    let mcs = null;
    try { mcs = gcs(mc); } catch (e) { bar.style.bottom = ""; return; }
    if (!mcs || mcs.position !== "fixed" || mcs.display === "none") { bar.style.bottom = ""; return; } // 直式：控制盤在場景內，維持 CSS 讓位
    const sr = scene.getBoundingClientRect();
    const mr = mc.getBoundingClientRect();
    if (!sr || !mr) { bar.style.bottom = ""; return; }
    const overlap = Math.max(0, Math.round(sr.bottom - mr.top));
    bar.style.bottom = (overlap > 0 ? overlap + 12 : 12) + "px";
  }
  function syncFixedLayerAvoidance() {
    updateFixedBottomInset();
    syncSceneActionBarInset();
  }
  function setPrimaryPointerClass() {
    const primaryCoarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    const narrow = window.innerWidth <= 859 || window.innerHeight <= 480; // R70：寬橫式手機（如 932×430）亦屬行動姿勢
    document.documentElement.classList.toggle("primary-coarse", primaryCoarse);
    document.documentElement.classList.toggle("mobile-controls-enabled", primaryCoarse && narrow);
    syncFixedLayerAvoidance(); schedulePanelFit();
  }
  function stepPlayerDir(dir) {
    if (hasOpenModal() || moveTimer || !state || !state.player) return;
    const dd = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    if (!dd) return;
    state.player.facing = dir;
    const nt = G.getTileXY(state, state.player.x + dd[0], state.player.y + dd[1]);
    if (nt && G.isWalkable(state, nt)) {
      hideBuildWheel(); hideObjectBubble(); hideSceneActions();
      walkPath([nt.id], () => { renderSceneActionsForSelection(); setPlayerIdle(); });
    } else {
      player.frame = 0;
      paintPlayer("walk", WALK_ROW[dir], 0, false);
      if (nt) spawnRing(nt.id, false);
      updateMap(now());
    }
  }
  function facingTile() {
    const dd = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[state.player.facing || "down"];
    return G.getTileXY(state, state.player.x + dd[0], state.player.y + dd[1]);
  }
  // R65B（第 7 項）：收穫祭進行中，祭典攤位也是互動對象（只決定互動鈕顯示與點按去向，不改祭典規則）。
  function festivalStallTileId() { try { const sc = window.AdventureAPI && window.AdventureAPI.festivalScene ? window.AdventureAPI.festivalScene(state, now()) : null; return sc && sc.active && sc.stall ? sc.stall.tileId : ""; } catch (e) { return ""; } }
  function nearFestivalStall() { const stallId = festivalStallTileId(); if (!stallId || !state || !state.player) return false; const pt = G.getTileById(state, state.player.tileId); const tiles = []; try { tiles.push(facingTile()); } catch (e) {} if (pt) for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) tiles.push(G.getTileXY(state, pt.x + dx, pt.y + dy)); return tiles.some((t) => t && t.id === stallId); }
  // R76 整合：任務卡叫玩家把某一格留著等光時（田上寫「先別收」），右下互動鈕也跟著跳過那一格：先收別格；面前只剩那一格就寫「等光」，按下去只提醒、不收。直接點那一格仍然收得到。
  /* R84B 第 3 項：右下大鈕認得「任務卡叫玩家留著的那一格」時，也讀任務卡那一步（nextGuidance：祖母手記、舊麥種故事也算），
     不只看農務排序；只讀不改，nextGuidance 的優先順序不變。 */
  /* 大鈕每一拍都會問好幾次，同一拍（150 毫秒內、同一份存檔）只算一次。 */
  let r84bGuideMemo = { at: -1, st: null, value: null }, r84bHoldMemo = { at: -1, st: null, value: null };
  const r84bFresh = (memo, t) => memo.st === state && t >= memo.at && t - memo.at < 150;
  function r84bGuide() { const t = now(); if (r84bFresh(r84bGuideMemo, t)) return r84bGuideMemo.value; let value = null; try { const A = window.AdventureAPI; value = A && A.nextGuidance ? A.nextGuidance(state, t) : null; } catch (e) { value = null; } r84bGuideMemo = { at: t, st: state, value }; return value; }
  function r84bHoldOf(step) { if (!step) return null; if (step.holdPlotIndex != null) return step.holdPlotIndex; if ((step.action === "catch_sun" || step.action === "refract") && step.plotIndex != null) return step.plotIndex; return step.guidanceScope === "heirloom" && step.action === "wait" && step.plotIndex != null ? step.plotIndex : null; }
  function lightHoldPlotIndex() { const t = now(); if (r84bFresh(r84bHoldMemo, t)) return r84bHoldMemo.value; let value = null; try { const lead = r84bGuide(), guided = r84bHoldOf(lead); if (guided != null) value = guided; else { const step = lead && !lead.guidanceScope ? lead : window.AdventureAPI && window.AdventureAPI.nextFarmStep ? window.AdventureAPI.nextFarmStep(state, t) : null; if (step && step.holdPlotIndex != null) value = step.holdPlotIndex; else value = step && (step.action === "catch_sun" || step.action === "refract") && step.plotIndex != null ? step.plotIndex : null; } } catch (e) { value = null; } r84bHoldMemo = { at: t, st: state, value }; return value; }
  /* R84B 第 3 項（圖 128）：熟了但任務卡叫玩家先折光的那一格，大鈕不寫「收成」，改寫任務卡的按鈕字（把光折過來），按下去也是折光。 */
  function r84bHeldLabel(tile) { if (!tile || tile.plotIndex == null || !tileReadyCrop(tile)) return ""; const g = r84bGuide(); return g && g.action === "refract" && g.plotIndex === tile.plotIndex ? (g.actionLabel || "把光折過來") : ""; }
  function r84bRunGuide() { if (window.FarmWorld && window.FarmWorld.goNextFarmStep) { window.FarmWorld.goNextFarmStep(); return true; } const b = r83aGuideButton(); if (b) { b.click(); return true; } return false; }
  function quickHarvestNow() { return G.quickHarvestStatus(state, now(), lightHoldPlotIndex()); }
  function heldReadyTile(tile) { return !!(tile && tile.plotIndex != null && tileReadyCrop(tile) && tile.plotIndex === lightHoldPlotIndex()); }
  function interactLabelFor(tile) { const label = G.interactionLabelForTile(state, tile, now()), guided = r84bHeldLabel(tile); return guided ? guided : heldReadyTile(tile) ? label.replace(/^收成・/, "等光・") : label; }
  /* R77A 第 5 項：站在曬架旁、現在可以翻面或乾貨曬好了，右下互動鈕寫「翻面・曬架」「收乾貨・曬架」，按下去就做那件事。
     翻面只有 10 秒，所以排在收成前面；收乾貨不急，有成熟的田要收時先讓給收成。祭典攤位仍照原本的規則優先。 */
  function rackThumbTarget(harvestCount) {
    try {
      const rack = window.FarmSunplay && window.FarmSunplay.rackInteraction ? window.FarmSunplay.rackInteraction(state, now()) : null;
      if (!rack) return null;
      if (rack.action !== "flip" && harvestCount > 0) return null;
      if (nearFestivalStall()) return null;
      return rack;
    } catch (e) { return null; }
  }
  function activateFacingTile() {
    if (hasOpenModal()) return;
    const tile = facingTile();
    if (!tile) { toast("前方沒有目標"); return; }
    const ownCrop = r78bOwnCropTile(tile);
    selectedTileId = tile.id;
    state.interaction.selectedTileId = tile.id;
    renderTileContext();
    renderSceneActionsForSelection();
    if (r84bHeldLabel(tile) && r84bRunGuide()) { updateQuickHarvest(); return; } /* R84B 第 3 項 */
    /* R84C 第 1 項：田邊動作列已經寫了秒數與收益，提示只講狀態。 */
    if (heldReadyTile(tile)) { const choice = r78bChoiceFor(tile); toast(choice && choice.ok && choice.hasTradeoff ? "光快落在這格了，請在田邊選一種收成方式。" : "光快落在這格了，先留著這株。"); return; }
    const actions = sceneActionsForTile(tile);
    if (actions.length) runSceneAction(actions[0].action, tile.id);
    else if (tile.station || tile.structureId || tile.bridge || tile.event || tile.forage || tile.npc) handleMapClick(tile.id, "direct");
    else if (tile.id === festivalStallTileId()) { const stallBtn = document.querySelector("[data-festival-stall]"); if (stallBtn && !stallBtn.disabled) stallBtn.click(); else handleMapClick(tile.id, "direct"); }
    else {
      /* R77A 第 5 項：面前那格沒事可做、互動鈕寫的是旁邊那一格的事（跟 updateQuickHarvest 同一個找法）時，按下去就做旁邊那一格，
         不再只跳「這裡不能做」。只接互動鈕上寫得出名字的事（種植、澆水、交談、使用、採集）；清除與建造要花錢或要選項目，不代按。 */
      /* R78B 第 7 項：按鈕上寫的是「生長中・某某田」時，按下去就說這一格還要多久，不去代做旁邊那一格的事。 */
      if (ownCrop && r78bPlotInSight(ownCrop)) {
        if (ownCrop.id !== tile.id) { selectedTileId = ownCrop.id; state.interaction.selectedTileId = ownCrop.id; renderTileContext(); renderSceneActionsForSelection(); }
        if (r78bGrowingToast(ownCrop)) return;
      }
      const pt = G.getTileById(state, state.player.tileId);
      const near = pt ? [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => G.getTileXY(state, pt.x + dx, pt.y + dy)).find((row) => row && sceneActionsForTile(row).length && r78bPlotInSight(row)) : null;
      const nearLabel = near ? interactLabelFor(near) : "互動";
      const nearAction = near && nearLabel !== "互動" ? sceneActionsForTile(near).find((a) => a.action !== "build" && a.action !== "clear" && a.enabled !== false) : null;
      if (near && r84bHeldLabel(near) && nearLabel === r84bHeldLabel(near)) { selectedTileId = near.id; state.interaction.selectedTileId = near.id; r84bRunGuide(); }
      else if (near && nearLabel.startsWith("等光・")) { selectedTileId = near.id; state.interaction.selectedTileId = near.id; renderTileContext(); renderSceneActionsForSelection(); toast("光快落在這格了，先留著這株。"); }
      else if (nearAction) { selectedTileId = near.id; state.interaction.selectedTileId = near.id; renderTileContext(); renderSceneActionsForSelection(); runSceneAction(nearAction.action, near.id); }
      else toast(blockedReason(tile));
    }
  }
  function applyShowDpad() { const on = !!(state && state.settings && state.settings.showDpad === true); document.documentElement.classList.toggle("show-dpad", on); const mc = $("mobileControls"); if (mc) mc.dataset.dpad = on ? "on" : "off"; updateInteractVisibility(); } function hasInteractTarget() { if (!state || !state.player) return false; try { if (r79bSelectedPlotTile()) return true; } catch (e) {} try { if (G.quickHarvestStatus && quickHarvestNow().count > 0) return true; } catch (e) {} if (rackThumbTarget(0)) return true; const pt = G.getTileById(state, state.player.tileId); if (!pt) return false; const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]]; for (const [dx, dy] of dirs) { const t = G.getTileXY(state, pt.x + dx, pt.y + dy); if (t && sceneActionsForTile(t).length) return true; } try { const f = facingTile(); if (f && sceneActionsForTile(f).length) return true; } catch (e) {} try { if (nearFestivalStall()) return true; } catch (e) {} return false; } function updateInteractVisibility() { const a = $("actionA"); if (!a) return; const show = hasInteractTarget(); a.classList.toggle("r32-interact-hidden", !show); a.dataset.interactVisible = show ? "true" : "false"; if (!show) a.setAttribute && a.setAttribute("aria-hidden", "true"); else a.removeAttribute && a.removeAttribute("aria-hidden"); } function updateQuickHarvest() {
    const action = $("actionA");
    if (!action || !G.quickHarvestStatus) return;
    if (quickHarvestTarget && !moveTimer && state.player.action === "idle") quickHarvestTarget = null;
    const st = quickHarvestNow();
    const busy = !!quickHarvestTarget;
    const rack = rackThumbTarget(st.count);
    const selectedPlot = r79bSelectedPlotTile();
    let targetLabel = "互動", labelTile = null;
    const conversation = !rack && !busy && r89Conversation();
    if (rack) targetLabel = rack.label;
    else if (conversation) {targetLabel=interactLabelFor(conversation);labelTile=conversation;}
    else if (selectedPlot) { targetLabel = r79bSelectedPlotLabel(selectedPlot); labelTile = selectedPlot; }
    else if (st.count && st.tileId) targetLabel = G.interactionLabelForTile ? G.interactionLabelForTile(state, G.getTileById(state, st.tileId), now()) : "收成・成熟作物";
    else {
      const facing = facingTile();
      if (facing && G.interactionLabelForTile) { targetLabel = interactLabelFor(facing); labelTile = facing; }
      /* R78B 第 7 項：面前（或剛點選、就在身邊）的田還在長，按鈕就寫它自己的狀態，不借旁邊那一格的「種植・空田」；看不到的田也不拿來當按鈕文字。 */
      const own = targetLabel === "互動" ? r78bOwnCropTile(facing) : null;
      if (own && r78bPlotInSight(own)) { targetLabel = r78bFacingCropLabel(own); labelTile = own; }
      else if (targetLabel === "互動") {
        const pt = G.getTileById(state, state.player.tileId);
        const neighbor = pt && [[0,-1],[0,1],[-1,0],[1,0]].map(([dx,dy]) => G.getTileXY(state, pt.x + dx, pt.y + dy)).find((tile) => tile && sceneActionsForTile(tile).length && r78bPlotInSight(tile));
        if (neighbor && G.interactionLabelForTile) { targetLabel = interactLabelFor(neighbor); labelTile = neighbor; }
      }
      else if (!r78bPlotInSight(facing)) { targetLabel = "互動"; labelTile = null; }
    }
    try { if (!selectedPlot && nearFestivalStall()) { targetLabel = "互動・祭典攤位"; labelTile = null; } } catch (e) {}
    /* R83A 第 5 項：任務卡正帶玩家去某一格時，身旁不相干的東西（例如告示牌）不搶寫右下大鈕（圖 161「使用・告示牌」）。
       大鈕改寫任務卡上那一步，按下去跟任務卡的主鈕一樣；任務卡此刻沒有可按的主鈕時才把大鈕收起。
       不改任務的下一步；走到目標旁、點選田格、收成與曬架照舊。 */
    /* R84B 第 3 項（圖 128）：要寫「收成」的那一格正被任務卡留著（先折光、等光、祖母手記的等光），就不寫收成：先折光的寫任務卡那顆鈕的字，
       等光的跟面向那一格時同一種寫法「等光・小麥田」（「等光再收」只留在田邊動作列）。作物沒熟本來就不會寫收成。 */
    if (!busy && labelTile && /^收成・/.test(targetLabel) && labelTile.plotIndex != null && labelTile.plotIndex === lightHoldPlotIndex()) targetLabel = r84bHeldLabel(labelTile) || targetLabel.replace(/^收成・/, "等光・");
    action.dataset.r84bHeld = !busy && labelTile && labelTile.plotIndex != null && labelTile.plotIndex === lightHoldPlotIndex() && tileReadyCrop(labelTile) ? (r84bHeldLabel(labelTile) ? "guide" : "wait") : "";
    const offTarget = !busy && targetLabel !== "互動" && r83aOffGuideTarget(labelTile);
    /* R85A 第 2 項：大鈕不再抄任務卡主鈕那一句（R84 圖 95、128、160：一個動作兩顆主按鈕）。身旁不相干的東西照 R83A 收起，
       跟任務卡主鈕同一句、任務卡正擺著兩件挑一件、或要做的那一格不在畫面上（圖 133、161）時也收起。 */
    action.dataset.r83aOffTarget = offTarget ? "true" : "false";
    action.dataset.r85Dup = offTarget ? "" : r85ThumbDup(targetLabel, labelTile, st, busy, rack);
    const sceneBar = $("sceneActionBar");
    const sceneButtons = sceneBar && !sceneBar.hidden ? [...sceneBar.querySelectorAll("button:not([disabled])")] : [];
    let facingSelected = false; try { const facing = facingTile(); facingSelected = !!(selectedPlot && facing && facing.id === selectedPlot.id); } catch (e) {}
    const selectedChoice = selectedPlot ? r78bChoiceFor(selectedPlot) : null;
    const thumbOwnsWait = !!(facingSelected && selectedChoice && selectedChoice.ok && !selectedChoice.hasTradeoff && sceneButtons.length === 1 && sceneButtons[0].dataset.action === "wait_light");
    /* R84C 第 1 項：秒數與收益只寫在田邊動作列，動作列不再讓給右下大鈕（讓了就看不到等幾秒、多收幾份）；
       大鈕照樣寫「等光・某某田」，按下去做同一件事。 */
    if (sceneBar) sceneBar.dataset.r80bYieldToThumb = "false";
    const plotActionShown = !!(selectedPlot && sceneButtons.length && !thumbOwnsWait);
    action.dataset.r80bDuplicate = plotActionShown ? "true" : "false";
    action.textContent = busy ? "收成中" : targetLabel;
    // R71B：右下互動鈕裝不下完整「交談・人名」時，省略「交談・」前綴只留人名，不截成半個名字（完整文字仍保留在 title）。
    if (!busy && targetLabel.startsWith("交談・") && action.scrollWidth > action.clientWidth + 1) action.textContent = targetLabel.slice(3);
    action.title = busy ? "正在收成" : targetLabel; // R68B（第 6 項）：浮動按鈕文字省略時保留完整說明
    action.dataset.harvest = busy ? "busy" : st.count && !rack && !conversation ? "ready" : "idle";
    action.dataset.rack = !busy && rack ? rack.action : "";
    if (typeof action.setAttribute === "function") {
      action.setAttribute("aria-label", busy ? "正在走近田地收成" : st.count && !rack && !conversation ? `${targetLabel}，共有 ${st.count} 格成熟` : targetLabel);
      action.setAttribute("aria-disabled", String(busy)); updateInteractVisibility();
      if (offTarget || action.dataset.r85Dup) action.setAttribute("aria-hidden", "true");
    }
  }
  /* R83A 第 5 項：右下大鈕要寫的東西，是不是任務卡此刻帶玩家去的那一格（同一棟建物也算）。任務卡沒有指定目標時不攔。
     鄰居本人照舊寫「交談・名字」（R68B：站在鄰居旁要寫出對象），田格照舊寫自己的狀態（R78B）；只攔告示牌、農舍這類身旁的物件。 */
  function r83aOffGuideTarget(tile) {
    if (!tile || tile.npc || tile.plotIndex != null) return false;
    const dock = $("questDock"), targetId = dock && dock.dataset ? dock.dataset.targetId || "" : "";
    if (!targetId || targetId === tile.id) return false;
    const target = G.getTileById(state, targetId);
    if (!target) return false;
    const same = (key) => tile[key] != null && tile[key] === target[key];
    return !(same("structureId") || same("buildingId") || same("npc"));
  }
  /* R85A 第 2、3 項：右下大鈕什麼時候要讓位。回傳原因（空字串＝照常顯示）。 */
  function r85Shown(n) { if (!n || n.hidden) return false; const r = n.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; for (let x = n; x && x !== document.documentElement; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === "none" || c.visibility === "hidden") return false; } return true; }
  function r85ThumbDup(label, labelTile, st, busy, rack) {
    if (busy) return "";
    try {
      const main = r83aGuideButton(), mainText = main && r85Shown(main) ? main.textContent.trim() : "";
      if (mainText && mainText === String(label || "").trim()) return "same";
      if (mainText && !rack && [...document.querySelectorAll("#questDock [data-r82c-pick-alt], #questDock [data-r83a-heirloom-alt]")].some(r85Shown)) return "pick";
      /* 任務卡主鈕正要帶玩家去做的就是面前這一格（同一格田、同一位鄰居）：主鈕已經是那個動作，大鈕不再多寫一顆。 */
      const dockTarget = $("questDock") && $("questDock").dataset.targetId;
      if (mainText && !rack && labelTile && dockTarget && labelTile.id === dockTarget) return "target";
      const tileId = rack ? "" : labelTile ? labelTile.id : st && st.count && st.tileId ? st.tileId : "";
      if (tileId && !r78bTileOnScreen(tileId, false)) return "offscreen";
    } catch (e) { return ""; }
    return "";
  }
  function r83aGuideButton() {
    return [...document.querySelectorAll("#questDock :is([data-world-go],[data-early-goal],[data-r69a-festival-go],[data-choice-open])")].find((b) => b.tagName === "BUTTON" && !b.hidden && !b.disabled && b.textContent.trim()) || null;
  }
  // A deliberate conversation takes priority over a ripe plot across the map.
  // Share this selection between the button caption and its click handler.
  function r89Conversation() {
    if (!selectedTileId || !state || !state.player || moveTimer) return null;
    const n = G.getTileById(state, selectedTileId);
    if (!n || !n.npc || Math.abs(n.x-state.player.x)+Math.abs(n.y-state.player.y)!==1) return null;
    return r78bTileOnScreen(n.id,false) ? n : null;
  }
  function activateThumbAction() {
    if (hasOpenModal() || quickHarvestTarget) return;
    const st = G.quickHarvestStatus ? quickHarvestNow() : { count: 0 };
    /* 翻面只有短暫時窗，維持原本優先於舊選取田格。 */
    if (rackThumbTarget(st.count)) { window.FarmSunplay.runRackInteraction(); updateQuickHarvest(); return; }
    const conversation = r89Conversation();
    if (conversation) {runSceneAction('talk',conversation.id);return;}
    const selectedPlot = r79bSelectedPlotTile();
    if (selectedPlot) {
      const plot = state.plots[selectedPlot.plotIndex], ready = !!(plot && plot.cropId && G.getCropProgress(state, plot, now()).ready);
      const choice = ready ? r78bChoiceFor(selectedPlot) : null, queued = G.lightHarvestQueue ? G.lightHarvestQueue(state) : null;
      if (queued && queued.plotIndex === selectedPlot.plotIndex) { toast(queued.choice.helpText); return; }
      if (ready && choice && choice.ok && !choice.hasTradeoff) { runSceneAction("wait_light", selectedPlot.id); return; }
      /* R84B 第 3 項：任務卡留著的這一格按大鈕不收成——先折光的就折光，其他就提醒等光。 */
      if (ready && selectedPlot.plotIndex === lightHoldPlotIndex()) { if (r84bHeldLabel(selectedPlot) && r84bRunGuide()) { updateQuickHarvest(); return; } toast(choice && choice.ok && choice.hasTradeoff ? "光快落在這格了，請在田邊選一種收成方式。" : "光快落在這格了，先留著這株。"); return; }
      if (ready) { quickHarvestTarget = selectedPlot.id; moveAndAct(selectedPlot.id, "harvest"); updateQuickHarvest(); return; }
      if (plot && plot.cropId) { r78bGrowingToast(selectedPlot); return; }
      const plant = sceneActionsForTile(selectedPlot).find((entry) => entry.action === "plant");
      if (plant) { runSceneAction("plant", selectedPlot.id); return; }
    }
    /* R77A：互動鈕寫著「翻面・曬架」「收乾貨・曬架」時，按下去就是翻面或收下（跟曬架節點、曬架面板走同一個函式）。 */
    if (!st.count) { activateFacingTile(); return; }
    if (!st.tileId) { toast(st.noRoom ? "倉庫空間不足，先交付餐籃或賣出一些作物。" : "成熟的田地暫時走不到，先清開路。"); return; }
    quickHarvestTarget = st.tileId;
    selectedTileId = null; state.interaction.selectedTileId = null;
    hideSceneActions(); hideBuildWheel(); hideObjectBubble();
    moveAndAct(st.tileId, "harvest");
    updateQuickHarvest();
  }
  function stopDpadRepeat() {
    if (dpadRepeatTimer) clearInterval(dpadRepeatTimer);
    dpadRepeatTimer = null;
  }
  function setupSceneControls() {
    if (sceneControlBound) return;
    sceneControlBound = true; try { ensureSettings(); applyShowDpad(); } catch (e) {}
    setPrimaryPointerClass();
    window.addEventListener("resize", setPrimaryPointerClass);
    if (window.matchMedia) {
      const primaryPointer = window.matchMedia("(pointer: coarse)");
      if (primaryPointer.addEventListener) primaryPointer.addEventListener("change", setPrimaryPointerClass);
      else if (primaryPointer.addListener) primaryPointer.addListener(setPrimaryPointerClass);
    }
    document.querySelectorAll(".dpad-btn[data-dir]").forEach((btn) => {
      btn.addEventListener("pointerdown", (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (hasOpenModal()) { stopDpadRepeat(); return; }
        const dir = btn.dataset.dir;
        stepPlayerDir(dir);
        stopDpadRepeat();
        dpadRepeatTimer = setInterval(() => stepPlayerDir(dir), window.MOVE_MS + 70);
        if (btn.setPointerCapture && ev.pointerId != null) btn.setPointerCapture(ev.pointerId);
      });
      ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"].forEach((name) => {
        btn.addEventListener(name, (ev) => { ev.preventDefault(); ev.stopPropagation(); stopDpadRepeat(); });
      });
    });
    const action = $("actionA");
    if (action) action.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); activateThumbAction(); });
    const fitToggle = $("mapFitToggle");
    if (fitToggle) fitToggle.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); toggleMapViewMode(); });
    const world = $("mapWorld");
    if (world) {
      world.addEventListener("pointerdown", (ev) => {
        if (hasOpenModal()) return;
        const ob = ev.target && ev.target.closest ? ev.target.closest(".ob[data-kind]") : null;
        if (ob && ev.pointerType) lastMapPointer = { pointerType: ev.pointerType, tileId: ob.dataset.tileId || "", at: now() };
      }, { passive: true });
      world.addEventListener("pointermove", (ev) => {
        if (currentTool() !== "build" || !state.interaction.buildType) return;
        const host = ev.target && ev.target.closest ? ev.target.closest("[data-tile-id]") : null;
        const tid = host && host.dataset ? host.dataset.tileId : "";
        const tile = tid ? G.getTileById(state, tid) : null;
        if (tile) renderBuildPreview(tile);
      }, { passive: true });
      world.addEventListener("click", (ev) => {
        const ob = ev.target && ev.target.closest ? ev.target.closest(".ob[data-kind]") : null;
        if (!ob) return;
        ev.preventDefault(); ev.stopPropagation();
        if (ob.dataset.animalId) { showAnimalBubble(ob.dataset.animalId, ob); return; }
        if (ob.dataset.buildingId) { showBuildingBubble(ob.dataset.buildingId, ob); return; }
        if (ob.dataset.structureId) {
          const bld = state.buildings.find((x) => x.structureId === ob.dataset.structureId);
          if (bld) { showBuildingBubble(bld.id, ob); return; }
          // 固定結構（市集／農舍）沒有 state.buildings；用代表 footprint 更新 selection 再互動。
          if (!ob.dataset.tileId) {
            const tile = state.map.tiles.find((item) => item.structureId === ob.dataset.structureId);
            if (tile) ob.dataset.tileId = tile.id;
          }
        }
        if (ob.dataset.tileId) handleMapClick(ob.dataset.tileId, mapActivationType(ev, ob.dataset.tileId));
      });
    }
  }

  // ---------- 統一刷新 ----------
  function afterChange(rerenderPanels) {
    const t = now();
    checkNewLetters(t, true);
    renderResBar(); renderSeeds(); updateFarm(t);
    if (orderSig() !== lastOrderSig) renderOrders();
    renderStory(); renderQuestDock(); renderSmartAssistant(true); renderJournal(); syncHud(); renderSceneActionsForSelection();
    if (rerenderPanels) { renderUpgrades(); updateMap(t); }
    updateMailBadges();
    updateUpgradesBadge();
    if (window.FarmWorld) window.FarmWorld.refresh(state);
    scheduleSave();
  }

  // ---------- 離線摘要 ----------
  function showOfflineSummary(summary) {
    if (!summary || summary.offlineMs < OFFLINE_SUMMARY_MIN_MS) return false; // 離線 <5 分鐘不打擾
    const lines = [];
    const minutes = Math.max(5, Math.round(summary.offlineMs / 60000));
    const forageCount = summary.forageReadyCount || (summary.forageReady || []).length || 0;
    const actual=Math.round((summary.cappedFromMs||summary.offlineMs)/60000);
    lines.push(window.FarmYear.photo(G.currentSeason(state,now())));
    lines.push(`<div class="ml" data-audit="offline-head">離開 ${actual} 分鐘${summary.cappedFromMs?'，結算 '+minutes+' 分鐘':''}</div>`);
    const ripe=Object.entries(summary.pendingCrops||{}).map(([id,n])=>itemName(id)+' '+n+' 畦').join('、');
    if(summary.coins||summary.xp)lines.push(`<div class="ml">金幣變化 ${summary.coins>0?'+':''}${summary.coins} 金　經驗 +${summary.xp}</div>`);
    lines.push(`<div class="ml" data-audit="offline-mature">田裡待收　<span class="v">${escapeHtml(ripe||'沒有待收作物')}</span></div>`);
    if (forageCount > 0) lines.push(`<div class="ml" data-audit="offline-forage">可以再採的地方 <span class="v">${forageCount} 處</span></div>`);
    if (summary.seasonsAdvanced > 0) {
      const reached = (summary.seasonsReached || []).map((id) => {
        const s = (window.SEASONS || []).find((x) => x.id === id);
        return s ? s.name : id;
      });
      const label = reached.length ? `（${reached.join("、")}）` : "";
      lines.push(`<div class="ml" data-audit="offline-seasons">季節推進 <span class="v">${summary.seasonsAdvanced} 次</span>${escapeHtml(label)}</div>`);
      // R71（B-03 第二 commit）：離線期間有換季時，附上「回來時這一季」的晨光鎮廣播句。
      // 只掛在 seasonsAdvanced > 0 之下——沿用 R70 修正後的 P2-08 條件，勿回退成無條件顯示。
      const curSeasonId = state && G && G.currentSeason ? G.currentSeason(state, now()) : (state && state.season && state.season.id);
      const curSeason = (window.SEASONS || []).find((x) => x.id === curSeasonId);
      if (curSeason && curSeason.broadcast) lines.push(`<div class="ml" data-audit="offline-season-broadcast">${px("radio")} ${escapeHtml(curSeason.broadcast)}</div>`);
    }
    if ((summary.skippedSeasonEvents || []).length) {
      const names = summary.skippedSeasonEvents.map((sk) => {
        const ev = Object.values(window.SEASON_EVENTS || {}).find((x) => x.id === sk.eventId);
        return ev ? ev.name : sk.eventId;
      });
      lines.push(`<div class="ml" data-audit="offline-skipped-events">已結束節慶 <span class="v">${names.map(escapeHtml).join("、")}</span></div>`);
    }
    const crops = Object.entries(summary.perCrop || {});
    if (crops.length) {
      crops.forEach(([cid, n]) => lines.push(`<div class="ml deposited">${px(window.CROPS[cid].icon)} ${window.CROPS[cid].name} 已入庫 <span class="v">+${n}</span></div>`));
    }
    const products = Object.entries(summary.products || {}).filter(([,n])=>n>0);
    if (products.length) {
      products.forEach(([pid, n]) => lines.push(`<div class="ml deposited">${px(itemIconId(pid))} ${itemName(pid)} 已入庫 <span class="v">+${n}</span></div>`));
    }
    if (summary.replanted > 0) lines.push(`<div class="ml">${px("scarecrow")} 稻草人幫手補種 <span class="v">${summary.replanted} 次</span></div>`);
    if (summary.lost > 0) lines.push(`<div class="ml" style="color:var(--bad)">${px("storage")} 倉庫滿了，放不下 <span class="v">${summary.lost}</span></div>`);
    if(!crops.length&&!products.length)lines.push('<div class="ml">這次沒有自動入庫的收成。</div>');
    if(summary.cappedFromMs)lines.push('<p>離線最多結算 8 小時。</p>');
    $("offlineBody").innerHTML = lines.join("");
    // 只逐項揭曉這次的結算結果。跳過演出、關閉和翻閱紀錄均不入帳。
    $("offlineBody").querySelectorAll(".ml").forEach((row,i)=>row.style.setProperty("--reveal",Math.min(i,7)*130+"ms"));
    $("offlineOk").textContent=summary.readyPlots?'回田裡收成':'回農場';
    openModal("offlineModal", "#offlineOk");
    if(crops.length||products.length)window.FarmAudio?.play('harvest',{count:crops.length+products.length});
    return true;
  }

  let errorRecoveryBound = false;
  function safeSaveNow() {
    try {
      if (!state) return { ok: false, reason: "no_state" };
      state.lastSeenAt = asleepAt90 ?? now();
      if (window.safeSave) return window.safeSave(state) || { ok: true };
      window.save(state);
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: "save_failed", error: e };
    }
  }
  function showErrorRecovery(error) {
    const saveResult = safeSaveNow();
    try {
      const box = $("errorRecovery"); if (!box) return saveResult;
      box.hidden = false;
      box.dataset.saved = saveResult && saveResult.ok ? "true" : "false";
      box.dataset.errorName = error && error.name ? error.name : "error";
    } catch (e) {}
    return saveResult;
  }
  function setupErrorRecovery() {
    if (errorRecoveryBound) return;
    errorRecoveryBound = true;
    window.addEventListener("error", (ev) => {
      if (!ev.error && /^ResizeObserver loop/.test(ev.message || "")) return; // 瀏覽器只是說版面多排了一次，沒有東西壞掉
      showErrorRecovery(ev.error || ev.message);
    });
    window.addEventListener("unhandledrejection", (ev) => { showErrorRecovery(ev.reason || ev); });
  }

  // ---------- 主迴圈 ----------
  function loop() {
    if (document.hidden || asleepAt90 !== null) return;
    /* 保險：視窗已經不在，農場卻還鎖著，就解開。寧可多查一次，也不讓玩家整個畫面按不動。 */
    if (document.body?.classList?.contains("modal-open") && !document.querySelector(".modal.show")) setModalBackgroundInert(false);
    const t = now();
    const weatherChanged = G.updateWeather(state, t);
    window.FarmAudio?.scene(t);
    const seasonChanged = G.updateSeason ? G.updateSeason(state, t) : false;
    if (state.level >= (window.SEASON_UNLOCK_LEVEL || 6) && state.season && state.season.untilMs) {
      const remaining = state.season.untilMs - t;
      if (remaining > 0 && remaining <= 60000 && seasonWarningUntil !== state.season.untilMs) {
        seasonWarningUntil = state.season.untilMs;
        const sid = G.currentSeason ? G.currentSeason(state, t) : state.season.id;
        const list = window.SEASONS || []; const index = list.findIndex((row) => row.id === sid); const next = list[(index + 1) % Math.max(1, list.length)];
        if (next) toast(`再 ${fmtTime(remaining)} 換${next.name}。`);
      }
    }
    if (seasonChanged) {
      const sid = G.currentSeason ? G.currentSeason(state, t) : (state.season && state.season.id);
      seasonTransitionFx(sid);
      const s = (window.SEASONS || []).find((x) => x.id === sid);
      const bias = G.seasonOrderBiasToast ? G.seasonOrderBiasToast(state, t) : "";
      // R71（B-03 第二 commit）：換季 toast 附帶「晨光鎮廣播」一句（純文案，可整段回退）
      if (s) toast(`${s.name}到了，當季作物收購價提升。${s.broadcast ? s.broadcast : ""}${bias ? " " + bias : ""}`, s.icon);
      if (G.seasonEventStatus) {
        const ev = G.seasonEventStatus(state, t);
        if (ev && ev.event && ev.available) toast(`本季小事：${ev.event.name} 可在信箱查看。`, ev.event.icon);
      }
    }
    checkNewLetters(t, true);
    updateSunpatchTick(t);
    const helped = G.runHelperOnline(state, t);
    // 訂單過期補單
    G.refreshOrders(state, t);
    if (orderSig() !== lastOrderSig) renderOrders();
    else {
      // 只更新訂單倒數時間（輕量）
      document.querySelectorAll("#orders .o-meta").forEach((m, idx) => {
        const o = state.orders[idx]; if (!o) return;
        const rarity = window.ORDER_RARITY[o.rarity];
        m.innerHTML = o.firstBatch || o.expiresAt == null ? "首批不限時" : `${rarity.label} · ${px("hourglass")} ${fmtOrderCountdown(Math.max(0, o.expiresAt - t))}`; // R39 整合：每秒更新也要保留首批不限時
      });
    }
    // 天氣自然到期改變時，資源列的天氣圖示也要跟著換，不然會跟地圖上的 #weatherLayer 對不上
    if (helped.harvested > 0 || weatherChanged || seasonChanged) { renderResBar(); }
    const lowTier = isLowPerformanceTier();
    const forceRender = helped.harvested > 0 || weatherChanged || seasonChanged;
    if (!lowTier || forceRender || t - lastFarmRenderAt >= 1000) {
      updateFarm(t);
      lastFarmRenderAt = t;
    }
    if (!lowTier || forceRender || t - lastMapRenderAt >= 1000) {
      updateMap(t);       // 地圖：作物/動物成熟
      lastMapRenderAt = t;
    }
    if (!lowTier || t - lastAssistantRenderAt >= 1000) {
      renderSmartAssistant();
      lastAssistantRenderAt = t;
    }
    if (typeof window.requestAnimationFrame !== "function") tickPlayer(t);
    if (window.FarmWorld) window.FarmWorld.tick(state, t);
    r80bKeepDecisionVisible(t);
    updateQuickHarvest();
  }

  let asleepAt90 = null;
  function setupVisibilityLifecycle() {
    let inactive = false;
    function pause() {
      if (asleepAt90 !== null || !state) return;
      asleepAt90 = now();
      window.FarmAudio?.pause(true);
      clearTimeout(saveTimer); saveTimer = null;
      state.lastSeenAt = asleepAt90;
      window.save(state);
    }
    function resume() {
      if (document.hidden || inactive || asleepAt90 === null) return;
      perfNeedsBaseline = true;
      state.lastSeenAt = asleepAt90;
      asleepAt90 = null;
      window.FarmAudio?.pause(false);
      const summary = G.applyOffline(state, now());
      recordOfflineSummary(summary);
      saveGame();
      loop(); updateMap(now()); positionPlayer(false);
      if (summary.offlineMs >= 300000 && !hasOpenModal() && state.settings.offlineSummary !== false) showOfflineSummary(summary);
    }
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", resume);
    window.addEventListener("mars-native-state", e => {
      inactive = e.detail?.isActive === false;
      if (inactive) pause(); else resume();
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); else resume(); });
  }

  // ---------- 初始化 ----------
  // 商店宣傳三連圖 fixture：只由明確的 debug/e2e 呼叫觸發，不改預設存檔或玩法規則。
  function applyPromoScene(id) {
    const scenes = {
      spring: { season: "春", weather: "clear", crops: ["radish", "pea"] },
      summer: { season: "夏", weather: "sunny", crops: ["sunflower", "corn", "bell_pepper"] },
      autumn: { season: "秋", weather: "clear", crops: ["sweet_potato", "grapes", "pumpkin"] },
      winter: { season: "冬", weather: "snow", crops: ["winter_kale"] },
    };
    const scene = scenes[id]; if (!scene) return null;
    const t = now();
    state.level = Math.max(9, state.level || 1);
    state.upgrades.plotCount = 3;
    state.season = { id: scene.season, untilMs: t + (window.SEASON_DURATION_MS || 1200000) };
    state.weather = { id: scene.weather, untilMs: t + (window.WEATHER_DURATION_MS || 180000) };
    for (let i = 0; i < state.plots.length; i++) {
      const cropId = scene.crops[i % scene.crops.length];
      const crop = window.CROPS[cropId];
      state.plots[i].cropId = cropId;
      state.plots[i].plantedAt = t - crop.growMs - 1000;
      state.plots[i].wateredAt = state.plots[i].plantedAt;
    }
    state.player.tileId = "t7_3"; state.player.facing = "left";
    state.camera = Object.assign({}, state.camera, { followPlayer: true, focusTileId: null, focusUntil: 0 });
    document.documentElement.dataset.promoScene = id;
    document.querySelectorAll(".modal.show").forEach((m) => m.classList.remove("show"));
    setModalBackgroundInert(false);
    buildMap(); updateMap(t); positionPlayer(false); syncHud();
    if (worldEl) worldEl.style.transition = "none";
    return { id, season: scene.season, weather: scene.weather, crops: scene.crops.slice() };
  }

  function init() {
    // 先載入存檔，state 必須在任何 render/onload 前就緒
    const loaded = window.load();
    if (window.saveProblem?.() && window.Farm90?.recovery) { window.Farm90.recovery(); return; }
    state = loaded || window.defaultState(now());
    ensureSettings();
    if (window.FarmWorld) window.FarmWorld.prepare(state);
    applyTextSize();
    applyPerformanceMode();
    window.FarmAudio?.bind(() => state);
    setupErrorRecovery();
    setupVisibilityLifecycle();
    selectedSeed = state.selectedSeed && window.CROPS[state.selectedSeed] ? state.selectedSeed : "wheat";
    selectedCare = G.FARM_CARE && G.FARM_CARE[state.selectedCare] ? state.selectedCare : "water";

    // 舊作物 sheet 僅供隱藏相容農場格（主地圖作物改用 atlas）
    document.documentElement.style.setProperty("--crop-sheet", `url(${ASSETS.crops})`);

    // v3 atlas：載入後用整數 frame 渲染地圖/角色（主地圖無 emoji）
    if (window.Atlas) {
      window.Atlas.load();
      window.Atlas.ready().then((ok) => {
        atlasReady = !!ok;
        if (atlasReady && state) {
          buildMap(); updateMap(now()); positionPlayer(false);
          paintIdlePlayer();
        }
      });
    }

    // 離線結算（在 refreshOrders 前）
    const summary = G.applyOffline(state, now());
    recordOfflineSummary(summary);
    G.refreshOrders(state, now());
    G.updateWeather(state, now());
    if (G.updateSeason) G.updateSeason(state, now());
    checkNewLetters(now(), false);

    buildFarm(); buildMap();
    renderToolbar(); renderResBar(); renderSeeds(); renderOrders(); renderUpgrades(); renderStory(); renderQuestDock(); renderSmartAssistant(true); renderJournal(); syncHud(); syncGenderBtn(); updateFarm(now()); renderTileContext();
    updateMailBadges();
    updateUpgradesBadge();
    positionPlayer(false);
    setupSceneControls();
    // 視窗縮放：重新定位玩家
    window.addEventListener("resize", () => { lastMapFitSig = ""; rebuildMapForView(); });
    // 鍵盤 WASD/方向鍵：一次走一格
    document.addEventListener("keydown", onKeyMove);
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && closeOpenModal()) ev.preventDefault();
      if (ev.key === "Tab") {
        const modal = document.querySelector(".modal.show");
        if (!modal) return;
        const controls = Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'))
          .filter((node) => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0);
        if (!controls.length) return;
        const index = controls.indexOf(document.activeElement);
        const next = index < 0 ? (ev.shiftKey ? controls.length - 1 : 0) : (index + (ev.shiftKey ? -1 : 1) + controls.length) % controls.length;
        ev.preventDefault(); controls[next].focus();
      }
    });
    const lettersClose = $("lettersClose");
    if (lettersClose) lettersClose.onclick = () => closeModal("lettersModal");

    // sprite 切換鈕初始文字
    $("spriteToggle").textContent = state.useSprites ? "像素圖" : "符號圖";

    // 首次玩顯示引導；否則顯示離線摘要
    function showInitialModal() {
      if (window.FarmWorld) {
        if (state.adventure.welcomeSeen && state.settings.offlineSummary!==false && !hasOpenModal()) showOfflineSummary(summary);
        else window.FarmWorld.welcome(state, summary);
        return;
      }
      let shownModal = false;
      if (!state.stats || state.stats.plantCount === 0) {
        if ((state.coins === window.GAME.startCoins) && Object.keys(state.stats.harvested).length === 0) {
          openModal("howToModal", "#howToOk"); shownModal = true;
        }
      }
      if (!shownModal && state.settings.offlineSummary !== false) showOfflineSummary(summary);
    }

    window.FarmRewards90?.init?.(state,{isNew:!loaded});
    window.save(state);
    setInterval(loop, window.GAME.tickMs);
    if (typeof window.requestAnimationFrame === "function") {
      const animate = () => {
        if (!document.hidden) tickPlayer(now());
        else player.last = 0;
        window.requestAnimationFrame(animate);
      };
      window.requestAnimationFrame(animate);
    }
    setInterval(() => { if (!document.hidden && asleepAt90 === null) { state.lastSeenAt = now(); saveGame(); } }, window.GAME.autosaveMs);
    window.addEventListener("beforeunload", () => { state.lastSeenAt = asleepAt90 ?? now(); window.save(state); });

    bindToolbar();
    setupSideTabs();
    setupPanelScrollHint();
    setupQuestDockCollapse();
    setInterval(r78bFocusTick, 250);
    /* R80C 第 5 項：下方對話框（含併進來的好感故事）一打開就立刻收任務卡，不等下一次 250ms 的檢查，畫面不會先閃一下展開的任務卡。 */
    window.addEventListener("farm-dialogue-open", () => { try { r78bSyncFocus(); } catch (e) { /* 量不到就等下一次定時檢查 */ } });
    setInterval(() => { try { if (state) r80bKeepDecisionVisible(now()); } catch (e) {} }, 250);
    window.addEventListener("farm-objective-rendered", () => { try { if (state) r80bKeepDecisionVisible(now()); } catch (e) {} });
    startPerformanceMonitor();

    // 測試/除錯掛鉤
    window.__farm = {
      state: () => state,
      player: () => player,
      playerTileId: () => state.player.tileId,
      playerAction: () => state.player.action,
      refreshResources: () => renderResBar(),
      renderSceneActions: () => renderSceneActionsForSelection(),
      refresh: () => { renderToolbar(); renderResBar(); renderSeeds(); renderOrders(); renderUpgrades(); renderStory(); renderQuestDock(); renderSmartAssistant(true); renderJournal(); syncHud(); buildMap(); updateFarm(now()); renderTileContext(); updateMailBadges(); },
      openLetters: () => openLettersModal(),
      clickTile: (id) => handleMapClick(id),
      touchFarmPreview: () => pendingTouchFarmAction ? { ...pendingTouchFarmAction } : null,
      focusTile: (id) => focusCameraOnTile(id),
      clearGuideTarget: () => r85ClearGuideTarget(),
      /* R84C 第 1 項：選取一格田、打開田邊動作列並把鏡頭帶過去，不走路、不代按（任務卡「看看這株」用）。 */
      selectTile: (id) => { const tile = G.getTileById(state, id); if (!tile || hasOpenModal()) return false; selectedTileId = tile.id; state.interaction.selectedTileId = tile.id; renderTileContext(); renderSceneActionsForSelection(); updateQuickHarvest(); focusCameraOnTile(tile.id); return true; },
      assistantSuggestions: () => G.farmActionSuggestions ? G.farmActionSuggestions(state, now(), { limit: 3 }) : [],
      renderSettings: () => renderSettingsPanel(),
      lastOfflineSummary: () => state.lastOfflineSummary,
      exportSaveCode: () => exportSaveCode(),
      importSaveCode: () => importSaveCode(),
      restoreBackupSave: () => restoreBackupSave(),
      performanceInfo: () => performanceInfo(),
      setPerformanceMode: (mode) => { ensureSettings(); state.settings.performanceMode = mode; perfAutoLow = false; applyPerformanceMode(); renderSettingsPanel(); },
      setTextSize: (size) => { ensureSettings(); state.settings.textSize = size; applyTextSize(); renderSettingsPanel(); },
      safeSaveNow: () => safeSaveNow(),
      showErrorRecovery: () => showErrorRecovery(new Error("test")),
      focusQuestTarget: () => {
        const targetId = G.questMarkerTile ? G.questMarkerTile(state, now()) : null;
        if (targetId) focusCameraOnTile(targetId);
        return targetId;
      },
      setTool: (t) => setTool(t),
      selectSeed: (id) => { if (G.isCropUnlocked(state, id)) chooseSeed(id); },
      moving: () => !!moveTimer,
      cancelJourney: () => { walkPath([]); positionPlayer(false); scheduleSave(); },
      followPlayer: () => { clearCameraFocus(); updateCamera(false); },
      deliveryDistance: (tileId) => G.pathToAdjacent(state,state.player.tileId,tileId)?.path.length ?? null,
      deliveryRoute: (tileId,standId) => {
        const root=$('player'),world=$('mapWorld'),r=root.getBoundingClientRect(),wr=world.getBoundingClientRect(),scale=wr.width/world.offsetWidth;
        const x=Math.round((r.left+r.width/2-wr.left)/scale/TILE-.5),y=Math.round((r.top+r.height*.86-wr.top)/scale/TILE-1+.08);
        const visual=G.getTileXY(state,x,y),from=visual&&G.isWalkable(state,visual)?visual.id:state.player.tileId;
        const plan=deliveryPlan(from,tileId,standId);
        return plan?{from,path:plan.path,targetId:plan.tileId,size:TILE}:null;
      },
      vfxSpawns: () => vfxSpawnCount,
      sunTick: () => updateSunpatchTick(now()),
      musicInfo: () => window.FarmAudio?.info(),
      activeTab: () => { const b = document.querySelector(".side-tab.sel"); return b ? b.dataset.tab : null; },
      stationTile: (type) => stationTileOf(type),
      applyPromoScene,
      travelAndDo: (tileId, action, effect, options) => {
        // R79：走路途中直接改道（walkPath 會取消舊路線與尚未結算的動作），不再要玩家等。
        if (hasOpenModal()) return false;
        const tile = G.getTileById(state, tileId);
        if (!tile) return false;
        const plan = options?.standId ? deliveryPlan(state.player.tileId,tileId,options.standId) : G.pathToAdjacent(state, state.player.tileId, tileId);
        if (!plan) return false;
        selectedTileId = null; state.interaction.selectedTileId = null;
        hideSceneActions(); hideBuildWheel(); hideObjectBubble();
        const token = {};
        walkPath(plan.path, () => {
          window.__farmJourney = token;
          state.player.facing = G.facingTo(G.getTileById(state, state.player.tileId), tile);
          playAction(action || "collect");
          spawnRing(tileId, true);
          setTimeout(() => {
            if (window.__farmJourney !== token || state.player.action === "walk") return;
            effect(); afterChange(true);
          }, 430);
        });
        return true;
      },
      toast,
      enqueueSettlement,
      enqueueResultFeedback,
      settlementStatus: () => feedbackQueue ? ({ visible: settlementVisible, queued: feedbackQueue.status().queued, active: feedbackQueue.status().active }) : ({ visible: settlementVisible, queued: settlementQueue.length }),
      selectTab: switchTab,
      openModal,
      closeModal,
      paintMap: () => { buildStaticObjects(); updateMap(now()); },
      careAnimal: careAnimalFromBubble,
    };
    // 行動版不開啟本機開發功能。
    // 正式網址與上架包只留遊戲模組實際會用到的介面，其餘一律拿掉。
    // 沒有 location 的環境只會是離線測試用的假 DOM（瀏覽器與上架包一定有），當成本機開發。
    const loc = window.location, nativeApp = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    const localDev = !nativeApp && (!loc || loc.protocol === "file:" || (loc.protocol === "http:" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(loc.hostname)));
    if (!localDev) {
      for (const key of ["player", "playerTileId", "playerAction", "openLetters", "touchFarmPreview", "assistantSuggestions", "renderSettings", "lastOfflineSummary", "exportSaveCode", "importSaveCode", "restoreBackupSave", "performanceInfo", "setPerformanceMode", "setTextSize", "showErrorRecovery", "focusQuestTarget", "deliveryDistance", "vfxSpawns", "sunTick", "musicInfo", "activeTab", "stationTile", "applyPromoScene", "settlementStatus"]) delete window.__farm[key];
    }
    window.FarmDecor90?.init?.(state);
    window.FarmCloud90?.init?.(state);
    window.Farm90?.init?.(state);
    let loadingFinished = Promise.resolve(true);
    if (typeof window.__finishFarmLoading === "function") {
      const loadingSeason = G.currentSeason ? G.currentSeason(state, now()) : "春";
      loadingFinished = window.__finishFarmLoading(loadingSeason).catch(() => {
        const loading = document.getElementById("startupLoading");
        if (loading) loading.remove();
        document.body.classList.remove("r68-loading");
        performance.mark("farm-interactive-ready");
        return true;
      });
    }
    loadingFinished.then((finished) => { if (finished) showInitialModal(); });
  }

  function bindToolbar() {
    $("harvestAllBtn").onclick = () => {
      const occupied = () => state.plots.filter(p => p.cropId).length;
      const before = occupied(), r = G.harvestAll(state, now());
      if (r.totalAdded > 0) { enqueueSettlement(r.settlement); const c = elementCenter($("mapScene")); screenBurst(c.x, c.y, ["crop_wheat", "crop_carrot", "crop_tomato"], { count: 16, distance: 88 }); flyCoinsToHud(c.x, c.y, 5); harvestComboText(c.x, c.y); playSound("harvest", {count: before - occupied()}); toast("收成 " + r.totalAdded + " 個作物", "basket"); if (r.totalLost) toast("倉庫滿了，有 " + r.totalLost + " 份放不下", "storage"); afterChange(true); }
      else toast("沒有成熟的作物");
    };
    $("sellAllBtn").onclick = () => {
      const r = G.sellAll(state, now());
      if (r.coins > 0) { playAction("carry"); const c = elementCenter($("sellAllBtn")); flyCoinsToHud(c.x, c.y, 6); playSound("coin"); toast("賣出 " + r.qty + " 個，得 " + fmtNum(r.coins) + " 金", "coin"); afterChange(true); renderOrders(); }
      else toast("倉庫沒有可賣的作物");
    };
    // 澆水（全部）：對所有可澆的乾土作物澆水變濕土加速（綁角色澆水動畫）
    $("waterAllBtn").onclick = () => {
      const t = now(); let n = 0;
      for (let i = 0; i < G.activePlotCount(state); i++) {
        if (G.waterPlot(state, i, t).ok) n++;
      }
      playAction("water");
      if (n > 0) { const c = elementCenter($("mapScene")); screenBurst(c.x, c.y, ["drop"], { count: Math.min(16, 4 + n), distance: 82, className: "water-drop-particle" }); playSound("water"); }
      toast(n > 0 ? "澆水 " + n + " 格，變濕土加速成長" : "沒有需要澆水的作物", n > 0 ? "drop" : "");
      if (n > 0) afterChange(false);
    };
    // 收集全部動物產物
    $("collectAllBtn").onclick = () => {
      const r = G.collectAllAnimals(state, now());
      if (r.total > 0) { playAction("carry"); const c = elementCenter($("collectAllBtn")); screenBurst(c.x, c.y, ["xp"], { count: 10, distance: 58 }); playSound("collect"); toast("收集 " + r.total + " 份產物", "basket"); afterChange(true); renderTileContext(); updateMap(now()); }
      else toast("目前沒有可收集的產物");
    };
    $("spriteToggle").onclick = () => {
      state.useSprites = !state.useSprites;
      $("spriteToggle").textContent = state.useSprites ? "像素圖" : "符號圖";
      updateFarm(now()); scheduleSave();
    };
    // Stage 6：主角性別切換（女 Miri ↔ 男 Kai），即時換 sprite
    $("genderToggle").onclick = () => {
      state.gender = state.gender === "m" ? "f" : "m";
      syncGenderBtn();
      paintIdlePlayer(); positionPlayer(false); toast(state.gender === "m" ? "主角：凱（男）" : "主角：米莉（女）", state.gender === "m" ? "face_kai" : "face_miri");
      scheduleSave();
    };
    $("settingsBtn").onclick = () => {
      renderSettingsPanel();
      openModal("settingsModal", "#settingsOk");
    };
    $("settingsOk").onclick = () => closeModal("settingsModal");
    if ($("settingsClose")) $("settingsClose").onclick = () => closeModal("settingsModal");
    $("howToBtn").onclick = () => openModal("howToModal", "#howToOk");
    $("howToOk").onclick = () => closeModal("howToModal");
    $("offlineOk").onclick = () => closeModal("offlineModal");
    if ($("errorContinue")) $("errorContinue").onclick = () => { $("errorRecovery").hidden = true; };
    if ($("errorReload")) $("errorReload").onclick = () => window.location.reload();
    $("resetBtn").onclick = async () => {
      if (window.FarmCloud90?.isBound?.()) { toast("請先到農場備份登出，才能重置這台裝置的訪客農場。"); return; }
      if (await window.Farm90.askPlayer("要重新開始嗎？重置後，原本的農場進度會消失。", "重置農場")) {
        const previous = state;
        window.reset(); state = window.defaultState(now());
        ensureSettings(); window.FarmAudio?.sync();
        window.FarmRewards90?.prepareImport?.(state,previous);
        window.FarmDecor90?.init?.(state);
        if (moveTimer) { clearTimeout(moveTimer); moveTimer = null; }
        window.__farmJourney = null; player.oneShot = false;
        if (window.FarmWorld) window.FarmWorld.prepare(state);
        selectedSeed = "wheat"; selectedTileId = null; buildFarm(); buildMap();
        renderToolbar(); renderResBar(); renderSeeds(); renderOrders(); renderUpgrades(); renderStory(); renderQuestDock(); renderSmartAssistant(true); updateFarm(now()); renderTileContext();
        G.refreshOrders(state, now()); renderOrders();
        window.save(state); toast("農場已重置", "orders"); renderSettingsPanel();
        if (window.FarmWorld) window.FarmWorld.refresh(state);
      }
    };
  }

  /* 開場中途當掉，不能停在讀取畫面：改成還原備份的畫面，存檔先擋住不寫。 */
  function start() {
    window.startupBegin?.();
    try { init(); if (!window.saveProblem?.()) window.startupDone?.(); }
    catch (e) { console.error("農場沒打開：", e); window.startupFailed?.(); if (!window.Farm90?.recovery) throw e; window.Farm90.recovery(); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
