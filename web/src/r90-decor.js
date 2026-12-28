/* R91. Positions refer to the collection. A repeatable piece uses a stable
   "sku:ordinal" slot (1-based). No quantity or entitlement lives in this file. */
(function (root) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const C = node ? require("./config.js") : root;
  const G = node ? require("./game.js") : root;
  const garden = node ? require("./garden-u3.js") : root.FarmGardenU3;
  const freeDecor = id => garden.catalog[id];
  const names = {
    wreath: "麥穗花環", chime: "木雕魚風鈴", butterfly: "蝴蝶花牌", flag: "蘋果旗飾",
    lantern: "河畔星燈", plaque: "木刻紀念門牌", daisy: "雛菊盆栽",
    hat: "櫻花草帽", outfit: "櫻花農夫服裝", cottage: "櫻花農舍",
    stonepath: "花園石板", fence: "白木柵欄", flowerbed: "春日花圃", bench: "櫻花長椅",
  };
  const furniture = ["wreath", "chime", "butterfly", "flag", "lantern", "plaque"];
  const units = {stonepath:"格", fence:"段", flowerbed:"座", bench:"件"};
  const repeat = id => Object.hasOwn(units,id);
  const singles = ["daisy", ...furniture.flatMap(k => [k, "gold-" + k]), ...garden.ids];
  const pieces = [...singles, ...Object.keys(units)];
  const clothes = ["hat", "outfit", "cottage"];
  const sku = key => key.split(":",1)[0];
  const base = key => sku(key).replace(/^gold-/, "");
  const gilded = id => id.startsWith("gold-");
  const title = id => freeDecor(id)?.name || (gilded(id) ? "黃金" : "") + names[base(id)].replace(gilded(id) ? /^木雕|^木刻/ : /^$/, "");
  const owns = (s, id) => !!freeDecor(id) || !!root.FarmRewards90?.owns?.(s, id);
  const tileAt = (s, id) => s.map.tiles.find(t => t.id === id);
  const restored = (s, key) => !!s.adventure?.projects?.[key]?.restored;
  const groundKinds = ["daisy", "butterfly", "lantern", ...Object.keys(units)];
  const isGround = id => !!freeDecor(id) || groundKinds.includes(base(id));
  const turnOf = turn => Number.isInteger(turn) ? ((turn % 4) + 4) % 4 : 0;
  const structure = id => C.STRUCTURES.find(x => x.id === id);
  let state, editor, previewBox, lastWorld = "", lastCheck = "", lastLayout, currentHouse, lastMap, lastWallet;
  // These positions were checked against stock when the layout was rebuilt.
  // Walking must not replay the wallet history at every step of a path search.
  const checkedPositions = new WeakMap();

  function quantity(s,id) {
    const n=root.FarmRewards90?.quantity?.(s,id);
    return Number.isSafeInteger(n) && n>0 ? n : 0;
  }
  function slotOwned(s,key,counts) {
    const id=sku(key);
    if(!repeat(id))return singles.includes(key) && owns(s,key);
    const suffix=key.slice(id.length+1);
    // Never accept two aliases for one slot, e.g. fence:1 and fence:01.
    if(!/^[1-9][0-9]*$/.test(suffix))return false;
    const limit=counts ? (counts[id]??=quantity(s,id)) : quantity(s,id);
    return Number(suffix)<=limit;
  }
  function placedKeys(s,id) {
    const counts={};
    return Object.keys(s?.r90Decor?.placed || {}).filter(key=>sku(key)===id && slotOwned(s,key,counts));
  }
  function placedCount(s,id) {
    return placedKeys(s,id).length;
  }
  function freeSlot(s,id) {
    if(!repeat(id))return id;
    const n=quantity(s,id), placed=s.r90Decor.placed;
    for(let i=1;i<=n;i++)if(!Object.hasOwn(placed,id+":"+i))return id+":"+i;
    return "";
  }

  // Reserve all ground pieces for construction; walking can cross stonework.
  function occupied(s, tile, walking=false) {
    if (!tile || !s?.r90Decor?.placed) return false;
    const p = s.r90Decor.placed;
    for (const key in p) {
      if (!Object.hasOwn(p,key) || p[key]?.tileId!==tile.id || p[key].anchor) continue;
      const id=sku(key);
      if(walking && id==="stonepath")continue;
      if(isGround(id) && (checkedPositions.get(p[key])===key || slotOwned(s,key)))return true;
    }
    return false;
  }
  const blocks = (s,tile) => occupied(s,tile,true);
  function hooks(s) {
    const all = [];
    function at(key, name, kinds, x, y, z) {
      all.push({ anchor: key, tileId: "", name, kinds, x, y, z });
    }
    for (const k of ["farmhouse", "shop", "barn", "coop"]) {
      const obj = structure(k);
      if (!obj || !s.map.tiles.some(t => t.structureId === k)) continue;
      const mid = obj.x + obj.w / 2, bottom = obj.y + obj.h;
      const y = bottom - obj.w * .52;
      for (const side of [-1, 1]) {
        const label = side < 0 ? "左" : "右";
        at(k + (side < 0 ? "-l" : "-r"), obj.name + label + "簷", ["chime", "lantern", "flag", "wreath"],
          mid + side * obj.w * .343, y, bottom + .28);
      }
      at(k + "-beam", obj.name + "門楣", ["wreath", "flag", "plaque"], mid, y - .32, bottom + .28);
      at(k + "-sign", obj.name + "門旁", ["plaque"], mid + obj.w * .29, bottom - .72, bottom + .28);
    }
    for (const key of ["fishing_dock", "picnic_table", "garden"]) {
      const t = tileAt(s, s.adventure?.siteTiles?.[key] || C.WORLD_PROJECT_SITES?.[key]);
      if (!t || !restored(s, key)) continue;
      const label = { fishing_dock: "釣台", picnic_table: "野餐桌", garden: "花園" }[key];
      const z = t.y + (key === "fishing_dock" ? 1.85 : .85);
      for (const side of [-1, 1]) {
        at(key + (side < 0 ? "-l" : "-r"), label + (side < 0 ? "左柱" : "右柱"),
          ["chime", "flag", "lantern", "wreath", "plaque"], t.x + .5 + side * .52, z - .68, z + .05);
      }
    }
    return all;
  }
  function geometry(s, pos, slots) {
    if (pos.anchor) return (slots || hooks(s)).find(h => h.anchor === pos.anchor);
    const t = tileAt(s, pos.tileId);
    return t && { x: t.x + .5, y: t.y + .5, z: t.y + .98, tileId: t.id, anchor: "", name: "草地" };
  }
  // A ground item (including all four star lamp directions) fits one tile.
  // Compare actual reachable entrances before/after. Unrepaired locks elsewhere
  // on an old farm must not stop harmless decoration.
  function board(s) {
    const map = s.map, tiles = map.tiles, index = new Map(tiles.map(t => [t.id, t]));
    const free = { ...s, r90Decor: null };
    const paths = new Set(tiles.filter(t => G.isWalkable(free,t)).map(t => t.id));
    const near = new Map(tiles.map(t => [t.id, ["t" + (t.x + 1) + "_" + t.y, "t" + (t.x - 1) + "_" + t.y,
      "t" + t.x + "_" + (t.y + 1), "t" + t.x + "_" + (t.y - 1)].filter(k => index.has(k))]));
    const seats = new Set([...Object.values(C.PICNIC_NPC_SEATS || {}), ...Object.values(s.adventure?.partyTiles || {})]);
    const forbidden = new Set(["t11_6", "t14_5", "t12_8", "t13_10", "t14_8", ...seats,
      ...(root.MidgameR66?.TREASURE_TILES || []), s.adventure?.r66b?.treasure?.tileId]);
    const goals = [];
    for (const obj of C.STRUCTURES) {
      const edges = tiles.filter(t => t.structureId === obj.id).flatMap(t => near.get(t.id));
      goals.push({tiles:edges,message:"會擋住" + obj.name + "的入口"});
    }
    for (const t of tiles) {
      if (t.npc || t.station || t.adventureSite || t.buildingId || t.event || t.forage || t.bridge || seats.has(t.id)) {
        goals.push({tiles:[t.id, ...near.get(t.id)],message:t.npc || seats.has(t.id) ? "鄰居會出不去" : "會擋住任務地點"});
      } else if (t.plotIndex != null || t.terrain === "path") {
        goals.push({tiles:[t.id],message:"會擋住田埂或道路"});
      }
    }
    return {paths,near,goals,forbidden};
  }
  function groundRules(s, key, placed, layout=board(s)) {
    const {paths,near,goals,forbidden}=layout;
    const floor=sku(key)==="stonepath";
    const taken=new Set(),walk=new Set(paths);
    for(const [k,pos] of Object.entries(placed)) {
      if(k===key || !pos?.tileId || pos.anchor)continue;
      taken.add(pos.tileId);
      if(sku(k)!=="stonepath")walk.delete(pos.tileId);
    }
    function reachable(exclude) {
      const queue = [s.player.tileId], seen = new Set(queue);
      for (let n = 0; n < queue.length; n++) {
        for (const k of near.get(queue[n]) || []) {
          if (k === exclude || seen.has(k) || !walk.has(k)) continue;
          seen.add(k); queue.push(k);
        }
      }
      return seen;
    }
    const before = reachable(null);
    return t => {
      if (!t || t.terrain !== "grass" || t.plotIndex != null || t.blocked || t.bridge || t.event || t.forage ||
          t.adventureSite || t.region || t.structureId || t.station || t.buildingId || t.object) return "這裡要留給農務，請選草地";
      if (t.npc || forbidden.has(t.id)) return "這裡要留給鄰居和通道";
      // The story basket straddles two cells on the porch path. Reserve
      // them for new scenery without displacing older collection pieces.
      if (freeDecor(key) && (t.id==="t8_5" || t.id==="t9_5")) return "這裡要放陽光餐籃";
      if (!floor && t.id === s.player.tileId) return "你正站在這裡";
      if (taken.has(t.id)) return "這裡已有擺飾";
      if (!before.has(t.id) || !walk.has(t.id)) return "這塊地走不到";
      if (floor) return "";
      const after = reachable(t.id);
      for (const goal of goals) if (goal.tiles.some(k=>before.has(k)) && !goal.tiles.some(k=>after.has(k))) return goal.message;
      if (after.size + 1 < before.size) return "這裡會擋住通路";
      return "";
    };
  }

  function targets(s, id, placed = s.r90Decor?.placed || {}) {
    const occupied = new Set(Object.entries(placed).filter(([k]) => k !== id).map(([, p]) => p.anchor));
    const list = hooks(s).filter(h => h.kinds.includes(base(id)) && !occupied.has(h.anchor));
    const check = isGround(id) && groundRules(s, id, placed);
    const reasons = new Map();
    if (check) for (const t of s.map.tiles) {
      const msg = check(t);
      if (msg) reasons.set(t.id, msg);
      else list.push({ x: t.x + .5, y: t.y + .5, z: t.y + .98, anchor: "", tileId: t.id, name: "草地" });
    }
    return { list, reasons };
  }

  function nearest(choices, x, y, anchorFirst) {
    let best, distance = Infinity;
    for (const pt of choices.list) {
      const d = Math.hypot(pt.x - x, pt.y - y);
      if (anchorFirst && pt.anchor && d < .55) return pt;
      if (d < distance) { best = pt; distance = d; }
    }
    return best;
  }
  function validPosition(s, id, p, placed, layout) {
    if (!p) return false;
    if (p.anchor) return hooks(s).some(h => h.anchor === p.anchor && h.kinds.includes(base(id))) &&
      !Object.keys(placed).some(k => k !== id && placed[k].anchor === p.anchor);
    return !!(isGround(id) && p.tileId && !groundRules(s, id, placed,layout)(tileAt(s, p.tileId)));
  }
  function clean(s) {
    const original = s.r90Decor || {};
    const out = { revision: Number.isSafeInteger(original.revision) && original.revision >= 0 ? original.revision : 0, wear: {}, placed: {} };
    for (const k of clothes) out.wear[k] = original.wear?.[k] === true && owns(s, k);
    const removed = [],counts={};
    let layout;
    for (const [k,pos] of Object.entries(original.placed || {})) {
      if (!singles.includes(k) && !repeat(sku(k))) continue;
      if (!pos?.anchor && !layout)layout=board(s);
      if (slotOwned(s,k,counts) && validPosition(s,k,pos,out.placed,layout)) {
        out.placed[k] = { anchor: pos.anchor || "", tileId: pos.anchor ? "" : pos.tileId, turn: freeDecor(k) ? 0 : turnOf(pos.turn) };
        checkedPositions.set(out.placed[k],k);
      } else removed.push(k);
    }
    if (removed.length) out.revision++;
    s.r90Decor = out;
    return removed;
  }
  const rules = { blocks, occupied, geometry, hooks, targets, nearest, validPosition, clean, pieces, title, placedCount };
  if (node) { module.exports = rules; return; }
  const doc = root.document;
  const farm = () => root.__farm;
  const message = text => farm()?.toast?.(text);
  const posStyle = (e, pt, size) => {
    e.style.left = pt.x * size + "px";
    e.style.top = pt.y * size + "px";
    e.style.zIndex = String(Math.round(pt.z * size) + 2);
  };
  /* 商店、收藏、預覽和擺在農場裡的，都從同一套像素圖來（assets/generated/r93/decor）：
     四個方向各一張，介面用 96、地圖用 64。這裡不畫任何東西。 */
  const ART = "assets/generated/r93/", version = root.FARM_VERSION_QUERY || "";
  const pixelCanvas = (w, h) => Object.assign(doc.createElement("canvas"), { width: w, height: h });
  function picture(id, turn = 0, size = 96) {
    return ART + "decor/" + id + "-" + (clothes.includes(id) ? 0 : turnOf(turn)) + "-" + (clothes.includes(id) ? 96 : size) + ".png" + version;
  }
  function icon(id, turn = 0, size = 96) {
    if (freeDecor(id)) return garden.icon(id);
    if (!pieces.includes(id) && !clothes.includes(id)) return "";
    return '<img class="r90d-icon" alt="" draggable="false" src="' + picture(id, turn, size) + '" width="40" height="40">';
  }
  // Each overlay is drawn on the exact source pose, with the atlas' anchors,
  // timings, direction, tools and hit logic untouched. Cache decoded poses.
  const sources = new Map(), skins = new Map(), lastPose = new WeakMap();
  function loadSheet(url) {
    if (!sources.has(url)) {
      const image = new Image();
      image.src = url;
      image.addEventListener("load", () => {
        if(state)refresh();
        if(editor && !editor.drag)editor.reflow?.();
      });
      sources.set(url, image);
    }
    const image = sources.get(url);
    return image.complete && image.naturalWidth ? image : null;
  }
  // R89 includes eight rows of wide frames. Entries inherited from R86
  // still use that earlier 48px-wide grid, not R89's 72px atlas.
  function sourceFrame(sheet, row, frame) {
    const id = row + "_" + String(frame).padStart(2, "0");
    const meta = root.Atlas?.getFrame(sheet, id);
    if (!meta) return null;
    if (sheet === "actions" && meta.w === 48 && /r89\/farming-actions/.test(meta.image)) {
      return { ...meta, image: meta.image.replace("/r89/", "/r86/") };
    }
    return meta;
  }
  function dressFrame(sheet, row, frame, wear) {
    const f = sourceFrame(sheet, row, frame);
    if (!f) return;
    const id = [f.image, f.x, f.y, f.w, f.h, !!wear.hat, !!wear.outfit].join(":");
    if (skins.has(id)) return skins.get(id);
    const src = loadSheet(f.image);
    if (!src || f.y + f.h > src.naturalHeight) return;
    const a = pixelCanvas(f.w, f.h), c = a.getContext("2d", { willReadFrequently:true });
    c.drawImage(src, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    const male = sheet.endsWith("_m");
    const legacyPose = sheet === "actions" && f.w===48;
    const pixels = c.getImageData(0, 0, f.w, f.h), data = pixels.data;
    // Locate the head from the first connected crown row. Works for a bent
    // harvesting pose too. Avoid coloring tools held outside the torso.
    let top = 0, cx = f.w / 2;
    for (let y = 0; y < 37; y++) {
      let sum = 0, n = 0;
      for (let x = 3; x < f.w - 3; x++) {
        const i = (y * f.w + x) * 4;
        if (data[i+3] > 160 && data[i] > 25 && data[i] >= data[i+2] * .6) {sum += x; n++;}
      }
      if (n >= 6) {top = y; cx = Math.round(sum / n); break;}
    }
    const bodyX = row.endsWith("side") ? Math.round((cx + f.w / 2) / 2) : cx;
    const cream = ["#612241","#8c254a","#b93155","#da525e","#ed6768","#f59a90","#ffe1ce"];
    /* 凱和舊動作圖穿的是深咖啡吊帶褲：整件換成商店那套的玫瑰色，領巾、襯衫、手和木柄不動。 */
    const dark = male || legacyPose, aside = dark && sheet !== "walk_m" && row.endsWith("side");
    for (let y=0; y<f.h; y++) for (let x=0; x<f.w; x++) {
      const i = (y * f.w + x) * 4;
      const r=data[i], g=data[i+1], b=data[i+2], most=Math.max(r,g,b);
      if (data[i+3] < 110 || most<(dark?34:45)) continue;
      let ix=-1;
      if (dark) {
        if (!wear.outfit || y-top<19 || y>=f.h-14 || x-bodyX<(aside?-14:-10) || x-bodyX>(aside?9:10)) continue;
        if (most>132 || (r>g*1.85 && y<top+26) || (r>100 && r>g*1.5)) continue;
        const v = r*.35+g*.55+b*.10;
        ix = v<41?0:v<52?1:v<60?2:v<78?3:v<98?4:5;
      } else {
        const lower = y>=40 && g>r*.7 && r>=b;
        const body = (lower || y-top>=19) && y < f.h-9 && Math.abs(x-(lower?f.w/2:bodyX)) <= (lower?20:14);
        const bib = g > r*.71 && g > b*1.06 && r < 228;
        const band = wear.hat && y>=top && y<=top+10 && Math.abs(x-cx)<16 && r>g*1.29;
        if (!band && !(wear.outfit && body && bib)) continue;
        ix = Math.min(6, Math.max(0, Math.floor(((band ? r * .72 + g * .28 : r*.35+g*.55+b*.10) - 32) / 33)));
      }
      const n = Number.parseInt(cream[ix].slice(1),16);
      data[i] = n >> 16; data[i+1] = n >> 8 & 255; data[i+2] = n & 255;
    }
    c.putImageData(pixels,0,0);
    /* 草帽是跟商店同一張母圖縮的；圖還沒載好就先不換裝，載好會自己再畫一次。 */
    const needHat = male ? wear.hat : legacyPose;
    if (needHat) {
      const back = row.endsWith("_up"), hat = loadSheet(ART + "wear/hat-" + (wear.hat ? "" : "red-") + (back ? "back" : "side") + ".png" + version);
      if (!hat) return;
      const flip = row === "walk_right", x = Math.round(cx - hat.naturalWidth / 2), y = Math.max(0, top + (legacyPose ? 1 : -3) - (back ? 1 : 0));
      c.save(); if (flip) { c.translate(2 * x + hat.naturalWidth, 0); c.scale(-1, 1); } c.drawImage(hat, x, y); c.restore();
    } else if (wear.hat) {
      const spray = loadSheet(ART + "wear/spray.png" + version); if (!spray) return;
      c.drawImage(spray, Math.round(cx + (row==="walk_left"?8:-8) - spray.naturalWidth / 2), top + 3);
    }
    if (wear.outfit && !row.endsWith("_up") && (male || top<10)) {
      // 胸前口袋上繡的那朵花。
      const pocket = loadSheet(ART + "wear/pocket.png" + version); if (!pocket) return;
      const x = bodyX + (row.endsWith("_left") ? 4 : -4);
      const y = Math.min(top+25,44);
      if (c.getImageData(x,y,1,1).data[3]>180) c.drawImage(pocket, x - 3, y - 3);
    }
    if (skins.size>=380) skins.clear();
    skins.set(id,a);
    return a;
  }
  function stylePlayer(sp, sheet, row, frame) {
    const wear = state?.r90Decor?.wear;
    if (!sp?.classList || !wear) return;
    const correctRow = sheet === "actions" && /^(hoe|build|idle)_/.test(row);
    if (!wear.hat && !wear.outfit && !correctRow) {
      if(lastPose.has(sp)) {
        lastPose.delete(sp); sp.classList.remove("r90d-styled");
        sp.querySelector(".r90d-pose")?.remove();
      }
      return;
    }
    const pose = dressFrame(sheet,row,frame,wear);
    if (!pose) { lastPose.delete(sp); sp.classList.remove("r90d-styled"); return; }
    if (lastPose.get(sp) === pose) return;
    let canvas=sp.querySelector(".r90d-pose");
    if (!canvas) { canvas=pixelCanvas(pose.width,pose.height); canvas.className="r90d-pose"; sp.appendChild(canvas); }
    canvas.width=pose.width; canvas.height=pose.height;
    canvas.style.width=100*pose.width/(root.Atlas.getFrame(sheet,row+"_"+String(frame).padStart(2,"0"))?.w||pose.width)+"%";
    canvas.getContext("2d").drawImage(pose,0,0);
    sp.classList.add("r90d-styled"); lastPose.set(sp,pose);
  }
  // 櫻花農舍整棟重畫，外框跟原本的農舍對齊，換上去不會位移。
  const cottage = () => new URL(picture("cottage"), doc.baseURI).href;
  function dressHouse(el, on) {
    if (!el) return;
    const url=on && cottage();
    el.classList.toggle("r90d-sakura",!!url);
    if (url) el.style.setProperty("--r90d-house","url("+url+")");
    else el.style.removeProperty("--r90d-house");
  }

  function drawItem(key, p, pt, size, featured=false) {
    const id=sku(key);
    const el=doc.createElement("span");
    el.className="r90d-prop r90d-"+base(id)+(gilded(id)?" r90d-gilded":"");
    el.dataset.decorId=id;el.dataset.decorSlot=key;
    el.dataset.turn=String(p.turn); el.dataset.anchor=p.anchor; el.dataset.tileId=p.tileId;
    el.setAttribute("aria-hidden","true");
    const item=freeDecor(id);
    if (item) el.dataset.gardenRole=item.role;
    const w=size*(item || repeat(id) ? 1 : pt.anchor?.length ? .72 : .92);
    el.style.width=el.style.height=w+"px";
    posStyle(el,pt,size);
    if(id==="stonepath")el.style.zIndex="1";
    el.innerHTML=icon(id,p.turn,64);
    if(featured) el.dataset.gardenFavorite="true";
    if(gilded(id) || featured)for(const n of [1,2]){
      const glint=doc.createElement("img");glint.alt="";glint.draggable=false;glint.className="r90d-glint r90d-glint-"+n;glint.src=ART+"icons/sparkle.png"+version;el.appendChild(glint);
    }
    return el;
  }
  function placedWorld(world, s, size) {
    world.querySelectorAll(":scope > .r90d-prop").forEach(e=>e.remove());
    const slots=hooks(s);
    const featured=new Set(garden.review(s).scenes.filter(x=>x.done).map(x=>x.main));
    for (const [key,pos] of Object.entries(s.r90Decor.placed)) {
      const pt=geometry(s,pos,slots);
      if (pt && (checkedPositions.get(pos)===key || slotOwned(s,key))) world.appendChild(drawItem(key,pos,pt,size,featured.has(key)));
    }
  }
  function init(s) {
    if (!s || !s.map || !root.FarmRewards90?.owns) return;
    if(state !== s) {endPreview();close();}
    state=s;lastWorld=lastCheck="";currentHouse=null;
    refresh();
  }
  function refresh() {
    if (!state || !state.map || !root.FarmRewards90?.owns) return;
    const s=state, world=doc.getElementById("mapWorld");
    const obstacles=s.r90Decor?.placed && Object.keys(s.r90Decor.placed).length ?
      s.map.tiles.map(t=>t.npc?"n":t.station||t.adventureSite||t.structureId||t.buildingId?"b":
        t.event||t.forage||t.bridge||t.object||t.blocked?"x":t.plotIndex!=null?"p":t.terrain?.[0]||"-").join(""):"";
    const sig= [s.r90Decor?.revision,Object.values(s.adventure?.siteTiles||{}).join(":"),Object.values(s.adventure?.partyTiles||{}).join(":"),
      s.buildings?.map(b=>b.tileId).join(":"),s.adventure?.r66b?.treasure?.tileId,
      restored(s,"fishing_dock"),restored(s,"garden"),restored(s,"picnic_table"),s.flags?.bridgeRepaired,s.flags?.eastDeepUnlocked,
      obstacles].join("|");
    if (lastLayout!==s.r90Decor || lastMap!==s.map.tiles || lastWallet!==s.r90Rewards?.wallet || sig!==lastCheck) {
      const removed=clean(s);
      lastLayout=s.r90Decor;lastMap=s.map.tiles;lastWallet=s.r90Rewards?.wallet;lastCheck=sig;lastWorld="";
      if (removed.length) message(title(removed[0])+"已收回收藏，原來的位置暫時不能用。");
    }
    if (!world) return;
    const home=world.querySelector('.ob[data-structure-id="farmhouse"]');
    if (currentHouse!==home || !lastWorld || (!!state.r90Decor.wear.cottage!==!!home?.classList.contains("r90d-sakura"))) {
      dressHouse(home,state.r90Decor.wear.cottage);
      currentHouse=home;
    }
    const size=parseFloat(world.style.width)/s.map.width;
    if (!(size>0)) return;
    const key=size+":"+s.r90Decor.revision;
    if(lastWorld!==key){ placedWorld(world,s,size); lastWorld=key; }
  }
  function commit(change) {
    const old=state.r90Decor;
    const next={revision:old.revision+1,wear:{...old.wear},placed:{...old.placed}};
    change(next);
    state.r90Decor=next;
    let result;
    try { result=farm()?.safeSaveNow?.() || root.safeSave?.(state); }
    catch {state.r90Decor=old;return false;}
    if (!result?.ok) {state.r90Decor=old;return false;}
    refresh();
    root.dispatchEvent(new CustomEvent("farm-decor-changed",{detail:{revision:next.revision}}));
    return true;
  }
  function equipped(id) {
    return !!(state?.r90Decor && (clothes.includes(id) ? state.r90Decor.wear[id] : repeat(id)?placedCount(state,id):pieces.includes(id) && state.r90Decor.placed[id]));
  }
  function equip(id) {
    if (!state || !owns(state,id)) return false;
    endPreview();
    if (pieces.includes(id)) return open(id);
    if (!clothes.includes(id)) return false;
    const ok=commit(d=>{d.wear[id]=!d.wear[id];});
    message(!ok ? "沒能儲存，請稍後再試。" : equipped(id)?"換上"+title(id)+"了。":"已換回原來的樣子。");
    return ok;
  }
  function popup(key, heading) {
    const d = doc.createElement("dialog");
    d.id=key; d.className="r90d-dialog"; d.setAttribute("aria-label", heading);
    d.addEventListener("keydown", e => e.stopPropagation());
    // Android's native back handler closes the first open dialog. Keep
    // the preview before the collection, and let one back return to it.
    const rewards=doc.getElementById("farmRewards90");
    if(rewards?.parentNode===doc.body)doc.body.insertBefore(d,rewards);
    else doc.body.appendChild(d);
    d.onclose=()=>{
      if (previewBox?.d===d)endPreview();
      if (editor?.d===d)close();
    };
    return d;
  }
  function show(d) {
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }
  function endPreview() {
    if(!previewBox)return;
    clearInterval(previewBox.timer);
    previewBox.d.remove();previewBox=null;
  }
  function preview(id) {
    if (!state || ![...pieces,...clothes].includes(id)) return false;
    endPreview();
    const d=popup("r90DecorPreview","外觀預覽");
    const actor=id==="hat" || id==="outfit";
    const caption=repeat(id)?(id==="stonepath"?"鋪在草地，鋪好後可以走過。":"放在空曠的草地，請留出通路。")+
      (quantity(state,id)?"已放 "+placedCount(state,id)+"／"+quantity(state,id)+" "+units[id]:""):
      equipped(id)?"正在使用":owns(state,id)?"已收藏":"試看外觀，尚未解鎖";
    d.innerHTML='<div class="r90d-preview"><div class="r90d-kicker">外觀預覽</div><h2>'+title(id)+'</h2>'+
      '<div class="r90d-sample">'+(actor ? '<canvas width="100" height="72" aria-label="兩位農夫的試穿示意"></canvas>' : icon(id))+'</div>'+
      (actor?'<div class="r90d-models"><span>米莉</span><span>凱</span></div>':'')+
      '<p>'+caption+'</p><button type="button" class="r90d-ok">'+(repeat(id)?"返回外觀館":"返回收藏")+'</button></div>';
    previewBox={d};
    d.querySelector("button").onclick=endPreview;
    d.oncancel=e=>{e.preventDefault();endPreview();};
    d.onclick=e=>{if(e.target===d)endPreview();};
    show(d);
    if (actor) {
      const ctx=d.querySelector("canvas").getContext("2d");
      let n=0;
      const draw=()=>{
        const wear={...state.r90Decor.wear,[id]:true};
        ctx.clearRect(0,0,100,72);
        for (const [i,which] of ["walk","walk_m"].entries()) {
          const pose=dressFrame(which,"walk_down",n,wear);
          if (pose) ctx.drawImage(pose,1+i*50,4);
        }
        if (!root.matchMedia?.("(prefers-reduced-motion: reduce)").matches) n=(n+1)%6;
      };
      draw(); previewBox.timer=setInterval(draw,150);
    }
    return true;
  }
  const places={farmhouse:"農舍",fishing_dock:"釣台",garden:"花園",picnic_table:"野餐桌",shop:"市集"};
  function landmark(s,key) {
    const obj=structure(key);
    if(obj)return { x:obj.x+obj.w*.5, y:obj.y+obj.h-.95 };
    const t=tileAt(s,s.adventure?.siteTiles?.[key]||C.WORLD_PROJECT_SITES[key]);
    return t && {x:t.x+.5,y:t.y+(key==="fishing_dock"?1:.5)};
  }
  function close() {
    if (!editor) return;
    const e=editor;
    stopDrag();editor=null;
    root.removeEventListener("resize", e.reflow);
    e.observer?.disconnect();
    e.d.remove();
  }
  function stopDrag() {
    if (!editor) return;
    cancelAnimationFrame(editor.panFrame || 0);
    editor.drag=null;
    editor.fromTray=null;
  }
  // Use a scaled, non-interactive copy of the real map. The original world,
  // movement and quest UI keep their own coordinate space and event handlers.
  function drawMap(e) {
    const world=doc.getElementById("mapWorld"), surface=e.surface;
    const from=parseFloat(world.style.width)/state.map.width;
    e.size=Math.max(44, Math.min(64, Math.floor(e.view.clientWidth/9)),Math.ceil(e.view.clientHeight/state.map.height));
    const w=e.size*state.map.width,h=e.size*state.map.height;
    surface.style.width=w+"px"; surface.style.height=h+"px";
    const canvas=e.canvas;
    canvas.style.width=world.style.width;canvas.style.height=world.style.height;
    canvas.style.transform="scale("+e.size/from+")";
    canvas.replaceChildren();
    const back=getComputedStyle(world,"::before");
    const painted=back.backgroundImage.startsWith("url");
    if (painted) {
      const layer=doc.createElement("div");
      layer.className="r90d-copy";
      Object.assign(layer.style,{inset:back.inset,backgroundImage:back.backgroundImage,backgroundSize:back.backgroundSize,backgroundRepeat:back.backgroundRepeat,backgroundPosition:back.backgroundPosition,filter:back.filter});
      canvas.appendChild(layer);
    }
    for (const original of world.querySelectorAll("#groundLayer > .gtile,:scope > .ob,:scope > .world-site,:scope > #player,:scope > .r13-creek,:scope > .r75a-map-node,:scope > .r75b-map-node,:scope > .r66b-map-node")) {
      if(painted && original.matches(".gtile.grass"))continue;
      const clone=doc.createElement("div");
      clone.className="r90d-copy";
      clone.style.cssText=original.style.cssText;
      if(original.matches(".r75a-map-node,.r75b-map-node,.r66b-map-node")) {
        const img=original.querySelector("img");
        if(!img || !img.naturalWidth)continue;
        clone.style.transform="translate(-50%,-100%)";
        if(original.id==="r75aRackNode"){
          const rack=root.FarmSunplay?.rackSpot?.(state);
          if (rack) {
            clone.style.left=rack.x*from+"px";clone.style.top=rack.y*from+"px";
            clone.style.width=clone.style.height=1.3*from+"px";
          }
        }
        clone.style.backgroundImage='url("'+img.src+'")';
        clone.style.backgroundSize="100% 100%";
      } else if (original.matches(".r13-creek,.gtile.path")) {
        const style=getComputedStyle(original);
        if(style.backgroundImage==="none")continue;
        Object.assign(clone.style,{backgroundImage:style.backgroundImage,backgroundSize:style.backgroundSize,backgroundPosition:style.backgroundPosition,backgroundRepeat:style.backgroundRepeat,opacity:style.opacity,filter:style.filter});
      } else if (original.classList.contains("gtile")) {
        const style=getComputedStyle(original);
        Object.assign(clone.style,{backgroundImage:style.backgroundImage,backgroundSize:style.backgroundSize,
          backgroundPosition:style.backgroundPosition,backgroundRepeat:style.backgroundRepeat,filter:style.filter,
          outline:"none",boxShadow:"none"});
      } else if (original.matches(".icon-ob,.world-site") && !clone.style.backgroundImage) {
        const img=original.querySelector("img");
        if (img?.src) {
          clone.style.backgroundImage='url("'+img.src+'")';
          clone.style.backgroundSize="contain";
          clone.style.backgroundPosition="center";
        }
      }
      if (original.dataset.structureId==="farmhouse") dressHouse(clone,state.r90Decor.wear.cottage);
      // The fit map may use 18 px tiles. Never enlarge a fixed HUD-sized
      // character into a four-tile sprite when the editor magnifies that map.
      if (original.dataset.kind==="npc") {
        clone.dataset.npc=original.dataset.npc;
        const t=tileAt(state,original.dataset.tileId);
        if (t && original.dataset.npc==="mayor") {
          const h=from*86/64;
          Object.assign(clone.style,{left:t.x*from+"px",top:((t.y+1)*from-h)+"px",
            width:from+"px",height:h+"px",backgroundSize:"100% 100%",backgroundPosition:"0 0"});
        }
      }
      if (original.id==="player") {
        const isMale=state.gender==="m";
        const f=dressFrame(isMale?"walk_m":"walk","walk_down",0,state.r90Decor.wear);
        if(f) clone.style.backgroundImage="url("+f.toDataURL()+")";
        const w=from*(isMale?1.18:1);
        clone.dataset.actor="player";
        clone.style.width=w+"px";clone.style.height=(w*64/48)+"px";
        clone.style.transform="translate(-50%,-86%)";clone.style.backgroundSize="100% 100%";
      }
      if(original.classList.contains("unrestored"))clone.style.opacity=".65";
      canvas.appendChild(clone);
    }
    paintItems(e);
  }
  function paintItems(e) {
    placedWorld(e.surface,state,e.size);
    e.origin=null;
    for (const prop of e.surface.querySelectorAll(".r90d-prop")) {
      prop.setAttribute("aria-hidden","true");
      if(prop.dataset.decorSlot===e.key)e.origin=prop;
    }
  }
  function center(e,pt) {
    if(!pt)return;
    e.view.scrollLeft=pt.x*e.size-e.view.clientWidth/2;
    e.view.scrollTop=pt.y*e.size-e.view.clientHeight/2;
  }
  function inventory(e) {
    const group=garden.groups.find(g=>g.id===e.group);
    const available=group ? group.ids : pieces.filter(id=>!freeDecor(id) && owns(state,id));
    const items=e.d.querySelector(".r90d-tray");
    const focused=items.contains(doc.activeElement);
    const left=items.dataset.group===e.group ? items.scrollLeft : 0;
    items.dataset.group=e.group;
    e.review=garden.review(state);
    for (const btn of e.d.querySelectorAll("[data-garden-group]")) {
      const key=btn.dataset.gardenGroup;
      const done=e.review.scenes.find(s=>s.group.id===key)?.done;
      btn.setAttribute("aria-pressed",String(key===e.group));
      btn.dataset.complete=String(!!done);
      btn.setAttribute("aria-label",btn.textContent+(done?"，已成景":""));
    }
    items.innerHTML=available.map(id=>{
      const placed=placedCount(state,id),free=repeat(id)?quantity(state,id)-placed:0;
      const badge=repeat(id)?(free?"剩 "+free:"全放好"):placed?"已放":"";
      const role=garden.roles[freeDecor(id)?.role];
      const label=title(id)+(role?"，"+role:"")+(repeat(id)?"，可放 "+free+units[id]+"，已放 "+placed+units[id]:placed?"，已擺放":"");
      return '<button type="button" data-piece="'+id+'" aria-pressed="'+String(e.id===id)+'" aria-label="'+
        label+'">'+icon(id)+'<span>'+title(id)+'</span>'+(role?'<small>'+role+'</small>':'')+(badge?'<i>'+badge+'</i>':'')+'</button>';
    }).join("");
    if(!available.length){
      items.innerHTML='<span>完成第一餐能拿到麥穗花環。其他六類擺飾都能免費用。</span>';
    }
    items.scrollLeft=left;
    const chosen=items.querySelector('[aria-pressed="true"]');
    if(chosen) {
      if(focused)chosen.focus({preventScroll:true});
      const r=chosen.getBoundingClientRect(), box=items.getBoundingClientRect();
      if(r.left<box.left||r.right>box.right)items.scrollLeft+=r.left-(box.left+(box.width-r.width)/2);
    }
  }
  function gardenSummary(e, reason) {
    const scene=e.review.scenes.find(x=>x.group.id===e.group);
    if (!scene) {
      e.status.textContent=reason || "點選擺飾，再點地圖上的新位置。";
      return;
    }
    const {group,needed,done}=scene;
    e.label.textContent=(done?group.title:group.name)+" "+e.review.count+"／6 景";
    if (done) {
      const who=group.visitor;
      e.face.src="assets/generated/content-"+(who==="mayor"?"r77":"r76")+"/portrait-"+who+".png"+version;
      e.face.alt=({mayor:"葛瑞",child:"圖圖",merchant:"蘿拉",elder:"班伯"})[who];
      e.face.hidden=false;
      e.status.textContent=reason || "「"+group.note+"」";
    } else {
      const hint=needed.length===3?"免費布置。主景、配景、小物各放一件，擺在同一個九宮格裡。":
        "還差"+needed.map(k=>garden.roles[k]).join("和")+"，擺在同一個九宮格裡。";
      e.status.textContent=reason || hint;
    }
  }
  function drawDraft(e, reason="") {
    const pt=e.spot, id=e.id;
    const item=freeDecor(id);
    e.face.hidden=true;
    e.surface.querySelector(".r90d-draft")?.remove();
    e.origin?.classList.toggle("r90d-origin",!!pt);
    const stored=state.r90Decor.placed[e.key];
    const multi=repeat(id), n=multi?placedCount(state,id):0;
    e.find.hidden=!multi || !n;
    e.confirm.disabled=!(id && pt);
    e.remove.disabled=!id || !stored;
    e.rotate.textContent=item?"換位置":"旋轉";
    e.rotate.disabled=!id || (item ? e.choices.list.length<2 : !pt);
    e.cancel.disabled=!id;
    e.label.textContent=id ? title(id)+(multi?" · "+(stored?"移動":"新增"):"") : "布置農場";
    e.confirm.textContent=stored?"確認移動":"確認擺放";
    if (!id) {gardenSummary(e,reason);return;}
    if(!pt){e.status.textContent=reason || (multi && e.choices.list.length?
      "已放 "+n+"／"+quantity(state,id)+" "+units[id]+"，點空位繼續。":"找不到空位，收藏不會減少。");return;}
    const ghost=drawItem(e.key,{...pt,turn:e.turn},pt,e.size);
    ghost.classList.add("r90d-draft");
    e.surface.appendChild(ghost);
    if(item) {
      e.label.textContent=title(id)+" · "+garden.roles[item.role];
      e.status.textContent=reason || "點嫩芽換位置，也能拖曳擺飾。";
      return;
    }
    const dir=["朝南","朝西","朝北","朝東"][e.turn];
    e.status.textContent=reason || (multi?
      "已放"+n+"/"+quantity(state,id)+units[id]+" "+dir:
      (pt.name==="草地"?"草地 "+(Math.floor(pt.x)+1)+" 欄 "+(Math.floor(pt.y)+1)+" 列":pt.name)+"　·　"+dir+"　·　點選或拖曳換位置");
  }
  function placeMarkers(e) {
    e.surface.querySelectorAll(".r90d-target").forEach(node=>node.remove());
    if (!e.id) return;
    for(const pt of e.choices.list){
      const mark=doc.createElement("span");
      mark.className="r90d-target"+(pt.anchor?" r90d-hook":"");
      mark.setAttribute("aria-hidden","true");
      mark.dataset.anchor=pt.anchor;mark.dataset.tileId=pt.tileId;
      posStyle(mark,pt,e.size);
      e.surface.appendChild(mark);
    }
  }
  function choose(e,id,focus,key="",nextTurn=null) {
    if(id && (!pieces.includes(id) || !owns(state,id)))return;
    if(id) {
      key=key||freeSlot(state,id)||placedKeys(state,id)[0];
      if(!key || sku(key)!==id || !slotOwned(state,key)) return;
    }
    e.id=id;e.key=key;e.spot=null;e.turn=0;
    if(id){
      e.group=freeDecor(id)?.group || "owned";
      const current=state.r90Decor.placed[key];
      e.turn=current?.turn ?? nextTurn ?? 0;
      e.choices=targets(state,key);
      const start={chime:"fishing_dock",butterfly:"garden",flag:"shop",lantern:"picnic_table"}[base(id)]||"farmhouse";
      const startAt=landmark(state,start);
      const guess=startAt||{x:state.player.x,y:state.player.y};
      // An explicit next tap selects another tile. A double tap on Save
      // must never place an additional piece at an automatically chosen spot.
      const viewCenter={x:(e.view.scrollLeft+e.view.clientWidth/2)/e.size, y:(e.view.scrollTop+e.view.clientHeight/2)/e.size};
      e.spot=current?geometry(state,current):nextTurn!==null?null:
        freeDecor(id)?garden.suggest(state,id,e.choices,viewCenter):nearest(e.choices,guess.x,guess.y,true);
      if(focus)center(e,e.spot);
    }
    placeMarkers(e);paintItems(e);inventory(e);drawDraft(e);
  }
  function moveDraft(e,x,y) {
    const pt=nearest(e.choices,x,y,true);
    if (!pt) return;
    const terrain="t"+Math.floor(x)+"_"+Math.floor(y);
    const reason=pt.tileId && pt.tileId!==terrain ? e.choices.reasons.get(terrain) :
      pt.anchor && Math.hypot(pt.x-x,pt.y-y)>1.5 ? "這裡沒有合適的掛點" : "";
    if((freeDecor(e.id) || repeat(e.id)) && reason) {
      e.spot=null;
      drawDraft(e,reason+"。請點嫩芽。");
      return;
    }
    e.spot=pt;
    drawDraft(e,reason?reason+"。可放在發亮處。":"");
  }
  function changePosition(e,remove) {
    if(!e.id || !owns(state,e.id)) return;
    const id=e.id,key=e.key,pt=e.spot,stored=state.r90Decor.placed[key];
    if(!slotOwned(state,key) || (remove && !stored))return;
    if(!remove && (!pt || !validPosition(state,key,pt,state.r90Decor.placed))) {
      choose(e,id,true,key);e.status.textContent="這裡不能放了，請換個位置。";return;
    }
    const ok=commit(next=>{
      // Replay a moved piece last on reload, in the same order in which
      // the protected route check just accepted the placement.
      delete next.placed[key];
      if(!remove)next.placed[key]={tileId:pt.tileId,anchor:pt.anchor,turn:e.turn};
    });
    if(!ok){e.status.textContent="儲存失敗，原來的擺飾還在。";return;}
    if(repeat(id) && !remove && !stored && freeSlot(state,id)) {
      choose(e,id,false,"",e.turn);
      return;
    }
    const previous=e.review.count;
    choose(e,"",false);
    if (freeDecor(id)) {
      root.FarmAudio?.play?.(e.review.count>previous?"reward":remove?"ui_tap":"build_done");
      if (remove) {
        drawDraft(e,title(id)+"已收回，隨時可以再放。");
      } else if (e.review.count<previous) {
        drawDraft(e,"擺飾離得太遠了。把三件擺回同一個九宮格吧。");
      }
      return;
    }
    drawDraft(e,(remove?title(id)+"已收回收藏。":title(id)+"放好了。")+
      (repeat(id)?"已放 "+placedCount(state,id)+"／"+quantity(state,id)+" "+units[id]:""));
  }
  function scenePoint(e,x,y) {
    const r=e.surface.getBoundingClientRect();
    return {x:(x-r.left)/e.size,y:(y-r.top)/e.size};
  }
  function dragScene(e) {
    function reposition() {
      const p=e.drag;
      if (!p || p.mode!=="move")return;
      const at=scenePoint(e,p.x,p.y);
      moveDraft(e,at.x,at.y);
    }
    function edgePan() {
      const p=e.drag;
      if (!p || p.mode!=="move" || !p.moved)return;
      const b=e.view.getBoundingClientRect(), x=e.view.scrollLeft, y=e.view.scrollTop;
      e.view.scrollLeft+=p.x<b.left+32?-7:p.x>b.right-32?7:0;
      e.view.scrollTop+=p.y<b.top+32?-7:p.y>b.bottom-32?7:0;
      if (x!==e.view.scrollLeft||y!==e.view.scrollTop)reposition();
      e.panFrame=requestAnimationFrame(edgePan);
    }
    e.view.onpointerdown=ev=>{
      if(!ev.isPrimary || ev.button!==0 || e.drag)return;
      const hit=ev.target.closest(".r90d-prop")?.dataset.decorSlot;
      if(hit&&hit!==e.key)choose(e,sku(hit),false,hit);
      e.drag={pid:ev.pointerId,sx:ev.clientX,sy:ev.clientY,x:ev.clientX,y:ev.clientY,
        left:e.view.scrollLeft,top:e.view.scrollTop,mode:hit?"move":"pan",moved:false};
      e.view.setPointerCapture(ev.pointerId);
    };
    e.view.onpointermove=ev=>{
      const p=e.drag;if(!p||p.pid!==ev.pointerId)return;
      p.x=ev.clientX;p.y=ev.clientY;
      if(!p.moved && Math.hypot(p.x-p.sx,p.y-p.sy)<4)return;
      if (p.mode==="move") {
        if (!p.moved) e.panFrame=requestAnimationFrame(edgePan);
        reposition();
      } else {
        e.view.scrollLeft=p.left+p.sx-p.x;e.view.scrollTop=p.top+p.sy-p.y;
      }
      p.moved=true;
    };
    e.view.onpointerup=ev=>{
      const p=e.drag;
      if(!p||p.pid!==ev.pointerId)return;
      if(!p.moved && p.mode==="pan" && e.id){
        const pos=scenePoint(e,ev.clientX,ev.clientY);
        moveDraft(e,pos.x,pos.y);center(e,e.spot);
      } else if (p.mode==="move" && p.moved && e.spot) {
        const x=e.spot.x*e.size-e.view.scrollLeft,y=e.spot.y*e.size-e.view.scrollTop;
        if(x<15||y<15||x>e.view.clientWidth-15||y>e.view.clientHeight-15)center(e,e.spot);
      }
      stopDrag();
    };
    e.view.onpointercancel=stopDrag;
    e.view.onlostpointercapture=stopDrag;
    // A short tap selects. Horizontal swipes still scroll the collection.
    // Only crossing into the map starts a drag from the collection strip.
    const tray=e.d.querySelector(".r90d-tray");
    tray.onpointerdown=ev=>{
      const id=ev.target.closest("[data-piece]")?.dataset.piece;
      if(!id || !ev.isPrimary || ev.button!==0 || e.drag)return;
      e.fromTray={id,pid:ev.pointerId};
    };
    e.d.addEventListener("pointermove",ev=>{
      const src=e.fromTray;
      if(!src || src.pid!==ev.pointerId || e.drag)return;
      const box=e.view.getBoundingClientRect();
      if(ev.clientX<box.left || ev.clientX>box.right || ev.clientY<box.top || ev.clientY>box.bottom)return;
      e.view.setPointerCapture(ev.pointerId);
      choose(e,src.id,false);
      e.drag={pid:ev.pointerId,x:ev.clientX,y:ev.clientY,mode:"move",moved:true};
      reposition();e.panFrame=requestAnimationFrame(edgePan);
    });
    e.d.addEventListener("pointerup",()=>{e.fromTray=null;});
    e.d.addEventListener("pointercancel",stopDrag);
  }
  function open(id="") {
    if(!state?.map || !farm() || !doc.getElementById("mapWorld") ||
       (id && (!pieces.includes(id) || !owns(state,id))))return false;
    refresh();
    endPreview();close();
    if (farm().moving?.()) farm().cancelJourney();
    const d=popup("r90DecorEditor","布置農場");
    d.innerHTML='<div class="r90d-shell"><div class="r90d-top"><h2>布置農場</h2><div class="r90d-links">'+
      Object.keys(places).map(k=>'<button type="button" data-place="'+k+'">'+places[k]+'</button>').join("")+
      '</div><button type="button" data-action="exit">回農場</button></div>'+
      '<div class="r90d-view"><div class="r90d-surface"><div class="r90d-map" aria-hidden="true"></div></div></div>'+
      '<div class="r90d-bottom"><div class="r90d-summary"><img class="garden-face" hidden alt=""><strong></strong><span role="status"></span><button type="button" data-action="find" hidden>找已放</button></div>'+
      '<div class="garden-groups" role="group" aria-label="六款免費主題與原有收藏">'+
      [...garden.groups,{id:"owned",name:"收藏"}].map(g=>'<button type="button" data-garden-group="'+g.id+'">'+g.name+'</button>').join("")+'</div>'+
      '<div class="r90d-tray" aria-label="擺飾收藏"></div><div class="r90d-actions">'+
      '<button type="button" data-action="remove">收回</button><button type="button" data-action="turn">旋轉</button>'+
      '<button type="button" data-action="cancel">取消</button><button type="button" class="r90d-ok" data-action="save">確認擺放</button></div></div></div>';
    const $=selector=>d.querySelector(selector);
    const e=editor={d,group:garden.groups[0].id,face:$(".garden-face"),view:$(".r90d-view"),surface:$(".r90d-surface"),canvas:$(".r90d-map"),label:$("strong"),
      status:$("[role=status]"),confirm:$('[data-action="save"]'),remove:$('[data-action="remove"]'),
      rotate:$('[data-action="turn"]'),cancel:$('[data-action="cancel"]'),find:$('[data-action="find"]')};
    d.oncancel=ev=>{ev.preventDefault();if(e.id)choose(e,"",false);else close();};
    d.addEventListener("pointerdown",ev=>{
      if(ev.target.closest("button[data-action]"))e.actionTap=ev.pointerId;
    });
    d.onclick=ev=>{
      const btn=ev.target.closest("button"); if(!btn||btn.disabled)return;
      if(btn.dataset.action && ev.detail && e.actionTap==null)return;
      e.actionTap=null;
      if(btn.dataset.gardenGroup){
        e.group=btn.dataset.gardenGroup;
        choose(e,"",false);
        const scene=e.review.scenes.find(x=>x.group.id===e.group);
        const pos=state.r90Decor.placed[scene?.members[0]];
        if(pos)center(e,geometry(state,pos));
        return;
      }
      if(btn.dataset.piece){choose(e,btn.dataset.piece,true);return;}
      if(btn.dataset.place){
        const dest=landmark(state,btn.dataset.place);
        if(!dest)return;
        if(e.id) {
          if(freeDecor(e.id)||repeat(e.id)){e.spot=nearest(e.choices,dest.x,dest.y,false);drawDraft(e);}
          else moveDraft(e,dest.x,dest.y);
          if(e.spot && Math.hypot(e.spot.x-dest.x,e.spot.y-dest.y)>2.6)e.status.textContent="這裡放不下，已幫你找了最近的空位。";
          center(e,e.spot||dest);
        }else center(e,dest);
        return;
      }
      switch(btn.dataset.action) {
        case "exit":close();break;
        case "find": {
          const keys=placedKeys(state,e.id);
          if(keys.length)choose(e,e.id,true,keys[(keys.indexOf(e.key)+1)%keys.length]);
          break;
        }
        case "cancel":choose(e,"",false);break;
        case "turn":
          if (freeDecor(e.id)) {
            const list=e.choices.list;
            const i=list.findIndex(p=>p.tileId===e.spot?.tileId);
            e.spot=list[(i+1)%list.length];
            center(e,e.spot);
          } else e.turn=turnOf(e.turn+1);
          drawDraft(e);break;
        case "remove":changePosition(e,true);break;
        case "save":changePosition(e,false);break;
      }
    };
    d.addEventListener("keydown",ev=>{
      const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
      const dir=dirs[ev.key];if(!dir||!e.id||!e.choices.list.length)return;
      ev.preventDefault();
      if(!e.spot){
        const x=(e.view.scrollLeft+e.view.clientWidth/2)/e.size, y=(e.view.scrollTop+e.view.clientHeight/2)/e.size;
        e.spot=nearest(e.choices,x,y,false);drawDraft(e);center(e,e.spot);return;
      }
      const {x,y}=e.spot;
      const score=pt=>Math.hypot(pt.x-x,pt.y-y)+Math.abs((pt.x-x)*dir[1]-(pt.y-y)*dir[0]);
      const pt=e.choices.list.filter(q=>(q.x-x)*dir[0]+(q.y-y)*dir[1]>.1).sort((a,b)=>score(a)-score(b))[0];
      if(pt){e.spot=pt;drawDraft(e);center(e,pt);}
    });
    e.d.querySelector('[data-action="exit"]').autofocus=true;
    show(d);
    drawMap(e);choose(e,id,true);
    if(!e.spot) center(e,landmark(state,"farmhouse"));
    dragScene(e);
    e.reflow=()=>{
      stopDrag();
      e.actionTap=null;
      const f=e.spot || {x:(e.view.scrollLeft+e.view.clientWidth/2)/e.size,y:(e.view.scrollTop+e.view.clientHeight/2)/e.size};
      drawMap(e);placeMarkers(e);drawDraft(e);center(e,f);
    };
    root.addEventListener("resize",e.reflow);
    if (root.ResizeObserver){e.observer=new ResizeObserver(e.reflow);e.observer.observe(e.view);}
    return true;
  }
  root.FarmDecor90={init,open,close,equip,equipped,icon,refresh,stylePlayer,blocks,occupied,placedCount,preview,endPreview};

})(typeof window === "undefined" ? globalThis : window);
