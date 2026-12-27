/* The two plots are the player's actual fields. All economics and story receipts
   use the same actions as the map. The UI can be closed at any time. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const G = node ? require('./game.js') : root.Game;
  const A = node ? require('./adventure.js') : root.AdventureAPI;
  const guests = [
    {name:'班伯', line:'魚竿還沒修好，人先餓了。分我一塊餅，我就有力氣去搬木頭。', item:'wood', amount:3, gift:'木料 3 份', reply:'修釣台的木頭，我幫你搬回來了。免謝，餅有夠好吃。'},
    {name:'蘿拉', line:'有個客人沒吃早餐就來逛攤子，肚子叫得比我還大聲。可以讓我多帶一份嗎？', item:'stone', amount:2, gift:'石材 2 份', reply:'客人吃飽，又多買了三把菜，這塊餅賺翻了！兩塊石頭給你，拿去鋪河邊的路。'},
    {name:'圖圖', line:'我要把麥餅分成好多小塊，跟朋友坐在樹下吃。切歪的那塊我吃！', item:'compost', amount:1, gift:'堆肥 1 份', reply:'樹下的葉子我們堆成堆肥了，送你！下次種一個我沒吃過的，好不好？'},
  ];
  const bread = 'rustic_bread';
  function book(s) {
    const f = s.flags?.fieldKitchen;
    return { guests: Number.isInteger(f?.guests) && f.guests >= 0 && f.guests < 8 ? f.guests : 0,
      turn: Number.isSafeInteger(f?.turn) && f.turn > 0 ? f.turn : 0 };
  }
  function status(s, now) {
    const b = book(s), a = s.adventure, n = G.activePlotCount(s);
    const wheat = s.storage.items.wheat || 0;
    const started = !!a.claimed.c1_homecoming, delivered = !!a.claimed.c1_first_harvest;
    const hasMeal = (a.meals[bread] || 0) > 0;
    const stage = !started && !a.byTarget.talk.mayor ? 'visit'
      : delivered && hasMeal ? 'serve' : delivered && wheat >= 2 ? 'cook'
      : !delivered && started && wheat >= 4 && a.byTarget.harvest.wheat >= 2 ? 'send' : 'grow';
    const plots = s.plots.slice(0,n).map((p,i)=>({p,i})).filter(x=>!x.p.cropId || x.p.cropId==='wheat')
      // 先選有麥子的田，再依田號排。收完左畦，右畦仍在原來的位置。
      .sort((x,y)=>Number(!!y.p.cropId)-Number(!!x.p.cropId) || x.i-y.i).slice(0,2).sort((x,y)=>x.i-y.i).map(({p,i})=>{
        const progress=G.getCropProgress(s,p,now);
        const action=!p.cropId?'plant':progress.ready?'harvest':!progress.wet?'water':'wait';
        // 只調整這株實際的倒數。每輪澆水時間只用一次，重開小灶或讀檔都不重置。
        const canSun=stage==='grow' && action==='wait' && p.stoveSunnedAt!==p.wateredAt &&
          !G.SUNPATCH.blockedWeather[G.currentWeather(s,now)];
        const sunMs=canSun?Math.min(progress.remainingMs,progress.ratio>.43?3000:1000):0;
        return {i,action,sec:Math.ceil(progress.remainingMs/1000),ratio:progress.ratio,sunMs};
      });
    return {stage,plots,wheat,target:delivered?2:4,turn:b.turn,album:b.guests,guest:guests[b.turn%3],seeds:a.r58.r59.seedPacks.wheat || 0};
  }
  function action(s, op, now, index) {
    const st = status(s,now);
    const fail = message => ({ok:false,message});
    if (op === 'visit' && st.stage === 'visit') {
      const result=A.record(s,{type:'talk',npcId:'mayor'},now);
      if(result.ok) A.finishTutorial(s,now);
      return result;
    }
    if (op==='catch') {
      const tile=st.plots.find(t=>t.i===index);
      if(!tile?.sunMs)return fail('看看麥穗，變金黃就能收了。');
      const plot=s.plots[index];
      plot.stoveSunnedAt=plot.wateredAt;
      plot.plantedAt-=tile.sunMs;
      const ripe=G.getCropProgress(s,plot,now).ready;
      return {ok:true,boostMs:tile.sunMs,message:'第 '+(index+1)+' 畦'+(ripe?'熟了，趁現在收吧！':'可以早 '+tile.sunMs/1000+' 秒收成。')};
    }
    if (['plant','water','harvest'].includes(op)) {
      const tile=st.plots.find(x=>x.i===index);
      if(!tile || tile.action!==op || (st.stage!=='grow' && op!=='harvest')) return fail('田裡的狀態變了，再看一次。');
      if(op==='harvest' && G.storageCapacity(s)-G.storageUsed(s)<G.harvestSize(s,index,now)) return fail('倉庫裝不下這一畦。先去市集賣些作物，小麥會留在田裡。');
      const result=op==='plant'?G.plant(s,index,'wheat',now):op==='water'?G.waterPlot(s,index,now):G.harvest(s,index,now);
      if(!result.ok) return fail(result.reason==='no_coins'?'沒有種子了，先回市集賣些作物。':'這一格現在不能操作。');
      A.record(s,{type:op,cropId:'wheat',count:op==='harvest'?result.added:1},now);
      if(!s.adventure.claimed.c1_homecoming) A.finishTutorial(s,now);
      return {ok:true,added:result.added||0,message:op==='harvest'?'收了 '+result.added+' 份小麥。':op==='water'?'澆好水了。':'小麥種好了。'};
    }
    if (op==='send' && st.stage==='send') return A.claim(s,'c1_first_harvest',now);
    if (op==='cook' && st.stage==='cook') return A.cook(s,bread,now);
    if (st.stage!=='serve') return fail('先烤一份麥餅。');
    if (op==='eat') return A.eatMeal(s,bread,now);
    if (op!=='share' || index!==st.turn) return fail('這一份已經送過了。');
    const a=s.adventure;
    if (!a.claimed.c1_first_meal) {
      const result=A.claim(s,'c1_first_meal',now);
      if (!result.ok) return result;
    }
    a.meals[bread]--;
    const {item,amount}=st.guest;
    s.materials[item]=(s.materials[item]||0)+amount;
    s.flags.fieldKitchen={guests:st.album | (1<<(st.turn%3)),turn:st.turn+1};
    return {ok:true,message:st.guest.reply};
  }
  // Three repeatable outings. A shared breakfast opens the first basket.
  // A serving is consumed once, after the matching turn and every item are checked.
  const trips = [
    {name:'河邊早餐',caption:'班伯在修木橋。留兩塊薄餅給橋邊的朋友。',need:{wheat:4},reward:{wood:2},art:'r88/doorstep-result-512.webp',unlock:1},
    {name:'樹下小聚',caption:'蘿拉切了蘿蔔絲，等你帶來麥粉，一起烙餅。',need:{wheat:2,carrot:2},reward:{stone:3},art:'r89/table-result-512.webp',unlock:2},
    {name:'星光晚餐',caption:'圖圖邀大家來野餐。用番茄煮一鍋蔬菜湯。',need:{tomato:2,carrot:1},reward:{compost:2},art:'r88/garden-384.webp',unlock:3},
  ];
  function picnic(s) {
    const raw=s.flags?.picnicTrips;
    const turn=Number.isSafeInteger(raw)&&raw>=0&&raw<1000000?raw:0;
    const select=s.flags?.picnicChoice;
    const index=turn>=3 && select?.turn===turn && Number.isInteger(select.index) && trips[select.index] ? select.index : turn%trips.length;
    const trip=trips[index];
    const needs=Object.entries(trip.need).map(([id,count])=>({
      id,count,stock:Math.max(0,Math.floor(Number(s.storage.items[id])||0))
    }));
    const open=book(s).guests!==0;
    return {index,turn,open,trip,needs,canPack:turn<999999&&open&&needs.every(r=>r.stock>=r.count)};
  }
  function choose(s,token,index) {
    const p=picnic(s);
    if(!p.open || p.turn<3 || token!==p.turn || !Number.isInteger(index) || !trips[index]) return false;
    s.flags.picnicChoice={turn:token,index};return true;
  }
  function pack(s,token,expected) {
    const p=picnic(s);
    if(token!==p.turn||!p.canPack||(expected!==undefined&&expected!==p.index))return {ok:false,message:'再看看野餐籃裡缺什麼。'};
    for (const {id,count} of p.needs){
      s.storage.items[id]-=count;
      if(!s.storage.items[id])delete s.storage.items[id];
    }
    G.grantMaterials(s,p.trip.reward);
    delete s.flags.picnicChoice;
    s.flags.picnicTrips=p.turn+1;
    return {ok:true,message:p.trip.name+'送到了！'};
  }
  function tend(s,now) {
    const st=status(s,now);
    if(st.stage!=='grow')return {ok:false,message:'這一輪已經有新的工作。'};
    const ops=st.plots.filter(x=>x.action==='water');
    let count=0;
    for(const tile of ops){
      if(action(s,'water',now,tile.i).ok)count++;
    }
    return {ok:count>0,message:count?'澆好 '+count+' 畦，等麥穗變金色就能收。':'沒有需要澆水的小麥。'};
  }
  // 指尖滑過兩畦，放開才收。兩畦都放得下才動手，收成仍走農場共用規則。
  function sweep(s,now,first,last) {
    const st=status(s,now);
    if(st.stage!=='grow'||first===last||![first,last].every(i=>st.plots.some(p=>p.i===i && p.action==='harvest')))
      return {ok:false,message:'兩畦都變金黃，就能一起收。'};
    const need=G.harvestSize(s,first,now)+G.harvestSize(s,last,now);
    if(G.storageCapacity(s)-G.storageUsed(s)<need)
      return {ok:false,message:'倉庫放不下兩畦，先收一畦或去市集賣點東西吧。'};
    const a=action(s,'harvest',now,first);
    if(!a.ok)return a;
    const b=action(s,'harvest',now,last);
    if(!b.ok)return a;
    const added=a.added+b.added;
    return {ok:true,added,count:2,message:'兩畦一起收，拿到 '+added+' 份小麥！'};
  }
  const api={status,action,guests,picnic,pack,choose,tend,trips,sweep};
  if(node){module.exports=api;return;}
  root.FieldKitchen=api;
})(typeof window==='undefined'?globalThis:window);
