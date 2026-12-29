/* 動物救援隊：把小麥送給三隻毛孩子，累積照顧進度。
   一籃是 2、4 或 6 份小麥，每 2 份換 1 顆愛心，每隻最多 10 顆。數值和存檔欄位跟以前一樣
   （存檔裡的 rm 就是愛心數，欄位名留著，舊存檔才讀得到）。圖在 assets/generated/r93/pets，不用程式畫。 */
(()=>{
"use strict";
/* 依「想玩多久」和手上湊得出幾份，挑一份比較容易送完的。只在裝置上算，畫面不寫機率。 */
const model={rates:{"quick/0/2":0.593156,"quick/0/4":0.18891,"quick/0/6":0.032661,"quick/1/2":0.86996,"quick/1/4":0.507368,"quick/1/6":0.165625,"quick/2/2":0.885406,"quick/2/4":0.846305,"quick/2/6":0.466733,"quick/3/2":0.858576,"quick/3/4":0.854474,"quick/3/6":0.808233,"slow/0/2":0.819116,"slow/0/4":0.586341,"slow/0/6":0.325364,"slow/1/2":0.906379,"slow/1/4":0.786008,"slow/1/6":0.571865,"slow/2/2":0.908907,"slow/2/4":0.888354,"slow/2/6":0.743914,"slow/3/2":0.915565,"slow/3/4":0.915385,"slow/3/6":0.865949}};

// 規則：什麼時候能送、送了扣什麼、給什麼。
function createActivity(G,model,uuid) {
  const pets=['mango','milo','pepper'], cap=10;
  function check(ok,code) {
    if(!ok) throw Object.assign(new Error(code),{status:409});
  }
  function free(f) {
    // Use the farm's actual allocation, after the main meal and all ready market orders.
    const probe={id:'paws-availability',wants:{wheat:1}};
    const stock=G.orderAllocation(f,[...f.orders,probe]).at(-1).items.wheat;
    return {wheat:stock.available,reserved:stock.priorReserved};
  }
  function assess(s,t) {
    const ready=s.farm.plots.filter(p=>p.cropId==='wheat'&&G.getCropProgress(s.farm,p,t).ready).length;
    const pairs=Math.min(3,Math.floor(free(s.farm).wheat/2)+ready);
    return recommend(s.pace,pairs,cap-s.totals[s.pet]);
  }
  function recommend(pace,pairs,remaining){
    const options=[2,4,6].filter(n=>n/2<=remaining).map(n=>{
      const probability=model.rates[[pace,pairs,n].join('/')];
      return {amount:n,probability,expected:probability*n/2};
    });
    return {pairs,options,best:options.slice().sort((a,b)=>b.expected-a.expected)[0]?.amount||0};
  }
  function ticket(s,t,amount) {
    if (s.totals[s.pet]>=cap) s.pet=pets.find(p=>s.totals[p]<cap)||s.pet;
    s.decision=assess(s,t);
    s.amount=amount||s.decision.best;
    s.order=uuid();
  }
  function start(farm,t,rev=0) {
    const s={farm,rev,ledger:[],totals:{mango:0,milo:0,pepper:0},pet:pets[0],pace:'quick'};
    ticket(s,t);
    return s;
  }
  function view(s,t) {
    return {now:t,rev:s.rev,...free(s.farm),coins:s.farm.coins,
      pet:s.pet,cap,totals:s.totals,pace:s.pace,amount:s.amount,order:s.order,
      decision:s.decision,ledger:s.ledger,capacity:G.storageCapacity(s.farm)};
  }
  function change(prev,action,t) {
    check(action&&action.rev===prev.rev,'stale');
    const s=structuredClone(prev), f=s.farm;
    switch(action.type) {
      case 'choose':
        check(pets.includes(action.pet)&&s.totals[action.pet]<cap,'limit');
        s.pet=action.pet; ticket(s,t); break;
      case 'pace':
        check(['quick','slow'].includes(action.pace),'invalid');
        s.pace=action.pace; ticket(s,t); break;
      case 'size':
        check([2,4,6].includes(action.amount)&&s.totals[s.pet]+action.amount/2<=cap,'limit');
        ticket(s,t,action.amount); break;
      case 'deliver': {
        check(s.order===action.order&&!s.ledger.some(a=>a.id===action.order),'stale');
        const rm=s.amount/2;
        check([2,4,6].includes(s.amount)&&rm+s.totals[s.pet]<=cap,'limit');
        check(free(f).wheat>=s.amount,'short');
        // Let the existing game's payout, quality and XP logic do the settlement.
        // Never let its normal order refiller replace the player's current board.
        const board=f.orders,seed=f.ordersSeededAt;
        const rescue={id:s.order,wants:{wheat:s.amount},rewardCoins:s.amount*2,
          rewardXp:2,rarity:'normal',createdAt:t,expiresAt:t+86400000};
        f.orders=structuredClone(board).concat(rescue);
        check(G.fulfillOrder(f,s.order,t,()=>0.41).ok,'short');
        f.orders=board;
        f.ordersSeededAt=seed;
        s.totals[s.pet]+=rm;
        s.ledger.unshift({id:s.order,at:t,pet:s.pet,wheat:s.amount,rm});
        ticket(s,t);
        break;
      }
      default: check(false,'invalid');
    }
    s.rev++;
    return s;
  }
  return {pets,cap,check,free,assess,recommend,ticket,start,view,change};
}

// 跟農場存檔接起來：小麥、金幣、經驗和照顧紀錄一次寫進去，寫不進去就什麼都不扣。
function farmAdapter(activity,host,leave) {
  const {state,save,refresh,clock}=host;
  const initial=state();
  // Local saves can be imported through the farm's own restore feature.
  // Never pass untrusted ledger values or a saved model table into the UI.
  function restore(meta){
    if(meta===undefined)return activity.start(initial,clock());
    const bad=()=>{throw Error('Invalid activity save');};
    if(!meta||!Number.isSafeInteger(meta.rev)||meta.rev<0||!activity.pets.includes(meta.pet)
      ||!['quick','slow'].includes(meta.pace)||![0,2,4,6].includes(meta.amount)
      ||!Array.isArray(meta.ledger)||meta.ledger.length>30||typeof meta.order!=='string')bad();
    const totals={mango:0,milo:0,pepper:0},seen=new Set([meta.order]);
    for(const row of meta.ledger){
      if(!row||typeof row.id!=='string'||seen.has(row.id)||!activity.pets.includes(row.pet)
        ||![1,2,3].includes(row.rm)||row.wheat!==row.rm*2||!Number.isSafeInteger(row.at))bad();
      seen.add(row.id);totals[row.pet]+=row.rm;
    }
    for(const p of activity.pets)if(totals[p]>activity.cap||totals[p]!==meta.totals?.[p])bad();
    if(totals[meta.pet]+meta.amount/2>activity.cap||(!meta.amount&&Object.values(totals).some(n=>n!==activity.cap)))bad();
    const pairs=meta.decision?.pairs;
    if(![0,1,2,3].includes(pairs))bad();
    return {pet:meta.pet,rev:meta.rev,ledger:meta.ledger,totals,pace:meta.pace,amount:meta.amount,order:meta.order,
      decision:activity.recommend(meta.pace,pairs,activity.cap-totals[meta.pet])};
  }
  let current=restore(initial.sunnyPaws);
  const read=()=>activity.view({...current,farm:state()},clock());
  function play(action) {
    try {
      const live=state();
      if(live!==initial||(live.sunnyPaws?.rev||0)!==current.rev)return {error:'stale'};
      const t=clock();
      const {farm,...metadata}=activity.change({...current,farm:live},action,t);
      farm.sunnyPaws=metadata;
      // Persist wheat, coins, XP, order and ledger in exactly one host write.
      // A full device or stale player must never lose wheat.
      if(!save(farm,live))return {error:'save'};
      for(const k of Object.keys(farm)){
        if(JSON.stringify(live[k])!==JSON.stringify(farm[k]))live[k]=farm[k];
      }
      current=metadata;
      if(action.type==='deliver'){
        try{refresh();}catch{console.warn('Farm saved. Refresh pending.');}
      }
      return read();
    }catch(e){return {error:e.status===409?e.message:'save'};}
  }
  return {farm:true,read,play,leave};
}

const ART='assets/generated/', V=window.FARM_VERSION_QUERY||'';
const styles=`
*{box-sizing:border-box}
:host{--ink:#4a2c18;--leaf:#2f6f4e;--paper:#fff7e0;--soft:#6d5236;--rim:#c99a5c;display:block;color:var(--ink);font:16px/1.45 "Trebuchet MS","Microsoft JhengHei","Noto Sans TC",sans-serif;text-align:left;color-scheme:light}
button{font:inherit;color:inherit;border:0;cursor:pointer;background:none;padding:0;touch-action:manipulation}
button:focus-visible{outline:3px solid #d0612c;outline-offset:3px}
button:disabled{cursor:default}
img{image-rendering:pixelated;user-select:none}
dialog{color:var(--ink);background:var(--paper)}
dialog::backdrop{background:#1d2a1cb8}
#paws-window{padding:0;margin:auto;width:min(446px,96vw);max-width:96vw;max-height:calc(96dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));overscroll-behavior:contain;border:3px solid #7b4a22;border-radius:18px;background:#f6e3b4;box-shadow:0 14px 60px #15201690}
.shell{padding:12px;display:flex;flex-direction:column;gap:10px}
header,nav,.pair,.brand,.ticket,.petRow,.deliver,.line,.reward,.action,.hearts{display:flex;align-items:center}
header,.pair,.ticket,.petRow{justify-content:space-between}
.brand{gap:9px;font-weight:900;font-size:22px;line-height:1.15;color:var(--leaf)}
.brand>img{width:36px;height:36px}
.brand small{display:block;margin-top:3px;font-size:12px;font-weight:700;color:var(--soft)}
nav{gap:8px}
nav button,.arrow,.close{display:grid;place-items:center;min-width:44px;height:44px;background:var(--paper);border:2px solid #7b4a22;border-radius:12px;box-shadow:0 3px 0 #7b4a22;font-weight:900}
nav button img{width:28px;height:28px}
nav button:active,.arrow:active,.close:active,.deliver:active:not(:disabled),.action:active{transform:translateY(3px);box-shadow:none}
.order{padding:12px 16px 14px;text-align:center;background:var(--paper);border:2px solid var(--rim);border-radius:14px}
.ticket{font-size:13px;font-weight:800;color:var(--soft)}
.petRow{width:min(100%,300px);margin:4px auto 2px}
.arrow{font:900 26px/1 Georgia,serif;border-color:var(--rim);box-shadow:0 3px 0 var(--rim)}
.arrow:disabled{opacity:.35}
#pet{position:relative;isolation:isolate;width:132px;height:128px;display:grid;place-items:end center;border-radius:50%}
#pet:before{content:"";position:absolute;inset:6px 6px 0;z-index:-1;border-radius:50%;background:#ffdf9a;border:2px solid #e8b964}
#pet[data-name="milo"]:before{background:#cbe3b9;border-color:#93bd83}
#pet[data-name="pepper"]:before{background:#e2d3ea;border-color:#b79dc6}
#pet img{width:124px;height:124px;object-fit:contain}
#pet.glad img{animation:hop .5s ease-out}
@keyframes hop{30%{transform:translateY(-8px)}60%{transform:translateY(0)}80%{transform:translateY(-3px)}}
h1{margin:6px 0 2px;font-size:22px;line-height:1.25}
.reason{margin:0 auto;font-size:14px;color:var(--soft)}
.hearts{justify-content:center;gap:2px;margin:10px 0 2px}
.hearts img{width:min(26px,8.6%);height:auto;aspect-ratio:1}
.pair{font-size:14px;font-weight:800;gap:8px}
.pair b{font-variant-numeric:tabular-nums}
.rule{border-top:2px dashed var(--rim);margin:10px 0 2px}
.quiet{min-height:44px;font-size:14px;font-weight:800;text-decoration:underline;text-underline-offset:4px;color:var(--leaf)}
.choices{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:4px 0 14px}
.size{position:relative;display:flex;align-items:center;justify-content:center;gap:4px;min-height:52px;font-size:20px;font-weight:900;background:#f8ebc9;border:2px solid var(--rim);border-radius:12px}
.size img{width:28px;height:28px}
.size[aria-pressed=true]{background:#dcefc8;border-color:var(--leaf);box-shadow:0 3px 0 var(--leaf)}
.size:disabled{opacity:.4}
.size small{position:absolute;right:-6px;top:-10px;padding:1px 7px;font-size:11px;line-height:1.5;color:#fff8e2;background:#b0562a;border-radius:9px}
.deliver,.action{width:100%;min-height:50px;justify-content:center;gap:9px;padding:5px 12px;font-size:17px;font-weight:900;color:#fffbe8;background:var(--leaf);border:2px solid #1e4a34;border-radius:13px;box-shadow:0 4px 0 #1e4a34}
.deliver img{width:32px;height:32px}
.deliver:disabled{background:#e6dcc0;color:#7a684c;border-color:#b9a57f;box-shadow:0 3px 0 #b9a57f}
#detail{margin-top:12px;font-size:13px;color:var(--soft)}
footer{text-align:center;font-size:13px;line-height:1.5;color:var(--soft)}
.action.light{color:var(--ink);background:#fff3d0;border-color:#7b4a22;box-shadow:0 4px 0 #7b4a22}
#sheet{width:min(400px,92vw);max-height:86vh;padding:20px;border:3px solid #7b4a22;border-radius:18px;box-shadow:0 8px 40px #15201690}
#sheet h2{margin:0 50px 10px 0;font-size:21px;line-height:1.3;color:var(--leaf)}
#sheet h3{margin:16px 0 4px;font-size:16px}
#sheet p{margin:10px 0;font-size:15px;color:#59412a}
#sheet .close{position:sticky;float:right;top:0;z-index:2;font-size:22px}
#sheet .action{margin-top:12px}
.line{gap:10px;min-height:44px;padding:8px 0;font-size:14px;border-bottom:1px dashed var(--rim)}
.line span{flex:1}
.line .face{width:44px;height:44px}
.line .icon,.reward .icon{width:26px;height:26px}
.reward{flex-direction:column;gap:4px;font-size:22px;font-weight:900}
.reward .face{width:148px;height:148px}
.reward div{display:flex;align-items:center;gap:8px}
#announce{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:10;width:max-content;max-width:92%;padding:12px 18px;text-align:center;font-weight:800;color:#fffbe8;background:#3c2a18;border-radius:13px;pointer-events:none}
#announce:empty{display:none}
@media(max-height:730px) and (max-width:599px){#pet{width:96px;height:92px}#pet img{width:92px;height:92px}.shell{padding:8px;gap:7px}.order{padding:8px 13px 10px}h1{font-size:19px;margin-top:3px}.hearts{margin-top:6px}.rule{margin:6px 0 0}.choices{margin:8px 0 10px}.size{min-height:46px}.deliver{min-height:46px}#detail{margin-top:8px}}
@media(max-width:360px){#pet{width:84px;height:80px}#pet img{width:80px;height:80px}footer{font-size:12px}.pair{font-size:13px}.shell{gap:5px}.brand>img{display:none}.brand{font-size:19px}.size{font-size:17px}.deliver{font-size:15px}.hearts img{width:8.4%}}
@media(max-height:650px) and (min-width:600px){
 #paws-window{width:min(800px,97vw)}
 .shell{display:grid;grid-template-columns:minmax(180px,27%) 1fr;grid-template-rows:auto 1fr auto;gap:6px 12px;padding:10px}
 header{flex-direction:column;align-items:flex-start;gap:10px}
 .order{grid-column:2;grid-row:1/4;display:grid;grid-template-columns:46% 1fr;column-gap:16px;align-items:center;padding:8px 14px}
 .order>*{grid-column:1/-1}.petRow{grid-column:1;grid-row:2/6;margin:0}#pet{width:116px;height:112px}#pet img{width:110px;height:110px}
 .order h1,.order .reason,.hearts,.order .hearts+.pair{grid-column:2;text-align:left;justify-content:flex-start;margin:1px 0}h1{font-size:19px}.reason{font-size:13px}.hearts img{width:19px}
 .order .hearts+.pair{justify-content:space-between}.rule{margin:4px 0 0}.choices{margin:7px 0 9px}.size{min-height:44px;font-size:17px}.deliver{min-height:44px;font-size:15px}.deliver img{width:26px;height:26px}#detail{margin-top:8px}
 footer{align-self:end}footer .quiet{display:block;width:100%}
 #sheet{width:min(640px,92vw);padding:14px 20px}.done{display:grid;grid-template-columns:42% 1fr;gap:16px;align-items:center}#sheet .done p{margin:0 0 4px}
}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
const markup=`<div class="shell">
  <header>
    <div class="brand"><img src="${ART}r93/icons/bowl.png${V}" alt=""><div><span data-t="title"></span><small data-t="tag"></small></div></div>
    <nav><button id="book"><img src="${ART}r89/note-32.png${V}" alt=""></button><button id="lang">EN</button></nav>
  </header>
  <section class="order">
    <div class="ticket"><span data-t="ticket"></span><span id="serial"></span></div>
    <div class="petRow"><button id="prev" class="arrow">‹</button><button id="pet"></button><button id="next" class="arrow">›</button></div>
    <h1 id="name"></h1>
    <p class="reason" id="reason"></p>
    <div class="hearts" id="hearts" aria-hidden="true"></div>
    <div class="pair"><span data-t="care"></span><b id="fund"></b></div>
    <div class="rule"></div>
    <div class="pair sizeRow"><strong data-t="choose"></strong><button class="quiet" id="explain" data-t="why"></button></div>
    <div class="choices" id="options"></div>
    <button id="deliver" class="deliver"><img src="${ART}r89/basket-32.png${V}" alt=""><span></span></button>
    <div id="detail"></div>
  </section>
  <footer><div data-t="note"></div><button id="how" class="quiet" data-t="rules"></button></footer>
  <button id="leave" class="action light" type="button"></button>
</div>
<dialog id="sheet"><button class="close" id="close">×</button><div id="content"></div></dialog>
<div id="announce" role="status" aria-live="polite"></div>`;

function mountPaws(root,adapter){
const $=id=>root.getElementById(id);
let en=window.PlayLocale ? window.PlayLocale.lang==='en' : (localStorage.getItem('paws.lang')||'zh')==='en';
let data, busy=false, notice, glad;
const T=(zh,eng)=>en?eng:zh;
const words={
 title:['動物救援隊','Animal Rescue'],tag:['晨光鎮・開飯時間','Dinner time in town'],book:['照顧日記','Care diary'],wheat:['小麥','wheat'],
 ticket:['今天的餐籃','Today’s basket'],care:['照顧進度','Care'],choose:['這次送幾份？','How much this time?'],
 why:['哪一份剛剛好？','Which one fits?'],note:['這是農場裡的故事，送的是遊戲裡的小麥，不是真的捐款。','A farm story. You give in-game wheat, not a real donation.'],
 rules:['怎麼照顧牠們？','How does it work?'],best:['剛好','Fits'],
 stale:['農場剛剛有變動，看一下新的份量再送。','Your farm just changed. Check the new basket first.'],
 invalid:['剛剛沒送成，再按一次看看。','That didn’t go through. Please try again.'],
 short:['小麥還不夠，再去收一點吧。','Not enough wheat yet. Go harvest a bit more.'],
 limit:['牠今天吃不下這麼多啦。','That’s more than this one can eat.'],
 save:['裝置空間好像滿了，這次沒送出去，小麥都還在。','Couldn’t save on this device. Your wheat is still here.']
};
const w=k=>T(...(words[k]||words.invalid));
const petIDs=['mango','milo','pepper'];
const names={mango:['芒果','Mango'],milo:['米洛','Milo'],pepper:['胡椒','Pepper']};
const petName=p=>T(...names[p]);
/* 每隻自己的個性：還在養、快養壯了、養壯了。 */
const story={
 mango:[['撿到的時候一直叫，現在聽到米袋聲就衝第一。','Cried all night when we found him. Now he’s first at the food bag.'],['肚子圓起來了，還會踩你的腳討摸。','His tummy is round again, and he steps on your foot for pets.'],['養壯了！整天在市集裝可憐，其實吃超飽。','All better! He begs at the market with a full belly.']],
 milo:[['耳朵很大，叫牠都裝沒聽到。說開飯，馬上就聽到。','Huge ears, never hears his name. Hears “dinner” just fine.'],['敢自己跑過橋了，只是還不敢自己回來。','He crosses the bridge alone now. Coming back is another story.'],['養壯了！現在幫圖圖顧小雞，雞比較像在顧牠。','All better! He guards the chicks. The chicks mostly guard him.']],
 pepper:[['臉很臭，手伸過去又靠過來。嘴硬啦。','Grumpy face, but she leans into your hand anyway.'],['肯在你腳邊睡了，你一動牠還會瞪你。','She naps by your feet now, and glares if you move.'],['養壯了！班伯的門口現在是牠的位子，誰都不能坐。','All better! Bamber’s doorstep is hers now. Nobody else sits there.']]
};
const stage=n=>n>=data.cap?2:n>=5?1:0;
const face=(p,mood,cls)=>'<img class="'+(cls||'')+'" alt="" src="'+ART+'r93/pets/'+p+'-'+mood+'.png'+V+'">';
const mark=(id,cls)=>'<img class="'+(cls||'')+'" alt="" src="'+ART+'r93/icons/'+id+'.png'+V+'">';
const wheatPic='<img alt="" src="'+ART+'r89/wheat-32.png'+V+'">';
function toast(msg){
  clearTimeout(notice);$('announce').textContent=msg;
  notice=setTimeout(()=>$('announce').textContent='',3200);
}
function modal(title,html){
  $('content').innerHTML='<h2 id="dialog-title">'+title+'</h2>'+html;
  $('sheet').setAttribute('aria-labelledby','dialog-title');
  if(!$('sheet').open)$('sheet').showModal();
  $('sheet').scrollTop=0;
}
function showLedger(){
  const total=Object.values(data.totals).reduce((a,b)=>a+b,0);
  modal(w('book'),'<p>'+T('三隻加起來 '+total+' 顆愛心，集滿 '+data.cap*3+' 顆就全部養壯了。',total+' of '+data.cap*3+' hearts across all three.')+'</p>'+
    petIDs.map(id=>'<div class="line">'+face(id,data.totals[id]>=data.cap?'happy':'idle','face')+'<span>'+petName(id)+'</span>'+mark('heart','icon')+'<b>'+data.totals[id]+' / '+data.cap+'</b></div>').join('')+
    '<h3>'+T('送過的餐籃','Baskets you sent')+'</h3>'+
    (data.ledger.length?data.ledger.map(r=>'<div class="line"><span>'+new Date(r.at).toLocaleTimeString(en?'en-GB':'zh-TW',{hour:'2-digit',minute:'2-digit',hour12:false})+'　'+petName(r.pet)+T('吃了 '+r.wheat+' 份小麥',' ate '+r.wheat+' wheat')+'</span>'+mark('heart','icon')+'<b>+'+r.rm+'</b></div>').join(''):
     '<p>'+T('還沒送過。先去田裡收點小麥吧。','Nothing yet. Go harvest some wheat first.')+'</p>'));
}
function showGuide(){
  modal(w('rules'),'<p>'+T('挑一隻，把小麥送過去。每 2 份小麥換 1 顆愛心，10 顆就養壯了。','Pick one and bring wheat. Every 2 wheat earns 1 heart, and 10 hearts means all better.')+
    '</p><p>'+T('送餐籃跟交訂單一樣，會拿到金幣和經驗，種子錢不用愁。','A basket pays coins and XP just like a market order, so you can keep planting.')+
    '</p><p>'+T('主線和市集訂單要用的小麥會先幫你留著，不會不小心送掉。','Wheat you need for the story and market orders is set aside first.')+
    '</p><p>'+w('note')+'</p><button class="action" id="toGame">'+T('知道了','Got it')+'</button>');
  $('toGame').onclick=()=>$('sheet').close();
}
function explain(){
  const d=data.decision;
  const fit=n=>{const more=n/2-d.pairs;return more<=0?T('籃子和田裡的就夠了','You already have enough'):more===1?T('再多收一塊田就夠','One more plot will do'):T('還要多收 '+more+' 塊田',more+' more plots to go');};
  modal(w('why'),'<p>'+T('米莉幫你看過籃子和田裡熟的小麥，現在湊得出 '+d.pairs*2+' 份'+(d.pairs===3?'以上。':'。'),'Miri checked your basket and the ripe plots: '+(d.pairs===3?'6 or more':d.pairs*2)+' wheat right now.')+'</p>'+
    '<div class="choices" style="grid-template-columns:1fr 1fr">'+['quick','slow'].map((p,i)=>'<button class="size" style="font-size:16px" data-pace="'+p+'" aria-pressed="'+(p===data.pace)+'">'+
    (i?T('慢慢來也行','I’ve got time'):T('今天趕時間','Just a quick visit'))+'</button>').join('')+'</div>'+
    d.options.map(o=>'<div class="line">'+wheatPic.replace('<img','<img class="icon"')+'<b>'+o.amount+'</b><span>'+fit(o.amount)+'</span>'+(d.best===o.amount?'<b>'+w('best')+'</b>':'')+'</div>').join('')+
    '<p>'+T('有標「剛好」的那份最容易送完，不過要送哪份你決定。','The one marked “Fits” is the easiest to finish. It’s still your call.')+'</p>');
  for(const el of root.querySelectorAll('[data-pace]'))el.onclick=()=>act('pace',{pace:el.dataset.pace});
}
function step(direction){
  let id=petIDs.indexOf(data.pet);
  for(let k=0;k<3;k++){
    id=(id+direction+3)%3;
    if(data.totals[petIDs[id]]<data.cap&&petIDs[id]!==data.pet)return act('choose',{pet:petIDs[id]});
  }
}
function showPet(happy){
  clearTimeout(glad);
  const full=data.totals[data.pet]>=data.cap;
  $('pet').innerHTML=face(data.pet,happy||full?'happy':'idle');
  $('pet').classList.toggle('glad',!!happy);
  if(happy&&!full)glad=setTimeout(()=>showPet(false),1400);
}
function paint(){
  root.host.lang=window.PlayLocale?.lang || (en?'en':'zh-Hant');
  if(window.PlayLocale)$('lang').style.display='none';
  for(const e of root.querySelectorAll('[data-t]'))e.textContent=w(e.dataset.t);
  $('lang').textContent=T('EN','中文');
  $('lang').ariaLabel=T('Switch to English','換成中文');
  $('close').ariaLabel=T('關閉','Close');
  $('book').ariaLabel=w('book');
  $('prev').ariaLabel=T('上一隻','Previous one');$('next').ariaLabel=T('下一隻','Next one');
  const total=data.totals[data.pet], name=petName(data.pet);
  if($('pet').dataset.name!==data.pet||!$('pet').firstChild||total>=data.cap){$('pet').dataset.name=data.pet;showPet(false);}
  $('pet').ariaLabel=T('摸摸'+name,'Pet '+name);
  $('name').textContent=data.amount?T(name+'等你開飯',name+' is waiting for dinner'):T('三隻都養壯了！','All three are well again!');
  $('reason').textContent=T(...story[data.pet][stage(total)]);
  $('serial').textContent=T('第 '+Math.min(30,data.ledger.length+1)+' 籃','No. '+Math.min(30,data.ledger.length+1));
  $('hearts').innerHTML=Array.from({length:data.cap},(_,i)=>mark(i<total?'heart':'heart_empty')).join('');
  $('fund').textContent=total+' / '+data.cap;
  $('prev').disabled=$('next').disabled=petIDs.filter(p=>data.totals[p]<data.cap).length<2;
  for(const n of [2,4,6]){
    const el=$('size'+n);
    el.disabled=total+n/2>data.cap;
    el.setAttribute('aria-pressed',n===data.amount);
    el.setAttribute('aria-label',T('小麥 '+n+' 份，愛心 '+n/2+' 顆',n+' wheat for '+n/2+' hearts'));
    el.innerHTML=wheatPic+n+(n===data.decision.best?'<small>'+w('best')+'</small>':'');
  }
  $('deliver').disabled=data.amount>0&&data.wheat<data.amount;
  $('deliver').querySelector('span').textContent=!data.amount?T('翻翻照顧日記','Open the care diary'):T('送 '+data.amount+' 份小麥過去','Send '+data.amount+' wheat');
  $('detail').textContent=data.amount?T('手上有 '+data.wheat+' 份小麥可以送。','You have '+data.wheat+' wheat to give.')+(data.reserved?T('另外 '+data.reserved+' 份留給主線和市集。',' '+data.reserved+' more is set aside for the story and market.'):''):T('謝謝你，牠們現在一隻比一隻會撒嬌。','Thank you. Now they compete for cuddles.');
  $('leave').textContent=data.wheat<data.amount?T('還差 '+(data.amount-data.wheat)+' 份，回田裡收','Need '+(data.amount-data.wheat)+' more. Back to the field'):T('回農場','Back to farm');
}
async function act(type,extra={}){
  if(!data||busy)return;
  busy=true;
  try{
    const result=await adapter.play({type,rev:data.rev,...extra});
    if(result.error){data=adapter.read();paint();toast(w(result.error));return;}
    const prev=data;data=result;paint();
    if(type==='pace')explain();
    if(type==='deliver'){
      clearTimeout(notice);$('announce').textContent='';
      const a=data.ledger[0], done=data.totals[a.pet]>=data.cap;
      modal(done?T(petName(a.pet)+'養壯了！',petName(a.pet)+' is all better!'):T(petName(a.pet)+'吃得好開心！',petName(a.pet)+' loved it!'),
        '<div class="done"><div class="reward">'+face(a.pet,'happy','face')+'<div>'+mark('heart','icon')+T('愛心','Hearts')+' +'+a.rm+'</div></div><div><p>'+
        T('送出 '+a.wheat+' 份小麥，拿到 '+(data.coins-prev.coins)+' 枚金幣。'+T(...story[a.pet][stage(data.totals[a.pet])]),'You sent '+a.wheat+' wheat and earned '+(data.coins-prev.coins)+' coins. '+T(...story[a.pet][stage(data.totals[a.pet])]))+
        '</p><button class="action" id="again">'+T('回農場','Back to farm')+'</button><button class="action light" id="receipt">'+w('book')+'</button></div></div>');
      $('again').onclick=()=>{$('sheet').close();adapter.leave();};$('receipt').onclick=showLedger;
    }
  }catch{toast(w('save'));}finally{busy=false;}
}
for(const n of [2,4,6]){const b=document.createElement('button');b.className='size';b.id='size'+n;b.onclick=()=>act('size',{amount:n});$('options').appendChild(b);}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('pet').onclick=()=>showPet(true);
$('book').onclick=showLedger;$('how').onclick=showGuide;$('explain').onclick=explain;
$('deliver').onclick=()=>data.amount?act('deliver',{order:data.order}):showLedger();
$('close').onclick=()=>$('sheet').close();
$('leave').onclick=adapter.leave;
$('lang').onclick=()=>{en=!en;localStorage.setItem('paws.lang',en?'en':'zh');paint();};
data=adapter.read();paint();
}

const activity=createActivity(window.Game,model,()=>{
  // 有些舊的內嵌瀏覽器只有 getRandomValues，沒有 randomUUID。
  if(crypto.randomUUID)return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');
});
const host={
  state:()=>window.__farm.state(),
  save:(candidate,live)=>{
    const old=JSON.parse(localStorage.getItem(window.GAME.saveKey)||'null');
    if((old?.sunnyPaws?.order||null)!==(live.sunnyPaws?.order||null))return false;
    return window.safeSave(candidate)?.ok===true;
  },
  refresh:()=>window.__farm.refresh(),
  clock:Date.now
};
function showPaws(trigger) {
  if(!window.__farm || document.getElementById('paws-market-dialog'))return;
  const frame=document.createElement('div');
  frame.id='paws-market-dialog';
  const shadow=frame.attachShadow({mode:'open'});
  shadow.innerHTML='<style>'+styles+'</style><dialog id="paws-window" aria-label="動物救援隊">'+markup+'</dialog>';
  const win=shadow.getElementById('paws-window');
  const leave=()=>win.close();
  const unwatch=window.PlayLocale?.watch(shadow);
  win.onclose=()=>{
    unwatch?.();
    frame.remove();
    if(trigger.closest('#worldModal'))window.__farm.closeModal('worldModal');
    else document.querySelector('.side-panel')?.classList.remove('world-panel-open');
  };
  frame.addEventListener('keydown',e=>e.stopPropagation());
  document.body.appendChild(frame);
  win.showModal();
  try{mountPaws(shadow,farmAdapter(activity,host,leave));}
  catch{
    win.textContent='照顧日記打不開，農場的進度沒有動到。可以到設定的存檔管家還原備份試試。';
    const close=document.createElement('button');
    close.className='action';close.textContent='回農場';close.onclick=leave;
    win.appendChild(close);
  }
}
document.addEventListener('click',e=>{
  const button=e.target.closest?.('[data-paws-market]');
  if(button) { e.preventDefault();showPaws(button); }
});

})();
