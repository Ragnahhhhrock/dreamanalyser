const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:+(process.env.W||720),height:720}});
 await p.goto('file://'+__dirname+'/scene.html?w='+(process.env.W||720));await p.evaluate(()=>document.fonts.ready);
 const mode=process.argv[2];
 if(mode==='test'){
  const ts=[0.7,1.2,3.6,5,5.8,7.5,9.2,10.2,12.8,13.1,14.3,16.5,17.2,20.2,23];
  for(const t of ts){await p.evaluate(t=>render(t),t);await p.waitForTimeout(30);await p.screenshot({path:`${process.env.OUT||'test'}/t${t}.png`});}
 } else {
  const fps=24,n=24*fps;
  for(let f=0;f<n;f++){await p.evaluate(t=>render(t),f/fps);await p.screenshot({path:`${(process.env.OUT||'frames')}/f${String(f).padStart(4,'0')}.png`});}
 }
 await b.close();})();
