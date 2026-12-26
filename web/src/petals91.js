/* Local farm wallet. The balance and owned units are derived from receipts, never
 * from a second mutable total. No time-based rewards and no real-money path. */
(function(root, create) {
  const api = create();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FarmPetals91 = api;
})(typeof window === 'object' ? window : globalThis, function() {
  'use strict';
  const AD = 10;
  const catalog = Object.freeze([
    ['daisy','雛菊盆栽','普通',10,1,'盆','讓窗邊多一點白色小花。'],
    ['hat','櫻花草帽','精緻',30,1,'頂','帽沿別了一小枝櫻花。'],
    ['outfit','櫻花農夫服裝','稀有',50,1,'套','穿著春天的顏色下田。'],
    ['cottage','櫻花農舍','典藏',80,1,'間','把農舍換上櫻花色屋頂。'],
    ['stonepath','花園石板','道路',10,10,'格','鋪成小徑，大家都能通行。'],
    ['fence','白木柵欄','柵欄',10,6,'段','沿著菜園圍一排，記得留個出入口。'],
    ['flowerbed','春日花圃','花圃',10,3,'座','把三座花圃分開擺，或排成一整列。'],
    ['bench','櫻花長椅','特殊家具',10,1,'件','留一張長椅，陪你看田裡的晚霞。']
  ].map(([id,name,tier,price,units,unit,detail],i) =>
      Object.freeze({id,name,tier,price,units,unit,detail,repeat:i>=4})));
  const byId = new Map(catalog.map(item=>[item.id,item]));
  const item = id=>byId.get(id);
  const own = (o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const validId = id=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,96}$/.test(id) && !own(Object.prototype,id);
  const map = obj=>obj && typeof obj==='object' && !Array.isArray(obj);
  const classic = sku=>byId.has(sku) && !item(sku).repeat;
  const eligible = (id,e)=>validId(id) && e && e.id===id;
  function migrate(r) {
    if (r.wallet) return r.wallet;
    const folded={}, covered=new Map();
    for (const [id,e] of Object.entries(r.events)) {
      if (!eligible(id,e) || e.kind!=='item' || !classic(e.target)) continue;
      if (!covered.has(e.target)) covered.set(e.target,[]);
      if (e.result==='earned') covered.get(e.target).push(id);
    }
    // Freeze the choice at upgrade. A delayed video for a partially earned
    // product must give ten petals, not also unlock the original product.
    for (const [id,e] of Object.entries(r.events)) {
      if (!eligible(id,e) || e.kind!=='item' || !classic(e.target)) continue;
      if (covered.get(e.target).length*AD >= item(e.target).price) continue;
      if (['earned','pending','cancelled'].includes(e.result)) folded[id]=e.target;
    }
    const w=r.wallet={v:1,farmId:r.farmId,folded,orders:{},seen:0};
    return w;
  }
  function inspect(r) {
    const w=r?.wallet;
    if (!w || w.v!==1 || w.farmId!==r.farmId || !r.farmId || !map(w.orders) ||
       !map(w.folded) || !map(r.events) || !Number.isSafeInteger(w.seen) || w.seen<0) return null;
    const owned={}, complete={}, converted={};
    let ads=0, legacy=0, spent=0;
    for(const [id,sku] of Object.entries(w.folded)) {
      const e=r.events[id];
      if(!eligible(id,e) || !classic(sku) || e.kind!=='item' || e.target!==sku) return null;
    }
    for (const [id,e] of Object.entries(r.events)) {
      if(!eligible(id,e) || e.result!=='earned') continue;
      if (e.kind==='petal' && e.target==='wallet') ads++;
      if (e.kind!=='item' || !classic(e.target)) continue;
      const sku=e.target;
      if(w.folded[id]===sku) {
        const n=converted[sku]||0;
        if(n*AD<item(sku).price){converted[sku]=n+1;legacy+=AD;}
      } else complete[sku]=(complete[sku]||0)+1;
    }
    for(const [sku,n] of Object.entries(complete)) if(n*AD>=item(sku).price)owned[sku]=1;
    for(const [id,o] of Object.entries(w.orders)){
      const product=item(o?.sku);
      if(!validId(id) || own(r.events,id) || !product || o.count!==product.units || o.paid!==product.price ||
          (!product.repeat && owned[o.sku]))return null;
      owned[o.sku]=(owned[o.sku]||0)+o.count;
      spent+=o.paid;
    }
    const balance=ads*AD+legacy-spent;
    if(!Number.isSafeInteger(balance)||balance<0||w.seen>legacy)return null;
    return {balance,owned,spent,ads,legacy,converted,unseen:legacy>w.seen};
  }
  function quantity(s,sku) {
    if(!item(sku))return 0;
    return inspect(s?.r90Rewards)?.owned[sku]||0;
  }
  // Per-SKU storage, independent of crop space. The map can hold at most
  // one piece on a cell; a full map's worth of each type can be collected.
  function capacity(s) {
    return Math.max(264,s?.map?.tiles?.length||0);
  }
  function quote(s,sku,summary=inspect(s?.r90Rewards)) {
    const p=item(sku);
    if(!p||!summary)return {ok:false,reason:'invalid'};
    const n=summary.owned[sku]||0;
    if(!p.repeat&&n)return {ok:false,reason:'owned'};
    if(p.repeat&&n+p.units>capacity(s))return {ok:false,reason:'full'};
    if(summary.balance<p.price)return {ok:false,reason:'funds',short:p.price-summary.balance};
    return {ok:true,sku,before:summary.balance,after:summary.balance-p.price,quantity:n+p.units};
  }
  function hasSpace(s,summary=inspect(s?.r90Rewards)) {
    return !!summary && catalog.some(p=>['funds',undefined].includes(quote(s,p.id,summary).reason));
  }
  function purchase(s,sku,id,save) {
    const r=s?.r90Rewards,w=r?.wallet,p=item(sku);
    if(!p || !w || !validId(id) || own(r.events,id) || own(w.orders,id))return {ok:false,reason:'duplicate'};
    const result=quote(s,sku);
    if(!result.ok)return result;
    w.orders[id]={sku,paid:p.price,count:p.units};
    try { if(save(s)===true)return result; } catch(_) { /* roll back below */ }
    delete w.orders[id];
    return {ok:false,reason:'save'};
  }
  // A restored snapshot may only contribute receipts for this exact farm.
  // Reject a fork instead of adding balances or allowing two spends.
  function canReplace(before,after) {
    if(!before?.wallet)return true;
    if(!after?.wallet || before.farmId!==after.farmId)return false;
    const contains=(a,b)=>Object.entries(a).every(([id,o])=>{
      const t=b?.[id];
      return t && t.sku===o.sku && t.count===o.count && t.paid===o.paid;
    });
    return contains(before.wallet.orders,after.wallet.orders) &&
      Object.entries(before.wallet.folded).every(([id,sku])=>after.wallet.folded[id]===sku) &&
      Object.entries(before.events).every(([id,e])=>{
        if(e?.result!=='earned'||!['item','petal'].includes(e.kind))return true;
        const newer=after.events[id];
        return newer?.result==='earned' && newer.kind===e.kind && newer.target===e.target;
      });
  }
  function restoreLedger(result,a,b){
    if(!a?.wallet&&!b?.wallet)return result;
    if(a?.farmId&&b?.farmId&&a.farmId!==b.farmId)throw Error('different_farms');
    const source=canReplace(a,b)?b:canReplace(b,a)?a:null;
    if(!source?.wallet)throw Error('conflicting_orders');
    result.wallet=JSON.parse(JSON.stringify(source.wallet));
    result.wallet.seen=Math.max(a?.wallet?.seen||0,b?.wallet?.seen||0);
    if(!inspect(result))throw Error('invalid_wallet');
    return result;
  }
  return Object.freeze({AD,catalog,item,migrate,inspect,quantity,quote,capacity,hasSpace,purchase,canReplace,restoreLedger});
});
