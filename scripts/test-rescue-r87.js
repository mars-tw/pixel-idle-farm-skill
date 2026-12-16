"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {randomUUID}=require("node:crypto");
const G=require("../src/game"),S=require("../src/state"),A=require("../src/adventure");
const src=fs.readFileSync("src/sunny-paws.js","utf8");
assert.doesNotMatch(src,/fetch\(|\/api\/|\.sqlite|kaggle\.com|registration\.json/);
const box={window:{Game:G},document:{addEventListener(){}},crypto:{randomUUID},structuredClone};
vm.runInNewContext(src.replace("const host={","globalThis.testApi={activity,farmAdapter};const host={"),box);
const {activity,farmAdapter}=box.testApi;
const now=Date.UTC(2026,11,16);
for(const pace of ["quick","slow"])for(let pairs=0;pairs<4;pairs++)for(let left=0;left<=10;left++){
  const d=activity.recommend(pace,pairs,left);
  assert.equal(d.options.length,Math.min(3,left));
  assert.ok(d.best<=2*left);
  for(const o of d.options)assert.ok(o.expected<=d.options.find(x=>x.amount===d.best).expected);
}
for(const save of [false,true]){
  const f=S.defaultState(now);A.ensure(f,now);
  f.storage.items.wheat=8;
  f.orders=[{id:"local",wants:{wheat:2},expiresAt:now+50000}];
  const board=structuredClone(f.orders);
  const host={state:()=>f,save:()=>save,refresh(){},clock:()=>now};
  const api=farmAdapter(activity,host,()=>{});
  assert.equal(api.read().wheat,4);
  const action={type:"deliver",order:api.read().order,rev:0};
  assert.equal(api.read().amount,4);
  const oldCoins=f.coins;
  const result=api.play(action);
  if(save){
    assert.equal(result.totals.mango,2);assert.equal(result.wheat,0);assert.ok(f.coins>oldCoins);
    assert.equal(api.play(action).error,"stale");
    const loaded=S.migrate(JSON.parse(JSON.stringify(f)));
    assert.equal(loaded.sunnyPaws.ledger.length,1);
    assert.equal(loaded.storage.items.wheat,4);
  }else{
    assert.equal(result.error,"save");assert.equal(f.storage.items.wheat,8);
    assert.equal(f.sunnyPaws,undefined);assert.equal(oldCoins,f.coins);
  }
  assert.deepEqual(f.orders,board);
}
for(const file of ["index.html","src/world-ui.js"])assert.match(fs.readFileSync(file,"utf8"),/data-paws-market/);
assert.match(fs.readFileSync("sw.js","utf8"),/versioned\("\.\/src\/sunny-paws\.js"\)/);
for(const file of ["privacy.html","support.html"]){
 const link="https://mars-tw.github.io/pixel-idle-farm-skill/"+file;
 assert.ok(fs.readFileSync("src/ui.js","utf8").includes(link));
 assert.ok(fs.readFileSync(file,"utf8").includes(link));
}
console.log("R87 rescue: 88 budgets and contexts, save, reload, stock protection, deduplication and help links OK");
