"use strict";
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
const {chromium}=require("playwright");
const out=path.resolve("artifacts/market-r87");
const base=process.env.FARM_URL||"http://127.0.0.1:8123/";
const sizes=[[390,844],[320,660],[820,1180],[1280,640],[1366,600],[844,390]];
async function bench(page){
  return page.evaluate(async()=>{
    const sample=()=>new Promise(ok=>requestAnimationFrame(ok));
    const runs=[];
    for(let pass=0;pass<3;pass++){
      let t=await sample(),dt=[];
      for(let i=0;i<100;i++){
        const n=await sample();dt.push(n-t);t=n;
      }
      runs.push(Number(dt.sort((a,b)=>a-b)[94].toFixed(2)));
    }
    return {runs,median:runs.slice().sort((a,b)=>a-b)[1]};
  });
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({headless:true,args:["--disable-gpu","--mute-audio"]});
  const report=[];
  try{
    for(const [width,height] of sizes){
      const page=await browser.newPage({viewport:{width,height},hasTouch:width<=844,serviceWorkers:"block"});
      page.setDefaultTimeout(12000);
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      const capture=label=>page.screenshot({path:path.join(out,width+"-"+label+".png")});
      const data={width,height,errors};report.push(data);
      try{
        await page.goto(base);
        await page.waitForFunction(()=>window.__farm&&window.FarmWorld&&!document.body.classList.contains("r68-loading"));
        await page.evaluate(()=>{
          const f=window.__farm.state();
          window.__farm.closeModal("worldModal");
          f.adventure.welcomeSeen=true;
          f.storage.items.wheat=16;
          window.__farm.refresh();
          if(!window.safeSave(f).ok)throw Error("Fixture not saved");
          window.FarmWorld.openMarket();
        });
        await page.locator("#worldModal [data-paws-market]").waitFor({state:"visible"});
        await capture("market");
        await page.locator("#worldModal [data-paws-market]").click();
        const dialog=page.locator("#paws-window");
        await dialog.waitFor({state:"visible"});
        assert.equal(await page.locator("#rewardedSunlightBtn").count(),0);
        for(const name of ["米洛","胡椒","芒果"]){
          await page.locator("#next").click();
          assert.equal(await page.locator("#name").textContent(),"幫幫"+name);
        }
        await page.locator("#size4").click();
        data.bounds=await dialog.evaluate(el=>({width:el.clientWidth,content:el.scrollWidth,
          tight:[...el.querySelectorAll("button")].filter(b=>b.offsetWidth&&b.offsetHeight&&(b.offsetHeight<44||b.offsetWidth<44)).map(b=>b.id)}));
        assert.equal(data.bounds.content,data.bounds.width);
        assert.deepEqual(data.bounds.tight,[]);
        await capture("activity");
        if(width===390||width===1366)data.frameTime=await bench(page);
        await page.locator("#explain").click();
        await page.getByText("慢慢玩",{exact:true}).click();
        await page.locator("#close").click();
        await page.locator("#size4").click();
        await page.locator("#deliver").click();
        await page.locator("#receipt").click();
        assert.match(await page.locator("#content").innerText(),/RM 2 \/ 30/);
        if(width===390)await capture("ledger");
        await page.locator("#close").click();
        await page.locator("#lang").click();
        await page.locator("#leave").click();
        await dialog.waitFor({state:"detached"});
        assert.equal(await page.locator("#worldModal.show").count(),0);
        await page.reload();
        await page.waitForFunction(()=>window.__farm&&!document.body.classList.contains("r68-loading"));
        data.result=await page.evaluate(()=>{
          const f=window.__farm.state();
          window.__farm.closeModal("worldModal");window.FarmWorld.openPanel("orders");
          return [f.storage.items.wheat,f.sunnyPaws.ledger.length,f.sunnyPaws.totals.mango];
        });
        assert.deepEqual(data.result,[12,1,2]);
        const second=page.locator(".side-pane [data-paws-market]");
        const pos=await second.boundingBox();
        assert.ok(pos&&pos.y>=0&&pos.y+pos.height<=height&&pos.height>=44,"Order control outside viewport");
        await second.click();
        assert.equal(await page.locator("#name").textContent(),"Help Mango");
        await page.locator("#leave").click();
        await dialog.waitFor({state:"detached"});
        assert.equal(await page.locator(".side-panel.world-panel-open").count(),0);
        assert.deepEqual(errors,[]);
      }catch(e){await capture("failed");throw e;}finally{
        fs.writeFileSync(path.join(out,"measurements.json"),JSON.stringify(report,null,2));
        console.log(JSON.stringify(data));await page.close();
      }
    }
    for(const item of report)if(item.frameTime)assert.ok(item.frameTime.median<=18,"rAF p95 exceeded 18 ms");
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
