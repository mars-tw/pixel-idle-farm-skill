/* World presentation and adventure integration; core rules stay DOM-free. */
(function () {
  "use strict";
  const A = window.AdventureAPI;
  if (!A) return;
  const sites = {
    fishing_dock: { tileId: "t2_9", sheet: "world_projects", frame: "fishing_dock", width: 1.65, visualYOffset: 1 },
    picnic_table: { tileId: "t10_10", sheet: "world_projects", frame: "picnic_table", width: 1.6 },
    garden: { tileId: "t6_2", sheet: "structures", frame: "flower_bed", width: 1.15 },
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ico = (id, cls) => (window.FarmIcon && id ? window.FarmIcon.html(id, cls) : "");
  const el = (id) => document.getElementById(id);
  /* 有人在說話：下方對話框，或鄰居頭上的泡泡。這時候鏡頭留給說話的人。 */
  const someoneTalking = () => !!document.querySelector("#worldDialogue:not([hidden]),.npc-bubble");
  const farm = () => window.__farm;
  let current = null, lastPanels = "", lastMainStory = "", lastObjective = "", lastSites = "", lastFringe = "", lastTick = 0;
  let dialogueTimer = 0; let lastTargetAvoidAt = 0; let lastTargetAvoidId = "";
  const notify = (text, icon) => { if (farm()) farm().toast(text, icon); };
  // Resident presentation owns decoded bitmaps, never game clocks or served state.
  const residentPoseOwners = new WeakMap(), residentPoseNodes = new WeakMap();
  let residentPoseOwnerSequence = 0;
  const residentPoseIds = ['merchant','elder','child'], residentPoseKinds = ['wait','sit','sip','offer'], residentPoseEventLimit=128, residentPoseErrorLimit=32;
  const poseErrorData = error => ({name:error?.name||'Error',message:error?.message||String(error),stack:error?.stack??null,code:error?.code??null,isNativeDomException:error instanceof DOMException});
  const poseURL = value => new URL(String(value),document.baseURI).href;
  const poseName = value => /\/(wait|sit|sip|offer)-(merchant|elder|child)\.png(?:[?#]|$)/.exec(value)?.[1]||null;
  function poseOwnerLive(owner,node){return owner.active&&owner.root.isConnected&&(!owner.modal||owner.modal.classList.contains('show'))&&(!node||node.isConnected&&owner.root.contains(node)&&residentPoseNodes.get(node)===owner);}
  function poseEvent(owner,row){owner.eventCountTotal++;if(owner.events.length>=residentPoseEventLimit){owner.events.shift();owner.eventLogDrops++;}owner.events.push(row);}
  function poseFailure(owner,error,url,nativeDecode=false){
    const key=JSON.stringify([String(url),error?.name||'Error',error?.code??null]);owner.failed=true;owner.errorCountTotal++;
    let row=owner.requestErrors.find(item=>item.key===key)||(owner.firstNativeDecodeError?.key===key?owner.firstNativeDecodeError:null)||(owner.firstFailure?.key===key?owner.firstFailure:null);
    if(row)row.count++;else{row={key,url,error,count:1};if(owner.requestErrors.length>=residentPoseErrorLimit){owner.requestErrors.shift();owner.errorLogDrops++;}owner.requestErrors.push(row);poseEvent(owner,{kind:'error',url,code:error?.code??null,at:performance.now()});}
    if(!owner.firstFailure)owner.firstFailure=row;if(nativeDecode&&error instanceof DOMException&&!owner.firstNativeDecodeError)owner.firstNativeDecodeError=row;
    if(!poseOwnerLive(owner))return;
    const host=owner.root.closest('.modal-body')||owner.root.parentElement;
    if(host&&!owner.alert){const alert=document.createElement('p');alert.className='project-desc';alert.dataset.residentPoseError=String(owner.id);alert.setAttribute('role','alert');alert.textContent='插圖暫時讀不到，請回農場後再試。';host.appendChild(alert);owner.alert=alert;}
  }
  function disposeResidentPoseScenes(root){
    if(!root)return;const layouts=root.matches?.('.meal-layout')?[root]:[...root.querySelectorAll('.meal-layout')];
    for(const layout of layouts){const owner=residentPoseOwners.get(layout);if(owner){owner.active=false;owner.generation++;poseEvent(owner,{kind:'disposed',at:performance.now()});}}
  }
  function ensureResidentPoseScene(layout){
    const nodes=[...layout.querySelectorAll('img[data-seated-resident]')],prior=residentPoseOwners.get(layout);
    if(prior?.active&&prior.nodes.length===nodes.length&&nodes.every((node,i)=>node===prior.nodes[i]))return prior;
    if(prior){prior.active=false;prior.generation++;}
    const owner={id:++residentPoseOwnerSequence,generation:1,active:true,root:layout,modal:layout.closest('#worldModal'),nodes,pool:new Map(),states:new Map(),requestErrors:[],events:[],alert:null,failed:false,firstFailure:null,firstNativeDecodeError:null,errorCountTotal:0,errorLogDrops:0,eventCountTotal:0,eventLogDrops:0,requestCount:0,noopCount:0,srcCommitCount:0,visualCommitCount:0,coalescedPendingCount:0};residentPoseOwners.set(layout,owner);
    for(const id of residentPoseIds)for(const pose of residentPoseKinds){
      const raw='assets/generated/'+(pose==='wait'?'content-r13':'content-r9')+'/'+pose+'-'+id+'.png'+(window.FARM_VERSION_QUERY||''),url=poseURL(raw),image=new Image(),record={url,image,status:'pending',error:null,decodeCalls:1};owner.pool.set(url,record);image.src=url;
      record.promise=image.decode().then(()=>{if(!image.complete||image.naturalWidth!==48||image.naturalHeight!==64){const error=new Error('Resident pose dimensions are not ready');error.code='RESIDENT_POSE_BAD_DIMENSIONS';throw error;}record.status='ready';poseEvent(owner,{kind:'decoded',url,at:performance.now()});return record;}).catch(error=>{record.status='failed';record.error=error;poseFailure(owner,error,url,true);return record;});
    }
    for(const node of nodes){residentPoseNodes.set(node,owner);owner.states.set(node,{version:0,desiredURL:null,desiredRaw:null,desiredMeta:null,displayedURL:node.complete&&node.naturalWidth>0?node.currentSrc:null,renderedPose:null,pending:false,error:null,promise:null,invalidRaw:null});}
    const visible=nodes.map(node=>requestResidentPose(node,node.getAttribute('src'),{pose:poseName(node.getAttribute('src')||'')}));
    owner.ready=Promise.all([...visible,...[...owner.pool.values()].map(record=>record.promise)]);
    return owner;
  }
  function prepareResidentPoses(root){
    if(!root)return Promise.resolve({status:'not-applicable'});const layouts=root.matches?.('.meal-layout')?[root]:[...root.querySelectorAll('.meal-layout')],owners=[];
    for(const layout of layouts)if(!layout.querySelector('.reserved-table'))owners.push(ensureResidentPoseScene(layout));
    return Promise.all(owners.map(owner=>owner.ready)).then(()=>residentPresentationState(root));
  }
  function requestResidentPose(node,raw,meta={}){
    if(!(node instanceof HTMLImageElement))return Promise.resolve(false);
    const layout=node.closest('.meal-layout');if(!layout)return Promise.resolve(false);
    const owner=residentPoseNodes.get(node)||ensureResidentPoseScene(layout),state=owner.states.get(node);if(!state)return Promise.resolve(false);
    owner.requestCount++;const rawValue=String(raw);if(state.invalidRaw===rawValue&&state.error){poseFailure(owner,state.error,rawValue);return Promise.resolve(false);}let url;try{url=poseURL(rawValue);}catch(error){state.version++;state.desiredURL=null;state.desiredRaw=rawValue;state.desiredMeta=meta;state.invalidRaw=rawValue;state.pending=false;state.promise=null;state.error=error;poseFailure(owner,error,rawValue);return Promise.resolve(false);}state.invalidRaw=null;
    if(state.desiredURL===url){state.desiredMeta=meta;if(state.pending){owner.coalescedPendingCount++;return state.promise;}}
    else{state.version++;state.desiredURL=url;state.desiredRaw=String(raw);state.desiredMeta=meta;}
    const version=state.version,generation=owner.generation,record=owner.pool.get(url);
    if(!record){const error=state.error?.code==='RESIDENT_POSE_UNMANAGED_URL'&&state.failedURL===url?state.error:new Error('Requested resident pose is outside the declared frame pool');error.code='RESIDENT_POSE_UNMANAGED_URL';state.failedURL=url;state.error=error;state.pending=false;poseFailure(owner,error,url);return Promise.resolve(false);}
    const commit=async()=>{
      if(!poseOwnerLive(owner,node)||owner.generation!==generation||state.version!==version||state.desiredURL!==url){poseEvent(owner,{kind:'stale-commit-blocked',url,at:performance.now()});return false;}
      state.pending=false;
      if(record.status!=='ready'){state.error=record.error||new Error('Resident pose is not decoded');poseFailure(owner,state.error,url);return false;}
      const desiredPose=state.desiredMeta?.pose||poseName(url),desiredGesture=state.desiredMeta?.gesture||(desiredPose==='wait'||desiredPose==='sit'?'rest':'sip-or-bite'),hasReaction=state.desiredMeta?.personalReaction!==undefined;
      const sourceReady=node.currentSrc===url&&node.complete&&node.naturalWidth>0&&node.naturalHeight>0;
      const metadataSame=node.dataset.renderedSrc===url&&node.dataset.renderedPose===(desiredPose||'')&&node.dataset.upperPose===desiredPose&&node.dataset.gesture===desiredGesture&&(!hasReaction||node.dataset.personalReaction===state.desiredMeta.personalReaction);
      if(sourceReady&&metadataSame&&state.displayedURL===url&&state.renderedPose===desiredPose&&!state.error){owner.noopCount++;return true;}
      if(!sourceReady){
        // WebKit 和 Chromium 可能到下一次微任務才會更新 currentSrc。
        // 預載完成不代表畫面上的 img 已經換好。換桌、關閉或換姿勢時放棄舊請求。
        state.pending=true;
        if(node.src!==url){node.src=state.desiredRaw;owner.srcCommitCount++;}
        try { await node.decode(); } catch (_) { /* 以下用實際圖片尺寸判斷，避免取消換圖時誤報 */ }
        if(!poseOwnerLive(owner,node)||owner.generation!==generation||state.version!==version||state.desiredURL!==url)return false;
        state.pending=false;
      }
      if(node.currentSrc!==url||!node.complete||node.naturalWidth<=0||node.naturalHeight<=0){const error=state.error?.code==='RESIDENT_POSE_COMMIT_NOT_READY'?state.error:new Error('Decoded resident pose was not ready after native source commit');error.code='RESIDENT_POSE_COMMIT_NOT_READY';state.error=error;poseFailure(owner,error,url);return false;}
      state.error=null;state.displayedURL=url;state.renderedPose=desiredPose;const setData=(key,value)=>{if(node.dataset[key]!==value)node.dataset[key]=value;};setData('renderedSrc',url);setData('renderedPose',desiredPose||'');if(desiredPose)setData('upperPose',desiredPose);setData('gesture',desiredGesture);if(hasReaction)setData('personalReaction',state.desiredMeta.personalReaction);
      owner.visualCommitCount++;poseEvent(owner,{kind:'committed',url,version,at:performance.now()});return true;
    };
    state.pending=true;state.error=null;
    state.promise=record.promise.then(commit).catch(error=>{
      if(!poseOwnerLive(owner,node)||owner.generation!==generation||state.version!==version)return false;
      state.pending=false;state.error=error;poseFailure(owner,error,url);return false;
    });
    return state.promise;
  }
  function residentPresentationState(root){
    if(!root)return {status:'not-applicable',atBrowserMs:performance.now(),scenes:[],errors:[]};
    const layouts=(root.matches?.('.meal-layout')?[root]:[...root.querySelectorAll('.meal-layout')]).filter(layout=>!layout.querySelector('.reserved-table'));
    if(!layouts.length)return {status:root.querySelector('.gather-stage')?'missing':'not-applicable',atBrowserMs:performance.now(),scenes:[],errors:[]};
    const scenes=layouts.map(layout=>{
      const nodes=[...layout.querySelectorAll('img[data-seated-resident]')],owner=residentPoseOwners.get(layout),ids=nodes.map(node=>node.dataset.seatedResident),missing=nodes.length!==3||residentPoseIds.some(id=>ids.filter(x=>x===id).length!==1);
      if(!owner)return {status:missing?'missing':'unmanaged',nodes:ids,errors:[]};
      const errorRows=[];for(const row of[owner.firstNativeDecodeError,owner.firstFailure,...owner.requestErrors])if(row&&!errorRows.some(item=>item.key===row.key)&&errorRows.length<residentPoseErrorLimit)errorRows.push(row);const errors=errorRows.map(row=>({url:row.url,count:row.count,error:poseErrorData(row.error)})),rows=nodes.map(node=>{const state=owner.states.get(node);return {id:node.dataset.seatedResident,managed:residentPoseNodes.get(node)===owner&&!!state,version:state?.version??null,desiredRaw:state?.desiredRaw??null,desiredURL:state?.desiredURL??null,desiredPose:state?.desiredMeta?.pose??null,displayedURL:state?.displayedURL??null,renderedPose:state?.renderedPose??null,pending:state?.pending??true,error:state?.error?poseErrorData(state.error):null,native:{src:node.src,currentSrc:node.currentSrc,complete:node.complete,naturalWidth:node.naturalWidth,naturalHeight:node.naturalHeight,isConnected:node.isConnected}};});
      const frames=[...owner.pool.values()].map(record=>({url:record.url,status:record.status,decodeCalls:record.decodeCalls,retainedImage:record.image instanceof HTMLImageElement,error:record.error?poseErrorData(record.error):null}));
      const status=!poseOwnerLive(owner)?'disposed':missing?'missing':owner.failed?'error':rows.some(row=>!row.managed)?'unmanaged':frames.some(frame=>frame.status!=='ready')||rows.some(row=>row.pending||row.error||row.desiredURL!==row.displayedURL||!row.native.complete||row.native.currentSrc!==row.displayedURL||row.native.naturalWidth<=0)?'pending':'ready';
      return {ownerId:owner.id,generation:owner.generation,status,failed:owner.failed,eventLogLimit:residentPoseEventLimit,eventLogDrops:owner.eventLogDrops,eventCountTotal:owner.eventCountTotal,errorLogLimit:residentPoseErrorLimit,errorLogSize:owner.requestErrors.length,errorLogDrops:owner.errorLogDrops,errorCountTotal:owner.errorCountTotal,requestCount:owner.requestCount,noopCount:owner.noopCount,srcCommitCount:owner.srcCommitCount,visualCommitCount:owner.visualCommitCount,coalescedPendingCount:owner.coalescedPendingCount,firstNativeDecodeError:owner.firstNativeDecodeError?{url:owner.firstNativeDecodeError.url,count:owner.firstNativeDecodeError.count,error:poseErrorData(owner.firstNativeDecodeError.error)}:null,requiredFrames:12,frames,nodes:rows,errors,events:owner.events.slice()};
    });
    const status=['error','missing','unmanaged','disposed','pending'].find(value=>scenes.some(scene=>scene.status===value))||'ready';return {status,atBrowserMs:performance.now(),scenes,errors:scenes.flatMap(scene=>scene.errors)};
  }

  const refresh = (s) => { current = s || current; if (!current) return; reconcile(current); syncHeaderVars(); renderObjective(current); renderPanels(); syncMainStoryCard(); if (window.DailyUI) window.DailyUI.refresh(current); setTimeout(ensureTargetVisible, 60); };
  const costText = (rows) => (rows || []).map((r) => `${esc(r.name)} ${Math.min(r.current, r.required)}/${r.required}`).join("・");
  const npcTile = (id) => current.map.tiles.find((t) => t.npc === id);
  const stationTile = (id) => current.map.tiles.find((t) => t.station === id);
  const homeTile = () => current.map.tiles.find((t) => t.structureId === "farmhouse");
  /* 走去農舍要挑走得到的牆邊：農舍佔 3×2 格，左上角那格旁邊站著鎮長、上方被屋頂擋住，
     拿那格當目的地永遠找不到路（「前往灶台」「做一份」「享用」都會卡在「先走完這段路」）。 */
  const homeDoorTile = () => {
    const from = current.player && current.player.tileId; let best = null, steps = Infinity;
    for (const t of current.map.tiles) {
      if (t.structureId !== "farmhouse") continue;
      const plan = typeof window.pathToAdjacent === "function" ? window.pathToAdjacent(current, from, t.id) : null;
      if (plan && plan.path.length < steps) { best = t; steps = plan.path.length; }
    }
    return best || homeTile();
  };
  const siteTileId = (id) => (current.adventure.siteTiles || {})[id] || (window.WORLD_PROJECT_SITES || {})[id] || sites[id].tileId;

  // Record only successful mutations. Reading NPC dialogue is not a talk event.
  const hooks = {
    plant: (s, args, r) => ({ type: "plant", cropId: args[2] }),
    waterPlot: () => ({ type: "water" }),
    harvest: (s, args, r) => ({ type: "harvest", cropId: r.cropId, count: r.added }),
    fulfillOrder: () => ({ type: "order" }),
    gatherForage: (s, args, r) => {
      const node = (window.FORAGE_NODES || []).find((n) => n.id === args[1]);
      return { type: "forage", itemId: node && node.itemId, count: r.added };
    },
    feedAnimal: () => ({ type: "care" }), waterAnimal: () => ({ type: "care" }), groomAnimal: () => ({ type: "care" }),
  };
  Object.keys(hooks).forEach((name) => {
    const original = window[name]; if (typeof original !== "function") return;
    window[name] = function (...args) {
      A.ensure(args[0], Date.now());
      const result = original.apply(this, args);
      if (result && result.ok) {
        A.record(args[0], hooks[name](args[0], args, result), Date.now());
        const tutorial = A.finishTutorial && A.finishTutorial(args[0], Date.now());
        if (tutorial && tutorial.ok) notify(tutorial.message);
        /* R79B：收成結果原本在任務事件入帳前就寫好「下一步」，所以仍會指回鎮長。
           等事件與教學結算完成後再讀一次，提示、任務卡與地圖驚嘆號便會一起指向真正的下一位。 */
        if (result.settlement && result.settlement.kind === "first_harvest" && (A.nextGuidance || A.nextFarmStep)) {
          const next = nextGuidance(args[0], Date.now());
          if (next && next.text) result.settlement.next = next.text;
        }
      }
      return result;
    };
  });

  /* R82A：任務卡、祖母手記、手札與任務清單只讀這個入口。 */
  function nextGuidance(s, now) {
    return A.nextGuidance ? A.nextGuidance(s, now) : A.nextFarmStep ? A.nextFarmStep(s, now) : null;
  }
  function guidanceCopyHtml(text, short) {
    return `<span class="r82a-guidance-full">${esc(text || "")}</span><span class="r82a-guidance-short">${esc(short || text || "")}</span>`;
  }
  /* R85A 第 1、2 項：這一刻「現在做」是哪一步——任務卡（一般卡、今日三件事、祖母手記卡）、手札「現在做」、右下大鈕都讀這一支。
     步驟本身出自 A.oneStep；這裡只補畫面上的說法：早市取捨、已選等光、先選路線、祭典。按下去統一走 goStep。 */
  function festivalFocusOf(s, t, step, q) {
    const festival = A.festivalStatus ? A.festivalStatus(s, t) : { unlocked: false, active: false, goals: [] };
    const goal = festival.active && festival.goals ? festival.goals.find((g) => !g.complete) : null;
    if (step && (step.action === "report" || (q && q.chapter >= 4))) return null;
    if (goal) {
      const crop = goal.id === "tomato" ? festivalCropStep(s, goal) : null, cropName = ((window.CROPS || {})[goal.cropId || "tomato"] || { name: "作物" }).name;
      /* R85A 第 2 項：祭典那一句跟按鈕講同一件事（圖 32、65、101：字寫「去收作物」、按鈕卻是「去種小麥」）。 */
      const action = crop ? crop.label : goal.id === "tomato" ? "去種" + cropName : goal.id === "cook" ? "去做料理" : "去找鄰居";
      const how = !crop ? "" : crop.action === "harvest" ? `田裡的${cropName}熟了，去收。` : crop.action === "plant" ? `田裡的${cropName}還不夠，先去種。` : crop.action === "tend" ? `田裡的${cropName}還沒澆水，先去澆。` : `田裡的${cropName}正在長，熟了再收。`;
      return { id: goal.id, goal, festival, name: goal.name, progress: `${Math.min(goal.current, goal.required)}/${goal.required}`, text: `祭典：${goal.name}（${goal.current}/${goal.required}）${how ? "。" + how : ""}`, short: "祭典：" + action, action, crop };
    }
    if (festival.active && festival.canComplete) return { id: "claim", goal: null, festival, name: "領取祭典獎勵", progress: `${festival.goals.length}/${festival.goals.length}`, text: "祭典：三個目標都完成了，領取獎勵。", short: "領取祭典獎勵", action: "領取祭典獎勵", crop: null };
    return null;
  }
  function presentStep(s, now) {
    const t = now || Date.now();
    if (!s || !A.oneStep) return null;
    const one = A.oneStep(s, t), step = one.step, q = A.summary(s, t).currentQuest, guide = A.guide(s, t);
    const h = window.FarmHeirloom && window.FarmHeirloom.status ? window.FarmHeirloom.status(s) : null;
    if (h && h.started && !h.delivered && step && step.guidanceScope === "heirloom") {
      const queued = window.lightHarvestQueue ? window.lightHarvestQueue(s) : null;
      return { kind: "heirloom", one, step, title: step.title || one.title, progress: "", text: r81bObjectiveStatus(step, false, queued), short: r82aObjectiveShort(step, false, queued), label: step.actionLabel || step.label || "", targetId: step.tileId || "" };
    }
    const early = A.earlyGoals ? A.earlyGoals(s, t) : { available: false };
    const earlyMode = !!(early.available && !early.complete);
    const queuedLight = window.lightHarvestQueue ? window.lightHarvestQueue(s) : null;
    const lightChoice = step && step.plotIndex != null && window.lightHarvestChoice ? window.lightHarvestChoice(s, step.plotIndex, t) : null;
    const lightChoiceOpen = !!(lightChoice && lightChoice.ok && lightChoice.hasTradeoff && !(queuedLight && queuedLight.plotIndex === step.plotIndex));
    const fest = festivalFocusOf(s, t, step, q);
    if (fest) return { kind: "festival", one, step, title: fest.name, progress: fest.progress, text: fest.text, short: fest.short, label: fest.action, festivalId: fest.id, targetId: fest.crop && fest.crop.tileId ? fest.crop.tileId : "", lightChoiceOpen, queuedLight };
    const choiceRoutes = !earlyMode && !step && window.FarmEarlyChoiceRoutesHtml ? window.FarmEarlyChoiceRoutesHtml(s) : "";
    if (choiceRoutes && !/route[^"]*tracked/.test(choiceRoutes) && /你想先做哪一件事/.test(choiceRoutes)) return { kind: "choice", one, step: null, title: "選第一條路線", progress: "", text: "你想先做哪一件事？選好一條路線，任務卡就跟著那條走。", short: "先選下一步", label: "選擇下一步", targetId: "", lightChoiceOpen, queuedLight };
    if (step) {
      return { kind: "guide", one, step, title: lightChoiceOpen ? "早市收成取捨" : one.title, progress: lightChoiceOpen ? "" : one.progress, text: r81bObjectiveStatus(step, lightChoiceOpen, queuedLight), short: r82aObjectiveShort(step, lightChoiceOpen, queuedLight), label: step.actionLabel || "", targetId: step.tileId || "", lightChoiceOpen, queuedLight, early: earlyMode };
    }
    if (!q) return { kind: "free", one, step: null, title: one.title, progress: "", text: one.text, short: one.short, label: "繼續經營", targetId: "", lightChoiceOpen, queuedLight };
    const activeGoal = guide.route ? guide.step : rowsOf(q).find((row) => !row.complete);
    const short = activeGoal && activeGoal.name ? activeGoal.name : one.title;
    /* R84A 第 2 項：收合短句至少 4 個字（需求列只寫物品名時補「備齊」）。 */
    const shownShort = activeGoal && /^(inventory|materials|coins)$/.test(activeGoal.source || "") && short === activeGoal.name && [...String(short)].length < 4 ? "備齊" + short : short;
    return { kind: "quest", one, step: null, title: one.title, progress: one.progress, text: guide.stepText || one.text, short: shownShort, label: guide.actionLabel || one.actionLabel, targetId: "", lightChoiceOpen, queuedLight };
  }
  function chooseFirstRoute(s, button) {
    const status = A.firstChoiceStatus(s);
    const result = status.selected ? A.trackFirstPath(s, button.dataset.firstChoice) : A.chooseFirstPath(s, button.dataset.firstChoice);
    if (result.ok) { if (farm()) farm().safeSaveNow(); lastObjective = ""; farm().closeModal("worldModal"); renderObjective(s); if (!status.selected) { const g2 = A.guide(s, Date.now()); const q2 = A.summary(s, Date.now()).currentQuest; if (g2 && g2.route === "order") openPanel("orders"); else if (q2) goQuest(q2); } }
    else notify(result.message);
  }
  function openRouteChoice(s) {
    const choiceModal = modal("選擇下一步", window.FarmEarlyChoiceRoutesHtml ? window.FarmEarlyChoiceRoutesHtml(s) : "");
    choiceModal.querySelectorAll("[data-first-choice]").forEach((button) => { button.onclick = () => chooseFirstRoute(s, button); });
    const first = choiceModal.querySelector("[data-first-choice]"); if (first && first.focus) first.focus();
  }
  /* R85A 第 1 項：任務卡主鈕、手札「帶我去」按下去做同一件事。 */
  function goStep() {
    const s = current; if (!s) return;
    const p = presentStep(s, Date.now()); if (!p) return;
    if (window.Farm90?.go?.(s)) return;
    if (p.kind === "heirloom" && window.HeirloomUI && window.HeirloomUI.guide) { closePanels(); window.HeirloomUI.guide(s); return; }
    if (p.kind === "festival") { closePanels(); goFestivalGoal(p.festivalId); return; }
    if (p.kind === "choice") { closePanels(); openRouteChoice(s); return; }
    if (p.kind === "guide") { goNextFarmStep(); return; }
    const q = A.summary(s, Date.now()).currentQuest, guide = A.guide(s, Date.now());
    closePanels();
    if (guide && guide.route === "order") openPanel("orders"); else if (q) goQuest(q); else openKitchen();
  }

  function prepare(s) {
    current = s;
    A.ensure(s, Date.now());
    window.configureWorld(s);
    const standing = window.getTileById(s, s.player.tileId);
    if (standing && standing.adventureSite) {
      const free = s.map.tiles.filter((t) => window.isWalkable(s, t)).sort((a, b) => (Math.abs(a.x - standing.x) + Math.abs(a.y - standing.y)) - (Math.abs(b.x - standing.x) + Math.abs(b.y - standing.y)))[0];
      if (free) Object.assign(s.player, { tileId: free.id, x: free.x, y: free.y });
    }
    if (s.settings.worldEdition !== 75) {
      s.settings.mapViewMode = "natural";
      s.settings.smartAssistant = false;
      s.settings.worldEdition = 75;
    }
  }
  function reconcile(s) {
    A.ensure(s, Date.now());
    const counts = s.adventure.counts, stats = s.stats || {};
    const total = (map) => Object.values(map || {}).reduce((sum, n) => sum + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0), 0);
    counts.plant = Math.max(counts.plant, stats.plantCount || 0);
    counts.harvest = Math.max(counts.harvest, total(stats.harvested));
    counts.order = Math.max(counts.order, stats.fulfilledOrders || 0);
    for (const id of Object.keys(window.FORAGE_ITEMS || {})) {
      s.adventure.byTarget.forage[id] = Math.max(s.adventure.byTarget.forage[id] || 0, (stats.collected || {})[id] || 0);
    }
    counts.forage = Math.max(counts.forage, total(s.adventure.byTarget.forage));
    /* R84B 第 1 項：一鍵收成、光到自動收成走的是遊戲原有的收成，不經過上面的掛勾；各作物的收成數也照實際收成補齊，
       不會倉庫已有「小麥 2/2」、任務卻停在「收成老農班伯的開市小麥 0/2」（圖 152），玩家帶去交也交不出去。 */
    for (const id of Object.keys(window.CROPS || {})) {
      if (!s.adventure.byTarget.harvest) break;
      const got = (stats.harvested || {})[id]; s.adventure.byTarget.harvest[id] = Math.max(s.adventure.byTarget.harvest[id] || 0, Number.isFinite(got) && got > 0 ? Math.floor(got) : 0);
    }
  }
  function rowsOf(q) { return (q.objectives || []).concat(q.requirements || []); }
  function chapterTaskLabel(q) {
    if (!q) return "";
    return `第 ${q.chapter} 章・${q.chapterName}｜任務：${q.name}`;
  }
  function sharedFestivalCrop(row, festivalGoal) {
    /* R77 整合：兩條路都要同一種祭典作物時，只在第一條路標「與祭典共用」（R71 規則：共用作物只標一行）。 */
    if (row && row.route === "alt" && row.sharedAlsoInMain) return false;
    return !!(row && festivalGoal && festivalGoal.id === "tomato" && row.source === "inventory" && row.id === festivalGoal.cropId);
  }
  function requirementText(row, festivalGoal) {
    return `${row.route === "alt" ? "或：" : ""}${row.name} ${Math.min(row.current, row.required)}/${row.required}${sharedFestivalCrop(row, festivalGoal) ? "（與祭典共用）" : ""}`;
  }
  /* R77C 第 14 項：任務卡兩條路分開列，各自看得到進度。 */
  function questRowsAll(q) {
    const base = rowsOf(q);
    if (!q || !Array.isArray(q.altRequirements) || !q.altRequirements.length) return base;
    const mainKeys = new Set(base.map((row) => row.source + ":" + row.id));
    return base.concat([{ routeLabel: true, name: "兩種做法擇一", current: 0, required: 0, complete: false }], q.altRequirements.map((row) => mainKeys.has(row.source + ":" + row.id) ? Object.assign({}, row, { sharedAlsoInMain: true }) : row));
  }
  function targetFor(q) {
    if (!q) return null;
    if (q.canClaim) return npcTile(q.npcId);
    const row = rowsOf(q).find((r) => !r.complete);
    if (row) {
      if (row.type === "talk") return npcTile(row.id);
      if (row.type === "restore") return window.getTileById(current, siteTileId(row.id));
      if (row.type === "cook" || row.source === "meals") return homeTile();
      if (row.type === "fish" || row.source === "catch") return window.getTileById(current, siteTileId("fishing_dock"));
      if (row.type === "forage" || row.id === "river_mint") {
        if (!current.flags.bridgeRepaired) return window.bridgeMaterialTargetTile(current) || current.map.tiles.find((t) => t.bridge);
        const node = (window.FORAGE_NODES || []).find((n) => n.itemId === (row.id || "river_mint"));
        return node && current.map.tiles.find((t) => t.forage === node.id);
      }
      if (row.type === "order") return stationTile("order_board");
      if (row.type === "care") {
        const home = current.buildings.find((b) => b.id === (current.animals[0] || {}).homeId);
        return home && window.getTileById(current, home.tileId);
      }
      const cropId = row.consume && window.CROPS[row.id] ? row.id : "wheat";
      const active = window.activePlotCount(current);
      const plotTiles = current.map.tiles.filter((t) => t.plotIndex != null && t.plotIndex < active);
      const sunlit = (t) => window.isSunlit && window.isSunlit(current, t.plotIndex, Date.now());
      if (row.type === "water") {
        const sunDry = plotTiles.find((t) => {
          const p = current.plots[t.plotIndex];
          const progress = p.cropId && window.getCropProgress(current, p, Date.now());
          return sunlit(t) && progress && !progress.ready && !progress.wet;
        });
        if (sunDry) return sunDry;
        const dryCrop = plotTiles.find((t) => {
          const p = current.plots[t.plotIndex];
          const progress = p.cropId && window.getCropProgress(current, p, Date.now());
          return progress && !progress.ready && !progress.wet;
        });
        return dryCrop || plotTiles.find((t) => !current.plots[t.plotIndex].cropId)
          || plotTiles.find((t) => current.plots[t.plotIndex].cropId && window.getCropProgress(current, current.plots[t.plotIndex], Date.now()).ready)
          || null;
      }
      const fits = (t) => {
        if (t.plotIndex == null || t.plotIndex >= active) return false;
        const p = current.plots[t.plotIndex];
        if (row.type === "plant") return !p.cropId;
        return p.cropId === cropId && window.getCropProgress(current, p, Date.now()).ready;
      };
      const tile = plotTiles.find((t) => fits(t) && sunlit(t)) || plotTiles.find(fits)
        || plotTiles.find((t) => !current.plots[t.plotIndex].cropId) || plotTiles[0];
      return tile;
    }
    return npcTile(q.npcId);
  }
  function renderObjective(s) {
    current = s;
    const box = el("questDock"); if (!box || !s) return false;
    if (window.Farm90?.objective?.(s, box)) { lastObjective = ""; syncSeedHudTop(); return true; }
    try { updateSunChip(s); } catch (e) {}
    try { markNextPlot(s); } catch (e) {}
    try { if (unstickWaterStep(s)) return renderObjective(s); } catch (e) {}
    if (window.HeirloomUI && window.HeirloomUI.renderObjective(s, box)) { r80bNormalizeHeirloomObjective(box); lastObjective = ""; syncSeedHudTop(); return true; }
    const summary = A.summary(s, Date.now());
    const q = summary.currentQuest;
    const guide = A.guide(s, Date.now());
    const early = A.earlyGoals ? A.earlyGoals(s, Date.now()) : { available: false, goals: [] };
    const festival = A.festivalStatus ? A.festivalStatus(s, Date.now()) : { unlocked: false, active: false, goals: [] };
    const festivalTime = Math.max(0, Math.ceil((festival.remainingMs || 0) / 1000));
    const festivalDone = festival.goals ? festival.goals.filter((g) => g.complete).length : 0;
    const festivalGoal = festival.active && festival.goals ? festival.goals.find((g) => !g.complete) : null;
    /* R78B 第 4 項：主要按鈕跟著 nextFarmStep 走。它認得任務還缺哪種作物、田裡現在是什麼狀態、是不是可以回報，
       所以番茄還沒種時寫「去種番茄」、全部齊了寫「去回報」，不會寫成去找人，也不會回頭叫玩家去種已經有的東西。 */
    const farmNow = nextGuidance(s, Date.now());
    const waitingSideStep = !!(farmNow && farmNow.holdPlotIndex != null && s.flags && s.flags.r79WaitHarvest && s.flags.r79WaitHarvest.plotIndex === farmNow.holdPlotIndex && !s.flags.r79WaitHarvest.autoHarvest);
    const lightStep = farmNow && !farmNow.questAware && (farmNow.action === "refract" || farmNow.action === "catch_sun" || farmNow.sunlit === true || waitingSideStep) ? farmNow : null;
    /* R85A 第 1 項：任務卡的「現在做」、標題、按鈕都讀 presentStep（A.oneStep 加上早市取捨、已選等光、祭典的說法）；手札「現在做」讀同一支。
       光的這一步（折光、等光、在光裡收成或澆水）照 R78B 先佔住「現在做」，標題也寫這一步，不再配主線那一列的數字。 */
    const present = presentStep(s, Date.now()) || { kind: "free", one: null, step: null, title: "", progress: "", text: "", short: "", label: "" };
    const earlyMode = !!(early.available && !early.complete);
    const questStep = q && !earlyMode && present.one && present.one.step ? present.one.step : null;
    const queuedLight = window.lightHarvestQueue ? window.lightHarvestQueue(s) : null;
    const lightChoiceOpen = !!present.lightChoiceOpen;
    const farmActionShown = r80bFieldActionShown(farmNow);
    const farmNowText = r81bObjectiveStatus(farmNow, lightChoiceOpen, queuedLight);
    const farmNowShort = r82aObjectiveShort(farmNow, lightChoiceOpen, queuedLight);
    /* 今日三件事的標題列擠著「今日三件事」「0/3」「從五件中挑三件」，只放得下按鈕那幾個字：寫現在做那一步的按鈕字（同一步、同一件事）。 */
    const farmTaskName = lightChoiceOpen ? "早市收成取捨" : present.kind === "festival" ? present.title : present.label || (farmNow && farmNow.actionLabel) || "目前任務";
    const festivalCrop = festivalGoal && festivalGoal.id === "tomato" ? festivalCropStep(s, festivalGoal) : null;
    const festivalFocus = present.kind === "festival" ? { text: present.text, short: present.short, action: present.label, id: present.festivalId } : null;
    const festivalCompactText = festival.active ? `祭典 ${festivalDone}/${festival.goals.length}｜${Math.floor(festivalTime / 60) >= 1 ? `剩 ${Math.floor(festivalTime / 60)} 分` : "剩不到 1 分"}` : ""; // R71B：收合列只留這一段摘要，兩段以「｜」分隔
    const festivalCompact = festival.active ? `<span class="r65b-festival-compact" aria-hidden="true">${festivalCompactText}</span>` : "";
    const festivalHtml = !festival.unlocked ? "" : `<section class="r61a-festival-banner r68a-festival-summary" data-active="${festival.active}" data-audit="r68a-festival-summary"><b>${festival.active ? "河畔收穫祭進行中" : "下一場河畔收穫祭"}</b>${festivalCompact}<small title="${esc(festival.active ? festival.goals.map((g) => `${g.complete ? "已完成 " : "進行中 "}${g.name} ${g.current}/${g.required}`).join("・") : `${Math.floor(festivalTime / 60)} 分 ${festivalTime % 60} 秒後開場`)}">${festival.active ? `${festival.goals.map((g) => `${g.complete ? ico("check") : ico("hourglass")}${esc(g.name)} ${g.current}/${g.required}`).join("・")}・剩 ${Math.floor(festivalTime / 60)} 分 ${festivalTime % 60} 秒` : `${Math.floor(festivalTime / 60)} 分 ${festivalTime % 60} 秒後開場`}</small>${festival.supportMessage ? (festivalFocus ? (festivalGoal && festivalGoal.id === "tomato" && (festivalGoal.cropId || "tomato") !== "tomato" ? "" : `<small class="r85a-festival-note" data-r85a-festival-note>${esc(festival.supportMessage)}</small>`) /* R85A 第 2 項：「現在做」已經有祭典那顆鈕，送種子的說明只留字，不再多一顆做同一件事的按鈕；這一場要收的不是番茄時不寫「先去種番茄」，免得跟「現在做」講兩件事 */ : `<button type="button" data-festival-field>${esc(festival.supportMessage)}</button>`) : ""}${festival.canComplete ? '<button type="button" data-complete-festival>領取獎章與裝飾</button>' : ""}</section>`;
    const badge = el("storyBadge");
    if (badge) { badge.textContent = q && q.canClaim ? "!" : ""; badge.hidden = !(q && q.canClaim); }
    const unfinished = q && rowsOf(q).find((r) => !r.complete);
    /* R81B：光的狀態已由「現在做」那一句承擔，不再加第二條提示。 */
    const hint = lightStep ? null : objectiveHint(s, unfinished);
    const choiceRoutes = window.FarmEarlyChoiceRoutesHtml ? window.FarmEarlyChoiceRoutesHtml(s) : "";
    // 倒數秒數只更新文字，不重建按鈕，避免玩家按下時按鈕被換掉。
    const sig = JSON.stringify([q, summary.claimed, hint && hint.kind, hint && hint.hold, choiceRoutes, early, festival.active, festival.completed, festival.canComplete, festival.goals, festivalTime, farmNow && [farmNow.action, farmNowText, farmNowShort, farmTaskName, farmNow.tileId], farmActionShown, lightChoiceOpen, queuedLight && [queuedLight.plotIndex, queuedLight.autoHarvest], festivalCrop && festivalCrop.label]);
    if (sig === lastObjective) {
      syncSeedHudTop();
      paintHint(box.querySelector(".world-objective-hint"), hint);
      return true;
    }
    lastObjective = sig;
    if (early.available && !early.complete) {
      box.dataset.quest = "early_free_choice";
      box.dataset.stepType = "choice";
      /* R84B 第 3 項：今日三件事的卡也標出「現在做」要去的那一格（田、鄰居或農舍），右下大鈕與目標箭頭才知道任務正帶玩家去哪（圖 153 帶去交給老農班伯，大鈕卻寫「使用・告示牌」）。 */
      const earlyStep = farmNow, earlyNpc = earlyStep && earlyStep.target && (window.NPCS || {})[earlyStep.target] ? npcTile(earlyStep.target) : null;
      const earlyTarget = !earlyStep ? null : earlyStep.action === "cook" || earlyStep.action === "eat" ? homeTile() : earlyStep.tileId ? window.getTileById(s, earlyStep.tileId) : earlyNpc;
      box.dataset.targetId = earlyTarget ? earlyTarget.id : "";
      if (document.body) document.body.dataset.questStep = "choice";
      const nextFarm = nextGuidance(s, Date.now());
      const nextGoal = !early.goals.find((goal) => goal.id === "harvest" && !goal.complete) && early.nextStep ? "meal" : "harvest";
      const earlyProgress = `${early.goals.filter((goal) => goal.complete).length}/3`;
      const earlyAction = farmActionShown
        ? `<span class="r67a-now-action r80b-now-copy" data-r80b-task-copy data-r78b-step="${esc(nextFarm && nextFarm.action || "field")}">${esc(nextFarm && nextFarm.actionLabel || "請在田邊操作")}</span>`
        : nextFarm ? `<button type="button" class="r67a-now-action r63-primary" data-early-goal="${nextGoal}" data-r78b-step="${esc(nextFarm.action)}">${esc(nextFarm.actionLabel)}</button>` : "";
      box.innerHTML = `<div class="world-objective-title r67a-objective-head r80b-objective-head"><span class="qp-step"><span class="r80b-objective-source">今日三件事</span><span class="r80b-objective-task">${esc(farmTaskName)}</span></span><span data-audit="quest-progress">${earlyProgress}</span><button type="button" class="r66a-daily-pick" data-r66a-daily>${early.chosen ? (early.canSwap ? "換一件" : "今天已換過") : "從五件中挑三件"}</button></div>${festivalHtml}
        ${festivalFocus ? `<section class="r67a-now r69a-festival-now" data-audit="r67a-now"><span><b>現在做</b><span class="r69a-collapsed-summary">${esc(festivalCompactText)}</span><small>${guidanceCopyHtml(festivalFocus.text, festivalFocus.short)}</small></span><button type="button" class="r67a-now-action r63-primary" data-r69a-festival-go="${festivalFocus.id}">${esc(festivalFocus.action)}</button></section>` : nextFarm ? `<section class="r67a-now" data-audit="r67a-now"><span><b>現在做</b><span class="r69a-collapsed-summary">今日三件事 ${early.goals.filter((goal) => goal.complete).length}/3</span><small title="${esc(farmNowText)}">${guidanceCopyHtml(farmNowText, farmNowShort)}</small>${hint && (hint.kind === "wait" || hint.kind === "sun") ? `<em class="world-objective-hint r67-now-hint" data-hint="${esc(hint.kind)}">${esc(hint.text)}</em>` : ""}</span>${earlyAction}</section>` : ""}
        <div class="world-objective-routes r67a-task-list" data-audit="early-free-goals">${early.goals.map((goal) => `<div class="world-objective-route r67a-task${goal.complete ? " tracked" : ""}" data-early-task="${esc(goal.id)}"><b>${goal.complete ? ico("check") : ico("hourglass")}${esc(goal.name)}</b><small>${/* R75：這一項的說明若和上面「現在做」是同一句，就不再重寫一次，只留獎勵。 */ goal.detail && !(nextFarm && goal.detail === nextFarm.text) ? `${esc(goal.detail)}・` : ""}獎勵：${esc(goal.rewardText)}</small></div>`).join("")}</div>
        ${festivalFocus && nextFarm && nextFarm.text !== festivalFocus.text && !(window.StoryR76 && window.StoryR76.isDuplicateQuestRow && window.StoryR76.isDuplicateQuestRow(nextFarm.text, [{ name: festivalGoal ? festivalGoal.name : "", text: festivalFocus.text }])) ? `<div class="r69a-main-row">主線：${esc(nextFarm.text)}</div>` : ""}
        ${early.complete ? '<button type="button" class="r66a-daily-claim" data-r66a-claim>領取今日三件事獎勵</button>' : ""}
        `;
      // R75 整合：「現在做」按鈕上的字來自 nextFarmStep，按下去就做同一個動作（原本一律走 goEarlyGoal，字寫折光、實際卻去種田）。
      box.querySelectorAll("[data-early-goal]").forEach((button) => { button.onclick = () => { if (nextGuidance(current || s, Date.now())) goNextFarmStep(); else goEarlyGoal(button.dataset.earlyGoal); }; });
      paintHint(box.querySelector(".world-objective-hint"), hint);
      box.querySelectorAll("[data-r69a-festival-go]").forEach((button) => { button.onclick = () => goFestivalGoal(button.dataset.r69aFestivalGo); });
      const dailyButton = box.querySelector("[data-r66a-daily]"); if (dailyButton) { dailyButton.disabled = early.chosen && !early.canSwap; dailyButton.onclick = () => {
        const picked = new Set(early.goals.map((goal) => goal.id));
        const panel = modal(early.chosen ? "換一件今日事項" : "今日五選三", `<p class="project-desc">${early.chosen ? "今天可把一件換成未選的一件；第一天的老農班伯主線不能換。" : "挑三件今天想做的事。第一天要保留老農班伯主線。"}</p><div class="r66a-daily-candidates">${early.candidates.map((goal) => `<button type="button" class="r66a-candidate${goal.locked ? " r67a-locked" : ""}" data-r66a-candidate="${esc(goal.id)}" aria-pressed="${goal.selected}" ${goal.locked ? "disabled" : ""}><span class="r66a-check" aria-hidden="true" style="display:grid;place-items:center;font-size:12px">${goal.selected ? ico("check") : ""}</span><span class="r66a-kind">${esc(({ farming: "種田", repair: "修建", social: "社交", explore: "採集", cooking: "料理" })[goal.type] || "日常")}</span><b>${esc(goal.name)}</b><small>獎勵：${esc(goal.rewardText)}${goal.locked ? "・" + ico("lock") + "主線必做" : ""}</small></button>`).join("")}</div><button type="button" class="r66a-confirm" data-r66a-confirm>確定</button>`);
        panel.querySelectorAll("[data-r66a-candidate]").forEach((button) => { button.onclick = () => { const id = button.dataset.r66aCandidate; if (picked.has(id)) picked.delete(id); else if (picked.size < 3) picked.add(id); button.setAttribute("aria-pressed", String(picked.has(id))); button.querySelector(".r66a-check").innerHTML = picked.has(id) ? ico("check") : ""; }; });
        panel.querySelector("[data-r66a-confirm]").onclick = () => { let result; if (!early.chosen) result = A.chooseDailyGoals(s, [...picked], Date.now()); else { const old = early.goals.map((goal) => goal.id), removed = old.find((id) => !picked.has(id)), added = [...picked].find((id) => !old.includes(id)); result = A.swapDailyGoal(s, removed, added, Date.now()); } notify(result.message); if (result.ok && farm() && farm().safeSaveNow) farm().safeSaveNow(); if (result.ok) { farm().closeModal("worldModal"); lastObjective = ""; renderObjective(s); } }; } };
      const nextHint = box.querySelector("[data-next-tile]"); if (nextHint) nextHint.onclick = () => goNextFarmStep();
      const festivalField = box.querySelector("[data-festival-field]"); if (festivalField) festivalField.onclick = () => goFestivalField();
      const dailyClaim = box.querySelector("[data-r66a-claim]"); if (dailyClaim) dailyClaim.onclick = () => { const result = A.claimDailyGoals(s, Date.now()); if (result.ok) window.FarmAudio?.play("reward"); notify(result.message); if (result.ok && farm() && farm().safeSaveNow) farm().safeSaveNow(); lastObjective = ""; renderObjective(s); };
      const festivalButton = box.querySelector("[data-complete-festival]"); if (festivalButton) festivalButton.onclick = () => { const r = A.completeFestival(s, Date.now()); notify(r.message); if (r.ok && farm() && farm().safeSaveNow) farm().safeSaveNow(); lastObjective = ""; renderObjective(s); };
      r82cApplyPick(box, nextFarm); /* R82C 第 2 項 */
      syncSeedHudTop();
      return true;
    }
    const step = q ? guide.stepText : "村民留下了野餐合照。繼續經營你的農場。";
    const activeGoal = guide.route ? guide.step : (q && rowsOf(q).find((row) => !row.complete));
    // R31：數字前寫出目前步驟，分母換步驟時玩家看得懂（「種下作物 2/3」而不是只有「2/3」）。
    const progressStep = activeGoal && activeGoal.name ? `${q && q.chapter >= 4 ? q.name + "・" : ""}${activeGoal.name}` : "";
    /* R85A 第 1 項：標題就是「現在做」那一步（presentStep.title），數字只在這一步正好是主線某一列時才寫那一列自己的數字；祭典讀祭典的。 */
    const progressText = present.kind === "free" ? "" : present.progress;
    const target = targetFor(q);
    box.dataset.quest = q ? q.id : "picnic_complete";
    box.dataset.stepType = guide.step ? (guide.step.type || "goal") : (q ? "claim" : "free");
    if (document.body) document.body.dataset.questStep = box.dataset.stepType;
    box.dataset.targetId = festivalFocus && present.targetId ? present.targetId : questStep && questStep.tileId ? questStep.tileId : target ? target.id : "";
    const requirementRows = q ? questRowsAll(q) : [];
    const taskName = q ? (activeGoal && activeGoal.name ? activeGoal.name : q.canClaim ? `找${((window.NPCS || {})[q.npcId] || { name: "鎮民" }).name}回報` : q.name) : "";
    const shownTaskName = present.kind === "free" ? taskName : present.title || taskName;
    const fullTitle = q ? `第 ${q.chapter} 章・${q.chapterName}｜任務：${shownTaskName}${progressText ? " " + progressText : ""}` : "繼續經營農場";
    const hasSharedFestivalCrop = requirementRows.some((row) => sharedFestivalCrop(row, festivalGoal));
    /* R76B：第 13 項——主線列與需求列說同一件事時只留需求列。 */
    const mainRowDuplicate = hasSharedFestivalCrop || (window.StoryR76 && window.StoryR76.isDuplicateQuestRow ? window.StoryR76.isDuplicateQuestRow(step, requirementRows.map((row) => ({ name: row.name, text: requirementText(row, festivalGoal) }))) : false);
    const routeChoiceOpen = choiceRoutes && !/route[^"]*tracked/.test(choiceRoutes) && /你想先做哪一件事/.test(choiceRoutes);
    /* R83A 第 6 項：已有更具體的 nextGuidance 時，按鈕就做那一步；舊路線選擇只在沒有具體下一步時顯示（圖 41、54）。 */
    const showRouteChoice = routeChoiceOpen && !questStep;
    /* R83A 第 6 項：任務卡的字（含收合短句）跟按鈕讀同一個來源。有具體下一步時都讀它；沒有時都讀主線這一步，
       短句用這一步的名稱，不再借農務短句（圖 127「用陽光催熟小麥」配「前往交談」）；按鈕是「選擇下一步」時，字也寫先選路線（圖 55）。 */
    const nowText = questStep ? farmNowText : showRouteChoice ? "你想先做哪一件事？選好一條路線，任務卡就跟著那條走。" : step;
    const nowShort = questStep ? farmNowShort : showRouteChoice ? "先選下一步" : q ? (activeGoal && activeGoal.name) || taskName || step : "繼續經營農場";
    /* R84A 第 2 項：收合短句至少 4 個字。需求列只寫物品名（「胡蘿蔔」「木料」）時，短句補上「備齊」，收合時不會只剩三個字。 */
    const shownShort = !questStep && !showRouteChoice && activeGoal && /^(inventory|materials|coins)$/.test(activeGoal.source || "") && nowShort === activeGoal.name && [...String(nowShort)].length < 4 ? "備齊" + nowShort : nowShort;
    const standardAction = farmActionShown && questStep
      ? `<span class="r68a-now-action r80b-now-copy" data-r80b-task-copy data-r78b-step="${esc(questStep.action)}">${esc(lightChoiceOpen ? "在田邊選一個" : questStep.actionLabel)}</span>`
      : `<button type="button" class="r68a-now-action r63-primary"${questStep ? ` data-r78b-step="${esc(questStep.action)}"` : ""} ${showRouteChoice ? "data-choice-open" : "data-world-go"}>${showRouteChoice ? "選擇下一步" : questStep ? esc(questStep.actionLabel) : q ? esc(guide.actionLabel) : "繼續經營"}</button>`;
    box.innerHTML = `<div class="world-objective-title r68a-objective-head" title="${esc(fullTitle)}">${q ? `<span class="qp-step"><span class="r71a-chapter-name r80b-objective-source">第 ${q.chapter} 章・${esc(q.chapterName)}</span><span class="r71a-task-name r80b-objective-task"><span class="r84b-task-prefix">任務：</span>${esc(shownTaskName)}</span></span>${progressText ? ` <span data-audit="quest-progress">${esc(progressText)}</span>` : ""}` : "繼續經營農場"}</div>
      ${festivalHtml}
      ${festivalFocus ? `<section class="r68a-now r69a-festival-now" data-audit="r68a-now"><span><b>現在做</b><span class="r69a-collapsed-summary">${esc(festivalCompactText)}</span><small title="${esc(festivalFocus.text)}">${guidanceCopyHtml(festivalFocus.text, festivalFocus.short)}</small></span><button type="button" class="r68a-now-action r63-primary" data-r69a-festival-go="${festivalFocus.id}">${esc(festivalFocus.action)}</button></section>` : `<section class="r68a-now" data-audit="r68a-now"><span><b>現在做</b><span class="r69a-collapsed-summary">${esc(fullTitle)}</span><small title="${esc(nowText)}">${guidanceCopyHtml(nowText, shownShort)}</small>${hint && hint.hold ? `<em class="world-objective-hint r67-now-hint" data-hint="sun">${esc(hint.text)}</em>` : ""}</span>${standardAction}</section>`}
      <div class="r68a-requirements" data-audit="r68a-requirements">${festivalFocus && !mainRowDuplicate ? `<span class="r69a-main-row">主線：${esc(nowText)}</span>` : ""}${requirementRows.length ? requirementRows.map((row) => { if (row.routeLabel) return `<span class="r77c-route-label" data-r77c-route-label>${esc(row.name)}</span>`; const text = requirementText(row, festivalGoal); return `<span${sharedFestivalCrop(row, festivalGoal) ? ' data-r71a-shared-crop="true"' : ""} title="${esc(text)}">${row.complete ? ico("check") : ico("hourglass")}${esc(text)}</span>`; }).join("") : `<span>${ico("check")}可以自由經營農場</span>`}</div>`;
    box.querySelector(".r68a-objective-head")?.classList.add("r80b-objective-head"); /* data-world-go 由 standardAction 依目前步驟放入。 */
    const festivalButton = box.querySelector("[data-complete-festival]"); if (festivalButton) festivalButton.onclick = () => { const r = A.completeFestival(s, Date.now()); notify(r.message); if (r.ok && farm() && farm().safeSaveNow) farm().safeSaveNow(); lastObjective = ""; renderObjective(s); };
    box.querySelectorAll("#questDock > .world-objective-routes [data-first-choice], .world-objective-routes [data-first-choice]").forEach((button) => { if (box.contains(button)) button.onclick = () => chooseFirstRoute(s, button); }); // R57：展開的任務卡直接列出兩個選項
    const choiceOpen = box.querySelector("[data-choice-open]"); if (choiceOpen) choiceOpen.onclick = () => openRouteChoice(s);
    /* R78B：按鈕上的字來自 nextFarmStep 時，按下去也做同一件事。R85A 第 1 項：任務卡主鈕與手札「帶我去」都走 goStep。 */
    const goBtn = box.querySelector("[data-world-go]"); if (goBtn) goBtn.onclick = () => goStep();
    box.querySelectorAll("[data-r69a-festival-go]").forEach((button) => { button.onclick = () => goFestivalGoal(button.dataset.r69aFestivalGo); });
    r82cApplyPick(box, farmNow); /* R82C 第 2 項 */
    paintHint(box.querySelector(".world-objective-hint"), hint);
    syncSeedHudTop();
    return true;
  }
  /* R82C 第 2 項：nextFarmStep 掛了另一個同樣有效的目標（step.alternative）時，「現在做」底下並排兩個選項讓玩家自己挑。
     兩邊一樣大、都不是黃色主鈕：主線那一邊沿用原本的按鈕（站在田邊時是狀態字），另一邊直接走去做那件事。
     下一步怎麼判斷全在 nextFarmStep，這裡只負責擺出來。 */
  function r82cApplyPick(box, step) {
    const alt = step && step.alternative;
    const now = box && box.querySelector('[data-audit="r67a-now"], [data-audit="r68a-now"]');
    if (!alt || !now || now.classList.contains("r69a-festival-now")) return false;
    const main = now.querySelector("[data-early-goal], [data-world-go], [data-r80b-task-copy]");
    if (!main) return false;
    now.dataset.r82cPick = alt.id;
    const text = now.querySelector(":scope > span");
    if (text) { const note = document.createElement("small"); note.className = "r82c-pick-note"; note.dataset.r82cPickNote = ""; note.textContent = "兩件都通往主線，先做哪件由你挑。另一件：" + alt.text; text.appendChild(note); }
    const row = document.createElement("div"); row.className = "r82c-pick-row"; row.dataset.audit = "r82c-pick";
    main.classList.remove("r63-primary"); main.classList.add("r82c-pick-main");
    const button = document.createElement("button"); button.type = "button"; button.className = "r82c-pick-alt"; button.dataset.r82cPickAlt = alt.id;
    button.textContent = alt.actionLabel; button.title = alt.text; button.setAttribute("aria-label", alt.actionLabel + "：" + alt.text);
    button.onclick = () => { if (alt.id === "fishing_dock") visitSite("fishing_dock"); };
    now.appendChild(row); row.appendChild(main); row.appendChild(button);
    return true;
  }
  // R44：作物不澆水也會長大；若玩家還沒澆完、作物就已成熟，成熟作物不能再澆，澆水步驟會卡住。
  // 這時把剩下的澆水次數補記，並告訴玩家原因（只在田裡已沒有可澆的作物時觸發）。
  let waterStuckSince = 0;
  function unstickWaterStep(s) {
    const g = A.guide(s, Date.now());
    if (!g || !g.step || g.step.type !== "water" || g.step.complete) return false;
    const now = Date.now(), active = window.activePlotCount ? window.activePlotCount(s) : 6;
    const planted = (s.plots || []).slice(0, active).filter((p) => p && p.cropId);
    if (!planted.length) return false;
    const waterable = planted.some((p) => !window.getCropProgress(s, p, now).ready && !((p.wateredAt || 0) >= p.plantedAt));
    const anyReady = planted.some((p) => window.getCropProgress(s, p, now).ready);
    if (waterable || !anyReady) { waterStuckSince = 0; return false; }
    if (!waterStuckSince) waterStuckSince = now;
    if (now - waterStuckSince < 8000) return false; // 狀態持續 8 秒才補記，避免剛熟的一瞬間就跳過
    waterStuckSince = 0;
    const remain = Math.max(0, (g.step.required || 0) - (g.step.current || 0));
    if (!remain) return false;
    const r = A.record(s, { type: "water", count: remain }, now);
    if (r && r.ok) { notify("作物已經自己長熟了，澆水這一步算你完成。下次趁早澆水，會長得更快。"); lastObjective = ""; return true; }
    return false;
  }
  // R43：播種步驟時，下一格要種的空田加上「下一格」提示，玩家不必自己找哪一格還沒種
  function markNextPlot(s) {
    if (typeof document.querySelectorAll !== "function") return;
    document.querySelectorAll(".gtile.next-plot").forEach((n) => n.classList.remove("next-plot"));
    const g = A.guide(s, Date.now());
    if (!g || !g.step || g.step.type !== "plant" || g.step.complete) return;
    const active = window.activePlotCount ? window.activePlotCount(s) : 6;
    const idx = (s.plots || []).slice(0, active).findIndex((p) => p && !p.cropId);
    if (idx < 0) return;
    const tile = s.map && s.map.tiles.find((t) => t.plotIndex === idx);
    const node = tile && document.querySelector('.gtile[data-tile-id="' + tile.id + '"]');
    if (node) node.classList.add("next-plot");
  }
  // R42：陽光出現時，畫面上一定看得到一個「陽光在哪、還剩多久」的小標籤（不會被對話或面板藏起），點一下鏡頭帶到受光的田
  function updateSunChip(s) {
    if (typeof document.createElement !== "function" || !document.body) return;
    const now = Date.now();
    const sun = window.sunpatchStatus ? window.sunpatchStatus(s, now) : null;
    const active = window.activePlotCount ? window.activePlotCount(s) : 6;
    const plots = sun && sun.active ? sun.plots.filter((i) => i < active) : [];
    // R75 整合：光還沒落下時也先預告「幾秒後落下、手鏡還能折幾次」，玩家才來得及決定要不要折光。
    const coming = sun && !sun.active && sun.preview ? (sun.previewPlots || []).filter((i) => i < active) : [];
    let chip = el("sunChip");
    /* 建造選單開著時收起陽光標籤，否則會蓋在第一張建造卡上。 */
    if ((!plots.length && !coming.length) || document.querySelector("#buildWheel:not([hidden])")) { if (chip) chip.hidden = true; return; }
    if (!chip) {
      chip = document.createElement("button"); chip.type = "button"; chip.id = "sunChip"; chip.className = "sun-chip"; chip.dataset.audit = "sun-chip";
      chip.onclick = () => { const cur = current; const st = cur && window.sunpatchStatus ? window.sunpatchStatus(cur, Date.now()) : null; const idx = st && (st.active ? st.plots && st.plots[0] : st.previewPlots && st.previewPlots[0]); const tile = cur && cur.map && cur.map.tiles.find((t) => t.plotIndex === idx); if (tile && farm() && farm().focusTile) farm().focusTile(tile.id); };
      document.body.appendChild(chip);
    }
    chip.hidden = false;
    /* R83C 第 1 項：教等光時不提手鏡；只有任務卡在教折光、或折光已交給玩家且沒有叫玩家等光時才寫（規則在 FarmSunplay.mirrorHint）。 */
    const sp = window.FarmSunplay, mirrorText = sp && sp.mirrorHint ? sp.mirrorHint(s, nextGuidance(s, now), now) : "";
    const mirror = sun.refractionsLeft > 0 && mirrorText ? `・${mirrorText}` : "";
    /* R78B：「光還有幾秒」只算一次（FarmSunplay.lightSecondsText），提示條、預告圈、田上標籤寫的是同一個數字；秒數那一段掛 data-r78b-light-secs，每一拍一起更新。 */
    /* R81B：秒數只留在田邊動作列；頂部籤只報光的狀態與手鏡次數。 */
    const chipText = plots.length ? `陽光正照著 ${plots.length} 格田` : `光快落下來了${mirror}`;
    if (chip.textContent !== chipText) { chip.textContent = chipText; const sunIcon = window.FarmIcon && window.FarmIcon.node && window.FarmIcon.node("sun"); if (sunIcon && chip.prepend) chip.prepend(sunIcon); }
    chip.dataset.sunState = plots.length ? "active" : "preview";
    chip.setAttribute("aria-label", chipText + (plots.length ? "，點一下看受光的田" : "，點一下看光要落在哪"));
    const dock = el("questDock"); const r = dock && dock.getBoundingClientRect ? dock.getBoundingClientRect() : null;
    if (r && r.height) { const right = r.right + 8 + 230 < window.innerWidth; chip.style.left = Math.round(right ? r.right + 8 : r.left) + "px"; chip.style.top = Math.round(right ? r.top + 4 : r.bottom + 6) + "px"; // R42：優先放在任務卡右側，避免疊到種子欄
      // R63B（第 6 項）：陽光標籤改放任務卡下方時，不得蓋住種子欄（含「全部」鈕）
      const seed = el("seedHud"); const sr = seed && seed.getBoundingClientRect ? seed.getBoundingClientRect() : null; const cr = chip.getBoundingClientRect ? chip.getBoundingClientRect() : null;
      if (sr && cr && sr.height && cr.left < sr.right && cr.right > sr.left && cr.top < sr.bottom && cr.bottom > sr.top) chip.style.top = Math.round(sr.bottom + 6) + "px";
    }
  }
  function lightSecondsLabel(s, now) { const sp = window.FarmSunplay; return sp && sp.lightSecondsText ? sp.lightSecondsText(s.sun || {}, now) : ""; }
  function r80bFieldActionShown(step) {
    if (!step || step.target !== "field" || !step.tileId) return false;
    const bar = el("sceneActionBar"); if (!bar || bar.hidden || typeof bar.querySelector !== "function") return false;
    const selected = current && current.interaction && current.interaction.selectedTileId;
    if (selected && selected !== step.tileId && step.holdPlotIndex == null) return false;
    const action = ({ plant: "plant", tend: "water", harvest: "harvest", refract: "refract", ripen: "ripen", catch_sun: "wait_light" })[step.action];
    const button = action && bar.querySelector(`[data-action="${action}"]`);
    return !!(button && !button.hidden && button.getBoundingClientRect && button.getBoundingClientRect().width > 0);
  }
  function r81bObjectiveStatus(step, choiceOpen, queuedLight) {
    if (!step) return "";
    if (choiceOpen) return "光快到了，請在田邊選一種收成方式。";
    if (queuedLight && step.holdPlotIndex === queuedLight.plotIndex) return queuedLight.autoHarvest
      ? "已選等光，光到後會自動收成。"
      : "已選等光，光落下後回田邊在光裡收成。"; /* R84C 第 1 項：「等光再收」只留在田邊動作列 */
    if (step.action === "refract") return "光沒有照到作物，請把光折到這格。";
    if (step.action === "catch_sun") return "光快到了，先留著這格作物。";
    if (step.sunlit === true && step.action === "harvest") return "陽光正在田上，到田邊在光裡收成。";
    if (step.sunlit === true && step.action === "tend") return "陽光正在田上，到田邊在光裡澆水。";
    return step.text;
  }
  function r82aObjectiveShort(step, choiceOpen, queuedLight) {
    if (!step) return "";
    if (choiceOpen) return "在田邊選收成方式";
    if (queuedLight && step.holdPlotIndex === queuedLight.plotIndex) return queuedLight.autoHarvest ? "等光自動收成" : "已選等光";
    return step.short;
  }
  function r80bNormalizeHeirloomObjective(box) {
    if (!box) return;
    const head = box.querySelector(".world-chapter"), task = box.querySelector(".world-objective-title"), detail = box.querySelector(".world-objective-detail"), button = box.querySelector(".world-objective-bottom button");
    if (head) {
      head.classList.add("r80b-objective-head", "r80b-heirloom-head");
      const title = head.firstElementChild, raw = title && title.textContent ? title.textContent.trim() : "";
      if (title && !title.querySelector(".r80b-objective-source")) {
        const parts = raw.split("・"), source = parts.shift() || "祖母手記", name = parts.join("・") || (task && task.textContent.trim()) || "目前任務";
        title.innerHTML = `<span class="r80b-objective-source">${esc(source)}</span><span class="r80b-objective-task">${esc(name)}</span>`;
      }
      const progress = head.lastElementChild; if (progress && progress !== title) progress.dataset.audit = "quest-progress";
    }
    if (task) task.classList.add("r80b-heirloom-task");
    const step = nextGuidance(current, Date.now());
    if (detail && step) {
      const queued = window.lightHarvestQueue ? window.lightHarvestQueue(current) : null;
      detail.innerHTML = guidanceCopyHtml(r81bObjectiveStatus(step, false, queued), r82aObjectiveShort(step, false, queued));
      detail.title = r81bObjectiveStatus(step, false, queued);
    }
    if (button) button.hidden = r80bFieldActionShown(step);
  }
  /* R78B：任務卡上的提示句。寫著「光幾秒後落下」時留下句型（data-r78b-light-tpl），秒數跟其他地方同一拍更新。 */
  function paintHint(node, hint) {
    if (!node || !hint) return; if (node.textContent !== hint.text) node.textContent = hint.text;
    if (hint.tpl) node.setAttribute("data-r78b-light-tpl", hint.tpl); else node.removeAttribute("data-r78b-light-tpl");
  }
  // R79：等待時告訴玩家還要多久、現在能做什麼；光斑出現時引導去光裡。
  function objectiveHint(s, row) {
    const now = Date.now();
    const next = nextGuidance(s, now);
    if (next && next.action === "harvest") return { kind: "ready", text: next.text, tileId: next.tileId };
    /* R78B 第 2 項：任務卡叫玩家把熟了的那一格留著等光時，提示直接寫「等幾秒，光到再收」；秒數跟預告圈、田上標籤同一拍。 */
    if (next && next.action === "catch_sun" && next.holdPlotIndex != null) {
      const choice = window.lightHarvestChoice ? window.lightHarvestChoice(s, next.holdPlotIndex, now) : null;
      if (choice && choice.ok) return r80bFieldActionShown(next) ? null : { kind: "sun", hold: true, text: choice.hasTradeoff ? "請在田邊選一種收成方式。" : "光快到了，先留著這格作物。" };
      return { kind: "sun", hold: true, text: "光快到了，先留著這格作物。" };
    }
    const active = window.activePlotCount ? window.activePlotCount(s) : 6;
    const readyCount = (s.plots || []).slice(0, active).filter((p) => p && p.cropId && window.getCropProgress(s, p, now).ready).length;
    if (readyCount > 0) return { kind: "ready", text: `田裡有 ${readyCount} 格可以收成，先收成。` };
    const sun = window.sunpatchStatus ? window.sunpatchStatus(s, now) : null;
    if (sun && sun.active && sun.plots.length) {
      const useful = sun.plots.some((i) => i < active && s.plots[i]);
      if (useful) return { kind: "sun", text: `陽光 ${lightSecondsLabel(s, now)}・光裡種、澆、收有加成` };
    }
    if (sun && !sun.active && sun.preview && (sun.previewPlots || []).some((i) => i < active)) { const tail = `後落下${sun.refractionsLeft > 0 ? `・手鏡還能折 ${sun.refractionsLeft} 次` : ""}`; return { kind: "sun", text: `光 ${lightSecondsLabel(s, now)}${tail}`, tpl: `光 {秒}${tail}` }; }
    if (!row || !(row.type === "harvest" || (row.consume && window.CROPS[row.id]))) return null;
    let soonest = Infinity, anyReady = false;
    for (let i = 0; i < Math.min(active, s.plots.length); i++) {
      const p = s.plots[i]; if (!p.cropId) continue;
      const prog = window.getCropProgress(s, p, now);
      if (prog.ready) anyReady = true; else soonest = Math.min(soonest, prog.remainingMs);
    }
    if (anyReady || !Number.isFinite(soonest)) return null;
    const secs = Math.ceil(soonest / 1000);
    return { kind: "wait", text: secs <= 90 ? `最快 ${secs} 秒成熟・澆水更快` : `最快 ${Math.ceil(secs / 60)} 分鐘成熟` };
  }
  function openPanel(tab) {
    if (!farm()) return;
    farm().selectTab(tab);
    document.querySelector(".side-panel").classList.add("world-panel-open");
    renderPanels();
  }
  // R62B（第 9 項）：手札頂部「鄰居好感」入口——切到圖鑑分頁並直接捲到鄰居區塊，看愛心、下一段故事與送禮。
  function openNeighborsJournal() {
    if (!farm()) return;
    farm().selectTab("journal");
    document.querySelector(".side-panel").classList.add("world-panel-open");
    const jump = () => {
      if (window.NeighborsR61 && current) window.NeighborsR61.injectJournal(current);
      const sec = document.querySelector("[data-r61b-neighbors]");
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
      syncPaneTitles();
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => setTimeout(jump, 30));
    else jump();
  }
  function closePanels() {
    const panel = document.querySelector(".side-panel");
    if (panel) panel.classList.remove("world-panel-open");
  }
  /* R80C 第 4 項：手札分頁標題跟著內容走。圖鑑分頁裡放著追光手冊、農場圖鑑、我做過的選擇（含後續委託）、鄰居好感、鄰居互動，
     標題改成「手札・目前捲到的那一段」，不再整頁都寫「農場圖鑑」；故事分頁的頁籤也改叫「手札」，跟標題「陽光農場手札」同一個名字。 */
  const JOURNAL_PAGES = [["[data-r76c-sunbook]", "追光手冊"], ["[data-r66b-panel]", "今天找誰好"], ["[data-r61b-neighbors]", "鄰居好感"], ["[data-r75b-choices]", "我做過的選擇"]];
  const TAB_LABELS = { story: ["手札", "切換到手札分頁"], journal: ["圖鑑與鄰居", "切換到圖鑑與鄰居分頁"] };
  function paneTitleNode(head) {
    let node = head.querySelector(".r80c-pane-title");
    if (node) return node;
    const text = Array.from(head.childNodes).find((n) => n.nodeType === 3 && n.textContent.trim());
    node = document.createElement("span"); node.className = "r80c-pane-title";
    node.textContent = text ? text.textContent.trim() : "";
    if (text) text.replaceWith(node); else head.appendChild(node);
    return node;
  }
  /* 量標題下方約一行字的那條線落在哪一段；捲到底時最後一段通常捲不到頂，改量面板中線。 */
  function journalPageName() {
    const pane = document.querySelector('.side-pane[data-pane="journal"]'), head = pane && pane.querySelector(".pane-head"), body = pane && pane.closest(".side-body");
    if (!pane || !head) return "農場圖鑑";
    const atBottom = !!body && body.scrollTop > 0 && body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
    const line = Math.max(head.getBoundingClientRect().bottom + 32, atBottom ? body.getBoundingClientRect().top + body.clientHeight / 2 : 0);
    const rows = JOURNAL_PAGES.map(([sel, label]) => { const sec = pane.querySelector(sel); return sec ? { sec, label, r: sec.getBoundingClientRect() } : null; }).filter((row) => row && row.r.height);
    const hit = rows.find((row) => row.r.top <= line && row.r.bottom > line);
    if (!hit) return "農場圖鑑";
    if (hit.label !== "我做過的選擇") return hit.label;
    return Array.from(hit.sec.querySelectorAll(".r77b-quest")).some((n) => { const q = n.getBoundingClientRect(); return q.top <= line && q.bottom > line; }) ? "後續委託" : hit.label;
  }
  function syncPaneTitles() {
    Object.keys(TAB_LABELS).forEach((key) => {
      const tab = document.querySelector('.side-tab[data-tab="' + key + '"]'), text = tab && Array.from(tab.childNodes).find((n) => n.nodeType === 3 && n.textContent.trim());
      if (text && text.textContent.trim() !== TAB_LABELS[key][0]) { text.textContent = TAB_LABELS[key][0] + " "; tab.setAttribute("aria-label", TAB_LABELS[key][1]); }
    });
    const journalHead = document.querySelector('.side-pane[data-pane="journal"] > .pane-head');
    if (!journalHead) return;
    const title = paneTitleNode(journalHead), page = journalPageName(), text = "手札・" + page;
    if (title.textContent !== text) { title.textContent = text; journalHead.dataset.r80cPage = page; }
  }
  let paneTitleBound = false;
  function bindPaneTitles() {
    if (paneTitleBound) return;
    const body = document.querySelector(".side-body");
    if (!body) return;
    paneTitleBound = true;
    let raf = 0;
    body.addEventListener("scroll", () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; syncPaneTitles(); }); }, { passive: true });
    window.addEventListener("farm-panel-rendered", () => setTimeout(syncPaneTitles, 0));
    setInterval(() => { if (document.querySelector(".side-panel.world-panel-open")) syncPaneTitles(); }, 600);
  }
  /* R79C 第 5 項：第 2 章以後，手札「目前主線」的「現在做」與任務卡按鈕從同一個來源拿——跟 renderObjective 一樣：
     nextFarmStep 認得這個任務（或光正照著）就用它；沒有就用 guide 的步驟與按鈕字。第 1 章照舊跟著前期農務走。 */
  // R69A：手札開著時只同步「目前主線」卡的下一步；不重建整個面板，也不改變捲動位置。
  function syncMainStoryCard() {
    const card = document.querySelector("#adventurePanel [data-r63a-main-story]");
    if (!card || !current) return;
    const q = A.summary(current, Date.now()).currentQuest;
    if (!q || card.dataset.quest !== q.id) { lastPanels = ""; return; }
    /* R85A 第 1 項：手札「現在做」與「帶我去」讀任務卡同一支 presentStep（不再第 1 章讀農務、其他章讀主線各算一次）。
       標題寫這張卡的任務名、數字寫這張卡列出的子項完成幾項，跟底下列的子項數一致（R84 圖 136、147：0/1 卻列兩個子項）。 */
    const p = presentStep(current, Date.now());
    const rows = rowsOf(q), text = p ? p.text : q.description, action = p ? p.label : A.taskActionLabel(q, rows.find((row) => !row.complete), (window.NPCS || {})[q.npcId]);
    const progress = journalProgress(q);
    const signature = JSON.stringify([q.id, q.status, text, action, rows, progress, p && p.kind]);
    if (signature === lastMainStory) return;
    lastMainStory = signature;
    const small = card.querySelector(".r68a-card-now small");
    if (small) { small.textContent = text; small.title = text; }
    const taskName = card.querySelector(".r71a-task-name");
    if (taskName) taskName.textContent = `任務：${journalTaskName(q)}`;
    const headProgress = card.querySelector(".r68a-card-head > span:last-child");
    if (headProgress && headProgress.textContent !== progress) headProgress.textContent = progress;
    const button = card.querySelector("[data-quest-go]");
    /* R81C 第 3 項：手札「現在做」那一行的按鈕一律寫「帶我去」，要做的動作放在提示與報讀文字裡。 */
    if (button) { button.textContent = "帶我去"; button.title = action; button.setAttribute("aria-label", "帶我去：" + action); button.setAttribute("data-main-next", ""); button.dataset.r85Step = p ? p.kind : ""; button.onclick = () => goStep(); }
    card.querySelectorAll(".r68a-card-requirements span").forEach((node, i) => { const row = rows[i]; if (row) { node.textContent = `${row.complete ? "完成" : "待辦"} ${row.name} ${Math.min(row.current, row.required)}/${row.required}`; node.title = `${row.name} ${Math.min(row.current, row.required)}/${row.required}`; } });
  }
  /* R85A 第 1 項：手札卡的任務名與數字——任務本身的名字，數字是底下子項完成幾項（跟列出來的子項數一致）。 */
  function journalTaskName(q) { const g = A.guide(current, Date.now()); return g && g.route && g.displayTitle ? g.displayTitle : q.name; }
  function journalProgress(q) { const rows = rowsOf(q); return rows.length ? `${rows.filter((row) => row.complete).length}/${rows.length}` : q.status === "claimed" ? "已完成" : "1/1"; }
  /* R81C 第 3 項：手札第一屏分三層——
     現在做：目前主線那張卡，「現在做」一行字＋「帶我去」排最上面，章節與進度縮成小字在下面；
     今天可做：最多兩項，依序挑藍布舊麥種的故事、正在發生的農場小事、東西備齊能交的鄰居委託、後續委託目前那一步、其他現在可做的鄰居委託；
     以後再說：其餘的卡片（含之後的委託、章節紀錄、鄰居餐籃、河畔委託）全部收進一個預設收合的區塊，用一顆「以後再說（N 項）」按鈕展開。 */
  const R81C_TODAY_MAX = 2;
  let r81cLaterOpen = false;
  const R81C_ROUTE_NPCS = ["mayor", "elder", "merchant"];
  function r81cRouteSteps(now) {
    const Q = window.ChoicesR77;
    if (!Q || typeof Q.questView !== "function") return [];
    return R81C_ROUTE_NPCS.map((npcId) => {
      let v = null;
      try { v = Q.questView(current, npcId, now); } catch (_) { v = null; }
      const step = v && v.status === "active" ? v.steps.find((s) => s.status === "current") : null;
      return step ? { npcId, name: v.name, index: step.index, title: step.title, progress: step.progress } : null;
    }).filter(Boolean);
  }
  function r81cTodaySig() {
    if (!current) return "";
    const now = Date.now(), S = window.StoryR76;
    let story = null, branch = null;
    try { story = S && typeof S.r81Today === "function" ? S.r81Today(current, now) : null; } catch (_) { story = null; }
    try { branch = S && typeof S.r82Today === "function" ? S.r82Today(current, now) : null; } catch (_) { branch = null; }
    const guidance = nextGuidance(current, now), storyGuidance = guidance && guidance.guidanceScope === "r81_story" ? [guidance.guidanceScope, guidance.action, guidance.text, guidance.actionLabel] : null;
    return JSON.stringify([story, branch, storyGuidance, r81cRouteSteps(now)]);
  }
  function r81cTodayCard(key, title, line, onGo) {
    const card = document.createElement("div"); card.className = "r58-card r81c-today-card"; card.dataset.r81cToday = key;
    const h = document.createElement("h4"); h.textContent = title;
    const p = document.createElement("p"); p.className = "r81c-today-line"; p.textContent = line; p.title = line;
    const b = document.createElement("button"); b.type = "button"; b.textContent = "帶我去"; b.dataset.r81cGo = key; b.setAttribute("aria-label", "帶我去：" + title);
    b.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); onGo(); };
    card.append(h, p, b);
    return card;
  }
  function r81cTierJournal(panel) {
    const wrap = panel.querySelector(".r63a-main-story-wrap"), r58 = panel.querySelector(".r58-section");
    if (!r58 || panel.querySelector("[data-r81c-later]")) return;
    const now = Date.now(), S = window.StoryR76, Q = window.ChoicesR77, picks = [];
    let story = null, branch = null;
    try { story = S && typeof S.r81Today === "function" ? S.r81Today(current, now) : null; } catch (_) { story = null; }
    if (story) {
      const guidance = nextGuidance(current, now);
      picks.push(r81cTodayCard("story", story.title, guidance && guidance.guidanceScope === "r81_story" ? guidance.text : story.line, () => { if (S.r81Go) S.r81Go(current); }));
    }
    try { branch = S && typeof S.r82Today === "function" ? S.r82Today(current, now) : null; } catch (_) { branch = null; }
    if (branch) picks.push(r81cTodayCard(branch.key, branch.title, branch.line, () => { if (S.r82Go) S.r82Go(current); }));
    const eventCard = r58.querySelector(".r60-event-card");
    if (eventCard) picks.push(eventCard);
    const avail = Array.from(r58.querySelectorAll(":scope > .r60-available-card"));
    const ready = avail.filter((c) => { const b = c.querySelector("[data-r58-personal]"); return !!b && !b.disabled; });
    picks.push(...ready);
    r81cRouteSteps(now).forEach((row) => picks.push(r81cTodayCard("route-" + row.npcId, "後續委託「" + row.name + "」", "第 " + row.index + " 步：" + row.title + "（" + row.progress + "）", () => { if (Q && Q.goTo) Q.goTo(current, row.npcId); })));
    picks.push(...avail.filter((c) => !ready.includes(c)));
    const today = picks.slice(0, R81C_TODAY_MAX);
    const later = document.createElement("section"); later.className = "r81c-later"; later.dataset.r81cLater = "";
    const body = document.createElement("div"); body.className = "r81c-later-body"; body.id = "r81cLaterBody";
    Array.from(r58.children).forEach((node) => { if (!today.includes(node)) body.appendChild(node); });
    for (let node = r58.nextSibling; node; ) { const next = node.nextSibling; body.appendChild(node); node = next; }
    const head = document.createElement("h3"); head.className = "story-subhead r81c-tier-head"; head.textContent = "今天可做";
    r58.appendChild(head);
    today.forEach((node) => r58.appendChild(node));
    if (!today.length) { const p = document.createElement("p"); p.className = "project-desc r81c-today-empty"; p.textContent = "今天沒有別的急事，照「現在做」那一行走就好。"; r58.appendChild(p); }
    r58.dataset.r81cTier = "today";
    const count = body.querySelectorAll(".adventure-quest, .r58-card, .neighbor-entry").length;
    const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "r81c-later-toggle"; toggle.textContent = "以後再說（" + count + " 項）"; toggle.setAttribute("aria-controls", body.id);
    /* 玩家打開過「以後再說」，手札重畫時保持打開，不會一直被收回去。 */
    const setOpen = (open) => { r81cLaterOpen = open; body.hidden = !open; later.classList.toggle("is-open", open); toggle.setAttribute("aria-expanded", String(open)); };
    setOpen(r81cLaterOpen);
    toggle.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); setOpen(!r81cLaterOpen); if (typeof window.dispatchEvent === "function" && typeof Event === "function") window.dispatchEvent(new Event("farm-panel-rendered")); };
    later.dataset.r81cTier = "later";
    later.append(toggle, body);
    r58.after(later);
    if (wrap) wrap.dataset.r81cTier = "now";
    panel.dataset.r81cTiers = "1";
  }
  function renderPanels() {
    if (!current) return;
    const panel = el("adventurePanel"); if (!panel) return;
    const list = A.quests(current, Date.now());
    const projects = A.projects(current);
    const commissions = A.commissions(current, Date.now());
    const personal = A.personalQuests ? A.personalQuests(current, Date.now()) : [];
    const permanent = A.permanentResults ? A.permanentResults(current, Date.now()) : [];
    const r58evt = A.randomEvents ? A.randomEvents(current, Date.now()) : { active: null };
    const buffs = A.activeBuffs ? A.activeBuffs(current, Date.now()) : null;
    const mainId = (A.summary(current, Date.now()).currentQuest || {}).id;
      const panelList = list.map((row) => row.id === mainId ? { id: row.id, chapter: row.chapter, chapterName: row.chapterName, name: row.name, status: row.status } : row);
    const sig = JSON.stringify([panelList, projects, commissions, current.adventure.neighbors, current.adventure.gathering, personal, permanent, r58evt, buffs && Math.floor(buffs.growthRemainingMs / 30000), buffs && Math.floor(buffs.orderRemainingMs / 30000), r81cTodaySig()]);
    if (sig !== lastPanels) {
      lastPanels = sig;
      lastMainStory = "";
      const availability = A.storyPanelAvailability(current);
      const currentMain = A.summary(current, Date.now()).currentQuest;
      const questCard = (q, main) => { const chapter = A.summary(current, Date.now()).chapters.find((row) => row.number === q.chapter); const chapterLabel = chapter && chapter.claimed === chapter.total ? "已完成" : { locked: "尚未開始", active: "進行中", ready: q.canClaim ? "可以交付" : "補齊物品", claimed: "已完成" }[q.status]; /* R85A 第 1 項：目前主線卡的「現在做」與「帶我去」讀任務卡同一支 presentStep；標題寫任務名、數字寫子項完成幾項（跟列出的子項數一致）。 */ const present = main ? presentStep(current, Date.now()) : null; const rows = rowsOf(q); const cardTaskName = main ? journalTaskName(q) : q.name; const displayRows = questRowsAll(q); const action = present ? present.label : q.canClaim ? "前往交談" : A.taskActionLabel(q, rows.find((row) => !row.complete), (window.NPCS || {})[q.npcId]); const nowLine = present ? present.text : q.description; const progress = main ? journalProgress(q) : rows.length ? `${rows.filter((row) => row.complete).length}/${rows.length}` : (q.status === "claimed" ? "已完成" : chapterLabel); return `<article class="adventure-quest r68a-quest-card ${q.status}${main ? " r63a-main-story" : ""}" data-quest="${q.id}"${main ? ' data-r63a-main-story=""' : ""}>
        <div class="world-chapter r68a-card-head" title="${esc(chapterTaskLabel(q))} ${progress}"><b><span class="r71a-chapter-name">第 ${q.chapter} 章・${esc(q.chapterName)}</span><span class="r71a-task-name">任務：${esc(cardTaskName)}</span></b><span>${progress}</span></div>
        <div class="r68a-card-now"><span><b>現在做</b><small title="${esc(nowLine)}">${esc(nowLine)}</small></span>${q.status !== "claimed" && q.status !== "locked" ? `<button data-quest-go="${q.id}"${main ? ' data-main-next="1"' : ""}${main ? ` title="${esc(action)}" aria-label="帶我去：${esc(action)}"` : ""}>${main ? "帶我去" : esc(action)}</button>` : ""}</div>
        <div class="adventure-meta r68a-card-requirements">${displayRows.map((r) => r.routeLabel ? `<span class="r77c-route-label" data-r77c-route-label>${esc(r.name)}</span>` : `<span title="${esc(`${r.route === "alt" ? "或：" : ""}${r.name} ${Math.min(r.current, r.required)}/${r.required}`)}">${r.complete ? "完成" : "待辦"} ${r.route === "alt" ? "或：" : ""}${esc(r.name)} ${Math.min(r.current, r.required)}/${r.required}</span>`).join("")}${q.status !== "claimed" && q.status !== "locked" ? `<span>報酬 ${q.reward.coins} 金・${q.reward.xp} 經驗</span>` : ""}</div></article>`; };
      panel.innerHTML = `${currentMain ? `<section class="r63a-main-story-wrap"><h3 class="story-subhead">目前主線</h3>${questCard(currentMain, true)}</section>` : ""}<div class="adventure-quests r63a-story-history">${list.filter((q) => !currentMain || q.id !== currentMain.id).map((q) => questCard(q, false)).join("")}</div>
        ${availability.showNeighborBasket ? `<div class="neighbor-entry"><h3>餐籃送到以後</h3><p class="project-desc">帶一份麥餅，坐下聽鄰居說說話。記住那一口味道，下次再帶來。</p><button id="worldNeighborButton">裝一份鄰居餐籃</button></div>` : ""}
        ${availability.showRiverCommissions ? `<h3 class="story-subhead">河畔委託</h3><p class="project-desc">市集每五分鐘整理一批餐籃。多釣的魚和料理，送給需要的鄰居。</p>${commissions.map((c) => `<div class="adventure-quest"><h3>${esc(c.name)}</h3><p class="project-desc">${costText(c.requirements)}・報酬 ${c.reward.coins} 金${c.reward.materials.wood ? `・木料 ${c.reward.materials.wood}` : ""}</p><button data-commission="${c.id}" ${c.canClaim ? "" : "disabled"}>${c.completed ? "本批已送達" : c.unlocked ? c.canClaim ? "帶去交付" : "餐籃未齊" : "修好釣台後開放"}</button></div>`).join("")}` : ""}`;
      window.Farm90?.journal?.(current, panel);
      const r58host = document.createElement("div"); r58host.className = "r58-section";
      // R60B：鄰居委託先列現在可做的（未鎖定且未完成），其餘收進可展開的「之後的委託」；卡片文字與交付規則不變。
      const personalCard = (p) => `<div class="r58-card${p.unlocked && !p.completed ? " r60-available-card" : " r60-later-card"}" data-r58-personal-card="${esc(p.id)}"${p.unlocked && !p.completed ? ' data-r60-available="1"' : ""}${p.catchUp ? ' data-r64b-catchup="1"' : ""}><h4>${esc(p.npcName)}・${esc(p.title)}${p.catchUp ? '<span class="r64b-catchup">可補做</span>' : ""}</h4><details class="r63a-full-request"><summary>查看委託全文</summary><p>${esc(p.dialogue)}</p></details><p class="r58-meta">第 ${p.chapter} 章・好感 ${p.favor}・${costText(p.requirements)}・報酬 ${p.reward.coins} 金・${p.reward.xp} 經驗</p>${p.completed ? `<p class="r58-done">已完成</p>` : `<button data-r58-personal="${esc(p.id)}" ${p.canComplete ? "" : "disabled"}>${p.unlocked ? (p.canComplete ? "帶去交付" : "物品未齊") : "尚未出現"}</button>`}</div>`;
      const sortedPersonal = window.NeighborsR61 && window.NeighborsR61.sortPersonalQuests ? window.NeighborsR61.sortPersonalQuests(personal, currentMain ? currentMain.chapter : 5) : personal; // R64B（第 7 項）
      const availablePersonal = sortedPersonal.filter((p) => p.unlocked && !p.completed);
      const laterPersonal = sortedPersonal.filter((p) => !p.unlocked || p.completed);
      r58host.innerHTML = `${r58evt.active ? `<div class="r58-card r59-event r60-event-card" data-r58-event="${esc(r58evt.active.id)}"><h4>${ico(r58evt.active.icon)} ${esc(r58evt.active.name)}</h4><p>${esc(r58evt.active.dialogue)}</p><p class="r58-meta">請選一個做法・剩 ${Math.max(1, Math.ceil(r58evt.active.remainingMs / 60000))} 分鐘</p><div class="r59-event-options">${r58evt.active.options.map((option) => `<button data-r58-resolve="${esc(option.id)}" ${option.available ? "" : "disabled"}>${esc(option.label)}<small>${esc(option.available ? option.resultText : option.unavailableReason)}</small></button>`).join("")}</div></div>` : `<div class="r58-card r60-event-note"><h4>${ico("signpost")} 農場小事</h4><p class="r58-meta">小事會在遊玩途中自己找上門，處理完一件，下一件約在 2～3 分鐘後出現。</p></div>`}
        ${buffs && (buffs.growthRemainingMs > 0 || buffs.orderRemainingMs > 0) ? `<div class="r58-card r58-buff"><h4>${ico("dish_carrot_wheat_stew")} 吃飽了，正有力氣</h4><p class="r58-meta">${buffs.growthRemainingMs > 0 ? `成長加速・剩 ${Math.ceil(buffs.growthRemainingMs / 60000)} 分鐘 ` : ""}${buffs.orderRemainingMs > 0 ? `訂單收入提高・剩 ${Math.ceil(buffs.orderRemainingMs / 60000)} 分鐘` : ""}</p></div>` : ""}
        <h3 class="story-subhead">鄰居個人委託</h3><p class="project-desc">每位鄰居有兩件自己的小委託，完成會讓好感 +1。</p>
        ${availablePersonal.map(personalCard).join("")}
        ${laterPersonal.length ? `<details class="r60-later-quests"><summary class="r60-later-summary">之後的委託（${laterPersonal.length}）</summary>${laterPersonal.map(personalCard).join("")}</details>` : ""}
        ${permanent.filter((result) => result.unlocked).map((result) => `<div class="r58-card r59-permanent" data-r59-permanent="${esc(result.npcId)}"><h4>${ico(result.icon)} ${esc(result.name)}</h4><p>${esc(result.text)}</p><p class="r58-meta">${esc(result.revisit)}</p></div>`).join("")}`;
      const mainStoryHost = panel.querySelector(".r63a-main-story-wrap");
      if (mainStoryHost) mainStoryHost.after(r58host); else if (panel.firstChild) panel.insertBefore(r58host, panel.firstChild); else panel.appendChild(r58host); r81cTierJournal(panel); if (typeof window.dispatchEvent === "function" && typeof Event === "function") window.dispatchEvent(new Event("farm-panel-rendered")); /* R59：手札重繪會換掉卡片、清掉首屏收合，通知 ui.js 重新收合 */
      panel.querySelectorAll("[data-r58-resolve]").forEach((b) => { b.onclick = () => { const r = A.resolveRandomEvent(current, b.dataset.r58Resolve, Date.now()); notify(r.message); if (r.ok && farm() && farm().safeSaveNow) farm().safeSaveNow(); lastPanels = ""; refresh(current); }; });
      panel.querySelectorAll("[data-r58-personal]").forEach((b) => { b.onclick = () => {
        closePanels();
        const p = personal.find((entry) => entry.id === b.dataset.r58Personal), tile = p && npcTile(p.npcId);
        if (!p || !tile) { notify("先走完這段路，再去交付。"); return; }
        if (!farm().travelAndDo(tile.id, "collect", () => { const r = A.completePersonalQuest(current, p.id, Date.now()); notify(r.message); if (r.ok) { speak(p.npcName, r.doneLine || r.message); if (farm() && farm().safeSaveNow) farm().safeSaveNow(); } lastPanels = ""; refresh(current); })) notify("先走完這段路，再去交付。");
      }; });
      // R62B（第 9 項）：手札標題列放「鄰居好感」入口，不佔清單高度、不必再去圖鑑最底下找。
      const r62bPane = panel.closest ? panel.closest(".side-pane") : null;
      const r62bHead = r62bPane && r62bPane.querySelector ? r62bPane.querySelector(".pane-head") : null;
      if (r62bHead && !r62bHead.querySelector("[data-r62b-neighbors]")) {
        const r62bBtn = document.createElement("button");
        r62bBtn.type = "button"; r62bBtn.className = "r62b-neighbor-entry"; r62bBtn.dataset.r62bNeighbors = "";
        r62bBtn.textContent = "鄰居好感";
        r62bBtn.setAttribute("aria-label", "查看鄰居好感：四位鄰居的愛心、下一段故事與送禮");
        r62bBtn.onclick = () => openNeighborsJournal();
        r62bHead.appendChild(r62bBtn);
      } else if (!r62bHead) {
        const r62bEntry = document.createElement("div");
        r62bEntry.className = "r62b-neighbor-entry-wrap";
        r62bEntry.innerHTML = '<button type="button" class="r62b-neighbor-entry" data-r62b-neighbors>鄰居好感</button>';
        panel.prepend(r62bEntry);
        r62bEntry.querySelector("[data-r62b-neighbors]").onclick = () => openNeighborsJournal();
      }
      const neighborButton = panel.querySelector("#worldNeighborButton");
      if (neighborButton) neighborButton.onclick = () => window.ContentR1.openNeighbors(current);
      if(window.ContentR6 && availability.showNeighborBasket && A.gathering(current,Date.now()).unlocked){const b=document.createElement('button');b.id='worldGatheringButton';b.textContent=current.adventure.gathering.completed?'翻共同聚餐手記':'三個位子，一起吃';b.onclick=()=>window.ContentR6.openGathering(current);panel.querySelector('.neighbor-entry').appendChild(b);}
      panel.querySelectorAll("[data-quest-go]").forEach((b) => { b.onclick = () => b.dataset.mainNext ? goStep() : goQuest(list.find((q) => q.id === b.dataset.questGo)); });
      panel.querySelectorAll("[data-commission]").forEach((b) => { b.onclick = () => {
        closePanels();
        const c = commissions.find((entry) => entry.id === b.dataset.commission), tile = npcTile(c.npcId);
        if (!farm().travelAndDo(tile.id, "collect", () => { const r = A.deliverCommission(current, c.id, Date.now()); notify(r.message); if (r.ok) speak(window.NPCS[c.npcId].name, ({ merchant: "收到！這籃還沒上架，我自己就先訂走了。", elder: "嗯，還熱的。少年仔，坐下來吃一碗再走。", child: "耶，茶來了！我分你第一杯，我有先吹涼喔。" })[c.npcId] || "收到了，謝謝你跑這一趟。"); refresh(current); })) notify("先走完這段路，再去送餐籃。");
      }; });
    }
    const upgrades = el("buildingUpgrades");
    if (upgrades && !el("worldProjectsButton")) {
      const card = document.createElement("section"); card.id = "worldProjectsCard"; card.className = "riverside-card"; card.dataset.audit = "riverside-card";
      const h = document.createElement("h3"); h.textContent = "河畔復興計畫";
      const p = document.createElement("p"); p.textContent = "用材料修好釣台、花圃與野餐桌，讓河邊重新熱鬧起來。";
      const b = document.createElement("button"); b.id = "worldProjectsButton"; b.className = "btn buy"; b.textContent = "查看河畔復興計畫"; b.onclick = () => openProjects();
      card.append(h, p, b); upgrades.before(card);
    }
    document.querySelectorAll(".side-body .pane-head").forEach((h) => {
      if (h.querySelector(".world-close")) return;
      const b = document.createElement("button"); b.className = "world-close"; b.textContent = "×"; b.title = "關閉選單"; b.setAttribute("aria-label", "關閉選單"); b.onclick = closePanels; h.prepend(b);
    });
    bindPaneTitles(); syncPaneTitles(); /* R80C 第 4 項 */
  }
  function goQuest(q) {
    closePanels();
    if (!farm()) return; // R79：走路途中按「前往」直接改道，不再擋下
    if (q.canClaim) { claimQuest(q); return; }
    if (Array.isArray(q.opening) && q.opening.length) speak((window.NPCS[q.npcId] || {}).name || "鎮民", q.opening.join(" "));
    const row = rowsOf(q).find((r) => !r.complete);
    if (row && row.type === "restore") { visitSite(row.id); return; }
    if (row && (row.type === "cook" || row.source === "meals")) { visitKitchen(); return; }
    if (row && (row.type === "fish" || row.source === "catch")) { visitSite("fishing_dock"); return; }
    if (row && row.type === "care") { visitAnimals(); return; }
    const target = targetFor(q);
    if (!target) { notify(row && row.type === "water" ? "這批作物都澆過了，等成熟後收成，再種一格來澆水。" : "先到田邊準備下一批收穫。"); return; }
    if (row && row.type === "water") {
      const plot = current.plots[target.plotIndex];
      const ready = plot.cropId && window.getCropProgress(current, plot, Date.now()).ready;
      if (!plot.cropId || ready) {
        farm().setTool("hand");
        if (!plot.cropId && farm().selectSeed) farm().selectSeed("wheat");
        notify(ready ? "這株已成熟，先收成，再種一格來澆水。" : "先種下小麥，下一步再替它澆水。");
      } else farm().setTool("water");
    }
    else if (target.object) farm().setTool("clear");
    else farm().setTool("hand");
    if (row && row.consume && window.CROPS[row.id] && farm().selectSeed) farm().selectSeed(row.id);
    farm().clickTile(target.id);
  }
  function goEarlyGoal(id) {
    const quest = A.quests(current, Date.now()).find((row) => row.id === "c1_first_harvest");
    if (id === "harvest" && quest) { goQuest(quest); return; }
    if (id === "meal") {
      const mealQuest = A.quests(current, Date.now()).find((row) => row.id === "c1_first_meal");
      if (mealQuest && mealQuest.canClaim) goQuest(mealQuest); else visitKitchen();
      return;
    }
    if (id === "dock") { visitSite("fishing_dock"); return; }
    if (id === "market") {
      const target = npcTile("merchant");
      if (!target) return;
      closePanels();
      farm().setTool("hand");
      farm().clickTile(target.id);
    }
    if (id === "cook") { visitKitchen(); return; }
    if (id === "forage") { const target = (current.map && current.map.tiles || []).find((tile) => tile.forage); if (target && farm() && farm().focusTile) { closePanels(); farm().focusTile(target.id); } }
  }
  function goFestivalField() {
    if (!farm()) return; const tiles = (current.map && current.map.tiles || []).filter((tile) => tile.plotIndex != null && tile.plotIndex < (window.activePlotCount ? window.activePlotCount(current) : 6));
    const target = tiles.find((tile) => !current.plots[tile.plotIndex].cropId); if (!target) { notify("先收成一格作物，空出田地再種番茄。"); return; }
    closePanels(); farm().setTool("hand"); if (farm().selectSeed) farm().selectSeed("tomato"); if (farm().focusTile) farm().focusTile(target.id); farm().clickTile(target.id);
  }
  /* R78B 第 4 項：祭典要收的那種作物，按鈕字跟著田裡走——熟了寫去收，種夠了還沒熟寫去澆水或等它熟，還不夠才寫去種。 */
  function festivalCropStep(s, goal) {
    const cropId = goal.cropId || "tomato", crop = (window.CROPS || {})[cropId]; if (!crop || !s || !s.map) return null; const now = Date.now();
    const active = window.activePlotCount ? window.activePlotCount(s) : 6;
    const mine = s.map.tiles.filter((tile) => tile.plotIndex != null && tile.plotIndex < active && s.plots[tile.plotIndex] && s.plots[tile.plotIndex].cropId === cropId);
    const ripe = mine.find((tile) => window.getCropProgress(s, s.plots[tile.plotIndex], now).ready);
    if (ripe) return { action: "harvest", cropId, tileId: ripe.id, label: `去收${crop.name}` };
    const lack = Math.max(1, (goal.required || 1) - (goal.current || 0));
    if (mine.length * (crop.yield || 1) < lack && s.map.tiles.some((tile) => tile.plotIndex != null && tile.plotIndex < active && s.plots[tile.plotIndex] && !s.plots[tile.plotIndex].cropId)) return { action: "plant", cropId, tileId: null, label: `去種${crop.name}` };
    const dry = mine.find((tile) => (s.plots[tile.plotIndex].wateredAt || 0) < s.plots[tile.plotIndex].plantedAt);
    if (dry) return { action: "tend", cropId, tileId: dry.id, label: "去澆水" };
    if (mine.length) return { action: "wait", cropId, tileId: mine[0].id, label: `等${crop.name}成熟` };
    return { action: "plant", cropId, tileId: null, label: `去種${crop.name}` };
  }
  function goFestivalCrop() {
    const festival = A.festivalStatus ? A.festivalStatus(current, Date.now()) : null; const goal = festival && festival.goals ? festival.goals.find((g) => g.id === "tomato") : null;
    const step = goal ? festivalCropStep(current, goal) : null; if (!step || step.action === "plant" || !farm()) { goFestivalField(); return; }
    closePanels(); if (farm().focusTile) farm().focusTile(step.tileId);
    if (step.action === "wait") { notify(`${(window.CROPS[step.cropId] || {}).name || "作物"}還在長，熟了再來收。`); return; }
    farm().setTool(step.action === "tend" ? "water" : "hand"); farm().clickTile(step.tileId);
  }
  function goFestivalGoal(id) {
    if (id === "tomato") { goFestivalCrop(); return; }
    if (id === "cook") { visitKitchen(); return; }
    if (id === "claim") { const r = A.completeFestival(current, Date.now()); notify(r.message); if (r.ok && farm() && farm().safeSaveNow) farm().safeSaveNow(); lastObjective = ""; refresh(current); return; }
    const neighbor = ["mayor", "elder", "merchant", "child"].map(npcTile).find(Boolean);
    if (neighbor && farm()) { closePanels(); farm().setTool("hand"); farm().clickTile(neighbor.id); }
  }
  function goNextFarmStep() {
    const now = Date.now(); const step = nextGuidance(current, now); if (!step || !farm()) return;
    /* R82 整合：舊麥種故事裡要去田裡的指示（缺小麥時的種、收、等）照一般田地流程走；只有做決定、交單、聽故事才交給故事處理，
       不然「去種小麥」會一直打開交單對話，玩家卡在原地。 */
    if (step.guidanceScope === "r81_story" && step.target !== "field" && window.StoryR76 && window.StoryR76.r81Go) { closePanels(); window.StoryR76.r81Go(current); return; }
    if (step.action === "deliver_heirloom" && window.DailyUI) { closePanels(); window.DailyUI.openHeirloom(); return; }
    /* R84B 第 1 項：手札「現在做」寫的是祖母手記那一步時，「帶我去」做的事跟祖母手記卡的主鈕一樣（在光裡澆水要拿水壺）。 */
    if (step.guidanceScope === "heirloom" && window.HeirloomUI && window.HeirloomUI.guide) { closePanels(); window.HeirloomUI.guide(current); return; }
    /* 灶台在農舍裡：cook／eat 帶的格子是野餐桌那格，鏡頭別往那邊帶，讓它跟著人走回農舍。 */
    if (step.tileId && farm().focusTile && step.action !== "cook" && step.action !== "eat") farm().focusTile(step.tileId);
    if (step.action === "harvest" && step.tileId) { closePanels(); farm().setTool("hand"); farm().clickTile(step.tileId); return; }
    if (step.action === "deliver") { const q = A.quests(current, Date.now()).find((row) => row.id === "c1_first_harvest"); if (q) goQuest(q); return; }
    if (step.action === "cook" || step.action === "eat") { visitKitchen(); return; }
    if (step.action === "explore") { visitSite("fishing_dock"); return; }
    /* R78B 第 4 項：東西齊了就去找發任務的人回報；還缺材料就把鏡頭帶到拿得到的地方。 */
    if (step.action === "report") { const q = A.quests(current, Date.now()).find((row) => row.id === step.questId); if (q) goQuest(q); return; }
    if (step.action === "gather" && step.tileId) { closePanels(); farm().setTool("clear"); farm().clickTile(step.tileId); return; }
    // R75 整合：折光與催熟直接在任務卡上完成；等光時把鏡頭帶到光要落下的那一格。
    const sunplay = window.FarmSunplay;
    if (step.action === "refract" && sunplay) {
      closePanels(); const result = sunplay.refract(current, step.plotIndex, now);
      if (!result.ok) { notify(step.text); return; }
      notify("光折過來了。第一次光裡收成後，點一格田再按「把光折到這裡」，就能決定光照哪裡。"); afterSunAction();
      if (sunplay.playBeam) sunplay.playBeam(current, result.from, result.to); /* 重畫地圖之後才放光束，免得被清掉 */
      return;
    }
    if (step.action === "ripen" && sunplay) {
      closePanels(); const result = sunplay.ripen(current, step.plotIndex, now);
      notify(result.ok ? "用掉 2 點陽光，這一格立刻成熟了，走過去收吧。" : step.text); if (result.ok) afterSunAction(); return;
    }
    if (step.action === "catch_sun") {
      closePanels();
      /* R84C 第 1 項：熟了留著等光時，任務卡的「看看這株」不替玩家按等光：鏡頭帶到那一格、選取它，田邊動作列寫秒數與收益，玩家在那裡按「等光再收」。 */
      const queuedNow = window.lightHarvestQueue ? window.lightHarvestQueue(current) : null, choiceNow = window.lightHarvestChoice ? window.lightHarvestChoice(current, step.plotIndex, now) : null;
      if (choiceNow && choiceNow.ok && !(queuedNow && queuedNow.plotIndex === step.plotIndex) && farm().selectTile && farm().selectTile(step.tileId)) return;
      const result = window.queueLightHarvest ? window.queueLightHarvest(current, step.plotIndex, now) : { ok: false };
      notify(result.ok ? result.choice.helpText : step.text); if (result.ok) afterSunAction(); return;
    }
    if (step.action === "wait") { closePanels(); notify(step.text); return; }
    const tiles = (current.map && current.map.tiles || []).filter((tile) => tile.plotIndex != null && tile.plotIndex < (window.activePlotCount ? window.activePlotCount(current) : 6));
    const target = (step.tileId && tiles.find((tile) => tile.id === step.tileId)) || (step.action === "tend" ? tiles.find((tile) => { const p = current.plots[tile.plotIndex]; return p && p.cropId && (p.wateredAt || 0) < p.plantedAt; }) : tiles.find((tile) => !current.plots[tile.plotIndex].cropId));
    if (!target) { notify(step.text); return; }
    closePanels(); farm().setTool(step.action === "tend" ? "water" : "hand"); if (step.action === "plant" && farm().selectSeed) farm().selectSeed(step.cropId || "wheat"); farm().clickTile(target.id);
  }
  function afterSunAction() { if (farm().safeSaveNow) farm().safeSaveNow(); lastObjective = ""; if (farm().refresh) farm().refresh(); }
  function claimQuest(q) {
    const target = npcTile(q.npcId);
    if (!target) return;
    const started = farm().travelAndDo(target.id, "use", () => {
      const result = A.claim(current, q.id, Date.now());
      if (result.ok) {
        window.FarmAudio?.play("order");
        if (window.refreshOrders) window.refreshOrders(current, Date.now());
        if (farm() && farm().enqueueResultFeedback) farm().enqueueResultFeedback(result);
        else if (farm() && farm().enqueueSettlement) {
          farm().enqueueSettlement(result.settlement);
          (result.milestones || []).forEach(farm().enqueueSettlement);
        }
        speak((window.NPCS[q.npcId] || {}).name || "鎮民", completionLine(q) + (result.dinnerLine ? " " + result.dinnerLine : ""));
        if (q.id === "c3_harvest_picnic") showPicnic();
        refresh(current);
      } else notify(result.message);
    });
    if (!started) notify("現在走不到那裡，先把路清出來。");
  }
  function completionLine(quest) {
    const id = typeof quest === "string" ? quest : quest.id;
    if (quest && Array.isArray(quest.completion) && quest.completion.length) return quest.completion.join(" ");
    const lines = {
      c1_homecoming: "門口總算有新苗了，這件我要親自登記。木料你先收著，等河邊的釣台修好，我們再坐下來聊。",
      c1_first_harvest: "把剛收的小麥帶去農舍灶台，烤張麥餅。灶我幫你試過了，火點得起來。",
      c1_first_meal: "這塊餅有你祖母的味道。……煙太大，眼睛癢啦。魚竿和剩下的木料拿去，河邊很久沒人坐了。",
      c2_fishing_dock: "踏板穩了。先挑個釣點，魚往外衝就鬆點線，游回來再快收。想看浮標也行，等它沉下去再提竿。",
      c2_river_basket: "魚還在跳，薄荷也香，這籃擺出去一定秒殺！木料我備好了，河邊再多放一張桌子，就能請大家來坐。",
      c2_picnic_table: "座位我來排，排座位跟擺攤一樣，我最會。你先去看看動物，接兩張訂單，野餐慢慢準備。",
      c3_good_neighbors: "雞有吃飽，客人的貨也有交，很好。桌邊就是少一點顏色，這些木料拿去弄小花園。",
      c3_garden: "我把花壓進本子了，我坐在上面壓的！現在還差你的點心跟魚，大家就可以坐下來吃飯了。",
      c3_harvest_picnic: "以前這裡好安靜喔，現在每個人都搶著帶東西來。這張合照要掛在你家，掛高一點，我才不會一直摸！",
    };
    return lines[id] || "下次有收穫，也記得來找我們。";
  }
  let pendingSpeak = null;
  let speakWaitTimer = 0;
  function placeDialogue(box, speaker) {
    if (!box || box.hidden || !speaker) return;
    // 實際量兩種擺法與說話者的交集，取遮得少的（同分時沿用中線規則），避免鏡頭動畫時機造成誤判。
    const r = speaker.getBoundingClientRect();
    const overlap = () => { const d = box.getBoundingClientRect(); return Math.max(0, Math.min(r.right, d.right) - Math.max(r.left, d.left)) * Math.max(0, Math.min(r.bottom, d.bottom) - Math.max(r.top, d.top)); };
    const speakerAboveMiddle = (r.top + r.bottom) / 2 < window.innerHeight / 2;
    const compact = window.innerHeight <= 600;
    const set = (top) => {
      if (compact) { box.classList.toggle("dialogue-compact-bottom", !top); box.classList.toggle("dialogue-compact-top", top); box.classList.remove("dialogue-flip-top"); }
      else { box.classList.remove("dialogue-compact-top", "dialogue-compact-bottom"); box.classList.toggle("dialogue-flip-top", top); }
    };
    set(!speakerAboveMiddle); const preferred = overlap();
    if (preferred === 0) return;
    set(speakerAboveMiddle); const other = overlap();
    if (other >= preferred) set(!speakerAboveMiddle);
    // 兩種擺法都還遮到（矮螢幕兩種 class 可能落在同一位置）：把鏡頭移到說話者，每段對話最多補一次。
    if (Math.min(other, preferred) > 0 && !box.dataset.refocused) {
      box.dataset.refocused = "1";
      const f = farm(); if (f && f.focusTile && speaker.dataset.tileId) f.focusTile(speaker.dataset.tileId);
    }
  }
  /* R79C 第 4 項：後續委託在地圖上開下方對話框時，先把排隊中與開著的這一種收掉，畫面上只留一個對話框。 */
  function hushSpeak() {
    clearInterval(speakWaitTimer); pendingSpeak = null;
    const box = el("worldDialogue"); if (box) box.hidden = true;
  }
  function speak(name, text) {
    const zone = el("toast-zone");
    /* R79C 第 4 項：鎮長一律叫「鎮長葛瑞」，頭像跟下方對話框同一張（戴禮帽那張）。 */
    if (/葛瑞/.test(name) && !/鎮長/.test(name)) name = "鎮長葛瑞";
    const speakBlocked = () => { const z = el("toast-zone"); return !!((z && z.children && z.children.length > 0) || document.querySelector(".side-panel.world-panel-open") || document.querySelector("#farmMenu:not([hidden])") || document.querySelector(".modal.show") || document.querySelector(".r76b-dialogue")); }; // R37：面板開著時對話延後，不蓋過玩家剛打開的面板
    if (speakBlocked()) {
      pendingSpeak = { name, text };
      clearInterval(speakWaitTimer);
      speakWaitTimer = setInterval(() => {
        if (speakBlocked()) return;
        clearInterval(speakWaitTimer);
        const pending = pendingSpeak; pendingSpeak = null;
        if (pending) speak(pending.name, pending.text);
      }, 200);
      return;
    }
    clearTimeout(dialogueTimer);
    let box = el("worldDialogue");
    if (!box) { box = document.createElement("div"); box.id = "worldDialogue"; box.className = "world-dialogue"; box.setAttribute("role", "status"); document.body.appendChild(box); }
    const portrait = /葛瑞/.test(name) ? 'content-r77/portrait-mayor' : /祖母/.test(name) ? 'r84/' + (/留|回來/.test(text)?'grandma-2':/等/.test(text)?'grandma-1':'grandma-0') : null;
    /* R80C 第 5 項：按鈕跟下方對話框同一套說法——這一種一次只有一句，所以主要鈕是「聽完了」（下方那一種的最後一句也是這個字），次要鈕「晚點再說」。 */
    box.innerHTML = `<button class="dialogue-close" aria-label="晚點再說" title="晚點再說">晚點再說</button>${portrait ? `<img class="dialogue-portrait" src="assets/generated/${portrait}.png${window.FARM_VERSION_QUERY || ''}" alt="${esc(name)}" width="64" height="64">` : ''}<b>${esc(name)}</b><p>${esc(text)}</p><button class="dialogue-continue">聽完了</button>`;
    box.hidden = false; delete box.dataset.refocused; box.classList.remove("dialogue-flip-top", "dialogue-compact-top", "dialogue-compact-bottom"); box.dataset.dialogueMode = window.innerHeight <= 600 ? "compact" : "standard"; try { const speaker = Array.from(document.querySelectorAll('[data-kind="npc"]')).find((n) => { const fn = ((window.NPCS || {})[n.dataset.npc] || {}).name || ""; return fn && (fn === name || fn.includes(name) || name.includes(fn) || fn.endsWith(name)); }); if (speaker) { const sr = speaker.getBoundingClientRect(), dr = box.getBoundingClientRect(); const hit = Math.max(0, Math.min(sr.right, dr.right) - Math.max(sr.left, dr.left)) * Math.max(0, Math.min(sr.bottom, dr.bottom) - Math.max(sr.top, dr.top)); const outside = sr.top < 0 || sr.bottom > window.innerHeight || sr.left < 0 || sr.right > window.innerWidth; placeDialogue(box, speaker); if (hit > 0 || outside) { const f = farm(); if (f && f.focusTile && speaker.dataset.tileId) f.focusTile(speaker.dataset.tileId); } const trackUntil = performance.now() + 1400; const track = () => { if (box.hidden) return; const node = document.querySelector('[data-kind="npc"][data-tile-id="' + speaker.dataset.tileId + '"]'); placeDialogue(box, node); if (performance.now() < trackUntil) requestAnimationFrame(track); }; requestAnimationFrame(track); } else if (window.innerHeight <= 600) box.classList.add("dialogue-compact-top"); } catch (e) {}
    box.querySelector(".dialogue-close").onclick = () => { box.hidden = true; };
    box.querySelector(".dialogue-continue").onclick = () => { box.hidden = true; };
    // R79：toast 移到對話框上方（CSS 依此變數讓位）
    const top = box.getBoundingClientRect().top;
    if (top > 0) document.documentElement.style.setProperty("--world-dialogue-top-gap", Math.round(window.innerHeight - top + 8) + "px");
    dialogueTimer = setTimeout(() => { box.hidden = true; }, 10000);
  }
  function modal(title, body) {
    closePanels();
    stopFishing();
    let box = el("worldModal");
    if (!box) { box = document.createElement("div"); box.id = "worldModal"; box.className = "modal world-modal"; box.setAttribute("aria-labelledby", "worldModalTitle"); document.body.appendChild(box); }
    delete box.dataset.practice;
    delete box.dataset.contentView;
    delete box.dataset.fishingState;
    box.classList.remove("content-r1");
    disposeResidentPoseScenes(box);
    box.innerHTML = `<div class="modal-card"><button class="world-modal-close" aria-label="關閉" title="關閉" style="font-size:14px;padding:0;white-space:nowrap">關閉</button><h2 id="worldModalTitle">${esc(title)}</h2><div class="modal-body">${body}</div></div>`;
    prepareResidentPoses(box);
    if (title === "籃底有祖母留下的便箋") {
      const hero = document.createElement("div"); hero.className = "sun-welcome";
      hero.innerHTML = '<img class="sun-welcome-scene" src="assets/generated/r49/welcome-px-512.png?v=content-r96-20261227-1" srcset="assets/generated/r49/welcome-px-512.png?v=content-r96-20261227-1 1x, assets/generated/r49/welcome-px-1024.png?v=content-r96-20261227-1 2x" alt="陽光落在餐籃、紅格餐布與祖母的便箋上" width="384" height="192"><img class="sun-portrait" src="assets/generated/r84/grandma-0.png?v=content-r96-20261227-1" alt="留下便箋的祖母" width="96" height="96">';
      box.querySelector(".modal-card").prepend(hero);
      const titlebar=document.createElement('div');titlebar.className='sun-titlebar';
      const heading=box.querySelector('h2'),close=box.querySelector('.world-modal-close');
      heading.before(titlebar);titlebar.append(heading,close);
      /* R81C 第 1 項：便箋留一個具體的謎——籃底那包藍布舊麥種是誰的（餐籃送到鎮長葛瑞手上時揭開）。 */
      const mystery = window.StoryR76 && window.StoryR76.R81_MYSTERY, modalBody = box.querySelector(".modal-body");
      if (mystery && modalBody) { const p = document.createElement("p"); p.className = "r81c-mystery"; p.dataset.r81cMystery = ""; p.textContent = mystery; const first = modalBody.querySelector("button"); if (first) modalBody.insertBefore(p, first); else modalBody.appendChild(p); }
    }
    box.querySelector(".world-modal-close").onclick = () => { stopFishing(); disposeResidentPoseScenes(box); farm().closeModal("worldModal"); };
    farm().openModal("worldModal", ".world-modal-close");
    return box;
  }
  function visitSite(id) {
    const site = sites[id]; if (!site || !farm()) return;
    const started = farm().travelAndDo(siteTileId(id), "collect", () => {
      if (id === "fishing_dock" && A.projects(current).find((p) => p.id === id).restored) openFishing();
      else if (id === "picnic_table" && A.projects(current).find((p) => p.id === id).restored) openKitchen();
      else if (id === "garden" && A.summary(current, Date.now()).complete) openGuestbook();
      else openProjects(id);
    });
    if (!started) notify("等這段路走完，再靠近這裡。");
  }
  function openProjects(selectedId) {
    const projects = A.projects(current);
    const selected = selectedId ? projects.filter((p) => p.id === selectedId) : projects;
    const box = modal("河畔復興", selected.map((p) => `<div class="project-row" data-project="${p.id}"><h3>${esc(p.name)}</h3><p class="project-desc">${esc(p.description)}</p>
      <div class="project-cost">${costText(p.requirements)}</div>
      ${p.restored ? `<span>已修復</span>${p.id === "garden" ? "<p class='project-desc'>河畔壓花已收進紀念冊。</p>" : ""}` : `<button data-restore="${p.id}" ${p.canRestore ? "" : "disabled"}>${p.status === "locked" ? "先完成鎮民任務" : p.canRestore ? "走過去修復" : "材料未齊"}</button>`}</div>`).join(""));
    box.querySelectorAll("[data-restore]").forEach((b) => { b.onclick = () => {
      farm().closeModal("worldModal");
      const started = farm().travelAndDo(siteTileId(b.dataset.restore), "hoe", () => {
        const r = A.restore(current, b.dataset.restore, Date.now()); notify(r.message); refresh(current); lastSites = ""; farm().paintMap();
      });
      if (!started) notify("先停下腳步，再開始修復。");
    }; });
  }
  function visitKitchen() {
    const target = homeDoorTile();
    if (!farm().travelAndDo(target.id, "collect", openKitchen)) notify("先走完這段路，再回農舍。");
  }
  function visitAnimals() {
    const animal = current.animals[0];
    if (!animal) { notify("先在雞舍迎接一隻動物。"); return; }
    const home = current.buildings.find((b) => b.id === animal.homeId);
    if (!home || !farm().travelAndDo(home.tileId, "collect", () => {
      const box = modal("照顧農場的夥伴", `<p class="project-desc">${esc((window.ANIMALS[animal.type] || {}).name || "動物")}在雞舍前等你。餵食、添水和梳理，都會留下照護紀錄。</p><div class="recipe-row"><button data-care="feed">餵食</button> <button data-care="water">添水</button> <button data-care="groom">梳理</button></div>`);
      box.querySelectorAll("[data-care]").forEach((b) => { b.onclick = () => { farm().closeModal("worldModal"); farm().careAnimal(animal.id, b.dataset.care); }; });
    })) notify("先走完這段路，再到雞舍。");
  }
  function openKitchen() {
    const recipes = A.recipes(current);
    const box = modal("農舍灶台", `<p class="project-desc">做好的料理會留在餐籃裡。</p><button id="kitchenNeighbors">裝一份鄰居餐籃</button>` + recipes.map((r) => `<div class="recipe-row" data-recipe="${r.id}"><h3> ${esc(r.name)} <small>餐籃 ${r.quantity}</small></h3><p class="project-desc">${esc(r.description)}</p><p class="r59-recipe-status">${r.unlocked ? "已學會" : esc(r.unlockText || "尚未學會")}</p><div class="project-cost">${costText(r.requirements)}</div>${r.effect ? `<p class="project-desc r58-buff"><b>效果：</b>${esc(String(r.effect.summary).replace(/。$/, ""))}・家常 ${esc(r.effect.durationText)}</p>` : `<p class="project-desc"><b>分享：</b>送給${esc(r.share.who)}，${esc(r.share.reward)}。</p>`}<button data-cook="${r.id}" ${r.canCook ? "" : "disabled"}>${r.unlocked ? r.canCook ? "做一份" : `做一份・${costText(r.requirements.filter((need) => !need.complete))}` : "尚未學會"}</button>${r.effect && r.quantity > 0 ? `<button data-eat="${r.id}">享用一份・${esc(r.effect.label)}・${esc(r.effect.durationText)}</button>` : ""}</div>`).join(""));
    box.querySelector("#kitchenNeighbors").onclick = () => window.ContentR1.openNeighbors(current);
    window.FarmSkillsU3?.mountKitchen(box,current);
    box.querySelectorAll("[data-cook]").forEach((b) => { b.onclick = () => {
      farm().closeModal("worldModal");
      const target = homeDoorTile();
      if (!farm().travelAndDo(target.id, "collect", () => { const r = A.cook(current, b.dataset.cook, Date.now()); if (r.ok) { window.FarmAudio?.play("sizzle"); window.FarmAudio?.play("meal_done", {delay: .75}); } notify(r.message); refresh(current); openKitchen(); })) notify("先走完這段路，再烹調。");
    }; });
    box.querySelectorAll("[data-eat]").forEach((b) => { b.onclick = () => {
      farm().closeModal("worldModal");
      const target = homeDoorTile();
      if (!farm().travelAndDo(target.id, "collect", () => { const r = A.eatMeal(current, b.dataset.eat, Date.now()); if (r.ok) window.FarmAudio?.play("dish"); notify(r.message); if (r.ok && farm() && farm().safeSaveNow) farm().safeSaveNow(); refresh(current); openKitchen(); })) notify("先走完這段路，再享用。");
    }; });
  }
  function openMarket() {
    const items = Object.entries(current.storage.items).filter(([, qty]) => qty > 0).map(([id, qty]) => ({ id, qty, quality: false }))
      .concat(Object.entries(current.storage.quality || {}).filter(([, qty]) => qty > 0).map(([id, qty]) => ({ id, qty, quality: true })));
    const q = A.summary(current, Date.now()).currentQuest;
    const needs = (q && q.requirements) || [];
    const box = modal("蘿拉的市集", `<button type="button" data-paws-market style="display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:48px;margin:6px 0 12px;padding:6px 10px;border:2px solid #174c37;border-radius:12px;color:#fffbea;background:#186548;font:700 15px/1.4 system-ui;cursor:pointer"><img src="assets/generated/r89/basket-32.png" width="28" height="28" alt="">送飯給動物救援隊</button><p class="project-desc">先留好鎮民要的物品。缺建材時，也可以用收成換木料和石材。</p>
      ${items.map(({ id, qty, quality }) => {
        const def = window.getItemDef(id), reserved = needs.filter((r) => r.id === id).reduce((n, r) => n + r.required, 0);
        const sale = Math.max(0, qty - (quality ? 0 : reserved));
        return `<div class="recipe-row ${quality ? "r72a-quality-stock" : ""}"><h3>${ico(quality ? "sparkle" : def && def.icon)} ${quality ? "優質" : ""}${esc(def ? def.name : id)}・${qty} 份</h3><p class="project-desc">${quality ? "交訂單可按優質比例加價。" : reserved ? `替目前委託保留 ${reserved} 份。` : "這批沒有要留給鄰居的。"}</p>${quality ? "" : `<button data-sell="${esc(id)}" ${sale > 0 ? "" : "disabled"}>出售多餘 ${sale} 份</button>`}</div>`;
      }).join("") || '<p class="project-desc">籃子是空的。下一批作物收好再來。</p>'}
      <div class="recipe-row"><h3>建材行</h3><div id="worldMaterialQty" role="group" aria-label="購買數量">
        <span>數量</span>
        <button type="button" data-quantity="1" aria-pressed="true">1 份</button>
        <button type="button" data-quantity="5" aria-pressed="false">5 份</button>
        <button type="button" data-quantity="10" aria-pressed="false">10 份</button>
      </div><button data-buy-material="wood">木料 1 份・6 金</button> <button data-buy-material="stone">石材 1 份・8 金</button></div>`);
    const atMarket = (effect) => {
      farm().closeModal("worldModal");
      const tile = current.map.tiles.find((t) => t.structureId === "shop");
      if (!farm().travelAndDo(tile.id, "collect", () => { effect(); refresh(current); openMarket(); })) notify("先走完這段路，再交易。");
    };
    box.querySelectorAll("[data-sell]").forEach((b) => { b.onclick = () => atMarket(() => {
      const id = b.dataset.sell, active = A.summary(current, Date.now()).currentQuest;
      const reserved = ((active && active.requirements) || []).filter((r) => r.id === id).reduce((n, r) => n + r.required, 0);
      const qty = Math.max(0, (current.storage.items[id] || 0) - reserved);
      const r = window.sellItem(current, id, qty, Date.now()); if (r.coins) window.FarmAudio?.play("coin"); notify(r.coins ? `交易完成，收到 ${r.coins} 金。` : "先把這些留給鎮民。");
    }); });
    let count = 1;
    const quantities = box.querySelectorAll("#worldMaterialQty [data-quantity]");
    const materials = box.querySelectorAll("[data-buy-material]");
    quantities.forEach((choice) => {
      choice.onclick = () => {
        count = Number(choice.dataset.quantity);
        quantities.forEach(b => b.setAttribute("aria-pressed", String(b === choice)));
        materials.forEach(b => {
          const wood = b.dataset.buyMaterial === "wood";
          b.textContent = (wood ? "木料 " : "石材 ") + count + " 份・" + (count * (wood ? 6 : 8)) + " 金";
        });
      };
    });
    materials.forEach(b => {
      b.onclick = () => {
        const quantity = count;
        atMarket(() => {
          const r = A.buyMaterial(current, b.dataset.buyMaterial, quantity, Date.now());
          notify(r.message);
        });
      };
    });
  }
  function openSeedBag() {
    const crops = Object.values(window.CROPS);
    const box = modal("種子袋", `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${crops.map((crop) => `<button class="btn ghost" data-world-seed="${crop.id}" ${window.isCropUnlocked(current, crop.id) ? "" : "disabled"} style="min-height:80px;padding:6px;white-space:normal"><span class="ui-icon i-crop-${crop.id.replace(/_/g, "-")}" aria-hidden="true"></span><br>${esc(crop.name)}<br><small>${window.isCropUnlocked(current, crop.id) ? `${crop.seedCost} 金` : `Lv ${crop.unlockLevel}`}</small></button>`).join("")}</div>`);
    box.querySelectorAll("[data-world-seed]").forEach((b) => { b.onclick = () => { farm().selectSeed(b.dataset.worldSeed); farm().closeModal("worldModal"); }; });
  }
  function stopFishing() { if (window.ContentR1) window.ContentR1.stopFishing(); }
  function arrangePicnic(s) {
    if (!s.adventure.claimed.c3_harvest_picnic) return;
    const mayorAt = () => { const t = s.map.tiles.find((x) => x.npc === "mayor"); return t ? t.id : ""; }, before = mayorAt();
    window.configureWorld(s);
    /* 1.2.1：大家換到野餐桌旁邊坐下時，原本那一格的「交談」鈕要跟著收掉，不然按了沒人回。 */
    if (before !== mayorAt() && farm() && farm().renderSceneActions) farm().renderSceneActions();
  }
  function showPicnic() {
    arrangePicnic(current);
    const box = modal("這次，大家都回來了", '<p class="project-desc">午後，鎮長葛瑞收起了告示，蘿拉帶來餐籃，老農班伯讓雞舍安靜下來。圖圖把壓好的小花放在桌邊。</p><p class="project-desc">你種的麥子、河裡的魚和溪邊的薄荷，現在都成了大家的第一頓野餐。</p><button class="btn buy" id="worldPicnicGo">到河畔找大家</button>');
    box.querySelector("#worldPicnicGo").onclick = () => { farm().closeModal("worldModal"); farm().setTool("hand"); farm().clickTile("t10_9"); };
  }
  function openGuestbook() {
    const box = modal("河畔留言本", `<p class="project-desc">鎮民留了張合照。也替這座農場寫下一句話吧。</p><label class="project-desc" for="worldNote">留給下一個收穫日</label><input id="worldNote" maxlength="100" value="${esc(current.adventure.note || "")}" style="display:block;width:100%;padding:12px;margin:12px 0;border:1px solid #b7cdb9;border-radius:4px"><button class="btn buy" id="worldNoteSave">留下這句話</button>`);
    box.querySelector("#worldNoteSave").onclick = () => { current.adventure.note = box.querySelector("#worldNote").value.trim().slice(0, 100); farm().safeSaveNow(); farm().closeModal("worldModal"); notify("留言留在花園裡了。"); };
  }
  function openFishing() {
    if(!window.FarmSkillsU3?.openFishing(current))window.ContentR1.openFishing(current);
  }
  function paintWorld(s, tileSize, t) {
    current = s;
    const world = el("mapWorld"); if (!world || !window.Atlas.isReady()) return;
    paintFringe(s, tileSize, world);
    const projects = A.projects(s);
    const sig = `${tileSize}|` + projects.map((p) => p.status + "@" + siteTileId(p.id)).join("|");
    if (sig !== lastSites || !world.querySelector(".world-site")) {
      lastSites = sig;
      world.querySelectorAll(".world-site").forEach((node) => node.remove());
      projects.forEach((p) => {
        const spec = sites[p.id], tile = window.getTileById(s, siteTileId(p.id));
        const frame = spec.sheet === "world_projects" ? spec.frame + (p.restored ? "_repaired" : "_broken") : spec.frame;
        const f = window.Atlas.getFrame(spec.sheet, frame); if (!f || !tile) return;
        const b = document.createElement("button"); b.type = "button"; b.className = "world-site" + (p.restored ? "" : " unrestored");
        b.dataset.kind = "world-project"; b.dataset.projectId = p.id; b.dataset.tileId = tile.id; b.dataset.restored = String(p.restored);
        b.dataset.sheet = spec.sheet; b.dataset.frame = frame;
        if (spec.sheet === "world_projects") b.classList.add("purpose-built");
        const w = tileSize * spec.width, h = w * f.h / f.w, baseline = (tile.y + .85 + (spec.visualYOffset || 0)) * tileSize;
        const anchor = f.anchor || [.5, 1];
        b.style.cssText = `left:${(tile.x + .5) * tileSize - w * anchor[0]}px;top:${baseline - h * anchor[1]}px;width:${w}px;height:${h}px;z-index:${Math.round(baseline)};`;
        Object.assign(b.style, window.Atlas.frameStyleFor(spec.sheet, frame, w, h));
        b.setAttribute("aria-label", p.name + (p.restored ? "，使用" : "，修復計畫"));
        b.innerHTML = `<span class="world-site-label">${esc(p.name)}${p.restored ? "・已修好" : "・待修"}</span>${p.restored ? `<span class="r65b-site-done" aria-hidden="true">${ico("check")}</span>` : ""}${p.canRestore ? '<span class="world-marker"></span>' : ""}`;
        b.onclick = (event) => { event.stopPropagation(); visitSite(p.id); }; world.appendChild(b);
      });
    }
    paintMinimap(s, tileSize);
    if(window.ContentR6)window.ContentR6.paintWorld(s,tileSize);
    paintFestivalScene(s, tileSize, world, t);
    paintR66WorldEvent(s, tileSize, world, t);
    document.querySelectorAll('.farm-gathering .meal-layout').forEach(layout=>{if(!layout.querySelector('.reserved-table'))ensureResidentPoseScene(layout);});
    syncWorldHitTargets();
    const location = s.player.x >= 17 ? "東林・溪畔採集地" : s.player.y >= 9 ? "河畔・復興計畫" : "陽光農場・祖母的田";
    const locationLabel = el("worldLocation");
    const locationSource = window.PlayLocale?.sourceText(locationLabel) ?? locationLabel.textContent;
    if (locationSource !== location) locationLabel.textContent = location;
  }
  function paintFestivalScene(s, size, world, now) {
    world.querySelectorAll(".r63a-festival-scene").forEach((node) => node.remove());
    const scene = A.festivalScene ? A.festivalScene(s, now) : { active: false };
    world.dataset.r63aFestival = scene.active ? "active" : "inactive";
    if (!scene.active) {
      const settlement = A.takeFestivalSettlement ? A.takeFestivalSettlement(s, now) : null;
      if (settlement) {
        const nextMinutes = Math.ceil(Math.max(0, settlement.nextAt - now) / 60000);
        modal("收穫祭小結算", `<p class="r64a-settlement-score">完成 ${settlement.goalsCompleted}/3 項・作物評比 ${settlement.stars ? settlement.stars + " 顆星" : "未參加"}</p><ul>${settlement.rewards.map((row) => `<li>${esc(row)}</li>`).join("")}</ul><p class="project-desc">下一場約在 ${nextMinutes} 分鐘後開始。</p>`);
        if (farm() && farm().safeSaveNow) farm().safeSaveNow();
      }
      return;
    }
    const tileOf = (id) => window.getTileById(s, id);
    // R63 整合：布置改用像素圖（長桌沿用宴席桌素材），不用表情符號。
    const art = { bunting: ["assets/generated/content-r70/bunting.png", 2.6], lanterns: ["assets/generated/content-r70/lantern-post.png", .9], long_table: ["assets/generated/content-r10/table.png", 1.7] };
    scene.decorations.forEach((item) => { const tile = tileOf(item.tileId); if (!tile) return; const [src, w] = art[item.id] || [null, 1]; const node = document.createElement(src ? "img" : "span"); node.className = "r63a-festival-scene r63a-festival-decoration"; node.dataset.festivalDecoration = item.id; if (src) { node.src = src + "?v=content-r96-20261227-1"; node.alt = item.name; node.draggable = false; } else node.textContent = item.name; node.setAttribute("aria-label", item.name); node.style.cssText = `left:${(tile.x + .5) * size}px;top:${(tile.y + .95) * size}px;width:${Math.round(w * size)}px;z-index:${Math.round((tile.y + 1) * size) - 1};`; world.appendChild(node); });
    // 鄰居留在原位（仍可交談完成「跟鄰居說話」），頭上冒出祭典招呼。
    scene.neighbors.forEach((item) => { const tile = (s.map.tiles || []).find((tl) => tl.npc === item.id); if (!tile) return; const node = document.createElement("span"); node.className = "r63a-festival-scene r63a-festival-cheer"; node.dataset.festivalNeighbor = item.id; node.textContent = ({ mayor: "祭典開始囉！", elder: "新麥，來吃啦！", merchant: "攤位擺好囉！", child: "彩旗！快來看！" })[item.id] || "收穫祭快樂"; node.setAttribute("aria-label", `${item.name}在收穫祭打招呼`); node.style.cssText = `left:${(tile.x + .5) * size}px;top:${(tile.y - .55) * size}px;z-index:${Math.round((tile.y + 2) * size)};`; world.appendChild(node); });
    const stallTile = tileOf(scene.stall.tileId); if (!stallTile) return;
    const stall = document.createElement("button"); stall.type = "button"; stall.className = "r63a-festival-scene r63a-festival-stall"; stall.dataset.festivalStall = scene.stall.id; stall.dataset.tileId = scene.stall.tileId; stall.innerHTML = `<img src="assets/generated/content-r70/festival-stall.png?v=content-r96-20261227-1" alt="" draggable="false"><b>${esc(scene.stall.name)}</b>`; stall.setAttribute("aria-label", "查看收穫祭三個目標與獎勵，參加作物評比"); stall.style.cssText = `left:${(stallTile.x + .5) * size}px;top:${(stallTile.y + .05) * size}px;z-index:${Math.round((stallTile.y + 1) * size)};`;
    // R73B（第 5 項）：抽出攤位視窗開啟函式，結算「回到攤位」時可重新開啟同一視窗。
    function openFestivalStallPanel() {
      const live = A.festivalScene(s, Date.now());
      if (!live.active || !live.stall) { notify("這一場收穫祭已經結束，布置也收起來了。"); refresh(s); return; }
      const goalText = live.stall.goals.map((goal) => `<li>${goal.complete ? ico("check") : ico("hourglass")} ${esc(goal.name)} ${goal.current}/${goal.required}</li>`).join("");
      const entries = A.festivalEntries(s, Date.now());
      const judgedBreakdown = live.stall.judging ? (window.StoryR76 && window.StoryR76.festivalBreakdown ? window.StoryR76.festivalBreakdown(live.stall.judging) : null) : null;
      const entryHtml = live.stall.judging ? `<p class="r64a-judged">本場已評比：${live.stall.judging.stars} 顆星・總分 ${judgedBreakdown ? judgedBreakdown.total : (live.stall.judging.totalScore || 0)}／5・${esc(live.stall.judging.rewardText)}</p>${live.stall.judging.stallReputation ? `<p class="r77c-stall-reputation" data-r77c-stall-reputation>${esc(live.stall.judging.stallReputation.text)}</p>` : ""}${judgedBreakdown ? `<ul class="r76b-judge-breakdown" data-r76b-judged-breakdown>${judgedBreakdown.rows.map((row) => `<li>${row.got ? ico("check") : "沒得分"} ${esc(row.label)}</li>`).join("")}</ul>` : ""}` : entries.length ? `<fieldset class="r64a-festival-entry"><legend>選三樣作物或料理</legend>${entries.map((row) => `<button type="button" data-festival-entry="${esc(row.id)}" aria-pressed="false"><span aria-hidden="true">${ico(row.icon)}</span>${esc(row.name)} <small>${row.quantity} 份</small></button>`).join("")}</fieldset><p class="project-desc">種類多樣、有當季作物又有料理，星等會更高。</p><button type="button" id="festivalJudge" disabled>參加作物評比（已選 0/3）</button>` : '<p class="project-desc">背包裡還沒有可參賽的作物或料理。</p>';
      const box = modal("祭典攤位", `<p class="project-desc">本場有 10 分鐘。完成三個現場目標，也別忘了每場一次的作物評比。</p><ul class="r63a-stall-goals">${goalText}</ul><p class="project-desc"><b>獎勵：</b>${esc(live.stall.rewardText)}</p><button type="button" id="festivalStallR72">擺攤叫賣</button>${entryHtml}`);
      const stallR72Button = box.querySelector("#festivalStallR72"); if (stallR72Button && window.FestivalStallR72) stallR72Button.onclick = () => window.FestivalStallR72.open(s, { notify, save: () => { if (farm() && farm().safeSaveNow) farm().safeSaveNow(); }, onStart: () => { if (farm() && farm().closeModal) farm().closeModal("worldModal"); }, onReturnToStall: () => openFestivalStallPanel(), onClose: () => refresh(s) });
      const picked = [];
      box.querySelectorAll("[data-festival-entry]").forEach((button) => { button.onclick = () => { const id = button.dataset.festivalEntry; const index = picked.indexOf(id); if (index >= 0) picked.splice(index, 1); else if (picked.length < 3) picked.push(id); button.setAttribute("aria-pressed", String(picked.includes(id))); const submit = box.querySelector("#festivalJudge"); submit.disabled = picked.length !== 3; submit.textContent = `參加作物評比（已選 ${picked.length}/3）`; }; });
      const submit = box.querySelector("#festivalJudge"); if (submit) submit.onclick = () => { const result = A.judgeFestivalEntry(s, picked, Date.now()); if (result.ok && farm() && farm().safeSaveNow) farm().safeSaveNow(); const breakdown = result.ok && window.StoryR76 && window.StoryR76.festivalBreakdown ? window.StoryR76.festivalBreakdown(result) : null; const breakdownHtml = breakdown ? `<p class="r76b-judge-total" data-r76b-judge-total>總分 ${breakdown.total}／${breakdown.max}・${esc(breakdown.thresholdText)}</p><ul class="r76b-judge-breakdown" data-r76b-judge-breakdown>${breakdown.rows.map((row) => `<li>${row.got ? ico("check") : "沒得分"} ${esc(row.label)}</li>`).join("")}</ul>` : ""; const detail = result.ok ? `${breakdownHtml}${result.stallReputation ? `<p class="r77c-stall-reputation" data-r77c-stall-reputation>${esc(result.stallReputation.text)}</p>` : ""}<ul>${result.details.map((row) => `<li><b>${esc(row.name)}</b>：${esc(row.sources.length ? row.sources.join("、") : "本次沒有加分")}</li>`).join("")}</ul><p><b>下次提示：</b>${esc(result.tip)}</p><p><b>獎勵：</b>${esc(result.rewardText)}</p>` : ""; modal("作物評比結果", `<img class="r70-judge-art" src="assets/generated/content-r70/judge-table.png?v=content-r96-20261227-1" alt="作物評比桌" draggable="false"><p class="r64a-stars" aria-label="${result.ok ? result.stars : 0} 顆星">${result.ok && result.stars ? ico("sparkle").repeat(result.stars) : "0 顆星"}</p><p>${esc(result.message)}</p>${detail}`); refresh(s); };
    }
    stall.onclick = (event) => { event.stopPropagation(); openFestivalStallPanel(); };
    world.appendChild(stall);
  }
  function paintR66WorldEvent(s, size, world, now) {
    world.querySelectorAll(".r66a-world-event").forEach((node) => node.remove());
    world.querySelectorAll("[data-event-shift]").forEach(plate => {
      plate.style.removeProperty("translate"); delete plate.dataset.eventShift;
    });
    const active = A.worldEventObject ? A.worldEventObject(s, now) : null; if (!active) return;
    const tile = window.getTileById(s, active.tileId); if (!tile) return;
    const button = document.createElement("button"); button.type = "button"; button.className = "r66a-world-event"; button.dataset.r66aWorldEvent = active.id; button.dataset.tileId = active.tileId;
    button.innerHTML = `<span aria-hidden="true">${ico(active.id === "crow_steal" ? "crow" : "chick")}</span><b>${esc(active.label)}</b>`; button.setAttribute("aria-label", `${active.label}，點一下處理`); button.style.cssText = `left:${(tile.x + .5) * size}px;top:${(tile.y + .3) * size}px;z-index:${Math.round((tile.y + 1) * size)};`;
    button.onclick = (event) => { event.stopPropagation(); const live = A.worldEventObject(s, Date.now()); if (!live) { notify("這件小事已經結束了。"); refresh(s); return; } const panel = modal(live.name, `<p>${esc(live.dialogue)}</p><p class="project-desc">剩 ${Math.max(1, Math.ceil(live.remainingMs / 1000))} 秒</p><div class="r66a-event-options">${live.options.map((option) => `<button type="button" data-r66a-event-choice="${esc(option.id)}" ${option.available ? "" : "disabled"}>${esc(option.label)}<small>${esc(option.available ? option.resultText : option.unavailableReason)}</small></button>`).join("")}</div>`); panel.querySelectorAll("[data-r66a-event-choice]").forEach((choice) => { choice.onclick = () => { const result = A.resolveRandomEvent(s, choice.dataset.r66aEventChoice, Date.now()); notify(result.message); if (result.ok && farm() && farm().safeSaveNow) farm().safeSaveNow(); farm().closeModal("worldModal"); refresh(s); }; }); }; /* 要用 closeModal：直接把視窗拿掉，後面的農場會一直鎖著，什麼都按不了 */
    world.appendChild(button);
    // Event badges mount after NPCs. Offset only their names, keeping both tap targets on the original tile.
    const badge = button.getBoundingClientRect();
    const plates = [...world.querySelectorAll(".npc-nameplate,.npc-footname")];
    const overlap = (a,b) => a.left < b.right+4 && a.right > b.left-4 && a.top < b.bottom+4 && a.bottom > b.top-4;
    const scale = world.offsetWidth ? world.getBoundingClientRect().width/world.offsetWidth : 1;
    for (const plate of plates) {
      const rect = plate.getBoundingClientRect();
      if (!rect.width || !overlap(rect,badge)) continue;
      const sides = [[badge.right+8-rect.left,0],[badge.left-8-rect.right,0]];
      const above = [0,badge.top-8-rect.bottom];
      const shifts = plate.classList.contains("npc-footname") ? [...sides,above] : [above,...sides];
      for (const [dx,dy] of shifts) {
        const target={left:rect.left+dx,right:rect.right+dx,top:rect.top+dy,bottom:rect.bottom+dy};
        if (target.left<0 || target.right>innerWidth || target.top<0 || target.bottom>innerHeight) continue;
        if (plates.some(other=>other!==plate && overlap(target,other.getBoundingClientRect()))) continue;
        plate.style.translate = Math.round(dx/(scale||1))+"px "+Math.round(dy/(scale||1))+"px";
        plate.dataset.eventShift="1";
        break;
      }
    }
  }
  function paintFringe(s, size, world) {
    const sig = `${size}|${s.map.width}|${s.map.height}`;
    if (sig === lastFringe) return;
    lastFringe = sig;
    let layer = el("worldFringe");
    if (!layer) { layer = document.createElement("div"); layer.id = "worldFringe"; layer.setAttribute("aria-hidden", "true"); world.prepend(layer); }
    layer.innerHTML = "";
    for (let y = -6; y < s.map.height + 6; y++) for (let x = -6; x < s.map.width + 6; x++) {
      if (x >= 0 && x < s.map.width && y >= 0 && y < s.map.height) continue;
      const node = document.createElement("div"); node.className = "world-fringe-tile";
      node.style.cssText = `left:${x * size}px;top:${y * size}px;width:${size}px;height:${size}px;`;
      const frame = "grass_center_0" + (1 + Math.abs((x * 13 + y * 17) % 4));
      Object.assign(node.style, window.Atlas.frameStyleFor("terrain", frame, size, size));
      layer.appendChild(node);
    }
  }
  // Camera-clipped scenery remains visible but cannot receive focus or taps.
  // The project menu / quest route remains available to walk into view.
  function syncWorldHitTargets() {
    const modalOpen=!!document.querySelector('.modal.show');
    const overlays = [...document.querySelectorAll("#farmDock, #farmMenu, .tool-bar, .side-tabs, .world-minimap, #questDock, .toolbar, .seed-hud, .scene-action-bar, .world-dialogue, .world-panel-open .side-body, #mobileControls button")]
      .filter((node) => !node.hidden && getComputedStyle(node).display !== "none" && getComputedStyle(node).visibility !== "hidden")
      .map((node) => node.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    document.querySelectorAll(".world-site").forEach((button) => {
      const r = button.getBoundingClientRect();
      button.disabled = modalOpen || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight
        || overlays.some((o) => Math.min(r.right, o.right) > Math.max(r.left, o.left) && Math.min(r.bottom, o.bottom) > Math.max(r.top, o.top));
    });
  }
  // 縮圖沿用地圖圖集，地物與人物都取自遊戲素材。
  const miniImages = new Map();
  function paintMinimap(s, size) {
    const button = el("worldMinimap"); if (!button || !button.getClientRects().length) return;
    const canvas = button.querySelector("canvas"), ctx = canvas.getContext("2d"); if (!ctx) return;
    function stamp(url, x, y, side, frame) {
      if (!url) return;
      let img = miniImages.get(url);
      if (!img) {
        img = new Image(); miniImages.set(url, img); img.src = url;
      }
      if (!img.complete || !img.naturalWidth) return;
      const f = frame || {x:0, y:0, w:img.naturalWidth, h:img.naturalHeight};
      ctx.drawImage(img, f.x, f.y, f.w, f.h, x*10 + 5 - side/2, y*10 + 5 - side/2, side, side);
    }
    const terrain = { grass:"grass_center_01", soil:"soil_dry_c", path:"path_c", water:"water_c" };
    const frames = {}, scene = el("mapScene");
    ctx.clearRect(0, 0, 220, 120);
    const width = scene.clientWidth, height = scene.clientHeight;
    for (const tile of s.map.tiles) {
      const f = frames[tile.terrain] ||= window.Atlas.getFrame("terrain", terrain[tile.terrain] || terrain.grass);
      const x = tile.x * size + s.camera.x, y = tile.y * size + s.camera.y;
      const visible = x + size > 0 && y + size > 0 && x < width && y < height;
      ctx.globalAlpha = tile.region === "east" && !s.flags.bridgeRepaired ? .45 : visible ? 1 : .72;
      if (f) stamp(f.image, tile.x, tile.y, 10, f);
    }
    ctx.globalAlpha = 1;
    for (const tile of s.map.tiles) {
      if (tile.npc || tile.structureId) stamp(window.FarmIcon.src(tile.npc ? "flag" : "signpost"), tile.x, tile.y, 12);
    }
    let marks = []; try { marks = window.StoryR76 && window.StoryR76.r84MinimapMarks ? window.StoryR76.r84MinimapMarks(s, Date.now()) : []; } catch (e) { marks = []; }
    marks.forEach(m => stamp(window.FarmIcon.src("treasure"), m.x, m.y, 15));
    button.dataset.r84cMarks = marks.map((m) => m.x + "," + m.y).join(";");
    stamp(window.FarmIcon.src(s.gender === "m" ? "face_kai" : "face_miri"), s.player.x, s.player.y, 16);
    button.dataset.playerDot = s.player.x + "," + s.player.y;
    button.onclick = (e) => { const r = canvas.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / r.width * s.map.width), y = Math.floor((e.clientY - r.top) / r.height * s.map.height); const tile = window.getTileXY(s, x, y); if (tile) { farm().setTool("hand"); farm().clickTile(tile.id); } };
  }
  function updateObjectiveArrow() {
    if (!current || window.innerWidth > 859) { const old = el("objectiveArrow"); if (old) old.classList.remove("show"); return; }
    let arrow = el("objectiveArrow");
    if (!arrow) { arrow = document.createElement("div"); arrow.id = "objectiveArrow"; arrow.className = "objective-arrow"; arrow.dataset.audit = "objective-arrow"; arrow.setAttribute("aria-hidden", "true"); arrow.innerHTML = '<img class="oa-arrow" width="24" height="12" alt="" src="assets/generated/r95/arrow.png"><small>目標</small>'; document.body.appendChild(arrow); }
    if (document.querySelector(".side-panel.world-panel-open, .modal.show")) { arrow.classList.remove("show"); return; }
    const dock = el("questDock");
    let tid = dock && dock.dataset.targetId ? dock.dataset.targetId : null;
    if (!tid) { try { tid = markerTile(current); } catch (e) { tid = null; } }
    const node = tid ? document.querySelector('.gtile[data-tile-id="' + tid + '"]') : null;
    if (!node) { arrow.classList.remove("show"); return; }
    const r = node.getBoundingClientRect();
    if (!r.width) { arrow.classList.remove("show"); return; }
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, margin = 28;
    if (cx >= margin && cx <= window.innerWidth - margin && cy >= margin && cy <= window.innerHeight - margin) { arrow.classList.remove("show"); return; }
    let x = Math.min(Math.max(cx, 12), window.innerWidth - 64);
    let y = Math.min(Math.max(cy, 76), window.innerHeight - 150); if (dock && dock.getBoundingClientRect) { const dr = dock.getBoundingClientRect(); if (dr.height && x < dr.right + 8 && x + 64 > dr.left - 8 && y < dr.bottom + 8 && y + 44 > dr.top - 8) { y = Math.round(dr.bottom + 8); if (y + 44 > window.innerHeight - 8) x = Math.max(12, Math.round(dr.left - 72)); } } ["seedHud", "sunChip"].forEach((id) => { const sh = el(id); const hr = sh && !sh.hidden && sh.getBoundingClientRect ? sh.getBoundingClientRect() : null; if (hr && hr.height && x < hr.right + 8 && x + 64 > hr.left - 8 && y < hr.bottom + 8 && y + 44 > hr.top - 8) y = Math.round(hr.bottom + 8); }); // R63B（第 6 項）：目標圓鈕不壓任務卡與收合鈕；R63 整合：也不壓種子欄「全部」鈕與陽光標籤
    /* 目標圓鈕也不壓地圖上的烏鴉、走失小雞：往下或往上讓開一格。 */
    const ev = document.querySelector(".r66a-world-event"), er = ev && ev.getBoundingClientRect(), hits = (b, top) => !!(b && b.height && x < b.right + 8 && x + 64 > b.left - 8 && top < b.bottom + 6 && top + 44 > b.top - 6);
    if (hits(er, y)) { const dr = dock && dock.getBoundingClientRect(), spot = [er.bottom + 8, er.top - 52].find((top) => top >= 76 && top + 44 <= window.innerHeight - 66 && !hits(dr, top)); if (spot != null) y = spot; }
    arrow.style.left = Math.round(x) + "px"; arrow.style.top = Math.round(y) + "px";
    const deg = Math.round(Math.atan2(cy - window.innerHeight / 2, cx - window.innerWidth / 2) * 180 / Math.PI);
    const span = arrow.querySelector(".oa-arrow"); if (span) span.style.transform = "rotate(" + deg + "deg)";
    arrow.dataset.targetId = tid; arrow.classList.add("show");
  }
  function tick(s, t) {
    if (t - lastTick < 750) return;
    lastTick = t; current = s;
    syncWorldHitTargets();
    updateObjectiveArrow(); if (window.DailyUI) window.DailyUI.refresh(s);
    reconcile(s);
    try { if (A.maybeTriggerRandomEvent) { const ev = A.maybeTriggerRandomEvent(s, Date.now()); if (ev && ev.ok && ev.triggered && ev.event) { notify(ev.event.name + "：" + ev.event.dialogue, ev.event.icon); speak(ev.event.speaker || "農場小事", ev.event.dialogue); lastPanels = ""; if (farm() && farm().safeSaveNow) farm().safeSaveNow(); } } } catch (e) {}
    arrangePicnic(s);
    syncHeaderVars();
    renderObjective(s);
    syncSeedHudTop();
    ensureTargetVisible(); if (document.querySelector(".world-panel-open")) { renderPanels(); syncMainStoryCard(); }
  }
  // 資源列換行時，任務列（直式）與系統鈕（桌機）跟著往下。R79：資源變動當下就同步，不等下一個 tick。
  function syncHeaderVars() {
    const header = document.querySelector("header");
    if (!header) return;
    const bottom = Math.ceil(header.getBoundingClientRect().bottom);
    const portrait = window.innerWidth <= 859 && window.innerHeight > 500;
    if (portrait) document.documentElement.style.setProperty("--world-quest-top", Math.max(112, bottom + 12) + "px");
    if (window.innerWidth > 859) document.documentElement.style.setProperty("--world-system-top", Math.max(78, bottom + 12) + "px");
    // R30：橫式矮視口也要跟著標題列實高走，任務列才不會被資源列蓋住上半。
    if (window.innerHeight <= 500 && window.innerWidth > window.innerHeight) document.documentElement.style.setProperty("--world-quest-top", Math.max(60, bottom + 8) + "px");
  }
  // R79：任務列多一行提示時，種子列跟著往下，不被任務列蓋住。
  function syncSeedHudTop() {
    if (document.querySelector("#buildWheel:not([hidden])")) return;
    if (document.querySelector(".side-panel.world-panel-open, #settingsModal.show")) return;
    const dock = el("questDock");
    if (!dock) return;
    const r = dock.getBoundingClientRect();
    if (!r.height) return;
    const top = Math.ceil(r.bottom + 10) + "px";
    if (document.documentElement.style.getPropertyValue("--world-seed-top") !== top) document.documentElement.style.setProperty("--world-seed-top", top);
    if (typeof window.dispatchEvent === "function" && typeof Event === "function") window.dispatchEvent(new Event("farm-objective-rendered"));
  }
  function rectOverlap(a, b) { return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); }
  function ensureTargetVisible() {
    if (!current) return;
    const dock = el("questDock"), seed = el("seedHud");
    let tid = null;
    /* R85A 第 3 項：要讓出來的是任務卡「現在做」那一格（同一個下一步），不是主線清單上的第一列（祖母手記帶去看的那株小麥、祭典要收的番茄……）。 */
    try { tid = (dock && dock.dataset.targetId) || markerTile(current); } catch (e) { tid = null; }
    if (!tid) { if (dock) dock.classList.remove("quest-target-collapsed"); if (seed) seed.classList.remove("seed-hud-shifted", "seed-hud-bottom"); return; }
    const nodes = [document.querySelector('.gtile[data-tile-id="' + tid + '"]'), document.querySelector('[data-kind="npc"][data-tile-id="' + tid + '"]'), document.querySelector('[data-kind="crop"][data-tile-id="' + tid + '"]')].filter(Boolean);
    const rects = nodes.map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    if (!rects.length) return;
    const plotNodes = [...document.querySelectorAll(".gtile.farm-plot")];
    const targetIsPlot = !!document.querySelector('.gtile.farm-plot[data-tile-id="' + tid + '"]'); // R38 整合：只有目標是田時，才把其他田格也列入避讓
    const plotRects = targetIsPlot ? plotNodes.map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0) : [];
    const farmStep = targetIsPlot ? nextGuidance(current, Date.now()) : null;
    const lightDecision = !!(farmStep && farmStep.tileId === tid && (farmStep.action === "refract" || farmStep.action === "catch_sun" || farmStep.sunlit === true));
    /* R80B：光的田格決定先把任務卡收成一列，實際鏡頭只做最小位移；不要沿用一般任務的
       focusTile 置中，否則農舍旁的曬架與整片農場會被推出畫面。 */
    /* R85A 第 3 項：光的那一格任務卡收成一列以後，那一格若仍被蓋住或貼在畫面邊緣，鏡頭再做最小位移讓出來（不改成置中）。 */
    if (lightDecision) { if (dock) dock.classList.toggle("quest-target-collapsed", dock.dataset.quest !== "early_free_choice"); syncSeedHudTop(); const f0 = farm(); if (f0 && f0.clearGuideTarget) setTimeout(() => f0.clearGuideTarget(), 40); return; }
    const coveredBy = (box) => { if (!box) return 0; const r = box.getBoundingClientRect(); if (!r.width || !r.height) return 0; return Math.max.apply(null, rects.concat(plotRects).map((t) => rectOverlap(t, r)).concat([0])); };
    /* R37：plotRects 已併入 coveredBy，任務列與種子欄對任何田格重疊都會觸發避讓。 */
    // R58：「今日三件事」是玩家要自己挑的清單，不因目標被蓋到而收掉（否則手機上三個目標全看不到）。
    const compactLandscape = window.innerHeight <= 480 && window.innerWidth > window.innerHeight;
    // R69：橫式手機的目標避讓不能覆蓋玩家的「展開」；這個尺寸已有 50dvh 內捲動上限。
    if (dock && (dock.dataset.quest === "early_free_choice" || compactLandscape)) dock.classList.remove("quest-target-collapsed");
    else if (dock) { if (coveredBy(dock) > 0) dock.classList.add("quest-target-collapsed"); else dock.classList.remove("quest-target-collapsed"); }
    if (seed && coveredBy(seed) > 0) {
      const cx = rects[0].left + rects[0].width / 2;
      seed.classList.toggle("seed-hud-shifted", cx < window.innerWidth / 2);
      if (coveredBy(seed) > 0) seed.classList.add("seed-hud-bottom");
    } else if (seed) { seed.classList.remove("seed-hud-shifted", "seed-hud-bottom"); }
    if ((dock && coveredBy(dock) > 0) || (seed && coveredBy(seed) > 0)) {
      const nowMs = Date.now();
      const targetCovered = rects.some((t) => (dock && rectOverlap(t, dock.getBoundingClientRect()) > 0) || (seed && rectOverlap(t, seed.getBoundingClientRect()) > 0));
      const coveredPlot = targetIsPlot && plotNodes.find((n) => { const r = n.getBoundingClientRect(); return (dock && rectOverlap(r, dock.getBoundingClientRect()) > 0) || (seed && rectOverlap(r, seed.getBoundingClientRect()) > 0); }) ? plotNodes[0] : null;
      const focusId = targetCovered ? tid : (coveredPlot && targetIsPlot ? coveredPlot.dataset.tileId : null);
      const talking = someoneTalking(); // 1.2.1：頭上的泡泡也算在說話，橫式手機才不會話講到一半鏡頭跑去看田； R37 整合：對話中鏡頭留給說話者，不為了被蓋的田格移走；任務目標那一格被蓋住也一樣，等這句話關掉再讓出來
      // 新的被蓋目標立即聚焦；同一目標才沿用 3 秒節流，避免鏡頭反覆跳。
      /* R84C 第 5 項：鎮誌舊物剛出現、鏡頭正帶過去的那幾秒，不為了被蓋住的任務目標把鏡頭搶回來。 */
      const relicHold = !!(window.StoryR76 && window.StoryR76.r84FocusHoldUntil > nowMs);
      if (focusId && !relicHold && !talking && (focusId !== lastTargetAvoidId || nowMs - lastTargetAvoidAt > 3000 || !(current.camera && current.camera.focusTileId === focusId))) { lastTargetAvoidAt = nowMs; lastTargetAvoidId = focusId; const f = farm(); if (f && f.focusTile) f.focusTile(focusId); }
    }
    /* R85A 第 3 項：對話、鎮誌舊物鏡頭以外的時候，「現在做」那一格在畫面上卻還被蓋住（展開的祖母手記卡、橫式手機的任務卡），鏡頭再讓一點。 */
    if (!someoneTalking() && !(window.StoryR76 && window.StoryR76.r84FocusHoldUntil > Date.now())) { const f1 = farm(); if (f1 && f1.clearGuideTarget) f1.clearGuideTarget(); }
    syncSeedHudTop();
  }
  function welcome(s, offline) {
    current = s;
    if (s.adventure.welcomeSeen) return;
    // 在田邊就能動手。點其他農務也能收起便箋，從生活選單再回來。
    s.adventure.welcomeSeen=true;
    s.flags.r90Breakfast=true;
    farm().safeSaveNow();
    renderObjective(s);
    const intro=document.createElement("button");
    intro.type="button";
    intro.id="stoveWelcome";
    intro.innerHTML='<i class="valley-print" aria-hidden="true"></i><span>班伯一早就去修釣台，還沒吃早餐。種兩畦小麥，烤張餅帶去河邊吧。</span><strong>跟葛瑞一起種麥</strong>';
    document.querySelector(".wrap").append(intro);
    const dismiss=()=>{intro.remove();document.removeEventListener('click',dismiss);};
    intro.onclick=()=>{
      dismiss();
      if(s!==farm().state())return;
      if(window.FieldKitchen.status(s,Date.now()).stage==='visit'){
        const visit=window.FieldKitchen.action(s,'visit',Date.now());
        if(visit.ok){farm().safeSaveNow();farm().refresh();}
      }
      window.FieldKitchen.open();
    };
    document.addEventListener('click',dismiss);
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closePanels(); stopFishing(); }
    if ((e.key === "e" || e.key === "E") && farm() && !document.querySelector(".modal.show") && !/input|textarea|select/i.test((e.target || {}).tagName || "")) { el("actionA").click(); e.preventDefault(); }
  });
  document.addEventListener("DOMContentLoaded", () => {
    let dismissMapClick = false;
    document.addEventListener("pointerdown", (event) => {
      if (!document.querySelector(".world-panel-open") || document.querySelector(".modal.show")) return;
      if (!event.target.closest("#mapScene") || event.target.closest(".seed-hud, .mobile-controls, .scene-action-bar, #objectBubble, #buildWheel, #mapFitToggle, #worldMinimap")) return;
      closePanels(); dismissMapClick = true; event.preventDefault(); event.stopImmediatePropagation();
    }, true);
    document.addEventListener("click", (event) => {
      if (!dismissMapClick) return;
      dismissMapClick = false;
      if (event.target.closest("#mapScene")) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".side-panel, .world-dialogue, #questDock, .modal") && !document.querySelector(".modal.show")) closePanels();
    });
    const title = document.querySelector("[data-tab='tile']"); if (title) title.setAttribute("title", "選取目標資訊");
    ["settingsBtn", "howToBtn", "genderToggle"].forEach((id) => { const b = el(id); if (b && !b.title) b.title = b.textContent.trim(); });
  });
  function markerTile(s) {
    current = s;
    const q = A.summary(s, Date.now()).currentQuest;
    const tile = targetFor(q);
    return tile ? tile.id : null;
  }
  /* 1.2.1：餐籃的回話只在剛送到、第一次在地圖上找鎮長時講一次。有沒有講過看既有的對話記錄，不新增存檔欄位；過了開頭那一章就不補講。 */
  function basketReplyDue(basket) {
    const log = (current.story && current.story.dialogueLog) || [];
    return window.npcPhase(current) === "start" && !log.some((row) => row && row.line === basket.note.reply);
  }
  function dialogue(npcId, fallback) {
    const basket = window.FarmHeirloom && window.FarmHeirloom.status(current);
    const basketDelivered = npcId === "mayor" && !!(basket && basket.delivered);
    if (basketDelivered && basketReplyDue(basket)) return basket.note.reply;
    const neighbor = A.neighbors(current, Date.now()).find((n) => n.id === npcId && n.deliveries);
    if (neighbor) return neighbor.lastMatched ? neighbor.memory.reply : neighbor.deliveries>1 ? neighbor.memory.wrong : neighbor.reaction;
    const q = A.summary(current, Date.now()).currentQuest;
    if (basketDelivered && q && q.id === "c1_homecoming" && !q.canClaim) return fallback; // 都收成過了，不再叫人去種第一格
    if (npcId === "mayor" && !basketDelivered && q && q.id === "c1_homecoming") return current.gender === "m" ? "你就是她的孫子凱吧？咳，歡迎詞改天再唸。先去祖母的田種下第一格，讓我看看。" : "你就是她的孫女米莉吧？咳，歡迎詞改天再唸。先去祖母的田種下第一格，讓我看看。";
    if (q && q.npcId === npcId) {
      if (q.canClaim) return ({ mayor: "都備齊了？拿來，我當場蓋章。", elder: "備齊了喔？緊拿來，我看看。", merchant: "都齊了？快拿來，我秤都擺好了！", child: "都找到了喔？快給我看，快給我看！" })[npcId] || "東西都備好了？拿過來一起看看吧。";
      const asks = { c1_first_harvest: "拿 2 份小麥來開市。我先看過，市集的人才會認你這塊田。", c1_first_meal: "去農舍灶台烤張麥餅。剛回來，第一餐可得吃飽。", c2_fishing_dock: "四份木料、兩份石材，先把釣台修好。修好了，就拿我那支魚竿去試。", c2_river_basket: "釣兩尾魚，採一份溪畔薄荷。我只收一尾魚和薄荷，野餐桌的木料算我的，划算吧！", c2_picnic_table: "野餐桌修好，再來找我排座位。順便帶兩份胡蘿蔔，我試做點心，做壞算我的。", c3_good_neighbors: "動物顧三次，訂單交兩張，再拿兩份小麥來給我。平常的事先做好，野餐又不會跑掉。", c3_garden: "要整理花園、烤胡蘿蔔餅，還要泡薄荷茶！第一朵小花不要踩到喔，我要壓進筆記本。", c3_harvest_picnic: "要一份麥餅、一份胡蘿蔔烤餅、一壺薄荷茶，還有兩尾魚！都帶來就開飯，還要拍合照！", c4_market_expansion: "番茄、草莓加木料，搭鮮貨桌；日曬乾貨加石材，搭耐放貨架。哪套先備齊，就直接給我哪套。", c4_tasting_stall: "草莓市集塔加胡蘿蔔，或是一道「好吃」以上的料理加 2 份日曬乾貨。哪套先備齊，就端哪套來。", c4_notice_bench: "木料、石材加熱食，走石木整修；6 枚追光印章給我看過，再交 2 份乾貨，走防潮坐墊。照規矩，兩套都算數。", c5_festival_tables: "5 份木料、3 份胡蘿蔔、3 份番茄，缺一樣桌子都擺不穩。清單我夾在帽子裡，不會忘。", c5_invite_neighbors: "要自己開口請喔！鎮長爺爺、老農班伯、蘿拉阿姨，還有我！然後再煮一份胡蘿蔔田埂濃湯。", c5_festival_dinner: "番茄燉鍋、草莓市集塔、胡蘿蔔濃湯，三道都端上長桌。四個人都叫到了，就可以開動！" }; // R92：主線進行中找本人，用他自己的口氣講要準備什麼；沒列到的任務才唸任務說明
      if (asks[q.id]) return asks[q.id];
      const ownNames = { mayor: ["鎮長葛瑞", "鎮長"], elder: ["老農班伯"], merchant: ["商人蘿拉", "蘿拉"], child: ["孩童圖圖", "圖圖"] }[npcId] || [];
      return ownNames.reduce((line, name) => line.replaceAll(name, "我"), q.description);
    }
    const r64bClue = (window.NeighborsR61 && window.NeighborsR61.CLUES && window.NeighborsR61.CLUES[npcId]) || ""; // R64B（第 5 項）：日常對話帶喜好線索
    if (npcId === "child") return (current.adventure.claimed.c3_harvest_picnic ? "野餐合照在我寶藏盒最上面！下次種了新的東西，要帶來喔。" : "河邊要是有桌子，我就帶小花跟點心去！你也要來，不可以說下次。") + (r64bClue ? " " + r64bClue : "");
    /* R81C 第 2 項：平常打招呼只講立場與心情，交訂單、照顧雞舍的做法留給任務卡與按鈕。 */
    if (npcId === "merchant") return "今天風有夠大，攤子差點自己飛去東林開分店。還好你的菜夠重，幫我壓住了。" + (r64bClue ? " " + r64bClue : "");
    if (npcId === "elder") return "雞舍那幾隻跟你祖母最親。她走了以後，牠們早上都比較晚叫。……我也比較晚起。" + (r64bClue ? " " + r64bClue : "");
    /* 1.2.1：餐籃送到以後，鎮長照主線章節講對應的話（跟「地塊資訊」同一句）；喜好線索手札裡有，不接在後面，免得太長看不完。 */
    return npcId === "mayor" && !basketDelivered && r64bClue && fallback ? fallback + " " + r64bClue : fallback;
  }
  window.FarmWorld = { prepare, refresh, tick, renderObjective, renderPanels, paintWorld, welcome, openKitchen, openMarket, openSeedBag, openProjects, visitSite, speak, openPanel, markerTile, dialogue, syncWorldHitTargets, contentModal: modal, prepareResidentPoses, requestResidentPose, residentPresentationState, disposeResidentPoseScenes };
  window.FarmWorld.hushSpeak = hushSpeak; // R79C：開下方對話框前收掉這一種
  /* R84B 第 3 項：右下大鈕寫任務卡那一步時，按下去做同一件事。 */
  window.FarmWorld.goNextFarmStep = goNextFarmStep;
  /* R85A 第 1 項：任務卡、手札、右下大鈕共用的「現在做」那一步（測試與截圖工具讀這一支，不必各自重算）。 */
  window.FarmWorld.currentStep = () => { const p = current ? presentStep(current, Date.now()) : null; return p ? { kind: p.kind, title: p.title, progress: p.progress, text: p.text, short: p.short, label: p.label, targetId: p.targetId || "", action: p.step ? p.step.action || "" : "", source: p.one ? p.one.source : "" } : null; };
  window.FarmWorld.goStep = goStep;
  window.FarmWorld.resumeRiver = () => { closePanels(); const q = A.summary(current,Date.now()).currentQuest; if (q) goQuest(q); else visitSite("fishing_dock"); };
})();
