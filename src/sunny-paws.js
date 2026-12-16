(()=>{
"use strict";
const model={"type":"simulated-v1","sample_size":24000,"test_size":12000,"rates":{"quick/0/2":0.593156,"quick/0/4":0.18891,"quick/0/6":0.032661,"quick/1/2":0.86996,"quick/1/4":0.507368,"quick/1/6":0.165625,"quick/2/2":0.885406,"quick/2/4":0.846305,"quick/2/6":0.466733,"quick/3/2":0.858576,"quick/3/4":0.854474,"quick/3/6":0.808233,"slow/0/2":0.819116,"slow/0/4":0.586341,"slow/0/6":0.325364,"slow/1/2":0.906379,"slow/1/4":0.786008,"slow/1/6":0.571865,"slow/2/2":0.908907,"slow/2/4":0.888354,"slow/2/6":0.743914,"slow/3/2":0.915565,"slow/3/4":0.915385,"slow/3/6":0.865949},"validation":{"brier":0.145823,"constant_brier":0.21793,"by_group":{"quick/0":0.13524,"quick/1":0.1624,"quick/2":0.16115,"quick/3":0.12864,"slow/0":0.2044,"slow/1":0.16458,"slow/2":0.1131,"slow/3":0.10085},"policy":{"mean_rm":1.6798,"margin95_rm":0.0578},"fixed":{"2":{"mean_rm":0.8448,"margin95_rm":0.0241},"4":{"mean_rm":1.389,"margin95_rm":0.0453},"6":{"mean_rm":1.494,"margin95_rm":0.0599}}},"stress":{"brier":0.146052,"constant_brier":0.24686,"by_group":{"quick/0":0.11397,"quick/1":0.13274,"quick/2":0.15774,"quick/3":0.12434,"slow/0":0.21258,"slow/1":0.19335,"slow/2":0.14016,"slow/3":0.09137},"policy":{"mean_rm":1.3873,"margin95_rm":0.0543},"fixed":{"2":{"mean_rm":0.81,"margin95_rm":0.0238},"4":{"mean_rm":1.2105,"margin95_rm":0.0431},"6":{"mean_rm":1.1422,"margin95_rm":0.0536}}}},markup="<div class=\"shell\">\r\n  <header>\r\n    <div class=\"brand\"><img src=\"assets/generated/r85/sun-32.png\" alt=\"\"><div>Sunny Paws<small data-t=\"tag\"></small></div></div>\r\n    <nav><button id=\"book\"><img src=\"assets/generated/r89/note-32.png\" alt=\"\"><span data-t=\"book\"></span></button><button id=\"lang\">EN</button></nav>\r\n  </header>\r\n  <main>\r\n    \r\n    <section class=\"order\">\r\n      <div class=\"ticket\"><span data-t=\"ticket\"></span><span id=\"serial\"></span></div>\r\n      <div class=\"petRow\">\r\n        <button id=\"prev\" class=\"arrow\">‹</button>\r\n        <div id=\"pet\"></div>\r\n        <button id=\"next\" class=\"arrow\">›</button>\r\n      </div>\r\n      <h1 id=\"name\"></h1>\r\n      <p class=\"reason\" id=\"reason\"></p>\r\n      <div class=\"meter\"><div id=\"fill\"></div></div>\r\n      <div class=\"pair\"><span data-t=\"matched\"></span><b id=\"fund\"></b></div>\r\n      <div class=\"rule\"></div>\r\n      <div class=\"pair sizeRow\"><strong data-t=\"choose\"></strong><button class=\"quiet\" id=\"explain\" data-t=\"why\"></button></div>\r\n      <div class=\"choices\" id=\"options\"></div>\r\n      <button id=\"deliver\" class=\"deliver\"><img src=\"assets/generated/r89/basket-32.png\" alt=\"\"><span></span></button>\r\n      <div id=\"detail\"></div>\r\n    </section>\r\n  </main>\r\n  <footer>\r\n    <div><b data-t=\"simulation\"></b> <span data-t=\"noMoney\"></span></div>\r\n    <button id=\"how\" class=\"quiet\" data-t=\"rules\"></button>\r\n  </footer><button id=\"leave\" class=\"action light\" type=\"button\">回農場</button>\r\n</div>\r\n<dialog id=\"sheet\"><button class=\"close\" id=\"close\" aria-label=\"Close\">×</button><div id=\"content\"></div></dialog>\r\n<div id=\"announce\" role=\"status\" aria-live=\"polite\"></div>\r\n",styles="*{box-sizing:border-box}\n:host{--ink:#173f36;--leaf:#177658;--light:#fffbee;--deep:#10372f;--honey:#ffcb53;--hint:#496659;--rim:#d6d7b6;color:var(--ink);background:#e2f0dc;font-family:\"Trebuchet MS\",\"Microsoft JhengHei\",sans-serif;font-size:16px}\nbody{margin:0;min-height:100vh;background:radial-gradient(ellipse at 50% -20%,#fffce6,transparent 77%),radial-gradient(#b3cdaa77 1px,transparent 1.2px);background-size:auto,13px 13px}\nbutton{font:inherit;color:inherit;border:0;cursor:pointer;background:none;padding:0;touch-action:manipulation}\nbutton:focus-visible{outline:3px solid #dd6528;outline-offset:4px}\nbutton:disabled{cursor:default}\nimg,svg,.barn{image-rendering:pixelated;user-select:none}\n.shell{width:min(1160px,94%);margin:auto;padding:clamp(16px,4vh,52px) 0 24px}\nheader,nav,.pair,.brand,footer,.supplies,.supplies>span,nav button,.hint,.ticket,.petRow,.deliver,.line,.reward,.action{display:flex;align-items:center}\nheader,.pair,footer,.ticket,.petRow,.line{justify-content:space-between}\nheader{margin:0 2px 24px}\n.brand{gap:12px;font-family:Georgia,serif;font-weight:900;font-size:clamp(25px,3vw,38px);letter-spacing:-1.6px;line-height:1}\n.brand>img{width:54px;filter:drop-shadow(0 3px 0 #a8b574)}\n.brand small{font:800 12px/1.6 \"Trebuchet MS\",\"Microsoft JhengHei\",sans-serif;display:block;margin-top:4px;letter-spacing:1.1px;color:var(--hint);text-transform:uppercase}\nnav{gap:12px}\nnav button,.arrow,.close{background:var(--light);border:2px solid var(--ink);border-radius:13px;box-shadow:0 3px 0 var(--ink);justify-content:center;gap:8px;font-weight:800;min-width:48px;height:44px;padding:0 14px}\nnav button img{width:26px}\nnav button:active,.arrow:active,.close:active,.deliver:active:not(:disabled){transform:translateY(3px);box-shadow:none}\nmain{display:grid;grid-template-columns:minmax(0,1.87fr) minmax(353px,1fr);border:3px solid var(--ink);background:var(--light);border-radius:27px;box-shadow:0 6px var(--ink),0 18px 34px #325d3424;overflow:hidden}\n.meadow{isolation:isolate;position:relative;background:#88b557 none center/cover;overflow:hidden;min-height:515px}\n.barn,.tree{position:absolute;pointer-events:none}\n.barn{width:23%;aspect-ratio:1;right:3%;top:-3%;background:none no-repeat 100% 0/200% 200%;filter:drop-shadow(0 7px 0 #3845224f)}\n.tree{left:-5%;width:23%;top:2%}\n.supplies{position:absolute;top:21px;left:22px;gap:9px;z-index:2}\n.supplies>span{gap:6px;font-size:14px;background:var(--light);padding:6px 12px 6px 7px;box-shadow:0 3px 0 #44362599;border:2px solid var(--ink);border-radius:40px;font-weight:bold;line-height:1.2}\n.supplies b{font:900 19px/1 'Trebuchet MS',sans-serif}\n.supplies img{width:27px}\n.coin{display:inline-block;background:#ffd25e;width:21px;height:21px;border:2px solid #874822;border-radius:50%;box-shadow:inset 1px 2px #fff2aa,inset -2px -3px #f0902b;margin:0 2px}\n.field{position:absolute;top:15%;left:7%;width:86%;height:63%;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,1fr);align-items:end;justify-items:center}\n.plot{width:100%;height:100%;min-height:0;position:relative;display:grid;place-items:end center;border-radius:22%}\n.plot img{position:absolute;bottom:6%;max-width:102%;height:101%;object-fit:contain;filter:drop-shadow(0 5px 0 #38202a4f);pointer-events:none}\n.plot:hover:not(:disabled) img{filter:brightness(1.12) drop-shadow(0 5px 0 #38202a66)}\n.plot .caption{position:absolute;bottom:0;display:flex;align-items:center;justify-content:center;gap:4px;background:#fefce7;border:2px solid var(--ink);font-size:14px;font-weight:900;padding:5px 12px;min-width:76px;line-height:1.05;white-space:nowrap;border-radius:18px;box-shadow:0 3px #16382c77}\n.ripe .caption{background:var(--honey);color:#402e20}\n.young .caption,.wet .caption{background:#ddf3fd}\n.wet .caption{color:#255367}\n.plot .caption img{position:static;width:18px;height:18px;filter:none}\n.hint{position:absolute;left:5%;bottom:5%;width:90%;min-height:78px;gap:12px;color:var(--deep);padding:9px 17px 9px 90px;background:#fffbeaf8;border:2px solid #4d422b;border-radius:16px;box-shadow:0 4px #51412174;font-size:16px;line-height:1.4;font-weight:600}\n.hint img{width:79px;position:absolute;bottom:2px;left:5px}\n.hint b{color:#99601b;font-weight:900;font-size:13px;letter-spacing:.5px}\n.order{position:relative;border-left:3px solid var(--deep);padding:24px 30px 23px;min-width:0;text-align:center;background:linear-gradient(#fffdf5,var(--light))}\n.ticket{font-size:13px;letter-spacing:1.2px;font-weight:900;text-transform:uppercase;color:var(--hint)}\n#serial{font:700 15px monospace;color:#676c51}\n.petRow{margin:7px auto 12px;width:83%}\n.arrow,.close{font:900 31px/1 Georgia,serif;min-width:38px;height:38px;display:grid;place-items:center;padding:0 2px 6px;border-color:#9faf91;box-shadow:0 2px #9faf91}\n.arrow:hover,nav button:hover,.close:hover{background:#ffeeaa}\n#pet{position:relative;isolation:isolate;width:126px;height:119px;display:flex;justify-content:center;align-items:end}\n#pet:before{content:\"\";width:116px;height:116px;border-radius:50%;background:#ffdf8f;position:absolute;bottom:0;z-index:-1}\n#pet[data-name=\"milo\"]:before{background:#abdcca}\n#pet[data-name=\"pepper\"]:before{background:#e3d7ed}\n#pet svg{width:107px;filter:drop-shadow(0 4px 0 #754e262b)}\nh1{font-size:28px;line-height:1.24;letter-spacing:-.5px;margin:0 auto 5px}\n.reason,#detail{color:var(--hint);font-size:14px;line-height:1.42}\n.reason{margin:0 auto 16px;min-height:20px}\n.meter{display:flex;overflow:hidden;width:100%;height:15px;border-radius:9px;background:#e3e6cd;border:2px solid #445744;margin:8px 0}\n#fill{height:100%;background:repeating-linear-gradient(125deg,#5db881 0 9px,#77cc8e 9px 18px);transition:width .3s}\n.pair{font-size:14px;gap:7px;font-weight:700}\n.pair b{font-variant-numeric:tabular-nums}\n.rule{border-top:2px dashed var(--rim);margin:20px auto 16px}\n.sizeRow strong{font-size:16px}\n.quiet{font-size:14px;font-weight:700;text-decoration:underline;text-underline-offset:4px;color:var(--leaf)}\n.choices{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0 17px}\n.size{display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:900;border-radius:13px;background:#f6f4e3;border:2px solid #d3d6b8;padding:8px 0;position:relative;gap:3px}\n.size img{width:28px}\n.size[aria-pressed=true]{background:#d8f0d2;border-color:#287559;box-shadow:0 2px #287559}\n.size:disabled{opacity:.4}\n.size small{color:#985319;position:absolute;right:4px;top:1px;font-size:12px}\n.deliver,.action{width:100%;min-height:54px;border:2px solid #10382f;border-radius:15px;font-weight:900;font-size:18px;justify-content:center;gap:9px;background:var(--leaf);box-shadow:0 4px #10382f;color:white;padding:5px 12px}\n.deliver img{width:35px}\n.deliver:disabled{background:#dce3ce;color:#435947;border-color:#8eaa93;box-shadow:0 3px #8eaa93}\n.deliver:hover:not(:disabled),.action:hover{background:#0b5b44}\n#detail{margin-top:13px}\nfooter{margin:21px 5px 0;color:#4b6653;font-size:14px;gap:11px;line-height:1.4}\nfooter b{color:#284a39}\nfooter button{white-space:nowrap}\ndialog{background:#fffcec;color:var(--ink);border:3px solid var(--ink);box-shadow:0 6px var(--ink);border-radius:22px;width:min(465px,94%);padding:28px 26px;max-height:88vh}\ndialog::backdrop{background:#16382ab0}\ndialog h2{margin:0 38px 16px 0;font-size:23px}\ndialog h3{margin:20px 0 8px}\ndialog p{font-size:15px;line-height:1.55;color:#385747}\n.close{position:absolute;right:16px;top:16px;padding:0;font-size:23px}\n.line{border-bottom:1px dashed #c6ccb3;padding:12px 0;gap:8px;font-size:14px}\n.line svg{width:35px}\n.line span{flex:1}\n.action{font-size:16px;min-height:46px;margin-top:14px}\n.action.light{background:#f5eacf;color:var(--ink)}\n.action.light:hover{background:#f5dda6}\ndialog .reward{font-size:24px;gap:10px;font-weight:bold}\ndialog .reward img{width:42px}\n#announce{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);padding:13px 20px;background:var(--deep);color:var(--light);border-radius:14px;font-weight:bold;pointer-events:none;width:max-content;max-width:95%;text-align:center;z-index:10}\n#announce:empty{display:none}\n@media(max-width:970px){.field{left:3%;width:94%;height:57%;top:18%}.meadow{min-height:490px}.barn{width:34%;top:1%}.order{padding:20px}.hint{font-size:14px}.plot img{height:auto;max-height:100%;width:99%}.supplies{top:12px;left:12px}.supplies>span>span{display:none}.tree{top:17%}}\n@media(max-width:790px){\n .shell{width:min(570px,96%);padding:14px 0 20px}header{margin:0 4px 14px}.brand>img{width:39px}.brand{gap:7px;letter-spacing:-.9px;font-size:26px}.brand small{font-size:10px;margin-top:3px;letter-spacing:.5px}nav{gap:7px}nav button{padding:0 8px;height:38px;font-size:13px;min-width:40px}nav button img{width:23px}main{display:block;border-radius:21px}\n .meadow{height:clamp(316px,81vw,420px);min-height:0}.barn{width:29%;top:-4%}.tree{top:12%;width:24%}.field{width:91%;top:10%;left:4.5%;height:64%}\n .plot .caption{padding:4px 7px;font-size:12px;min-width:58px}.plot .caption img{width:14px;height:14px}.plot img{height:100%;width:103%;max-width:103%}\n .hint{width:94%;bottom:3.4%;left:3%;font-size:13px;min-height:58px;line-height:1.28;padding:6px 8px 6px 62px;border-radius:12px}.hint img{width:54px}.hint b{font-size:11px}\n .supplies{gap:5px}.supplies>span{padding:3px 8px 3px 5px}.supplies img{width:21px}.supplies b{font-size:15px}.coin{width:16px;height:16px}\n .order{border-top:3px solid var(--ink);border-left:0;padding:15px 18px 16px;display:grid;grid-template-columns:40% 1fr;column-gap:12px;align-items:center}\n .order>*{grid-column:1/-1}.ticket{font-size:11px}.petRow{grid-column:1;grid-row:2/6;width:100%;margin:5px 0}.arrow{font-size:22px;min-width:27px;height:31px;border-radius:10px;padding:0 0 3px}#pet{width:60%;height:auto;aspect-ratio:1}#pet:before{width:100%;height:100%}#pet svg{width:96%}\n .order h1,.order .reason,.meter,.order .meter+.pair{grid-column:2;text-align:left;width:100%}h1{font-size:20px;margin:8px 0 2px}.reason{font-size:12px;margin:0;min-height:0}.meter{height:12px;margin:6px 0 4px}.pair{font-size:12px}.rule{width:100%;margin:11px 0}.choices{margin:9px 0 13px}.size{padding:4px}.size img{width:22px}.deliver{min-height:47px;font-size:16px}.deliver img{width:29px}#detail{font-size:12px;margin-top:10px}\n footer{font-size:12px;margin-top:16px}.quiet{font-size:13px}}\n@media(max-width:420px){nav button span{display:none}.order{padding:12px}.petRow{margin-left:-3px}.hint{font-size:12px}}\n@media(max-width:970px){.barn{width:24%;top:-2%}.tree{top:5%;left:-7%;width:22%}}\n@media(max-width:790px){.tree{top:4%;left:-7%;width:23%}.barn{width:20%;top:-2%;right:3%}}\n@media(prefers-reduced-motion:reduce){*{transition:none!important}}\n\n:host{display:block;font-size:16px;text-align:left;line-height:1.4;color-scheme:light}\n#paws-window{padding:0;border:0;background:#f4efce;margin:auto;width:min(446px,96vw);max-width:96vw;max-height:92vh;max-height:calc(96dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));overscroll-behavior:contain;border-radius:22px;color:var(--ink);box-shadow:0 14px 70px #15271c80}\n#paws-window::backdrop{background:#132b27a8}\n.shell{width:100%;padding:12px;display:flex;flex-direction:column}\nheader{margin:0 0 12px}\n.brand{letter-spacing:-.5px;font-size:22px;gap:6px}\n.brand img{width:36px}\n.brand small{font-size:10px;letter-spacing:0}\nnav{gap:8px}nav button,.arrow,#close{min-width:44px;min-height:44px;padding:0}nav button span{display:none}\nmain{display:block;border-radius:16px;box-shadow:none}\n.order{border:0;padding:14px 16px;display:block}\n.ticket{font-size:12px}\n.petRow{margin:6px auto;width:min(86%,268px)}\n#pet{width:92px;height:88px}#pet:before{width:88px;height:88px}#pet svg{width:82px}\n.order h1,.order .reason{text-align:center;margin:6px auto;font-size:22px}\n.order .reason{font-size:14px}\n.meter{margin:9px 0 4px}\n.rule{margin:10px 0 4px}\n.choices{margin:6px 0 13px}.size{min-height:46px}\n#detail,.pair{font-size:13px}\nfooter{display:block;text-align:center;margin:12px 0 0;font-size:13px;line-height:1.5}\nfooter div{padding:0 5px}\n#leave,.quiet{min-height:44px}\n#leave{margin:0;background:#fff9e7;color:var(--ink)}\n#sheet{max-height:85vh;width:min(395px,91vw);text-align:left}\n@media(max-height:730px){#pet{width:70px;height:64px}#pet:before,#pet svg{width:64px;height:64px}.order{padding:10px 13px}.petRow{margin:1px auto}.order h1{margin:2px auto}.shell{padding:9px}}\n@media(max-width:360px){.brand img{display:none}.sizeRow strong{font-size:13px}.size{font-size:16px}.order{padding-inline:10px}.deliver{font-size:15px}}\n@media (max-height:650px) and (min-width:600px) {\n #paws-window{width:min(800px,97vw);max-width:97vw;max-height:96dvh;border-radius:15px}\n .shell{display:grid;grid-template-columns:minmax(184px,30%) 1fr;grid-template-rows:auto 1fr auto;gap:4px 12px;padding:8px 10px}\n header{display:grid;gap:12px;justify-items:center;justify-content:center;margin:6px 0}\n .brand img{width:30px}.brand{font-size:20px}.brand small{font-size:10px}\n nav button span{display:block}nav button{padding:0 9px}\n main{grid-column:2;grid-row:1/4;display:flex;align-items:center;justify-content:center}\n .order{width:100%;padding:8px 12px;display:grid;grid-template-columns:44% 1fr;align-items:center;column-gap:10px}\n .order>*{grid-column:1/-1}.ticket{font-size:11px}.petRow{grid-column:1;grid-row:2/6;gap:3px;width:100%}\n #pet{width:66px;height:68px;min-width:0}#pet svg,#pet:before{width:100%;height:100%}\n .order h1,.order .reason,.meter,.order .meter+.pair{grid-column:2;text-align:left;width:100%;margin:1px 0}\n .order h1{font-size:18px}.order .reason{font-size:12px;line-height:1.25}.meter{height:10px}\n .rule{margin:5px 0 0}.sizeRow{height:44px}.choices{margin:0 0 8px;gap:6px}.size{padding:1px 5px;font-size:17px}\n .deliver{min-height:44px;font-size:15px;padding:4px 7px}.deliver img{width:26px}\n #detail{font-size:12px;margin:8px 0 0}.quiet{font-size:13px}\n footer{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:4px;margin:0;font-size:12px}\n #leave{font-size:14px;margin:0 0 5px}\n}\n@media (max-height:650px) and (max-width:599px){\n #paws-window{max-height:97dvh}.shell{padding:6px 9px}header{margin-bottom:8px}\n .order{padding-block:6px}.ticket{font-size:11px}.rule{margin:5px 0 0}.order h1{font-size:19px}\n .order .reason{font-size:12px;margin:2px 0}.choices{margin:0 0 7px}.size{min-height:44px}\n .deliver{min-height:44px}.meter{margin:5px 0}\n #detail{font-size:12px;margin:7px 0 0}footer{margin-top:5px;font-size:12px}\n}\n#sheet .close{position:sticky;float:right;top:0;z-index:2}\n";
'use strict';
// One activity for the farm and the hosted demonstration. The caller owns persistence.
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
      decision:s.decision,ledger:s.ledger,capacity:G.storageCapacity(s.farm),
      stats:{test:model.test_size,brier:model.validation.brier,baseline:model.validation.constant_brier}};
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
if(typeof module!=='undefined') module.exports=createActivity;

'use strict';
// No HTTP, cookies, imported saves or donation events in a bundled app.
// Read and settle against the in-memory host save. Only the activity metadata is new.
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
if(typeof module!=='undefined')module.exports=farmAdapter;

'use strict';
// Original 23-column portraits for the rescue board. Each cell is one pixel.
const drawPet=(name)=>{
  const cat=[
    '  xx               xx  ',
    '  xax             xax  ',
    '  xaax           xaax  ',
    '  xapaxxxxxxxxxxxapax  ',
    '  xapbaabaabaabaabpax  ',
    '  xaaabaabbabbaabaaax  ',
    ' xaaaccaaababaaaccaaax ',
    ' xaaccaawwwwwwwaaccaax ',
    ' xaaxxxawwwwwwwaxxxaax ',
    ' xabxhxwwwwwwwwwxhxbax ',
    'xaabxxxwwwwwwwwwxxxbaax',
    'xaaawwwwwwwwwwwwwwwaaax',
    'xpppawwwwwpppwwwwwapppx',
    ' xxxawwwwwwxwwwwwwaxxx ',
    '  xawwwwwwxwxwwwwwwax  ',
    '   xxwwwwwwwwwwwwwxx   ',
    '     xrrrrrrrrrrrx     ',
    '     xxrrryyyrrrxx     ',
    '     xawwwyyywwwax     ',
    '    xbaawwwywwwaabx    ',
    '    xwwwwxawaxwwwwx    ',
    '    xxxxxxxxxxxxxxx    '];
  const dog=[
    '       xxxxxxxxx       ',
    '     xxaaawwwaaaxx     ',
    '   xxaabaawwwaabaaxx   ',
    '  xbbbbaaawwwaaabbbbx  ',
    ' xbbbbxaaaawaaaaxbbbbx ',
    ' xbbbbxaaawwwaaaxbbbbx ',
    'xbbbbxaacawwwacaaxbbbbx',
    'xbbbbxaaxxxwxxxaaxbbbbx',
    'xbbbbxaaxhxwxhxaaxbbbbx',
    ' xbbbxabxxxwxxxbaxbbbx ',
    ' xbbxappawwwwwappaxbbx ',
    '  xxxaawwwxxxwwwaaxxx  ',
    '    xawwwxxxxxwwwax    ',
    '     xwwwwxxxwwwwx     ',
    '      xwwwxpxwwwx      ',
    '       xxxpppxxx       ',
    '      xrrrxxxrrrx      ',
    '      xarryyyrrax      ',
    '     xaawwwywwwaax     ',
    '     xaawwwwwwwaax     ',
    '     xwwwwwxwwwwwx     ',
    '     xxxxxxxxxxxxx     '];
  const colors={x:'#382b35',a:'#ed9847',b:'#ae553a',p:'#f89088',w:'#fff5d9',h:'#fff',c:'#ffcb68',r:'#249689',y:'#ffcc53'};
  if(name==='milo')Object.assign(colors,{a:'#de995c',b:'#824537',c:'#f8b869',r:'#e55f4d'});
  if(name==='pepper')Object.assign(colors,{a:'#65637b',b:'#464256',c:'#918da0',r:'#ad5884'});
  const rows=name==='milo'?dog:cat;
  const paths={};
  rows.forEach((row,y)=>[...row].forEach((v,x)=>{if(colors[v])paths[v]=(paths[v]||'')+'M'+x+' '+y+'h1v1h-1z';}));
  return '<svg viewBox="0 0 23 22" shape-rendering="crispEdges" aria-hidden="true">'+Object.keys(paths).map(v=>'<path fill="'+colors[v]+'" d="'+paths[v]+'"/>').join('')+'</svg>';
};

'use strict';
function mountPaws(root,adapter){
const $=id=>root.getElementById(id);
const onFarm=adapter.farm;
const url=onFarm?'assets/generated/':'art/';
let en=(localStorage.getItem('paws.lang')||'zh')==='en';
let data, offset=0, busy=false, tick, notice;
const T=(zh,eng)=>en?eng:zh;
const words={
 tag:['陽光農場・救援隊','Sunny Farm • Rescue team'],book:['配捐簿','Ledger'],wheat:['小麥','Wheat'],coins:['金幣','Coins'],
 miri:['米莉的提醒','Miri’s tip'],ticket:['救援訂單','Rescue order'],matched:['模擬配捐','Simulated'],choose:['這次交幾份？','Choose a bundle'],
 why:['推薦怎麼算？','Why this size?'],simulation:['模擬活動','Simulation'],noMoney:['寵物和贊助皆為虛構，不會扣款。','Fictional pets and sponsors. No money moves.'],
 rules:['玩法與配捐說明','How it works'],ripe:['收成','Harvest'],empty:['播種','Plant'],young:['澆水','Water'],
 stale:['進度已更新，請確認最新訂單。','Your farm changed. Check the updated order.'],
 no_coins:['種子錢不夠，先交一張訂單。','Deliver an order to earn coins for seeds.'],
 full:['籃子快滿了，先交單再收成。','Your basket is full. Deliver a bundle first.'],
 invalid:['無法完成操作，請重試。','Something went wrong. Please try again.'],
 short:['小麥還不夠，先收成吧。','Harvest more wheat first.'],
 limit:['這筆會超過配捐上限。','That would exceed the sponsor cap.'],
 rate:['操作太快了，稍等一下再試。','Please slow down and try again.'],
 save:['存檔失敗，已保留小麥。請確認裝置空間。','Save failed. Your wheat is safe. Check device storage.'],
 lost:['無法連線。請確認本機服務，再重新整理。','Cannot connect. Check the local server and reload.']
};
const w=k=>T(...(words[k]||words.invalid));
const petIDs=['mango','milo','pepper'];
const names={mango:['芒果','Mango'],milo:['米洛','Milo'],pepper:['胡椒','Pepper']};
const petName=p=>T(...names[p]);
const animals={
 mango:['讓中途幼貓有足夠的濕食。','Help a foster kitten get wet food.'],
 milo:['為救援犬準備保暖睡墊。','Help a rescue pup get a warm bed.'],
 pepper:['幫成貓籌措回診交通費。','Help a cat get to a follow-up visit.']
};
const art={ripe:'ripe',young:'sprout',wet:'one-light',empty:'tilled'};
const icon={ripe:'wheat',young:'water',wet:'water',empty:'sprout'};
const pic=(s)=>'<img alt="" src="'+url+(onFarm?'r89/':'')+s+'.png">';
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
  const own=data.ledger.reduce((a,b)=>a+b.rm,0), total=Object.values(data.totals).reduce((a,b)=>a+b,0);
  modal(w('book'),'<div class="reward">'+pic('basket-32')+'RM '+total+' / '+data.cap*3+'</div><p>'+
    (onFarm?T('這是這座農場的模擬紀錄。','Simulated progress on this farm.'):T('所有玩家共用模擬額度。你已累積 RM '+own+'。','Shared simulated budget. Your contribution is RM '+own+'.'))+T('每隻動物最多 RM 10，不會扣款。',' Each pet has a cap of RM 10. No payment is taken.')+'</p>'+
    petIDs.map(id=>'<div class="line">'+drawPet(id)+'<span>'+petName(id)+'</span><b>RM '+data.totals[id]+' / '+data.cap+'</b></div>').join('')+
    '<h3>'+T('我的交付紀錄','My deliveries')+'</h3>'+
    (data.ledger.length?data.ledger.map(r=>'<div class="line"><span>'+new Date(r.at).toLocaleTimeString(en?'en-GB':'zh-TW',{hour:'2-digit',minute:'2-digit',hour12:false})+' · '+petName(r.pet)+' · '+r.wheat+' '+w('wheat')+'</span><b>+ RM '+r.rm+'</b></div>').join(''):
     '<p>'+T('還沒有交付紀錄。到田裡收小麥吧！','No deliveries yet. Harvest wheat to get started.')+'</p>')+
    (onFarm?'':'<button class="action light" id="reset">'+T('重新種田','Restart the practice field')+'</button>'));
  if(onFarm)return;
  $('reset').onclick=()=>{
    modal(T('重新開始？','Start over?'),'<p>'+T('這只會重設你的示範田和金幣。配捐簿和共用額度會保留。','This restarts your practice field and coins. Your ledger and the shared budget stay intact.')+
      '</p><button class="action" id="yes">'+T('確認重新開始','Start a new demo')+'</button><button class="action light" id="cancel">'+T('保留進度','Keep playing')+'</button>');
    $('yes').onclick=()=>{ $('sheet').close();act('reset');};$('cancel').onclick=()=>$('sheet').close();
  };
}
function showGuide(){
  modal(w('rules'),'<p>'+(onFarm?T('回到農場種小麥。主線和可交付的市集訂單會先保留需要的份量。','Grow wheat on your farm. Wheat for the story and ready market orders stays reserved.'):T('點金黃色小麥收成。空地可以花一枚金幣播種，澆水能縮短等待時間。','Harvest golden wheat. Plant on empty plots for one coin. Water sprouts to speed up growth.'))+
    '</p><p>'+T('選一隻動物，交付小麥。每兩份小麥讓模擬贊助商多配捐 RM 1。交單還能賺種子錢。','Pick a pet and deliver wheat. A simulated sponsor matches RM 1 per two wheat. You also earn coins to replant.')+
    '</p><p>'+T('每隻動物最多 RM 10。贊助商、救援對象、金流都是示範，沒有實際捐款。','Each pet is capped at RM 10. All sponsors, recipients and payments are simulated.')+
    '</p><p>'+T('活動構想是由收容方核對任務，向簽約贊助商請款。遊戲金幣不能兌現。','In a pilot, shelters would verify deliveries and invoice participating sponsors. Game coins have no cash value.')+
    '</p><button class="action" id="toGame">'+T('回農場','Back to farm')+'</button>');
  $('toGame').onclick=()=>$('sheet').close();
}
function explain(){
  const d=data.decision;
  const sample=data.stats.test.toLocaleString('en-US'),error=data.stats.brier.toFixed(3),baseline=data.stats.baseline.toFixed(3);
  modal(w('why'),'<p>'+T('這張訂單開出時，可用與已成熟的小麥共有 '+d.pairs+' 組，每組兩份，最多算三組。選擇你想玩的步調，會依現在的田況重新推薦。',
    'At order creation you had '+d.pairs+' pairs ready or stored, capped at three. Pick a pace to refresh the suggestion with the current harvest.')+
    '</p><div class="choices" style="grid-template-columns:1fr 1fr">'+['quick','slow'].map((p,i)=>'<button class="size" data-pace="'+p+'" aria-pressed="'+(p===data.pace)+'">'+
    (i?T('慢慢玩','Take time'):T('趕時間','Quick visit'))+'</button>').join('')+'</div>'+
    '<p>'+T('用模擬資料估算完成率，乘上配捐金額後，選出預期金額最高的任務。你也可以自己選。','The model multiplies simulated completion probability by the match amount. The highest expected value gets the star. You can override it.')+'</p>'+
    d.options.map(o=>'<div class="line"><span>'+(d.best===o.amount?'★ ':'')+o.amount+' '+w('wheat')+' · '+Math.round(o.probability*100)+'%</span><b>'+T('預期 ','Expected ')+'RM '+o.expected.toFixed(2)+'</b></div>').join('')+
    '<p>'+T('用 '+sample+' 筆模擬資料驗證，Brier 誤差為 '+error+'，採固定完成率時為 '+baseline+'。數字越低越好，實際募款成效尚未驗證。','On '+sample+' held-out synthetic visits, Brier error is '+error+' versus '+baseline+' for a constant prediction. Lower is better. Real fundraising impact is unknown.')+'</p>');
  for(const el of root.querySelectorAll('[data-pace]'))el.onclick=()=>act('pace',{pace:el.dataset.pace});
}
function step(direction){
  let id=petIDs.indexOf(data.pet);
  for(let k=0;k<3;k++){
    id=(id+direction+3)%3;
    if(data.totals[petIDs[id]]<data.cap&&petIDs[id]!==data.pet)return act('choose',{pet:petIDs[id]});
  }
}
function renderPlots(){
  const left=data.wheat,need=data.amount-left;
  let ripe=0,bare=0;
  data.plots.forEach((p,i)=>{
    const b=$('field').children[i];
    const ms=Math.max(0,p.ms-(Date.now()-offset-data.now));
    let state=p.state;
    if(state!=='empty'&&ms===0)state='ripe';
    if(state==='ripe')ripe++;if(state==='empty')bare++;
    const label=state==='wet'?Math.ceil(ms/1000)+' s':w(state);
    const key=state+label;
    if(b.dataset.key!==key){
      b.dataset.key=key;b.className='plot '+state;
      b.disabled=state==='wet';
      b.dataset.type=({empty:'plant',young:'water',wet:'wait',ripe:'harvest'})[state];
      b.setAttribute('aria-label',T('第 '+(i+1)+' 塊田，','Plot '+(i+1)+', ')+label);
      b.innerHTML=pic('blue-cloth-wheat-field-'+art[state])+'<span class="caption">'+pic(icon[state]+'-32')+label+'</span>';
    }
  });
  const hint=!data.amount?T('三個救援目標都完成了！打開配捐簿看看。','All three goals reached! Check the ledger.'):
    need<=0?T('小麥夠了！把這一籃送給'+petName(data.pet)+'吧。','The basket is ready! Deliver it for '+petName(data.pet)+'.'):
    ripe?T('點金色的「收成」，還差 '+need+' 份小麥就能交單。','Tap Harvest on golden plots. You need '+need+' more wheat.'):
    bare?T('在空地播種。記得替新芽澆水，會長得更快。','Plant on empty ground. Water the sprouts for a faster harvest.'):
    T('小麥正在長大，澆過水的田會顯示倒數。','Wheat is growing. Watered plots show a countdown.');
  if($('hint').textContent!==hint)$('hint').textContent=hint;
}
function paint(){
  (root.host||root.documentElement).lang=en?'en':'zh-Hant';
  for(const e of root.querySelectorAll('[data-t]'))e.textContent=w(e.dataset.t);
  $('lang').textContent=T('EN','繁中');
  $('close').ariaLabel=T('關閉','Close');
  $('book').ariaLabel=w('book');
  $('prev').ariaLabel=T('上一隻','Previous pet');$('next').ariaLabel=T('下一隻','Next pet');
  if(!onFarm){$('wheat').textContent=data.wheat;$('coins').textContent=data.coins;}
  $('pet').dataset.name=data.pet;
  $('pet').innerHTML=drawPet(data.pet);
  $('name').textContent=T('幫幫'+petName(data.pet),'Help '+petName(data.pet));
  $('reason').textContent=T(...animals[data.pet]);
  $('serial').textContent='#'+String(Math.min(30,data.ledger.length+1)).padStart(2,'0');
  const total=data.totals[data.pet];
  $('fund').textContent='RM '+total+' / '+data.cap;
  $('fill').style.width=(100*total/data.cap)+'%';
  $('prev').disabled=$('next').disabled=petIDs.filter(p=>data.totals[p]<data.cap).length<2;
  for(const n of [2,4,6]){
    const el=$('size'+n);
    el.disabled=total+n/2>data.cap;
    el.setAttribute('aria-pressed',n===data.amount);
    el.setAttribute('aria-label',n+' '+w('wheat')+' · RM '+n/2);
    el.innerHTML=pic('wheat-32')+n+(n===data.decision.best?'<small>★</small>':'');
  }
  $('deliver').disabled=data.amount>0&&data.wheat<data.amount;
  $('deliver').querySelector('span').textContent=!data.amount?T('查看配捐成果','View full ledger'):
    T('交 '+data.amount+' 份小麥，模擬配捐 RM '+data.amount/2,'Deliver '+data.amount+' wheat · Simulate RM '+data.amount/2);
  $('detail').textContent=data.amount?T('可用 '+data.wheat+' 份小麥，這次需要 '+data.amount+' 份。',data.wheat+' wheat available · '+data.amount+' needed.')+(data.reserved?T('另保留 '+data.reserved+' 份給主線和市集。', ' '+data.reserved+' reserved for quests and market orders.'):''):
    T('本次模擬已完成。','Campaign complete.');
  if(onFarm){
    $('leave').textContent=data.wheat<data.amount?T('還差 '+(data.amount-data.wheat)+' 份，回農場收成','Need '+(data.amount-data.wheat)+' more · Back to farm'):T('回農場','Back to farm');
    $('leave').onclick=adapter.leave;
  }else{renderPlots();clearInterval(tick);tick=setInterval(renderPlots,500);}
}
async function sync(){
  data=await adapter.read();offset=Date.now()-data.now;paint();
}
async function act(type,extra={}){
  if(!data||busy)return;
  busy=true;
  if(!onFarm)$('field').inert=true;
  try{
    const action={type,rev:data.rev,...extra};
    const result=await adapter.play(action);
    if(result.error){await sync();toast(w(result.error));return;}
    const prev=data;data=result;offset=Date.now()-data.now;paint();
    if(type==='pace')explain();
    if(type==='harvest')toast('+'+(data.wheat-prev.wheat)+' '+w('wheat'));
    if(type==='deliver'){
      clearTimeout(notice);$('announce').textContent='';
      const a=data.ledger[0];
      modal(T('交付成功！','Basket delivered!'),'<div class="reward">'+pic('basket-32')+petName(a.pet)+' + RM '+a.rm+'</div><p>'+
        T('已扣除 '+a.wheat+' 份小麥，獲得 '+(data.coins-prev.coins)+' 枚金幣。模擬配捐已記入配捐簿。','You delivered '+a.wheat+' wheat and earned '+(data.coins-prev.coins)+' coins. The simulated match is in the ledger.')+
        '</p><button class="action" id="again">'+T('回農場','Keep farming')+'</button><button class="action light" id="receipt">'+w('book')+'</button>');
      $('again').onclick=()=>{$('sheet').close();if(onFarm)adapter.leave();};$('receipt').onclick=showLedger;
    }
  }catch{toast(w(onFarm?'save':'lost'));}finally{busy=false;if(!onFarm)$('field').inert=false;}
}
if(!onFarm)for(let i=0;i<6;i++){const b=document.createElement('button');b.onclick=()=>act(b.dataset.type,{index:i});$('field').appendChild(b);}
for(const n of [2,4,6]){const b=document.createElement('button');b.className='size';b.id='size'+n;b.onclick=()=>act('size',{amount:n});$('options').appendChild(b);}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('book').onclick=showLedger;$('how').onclick=showGuide;$('explain').onclick=explain;
$('deliver').onclick=()=>data.amount?act('deliver',{order:data.order}):showLedger();
$('close').onclick=()=>$('sheet').close();
$('lang').onclick=()=>{en=!en;localStorage.setItem('paws.lang',en?'en':'zh');paint();};
if(!onFarm)window.addEventListener('focus',()=>{if(data&&!busy&&!$('sheet').open)sync().catch(()=>toast(w('lost')));});
return sync().catch(()=>{if(!onFarm)$('hint').textContent=w('lost');else toast(w('save'));});
}

'use strict';
// Bundled into a private scope. The host owns player progress and the market UI.
const activity=createActivity(window.Game,model,()=>{
  // Some older embedded webviews expose getRandomValues but not randomUUID.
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
  shadow.innerHTML='<style>'+styles+'</style><dialog id="paws-window" aria-label="陽光農場救援隊 Sunny Paws">'+markup+'</dialog>';
  const win=shadow.getElementById('paws-window');
  const leave=()=>win.close();
  win.onclose=()=>{
    frame.remove();
    if(trigger.closest('#worldModal'))window.__farm.closeModal('worldModal');
    else document.querySelector('.side-panel')?.classList.remove('world-panel-open');
  };
  frame.addEventListener('keydown',e=>e.stopPropagation());
  document.body.appendChild(frame);
  win.showModal();
  try{mountPaws(shadow,farmAdapter(activity,host,leave));}
  catch{
    win.textContent='救援紀錄無法讀取，農場存檔未更動。請先在設定檢查備份。';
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
