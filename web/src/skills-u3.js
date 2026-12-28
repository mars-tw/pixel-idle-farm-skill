/* 河畔收線和灶台手藝。這一局只留在畫面裡，入簍、放進餐籃才走原有的任務與庫存流程。 */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const A = node ? require("./adventure.js") : root.AdventureAPI;
  const C = node ? require("./cooking-r75.js") : root.CookingR75;

  // 順序與 AdventureAPI.fish 的魚種相同。下雨或起風時用第二套水勢。
  const pools = {
    river_carp: { name: "河鯉", place: "草岸", distance: 6, pulls: [[1,-2,1,-1,-1], [2,-1,-2,1,-1]] },
    silver_dace: { name: "銀鯽", place: "蘆葦汊", distance: 7, pulls: [[2,1,-2,2,-2,-1], [2,1,-2,-2,1,0]] },
    river_perch: { name: "溪鱸", place: "石灘", distance: 8, pulls: [[2,2,-2,-2,2,-2,-1], [2,-2,2,2,-2,-2,-1]] }
  };
  const moves = {
    fast: { label: "快收", pull: 2, gain: 2 },
    slow: { label: "慢收", pull: 0, gain: 1 },
    give: { label: "放線", pull: -2, gain: 0 }
  };
  function beginCast(id, rough) {
    const pool = pools[id];
    return { id, distance: pool.distance, pulls: pool.pulls[rough ? 1 : 0], turn: 0, tension: 3, phase: "reel" };
  }
  const predict = (r, move) => r.tension + r.pulls[r.turn] + moves[move].pull;
  function reel(r, move) {
    if (r.phase !== "reel" || !Object.hasOwn(moves, move)) return;
    r.tension = predict(r, move);
    r.turn++;
    if (r.tension > 5) r.phase = "tight";
    else if (r.tension < 1) r.phase = "slack";
    else {
      r.distance = Math.max(0, r.distance - moves[move].gain);
      if (!r.distance) r.phase = "land";
      else if (r.turn >= r.pulls.length) r.phase = "far";
    }
  }
  // 只在玩家選了班伯陪釣時提示，不替玩家收線。最多七拍，先找能安全到岸的走法。
  function advice(r) {
    if (r.phase !== "reel") return "";
    return Object.keys(moves).find(move => {
      const next = { ...r };
      reel(next, move);
      return next.phase === "land" || advice(next);
    });
  }
  function land(state, r, now) {
    if (r.phase !== "land") return { ok: false };
    r.phase = "done";
    if (state.adventure.fishingCast) return { ok: false, message: "還有浮標在水裡，先回釣台收竿。" };
    // 指定釣點只影響魚種，品質、冷卻、魚簍上限、圖鑑和任務仍由原釣魚流程處理。
    const ids = Object.keys(pools);
    const roll = (ids.indexOf(r.id) + .5) / ids.length;
    let first = true;
    return A.fish(state, now, () => {
      if (!first) return Math.random();
      first = false;
      return roll;
    });
  }

  // 三道工序，各有火力、動作以及鍋裡看得到的線索。連續兩道同火時，不用重按。
  const heat = ["小火", "中火", "大火"];
  const lessons = {
    rustic_bread: [
      [1, "暖鍋", "水珠還攤在鍋底，先用中火把鍋子暖一暖。"],
      [0, "烘餅", "麵餅剛下鍋，邊緣還軟，要慢慢烘透。"],
      [1, "翻面", "麵餅鼓起來了，讓另一面也沾點金黃。"]
    ],
    baked_carrot: [
      [1, "炒蘿蔔", "蘿蔔絲還帶著生味，先炒出甜味。"],
      [0, "蓋鍋", "厚餅中間還是軟的，讓熱氣留在鍋裡。"],
      [2, "收脆邊", "內餡熟了，揭蓋把餅邊烤脆就起鍋。"]
    ],
    mint_tea: [
      [0, "烘麥粒", "乾麥粒一焦就苦，要慢慢烘香。"],
      [2, "煮開水", "麥香出來了。加冷水，等它滾。"],
      [0, "泡薄荷", "水滾了。別把薄荷的清香煮跑了。"]
    ],
    wheat_carrot_pancake: [
      [1, "攤麵糊", "鍋底有點熱了，趁麵糊還滑順，攤薄一點。"],
      [0, "撒蘿蔔", "麵糊快凝固了，趁現在讓細絲黏上去。"],
      [2, "煎酥", "翻過來，讓細絲貼著鍋底，煎香就好。"]
    ],
    carrot_wheat_stew: [
      [2, "煮麥粒", "麥粒泡夠了，先把整鍋水煮滾。"],
      [1, "加蘿蔔", "麥粒裂了一道縫。讓鮮甜的菜汁滲進去。"],
      [0, "慢燉", "湯汁稠了。小心別讓鍋底那層黏住。"]
    ],
    bamber_rain_soup: [
      [2, "煮滾", "班伯說，等大泡泡冒出來再動湯杓。"],
      [0, "撈浮沫", "湯面白白的，火太旺會把這層攪散。"],
      [1, "煮蘿蔔", "湯清了，下薄片，只要讓它透光。"]
    ],
    tomato_harvest_stew: [
      [1, "炒番茄", "用木匙把果肉壓出汁，別讓鍋邊焦了。"],
      [2, "滾湯", "倒入冷湯和蘿蔔，讓它再滾一次。"],
      [0, "燜軟", "蘿蔔中心還有點硬，蓋上鍋蓋等一等。"]
    ],
    strawberry_market_tart: [
      [2, "烤塔皮", "塔皮剛進爐，要趁奶油融化前定形。"],
      [0, "熬果醬", "莓果冒出小泡泡，攪一攪，別熬成糖塊。"],
      [1, "刷亮面", "果醬還濕亮亮的，薄薄刷一層，再回爐一下。"]
    ],
    carrot_trail_soup: [
      [1, "煸蘿蔔", "蘿蔔切成小丁，炒到表面有油光。"],
      [2, "煮軟", "加水後鍋裡靜悄悄的，讓湯滾起來。"],
      [0, "壓成泥", "湯匙一碰就鬆開了，壓碎拌進薄荷。"]
    ],
    riverside_harvest_platter: [
      [0, "烤麥片", "薄麥片很容易焦，烘到有香味就先放旁邊。"],
      [2, "快炒", "蘿蔔片薄，讓它吃點鍋氣，留一點脆。"],
      [1, "煎番茄", "番茄切面朝下。讓它上色，汁要留在裡面。"]
    ]
  };
  function beginDish(id, practice, guided = false) {
    return { id, practice, guided, stage: 0, heat: 1, phase: "cook" };
  }
  function perform(r, action) {
    if (r.phase !== "cook") return;
    const steps = lessons[r.id];
    if (!Number.isInteger(action) || !steps[action]) return;
    if (action !== r.stage) r.phase = "order";
    else if (steps[action][0] !== r.heat) r.phase = "heat";
    else if (++r.stage === steps.length) r.phase = "plate";
  }
  function plate(state, r, now) {
    if (r.phase !== "plate" || r.practice) return { ok: false };
    r.phase = "done";
    const receipt = C.cookWithGrade(state, r.id, r.guided ? "tasty" : "perfect", now);
    // 舊版先補家常份數再記下料理等級。立即核平存量，連續開灶也不能多出一份。
    if (receipt.ok) C.ensure(state, now);
    return receipt;
  }

  if (node) {
    module.exports = { pools, moves, beginCast, reel, advice, land, lessons, beginDish, perform, plate };
    return;
  }

  const farm = () => root.__farm;
  const current = () => farm()?.state?.();
  const audio = name => root.FarmAudio?.play(name);
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const pic = (src, alt = "", cls = "") => `<img class="${cls}" src="assets/generated/${src}${root.FARM_VERSION_QUERY || ""}" alt="${esc(alt)}">`;
  const dish = id => pic(`content-r85/dish-${id}.png`);
  const fish = id => pic(`content-r13/${id}-color.png`);
  const key = (name, text, cls = "", attr = "") =>
    `<button type="button" data-skill="${name}" class="${cls}" ${attr}>${text}</button>`;
  const row = (...keys) => `<div class="skill-row">${keys.join("")}</div>`;
  const title = (label, desc = "") => `<h3 tabindex="-1">${esc(label)}</h3>${desc ? `<p>${esc(desc)}</p>` : ""}`;
  const pond = () => pic("content-r1/pond.webp", "水面上的浮標", "skill-panorama");
  const score = (left, right) => `<p class="skill-score"><b>${esc(left)}</b><span>${esc(right)}</span></p>`;
  function screen(state, mode, heading) {
    const box = root.FarmWorld.contentModal(heading, `<section id="farmSkill" data-mode="${mode}"></section>`);
    // 舊的河畔筆記和小灶共用這個視窗，不沿用舊的佈局旗標。
    delete box.dataset.contentView;
    delete box.dataset.fishingState;
    const pane = box.querySelector("#farmSkill");
    const active = () => pane.isConnected && box.classList.contains("show") && current() === state;
    let keyboardKey = "";
    function show(phase, html, act) {
      if (!active()) return;
      pane.dataset.phase = phase;
      pane.innerHTML = html;
      box.querySelector(".modal-body").scrollTop = 0;
      if (keyboardKey) {
        const sameMove = phase === "reel" && Array.from(pane.querySelectorAll("button")).find(b => b.dataset.skill === keyboardKey);
        (sameMove || pane.querySelector("h3,button"))?.focus({ preventScroll: true });
      }
      pane.onclick = e => {
        const b = e.target.closest("button[data-skill]");
        if (!active() || !b || !pane.contains(b) || b.disabled) return;
        keyboardKey = e.detail === 0 ? b.dataset.skill : "";
        act(b.dataset.skill);
      };
    }
    return { pane, active, show };
  }

  function openFishing(state = current()) {
    if (!state) return false;
    const first = A.summary(state, Date.now());
    if (!first.ok) return false;
    if (!first.unlocks.fishing) {
      farm().toast("先到河邊修好釣台。");
      return true;
    }
    if (state.adventure.fishingCast) {
      root.ContentR1.openFishing(state);
      return true;
    }
    const { pane, show, active } = screen(state, "fish", "河畔釣台");
    const old = () => row(key("quick", "看浮標提竿"), key("notes", "河畔筆記"));
    function route(id) {
      if (id === "quick") root.ContentR1.openFishing(state);
      else if (id === "notes") root.ContentR1.openFishNotes(state);
      else if (id === "menu") menu();
      else if (id === "back") farm().closeModal("worldModal");
    }
    function menu() {
      const now = Date.now();
      const { fishing: f } = A.summary(state, now);
      const stock = `魚簍 ${f.used} / ${f.capacity} 尾`;
      if (f.used >= f.capacity) {
        show("full", pond() + title("魚簍滿了", "帶河魚去交委託，騰個位子再回來。") +
          row(key("back", "回農場"), key("notes", "河畔筆記")), route);
        return;
      }
      if (f.remainingMs > 0) {
        show("wait", pond() + title("等魚群游回來", stock) + '<p data-tide></p>' +
          row(key("back", "回農場"), key("notes", "河畔筆記")), route);
        const meter = pane.querySelector("[data-tide]");
        const ready = now + f.remainingMs;
        const tick = () => {
          if (!active() || !meter.isConnected) return;
          const seconds = Math.ceil((ready - Date.now()) / 1000);
          if (seconds <= 0) return menu();
          meter.textContent = `再等 ${seconds} 秒就能拋竿了。`;
          setTimeout(tick, 1000);
        };
        tick();
        return;
      }
      const weather = root.currentWeather?.(state, now);
      const rough = ["rain", "windy", "storm"].includes(weather);
      const list = Object.entries(pools).map(([id, p]) =>
        key(id, fish(id) + `<span>${p.name}<small>${p.place}</small></span><small>${p.distance} 公尺<br>${p.pulls[0].length} 拍</small>`, "skill-spot")).join("");
      show("pool", pond() + score(rough ? "水急，魚一上鉤就衝" : "今天水流平穩", stock) +
        title("選個釣點", "看魚往哪游，決定快收、慢收或放線。每按一下才過一拍。") + list + old(), id => {
          if (!Object.hasOwn(pools, id)) return route(id);
          start(id, rough, false);
        });
    }
    function start(id, rough, guided) {
      const r = beginCast(id, rough);
      const p = pools[id];
      audio("fish_cast");
      function render() {
        if (r.phase === "land") {
          const result = land(state, r, Date.now());
          if (!result.ok) {
            show("full", pond() + title("還沒入簍", result.message) + key("menu", "回釣台"), route);
            return;
          }
          root.ContentR1.save(state);
          audio("fish_up");
          show("caught", `<div class="skill-haul">${fish(id)}</div>` +
            title(`${result.catch.name}入簍了！`, `${r.turn} 拍收完 ${p.distance} 公尺。魚簍裡有 ${state.adventure.catch[id]} 尾${p.name}。`) +
            `<p>${result.firstCatch ? "河畔筆記多了一頁。" : ""}${esc(result.note)}</p>` +
            row(key("notes", "翻開河畔筆記"), key("menu", "回釣台")) + key("back", "帶魚回農場", "skill-main"), route);
          return;
        }
        if (r.phase !== "reel") {
          const explain = {
            tight: ["魚線繃斷了", "魚往外衝，跟著放線。等牠游回來再快收。"],
            slack: ["魚脫鉤了", "牠往岸邊游的時候，快收兩公尺才拉得緊。"],
            far: ["魚鑽進草叢了", `還差 ${r.distance} 公尺。線鬆的時候多收一點。`]
          }[r.phase];
          show("miss", pond() + title(...explain) + "<p>直接再拋一竿就好。</p>" +
            row(key("retry", "再拋一竿", "skill-main"), key("guide", "請班伯陪釣")) + key("menu", "換釣點"), op => {
              if (op === "menu") return menu();
              start(id, rough, op === "guide");
            });
          return;
        }
        const pull = r.pulls[r.turn];
        const pose = pull > 0 ? 2 : pull < 0 ? 1 : 0;
        const cue = pull > 0 ? `往外衝，線力加 ${pull}` : pull < 0 ? `往岸游，線力減 ${-pull}` : "停在原地";
        const best = guided ? advice(r) : null;
        const keys = Object.entries(moves).map(([move, m]) => {
          const value = predict(r, move);
          return key(move, `${m.label}${m.gain ? " " + m.gain + " 公尺" : ""}<small>線力 ${value}</small>`, move === best ? "skill-main" : "");
        });
        const coach = guided ? `<p class="skill-coach">${best ? `班伯說「這拍先${moves[best].label}。」` : "來不及收完了。收竿換個釣點試試。"}</p>` : "";
        const scene = `<div class="skill-river">${pic(`content-r13/fishing-${pose}.png`, "米莉在釣台收線")}${pic(`content-r8/${id}-${pose}.png`, p.name)}</div>`;
        show("reel", scene + score(`離岸 ${r.distance} 公尺`, `剩 ${r.pulls.length - r.turn} 拍`) +
          title(p.name + cue, `現在線力 ${r.tension}。收放後的線力要在 1 到 5 之間。放線會用掉一拍。`) +
          coach + row(...keys) + key("menu", "收竿換釣點"), move => {
            if (move === "menu") return menu();
            reel(r, move);
            audio(move === "give" ? "fish_bite" : "fish_reel");
            render();
          });
      }
      render();
    }
    menu();
    return true;
  }

  function openKitchen(state = current()) {
    if (!state) return false;
    const { pane, show } = screen(state, "cook", "照食譜做菜");
    const ingredients = recipe => recipe.requirements.map(n => `${n.name} ×${n.required}`).join("、");
    const book = () => row(key("menu", "翻食譜"), key("stove", "回農舍灶台"));
    let page = 0;
    function route(id) {
      if (id === "stove") root.FarmWorld.openKitchen();
      else if (id === "back") farm().closeModal("worldModal");
      else menu();
    }
    function menu() {
      const available = A.recipes(state).filter(recipe => recipe.unlocked && lessons[recipe.id]);
      if (!available.length) {
        show("locked", pic("r89/table-result-512.webp", "田邊的餐桌", "skill-panorama") +
          title("等班伯來教你", "先把兩份小麥交給班伯，他會教你做農家麥餅。") +
          key("back", "回農場", "skill-main"), route);
        return;
      }
      const pages = Math.ceil(available.length / 4);
      page = Math.min(page, pages - 1);
      C.ensure(state, Date.now());
      const list = available.slice(page * 4, page * 4 + 4).map(recipe => {
        const grade = C.GRADES[state.adventure.r75b.best[recipe.id]]?.label;
        const label = recipe.canCook ? (grade ? "拿過" + grade : "試做") : "練習";
        const amount = recipe.canCook ? ingredients(recipe) : recipe.requirements.filter(n => !n.complete)
          .map(n => `缺${n.name} ${n.required - n.current} 份`).join("、") || "這道菜的餐籃滿了";
        return key(recipe.id, dish(recipe.id) + `<span>${esc(recipe.name)}<small>${esc(amount)}</small></span><small>${label}</small>`, "skill-spot");
      }).join("");
      const controls = pages > 1 ? row(key("prev", "上頁", "", page === 0 ? "disabled" : ""),
        key("next", "下頁", "", page === pages - 1 ? "disabled" : "")) : "";
      show("recipes", score(`學會 ${available.length} 道`, `第 ${page + 1} / ${pages} 頁`) +
        title("今天想做哪一道？", "獨力完成是「絕品」，跟班伯做是「好吃」。練習不用食材，正式做菜收進餐籃才扣。") +
        list + controls + key("stove", "回農舍灶台"), op => {
          if (op === "prev" || op === "next") {
            page += op === "prev" ? -1 : 1;
            return menu();
          }
          const recipe = available.find(row => row.id === op);
          if (recipe) start(recipe, false);
          else route(op);
        });
    }

    function start(recipe, guided) {
      const r = beginDish(recipe.id, !recipe.canCook, guided);
      const steps = lessons[r.id];
      const art = () => `<div class="skill-pot">${pic(`content-r79/pot-${["low", "good", "burn"][r.heat]}.png`, heat[r.heat])}${dish(r.id)}</div>`;
      const label = step => heat[step[0]] + " " + step[1];
      // 保留動作的相對位置，步驟變換時不讓按鈕在手指底下互換。
      const order = [0, 1, 2];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      audio("pot_lid");
      function render() {
        if (r.phase === "plate") {
          const grade = r.guided ? "tasty" : "perfect";
          const prep = steps.map(label).join("、");
          const result = r.practice ? "練習完成，沒用食材，也沒放進餐籃。" : `收進餐籃會用掉${ingredients(recipe)}。`;
          const finish = r.practice ? "" : key("serve", `收進餐籃・${C.GRADES[grade].label}一份`, "skill-main");
          show("plate", `<div class="skill-haul">${dish(r.id)}</div>` + title(recipe.name, prep) +
            `<p>${esc(result)}</p>` + finish + book(), op => {
              if (op !== "serve") return route(op);
              const receipt = plate(state, r, Date.now());
              if (!receipt.ok) {
                show("changed", title("先別盛盤", receipt.message) + book(), route);
                return;
              }
              root.ContentR1.save(state);
              audio("meal_done");
              const info = recipe.effect ? `${recipe.effect.summary} 享用後持續 ${C.durationText(C.scaledDurationMs(recipe.effect.durationMs, receipt.grade))}。` :
                `可以送給${recipe.share.who}。`;
              show("served", `<div class="skill-haul">${dish(r.id)}</div>` +
                title(`${receipt.gradeLabel}・${recipe.name}已放進餐籃`, info) +
                score(`用了${ingredients(recipe)}`, `這道菜共 ${receipt.quantity} 份`) +
                book() + key("back", "回農場", "skill-main"), route);
            });
          return;
        }
        const step = steps[r.stage];
        if (r.phase !== "cook") {
          const reason = r.phase === "heat" ? `火太${r.heat > step[0] ? "大" : "小"}了` : "順序弄反了";
          show("miss", art() + title(reason, `第 ${r.stage + 1} 步要用${label(step)}。食材都還在。`) +
            `<p>${steps.map(label).join("、")}</p>` + row(key("retry", "再試一次", "skill-main"),
              key("guide", "跟班伯做")) + key("menu", "換道菜"), op => {
                if (op === "menu") return menu();
                start(recipe, op === "guide");
              });
          return;
        }
        const flames = () => row(...heat.map((name, i) =>
          key("heat" + i, name, "", `aria-pressed="${i === r.heat}"`)));
        const tasks = order.map(i => key("step" + i, steps[i][1],
          r.guided && i === r.stage ? "skill-main" : "", i < r.stage ? "disabled" : ""));
        const hint = r.guided ? `<p class="skill-coach">班伯說「${label(step)}就對了。」</p>` :
          "<p>先調火，再選做法。火候剛好就不用調。</p>";
        const coach = r.guided ? "" : key("guide", "班伯提示・好吃");
        show("cook", score(recipe.name, `${r.practice ? "練習・" : ""}第 ${r.stage + 1} / 3 步`) + art() +
          title(step[2]) + hint + flames() + row(...tasks) + row(coach, key("menu", "換道菜")), op => {
            if (op === "menu") return menu();
            if (op === "guide") { r.guided = true; return render(); }
            if (op.startsWith("heat")) {
              const value = Number(op.slice(4));
              if (!heat[value] || value === r.heat) return;
              r.heat = value;
              audio(value === 2 ? "sizzle" : "pot_lid");
              pane.querySelector(".skill-pot").outerHTML = art();
              pane.querySelectorAll("button[aria-pressed]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.skill === op)));
              return;
            }
            perform(r, Number(op.slice(4)));
            if (r.phase === "cook" || r.phase === "plate") audio(r.phase === "plate" ? "dish" : "sizzle");
            render();
          });
      }
      render();
    }
    menu();
    return true;
  }

  function mountKitchen(box, state) {
    const anchor = box.querySelector("#kitchenNeighbors");
    if (!anchor || box.querySelector("[data-skill-book]")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("data-skill-book", "");
    b.innerHTML = pic("r89/note-32.png") + "照食譜做菜";
    b.onclick = () => { if (state === current()) openKitchen(state); };
    anchor.before(b);
  }

  root.FarmSkillsU3 = { openFishing, openKitchen, mountKitchen };
})(typeof window === "undefined" ? globalThis : window);
