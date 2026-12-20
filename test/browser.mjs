import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {crc32} from '../src/core.mjs';
const require=createRequire(import.meta.url);
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const axe=process.env.AXE_SOURCE||require.resolve('axe-core/axe.min.js');
const file=process.env.CROP_CHORUS_HTML||new URL('../dist/CropChorus.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.CHROMIUM_PATH?['--no-sandbox','--disable-dev-shm-usage']:[]});
let checks=0;
const eq=(a,b)=>{assert.deepEqual(a,b);checks++;};const ok=(v,msg)=>{assert.ok(v,msg);checks++;};
const readDownload=async(p,action)=>{
  const [download]=await Promise.all([p.waitForEvent('download'),action()]);
  return {data:await readFile(await download.path()),name:download.suggestedFilename()};
};
function readZip(buf){
  let off=0; const files=new Map();
  while(buf.readUInt32LE(off)===0x04034b50){
    const crc=buf.readUInt32LE(off+14),size=buf.readUInt32LE(off+18),namesize=buf.readUInt16LE(off+26);
    const name=buf.toString('ascii',off+30,off+30+namesize);
    const data=buf.subarray(off+30+namesize,off+30+namesize+size);
    eq(crc32(data),crc);eq(buf.readUInt16LE(off+8),0);
    files.set(name,data);off+=30+namesize+size;
  }
  eq(buf.readUInt32LE(off),0x02014b50);eq(buf.readUInt32LE(buf.length-22),0x06054b50);eq(buf.readUInt16LE(buf.length-12),files.size);
  return files;
}
const inspect=(page,b64,kind)=>page.evaluate(async({b64,kind})=>{
  const img=await createImageBitmap(new Blob([Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0))],{type:kind}));
  const c=new OffscreenCanvas(img.width,img.height);const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
  const alpha=ctx.getImageData(0,0,1,1).data[3];
  return [img.width,img.height,alpha];
},{b64,kind});
try{
  const ctx=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1440,height:1120},reducedMotion:'reduce'});
  const p=await ctx.newPage(), requests=[], errors=[];
  p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});p.on('pageerror',e=>errors.push(e.message));
  await p.goto(file);
  await p.locator('#image-size').filter({hasText:'2400 × 1500 px'}).waitFor();
  eq(await p.locator('.proof:visible').count(),4);
  eq(await p.locator('#shared-note').textContent(),'Shared by all · 32% of source');
  eq(await p.locator('#variant-count').textContent(),'4 frames');
  const ids=['Square 1:1','Tall feed 4:5','Full height 9:16','Wide 16:9','Classic photo 4:3','Landscape 3:2'];
  const can=p.getByRole('img',{name:'Full height 9:16 preview'});
  const first=await can.evaluate(c=>c.toDataURL());
  const pos=await p.locator('#map').boundingBox();
  await p.mouse.move(pos.x+pos.width*.73,pos.y+pos.height*.65);await p.mouse.down();
  await p.mouse.move(pos.x+pos.width*.16,pos.y+pos.height*.24,{steps:4});await p.mouse.up();
  await p.waitForFunction(()=>Number(document.getElementById('fx').value)<200);
  ok((await can.evaluate(c=>c.toDataURL()))!==first);
  ok(Number(await p.locator('#fy').inputValue())<270);
  await p.getByRole('button',{name:'Center focus'}).click();eq(await p.locator('#fx').inputValue(),'500');eq(await p.locator('#fy').inputValue(),'500');
  await p.locator('#fx').focus();await p.keyboard.press('ArrowRight');eq(await p.locator('#fx').inputValue(),'501');
  eq(await p.locator('#fx').getAttribute('aria-valuetext'),'50% across');
  await p.getByRole('checkbox',{name:ids[4]}).check();eq(await p.locator('.proof:visible').count(),5);
  for(const id of ids.slice(0,5))await p.getByRole('checkbox',{name:id,exact:true}).uncheck();
  eq(await p.locator('.proof:visible').count(),0);ok(await p.getByRole('button',{name:'Download ZIP'}).isDisabled());
  ok(await p.getByText('Choose an aspect ratio to preview its crop.').isVisible());
  ok(await p.getByRole('button',{name:'Save preset'}).isDisabled());
  for(const id of ids.slice(0,4))await p.getByRole('checkbox',{name:id,exact:true}).check();
  await p.getByRole('button',{name:'Load demo'}).click();await p.waitForFunction(()=>document.getElementById('fx').value==='728');
  eq(await p.locator('#fx-value').textContent(),'73%');
  await p.selectOption('#edge','1080');
  const sc=await readDownload(p,()=>p.getByRole('button',{name:'Save Square 1:1'}).click());
  eq(sc.name,'Last-Light-Trail-1x1.jpg');
  eq(await inspect(p,sc.data.toString('base64'),'image/jpeg'),[1080,1080,255]);
  const z=await readDownload(p,()=>p.getByRole('button',{name:'Download ZIP'}).click());
  eq(z.name,'Last-Light-Trail-crops.zip');
  const fs=readZip(z.data);
  eq([...fs.keys()],['Last-Light-Trail-1x1.jpg','Last-Light-Trail-4x5.jpg','Last-Light-Trail-9x16.jpg','Last-Light-Trail-16x9.jpg']);
  const expected=[[1080,1080,255],[864,1080,255],[603,1072,255],[1072,603,255]];
  let i=0;for(const bytes of fs.values())eq(await inspect(p,bytes.toString('base64'),'image/jpeg'),expected[i++]);
  // Import a real transparent image synthesized independently with Canvas.
  const png=async(w,h)=>Buffer.from(await p.evaluate(({w,h})=>{
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d');ctx.fillStyle='#248d6c';ctx.fillRect(w/3,h/3,w/3,h/3);
    return c.toDataURL().split(',')[1];
  },{w,h}),'base64');
  await p.locator('#image-file').setInputFiles({name:'QA Subject.png',mimeType:'image/png',buffer:await png(900,600)});
  await p.locator('#image-name').filter({hasText:'QA Subject.png'}).waitFor();
  eq(await p.locator('#image-size').textContent(),'900 × 600 px');eq(await p.locator('#fx').inputValue(),'500');
  await p.selectOption('#encoding','png');
  const d=await readDownload(p,()=>p.getByRole('button',{name:'Save Square 1:1'}).click());
  eq(d.name,'QA-Subject-1x1.png');eq(await inspect(p,d.data.toString('base64'),'image/png'),[600,600,0]);
  await p.selectOption('#encoding','jpg');
  const j=await readDownload(p,()=>p.getByRole('button',{name:'Save Square 1:1'}).click());
  eq(await inspect(p,j.data.toString('base64'),'image/jpeg'),[600,600,255]);
  await p.locator('#image-file').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
  await p.getByRole('status').filter({hasText:'Could not open that image'}).waitFor();eq(await p.locator('#image-name').textContent(),'QA Subject.png');
  await p.locator('#image-file').setInputFiles({name:'vector.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')});
  await p.getByRole('status').filter({hasText:'Choose a supported raster image'}).waitFor();eq(await p.locator('#image-name').textContent(),'QA Subject.png');
  // A native drop uses the same image validation and decode path.
  const drop=(await png(320,480)).toString('base64');
  await p.locator('#drop-target').evaluate((el,b64)=>{
    const data=new DataTransfer();
    data.items.add(new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],'Drop.png',{type:'image/png'}));
    el.dispatchEvent(new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}));
  },drop);
  await p.locator('#image-name').filter({hasText:'Drop.png'}).waitFor();eq(await p.locator('#image-size').textContent(),'320 × 480 px');ok(await p.getByText('320 × 180').isVisible());
  await p.locator('#image-file').setInputFiles({name:'tiny.png',mimeType:'image/png',buffer:await png(8,8)});
  await p.locator('#image-name').filter({hasText:'tiny.png'}).waitFor();ok(await p.getByRole('button',{name:'Save Wide 16:9'}).isDisabled());
  const tz=await readDownload(p,()=>p.getByRole('button',{name:'Download ZIP'}).click());
  eq([...readZip(tz.data).keys()],['tiny-1x1.jpg','tiny-4x5.jpg']);
  ok((await p.locator('#feedback').textContent()).includes('2 too small, skipped'));
  await p.selectOption('#edge','1600');
  await p.getByRole('button',{name:'Load demo'}).click();await p.locator('#image-size').filter({hasText:'2400 × 1500 px'}).waitFor();
  for(const width of [320,335,360,375,390,412,480,520,521,560,640,720,820,821,900,1024,1280,1440,1600,1920]){
    await p.setViewportSize({width,height:1030});
    const layout=await p.evaluate(()=>{
      const result={overflow:document.documentElement.scrollWidth>innerWidth+1, previewsOk:true, actionsOk:true};
      for(const box of document.querySelectorAll('.proof:not([hidden])')){
        const media=box.querySelector('.proof-media').getBoundingClientRect();
        const can=box.querySelector('canvas').getBoundingClientRect();
        const meta=box.querySelector('.proof-meta').getBoundingClientRect();
        result.previewsOk&&=can.width>0&&can.height>0&&can.bottom<=media.bottom&&media.bottom<=meta.top+1;
      }
      for(const selector of ['#open','#export-all','#center','#ratios','.export-settings','#preset-open','#preset-save']){
        const r=document.querySelector(selector).getBoundingClientRect();result.actionsOk&&=r.left>=0&&r.right<=innerWidth+1&&r.width>0;
      }
      return result;
    });
    eq(layout.overflow,false);eq(layout.previewsOk,true);eq(layout.actionsOk,true);eq(await p.locator('.proof:visible').count(),4);
  }
  for(const width of [320,390,520,821,1440,1920]){
    await p.setViewportSize({width,height:1120});
    if(width===320){await p.addScriptTag({path:axe});}
    const result=await p.evaluate(async()=>await window.axe.run({runOnly:['wcag2a','wcag2aa','wcag21aa']}));
    eq(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[]);
  }
  if(process.env.DEMO_SCREENSHOT){
    await p.setViewportSize({width:1440,height:1120});await p.mouse.move(0,0);
    await p.screenshot({path:process.env.DEMO_SCREENSHOT,fullPage:true});
  }
  // Export from the demo and import into a new tab with a different photo and focus.
  await p.getByRole('checkbox',{name:ids[0],exact:true}).uncheck();
  await p.getByRole('checkbox',{name:ids[1],exact:true}).uncheck();
  await p.selectOption('#edge','720');
  await p.selectOption('#encoding','png');
  const preset=await readDownload(p,()=>p.getByRole('button',{name:'Save preset'}).click());
  eq(preset.name,'crop-chorus-preset.json');
  eq(JSON.parse(preset.data.toString()),{type:'crop-chorus-export-preset',version:1,ratios:['story','wide'],longestEdge:720,encoding:'png'});
  ok(preset.data.length<200);
  const fresh=await ctx.newPage();
  fresh.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  fresh.on('pageerror',e=>errors.push(e.message));
  await fresh.goto(file);
  await fresh.locator('#image-size').filter({hasText:'2400 × 1500 px'}).waitFor();
  eq(await fresh.locator('.proof:visible').count(),4);
  await fresh.locator('#image-file').setInputFiles({name:'Other subject.png',mimeType:'image/png',buffer:await png(1600,1200)});
  await fresh.locator('#image-name').filter({hasText:'Other subject.png'}).waitFor();
  await fresh.locator('#fx').focus();
  await fresh.keyboard.press('End');
  await fresh.locator('#fy').focus();
  await fresh.keyboard.press('Home');
  const snapshot=()=>fresh.evaluate(()=>{
    const val=id=>document.getElementById(id).value;
    return {photo:document.getElementById('image-name').textContent,focus:[val('fx'),val('fy')],
      cap:val('edge'),format:val('encoding'),ratios:[...document.querySelectorAll('#ratios input:checked')].map(i=>i.getAttribute('aria-label')),
      previews:[...document.querySelectorAll('.proof:not([hidden]) .proof-size')].map(x=>x.textContent)};
  });
  const [chooser]=await Promise.all([fresh.waitForEvent('filechooser'),fresh.getByRole('button',{name:'Open preset'}).click()]);
  await chooser.setFiles({name:preset.name,mimeType:'application/json',buffer:preset.data});
  await fresh.getByRole('status').filter({hasText:'Export preset applied'}).waitFor();
  const restored={photo:'Other subject.png',focus:['1000','0'],cap:'720',format:'png',ratios:ids.slice(2,4),previews:['405 × 720','720 × 405']};
  eq(await snapshot(),restored);
  const output=await readDownload(fresh,()=>fresh.getByRole('button',{name:'Download ZIP'}).click());
  const images=readZip(output.data);
  eq([...images.keys()],['Other-subject-9x16.png','Other-subject-16x9.png']);
  eq((await inspect(fresh,images.get('Other-subject-9x16.png').toString('base64'),'image/png')).slice(0,2),[405,720]);
  eq((await inspect(fresh,images.get('Other-subject-16x9.png').toString('base64'),'image/png')).slice(0,2),[720,405]);
  for(const [contents,message] of [['{broken','not a supported'],[preset.data.toString().replace('"version": 1','"version": 2'),'not a supported'],[' '.repeat(4097),'under 4 KB']]){
    await fresh.locator('#preset-file').setInputFiles({name:preset.name,mimeType:'application/json',buffer:Buffer.from(contents)});
    await fresh.getByRole('status').filter({hasText:message}).waitFor();
    eq(await snapshot(),restored);
  }
  await fresh.locator('#preset-file').setInputFiles({name:preset.name,mimeType:'application/json',buffer:preset.data});
  await fresh.getByRole('status').filter({hasText:'Export preset applied'}).waitFor();
  eq(await snapshot(),restored);
  await fresh.reload();
  await fresh.locator('#image-size').filter({hasText:'2400 × 1500 px'}).waitFor();
  eq((await snapshot()).ratios,ids.slice(0,4));
  eq(requests,[]);eq(errors,[]);
  console.log(checks+' offline Chromium assertions; 20 viewport widths, six axe scans, real image and ZIP decodes, preset round trip, invalid preset protection, and no runtime web requests.');
}finally{await browser.close();}
