const { chromium } = require('playwright'); const fs=require('fs'), path=require('path');
const STY = {
 A: `.narr{top:1450px;left:60px;right:60px;background:none;box-shadow:none;padding:0;color:#fff;text-align:center;font-size:54px;font-weight:800;line-height:1.4}.narr b{background:none;color:#FFB27A}.step{margin:0 auto 14px;background:#FF8A3D}`,
 B: `.narr{top:1450px;left:90px;right:90px;background:#fff;box-shadow:none;padding:28px 36px;border-radius:24px;color:#222;text-align:center;font-size:50px;font-weight:800;line-height:1.4}.narr b{background:none;color:#E2661B}.step{margin:0 auto 10px}`,
 C: `.frame{height:1250px}.narr{top:1180px;left:50px;right:50px;bottom:auto;background:rgba(20,30,48,.82);box-shadow:none;padding:24px 30px;border-radius:0 0 26px 26px;color:#fff;text-align:center;font-size:46px;font-weight:800;line-height:1.4}.narr b{background:none;color:#FFB27A}.step{margin:0 auto 10px;background:#FF8A3D;font-size:32px}`
};
(async()=>{ const sp=process.argv[2], dir=path.dirname(sp), S=JSON.parse(fs.readFileSync(sp,'utf8'));
 const b=await chromium.launch(); const out='/tmp/sty'; fs.mkdirSync(out,{recursive:true});
 for (const [k,css] of Object.entries(STY)) for (const i of [2,3]) {
  const p=await b.newPage({viewport:{width:1080,height:1920}});
  await p.addInitScript(d=>{window.COMIC=d},S);
  await p.goto('file://'+path.join(__dirname,'comic2.html')); await p.addStyleTag({content:css});
  await p.evaluate(()=>document.fonts.ready); await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
  await p.evaluate(i=>{document.getAnimations().forEach(a=>{a.finish()}); document.querySelectorAll('.sc').forEach((e,j)=>{e.getAnimations().forEach(a=>a.cancel()); e.style.opacity=j===i?1:0});},i);
  await p.screenshot({path:`${out}/${k}${i}.png`}); await p.close(); }
 await b.close(); })();
