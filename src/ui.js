const $=id=>document.getElementById(id);
const map=$('map'), proofs=$('proofs'), selected=new Set(formats.slice(0,4).map(f=>f.key)), entries=new Map();
let image=null, name='', fx=.728, fy=.648, pointer=null, loadId=0, busy=false;
const say=(s,error=false)=>{$('feedback').textContent=s;$('feedback').dataset.error=String(error);};
function drawCrop(c,crop,width,height){
  c.width=width;c.height=height;const ctx=c.getContext('2d');
  ctx.imageSmoothingQuality='high';ctx.drawImage(image,crop.x,crop.y,crop.w,crop.h,0,0,width,height);
}
function options(){return {edge:Number($('edge').value),kind:$('encoding').value};}
function current(){
  if(!image)return [];
  const {edge}=options();
  return formats.filter(f=>selected.has(f.key)).map(f=>{
    const crop=frame(image.naturalWidth,image.naturalHeight,f.w,f.h,fx,fy);
    return {...f,crop,size:pixels(crop,f.w,f.h,edge)};
  });
}
function paintMap(items){
  const iw=image.naturalWidth, ih=image.naturalHeight;
  const k=Math.min(1000/iw,675/ih,1);map.width=Math.max(1,Math.round(iw*k));map.height=Math.max(1,Math.round(ih*k));
  const ctx=map.getContext('2d'), sx=map.width/iw, sy=map.height/ih;
  ctx.drawImage(image,0,0,map.width,map.height);
  const intersection=shared(items.map(f=>f.crop));
  const rel=f=>[f.x*sx,f.y*sy,f.w*sx,f.h*sy];
  if(intersection){ctx.fillStyle='#100e23a5';ctx.beginPath();ctx.rect(0,0,map.width,map.height);ctx.rect(...rel(intersection));ctx.fill('evenodd');}
  for(const f of items){const [x,y,w,h]=rel(f.crop),p=Math.min(w,h,3);ctx.strokeStyle=f.color;ctx.lineWidth=3;ctx.strokeRect(x+p/2,y+p/2,w-p,h-p);}
  if(intersection){const [x,y,w,h]=rel(intersection);ctx.strokeStyle='#edffb5';ctx.lineWidth=2;ctx.setLineDash([8,7]);ctx.strokeRect(x+1,y+1,Math.max(0,w-2),Math.max(0,h-2));ctx.setLineDash([]);}
  const px=fx*map.width,py=fy*map.height;ctx.strokeStyle='#1a1722';ctx.lineWidth=8;ctx.beginPath();ctx.arc(px,py,10,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#d1f67e';ctx.beginPath();ctx.arc(px,py,4,0,Math.PI*2);ctx.fill();
  $('shared-note').textContent=intersection?'Shared by all · '+Math.round(100*(intersection.w/iw)*(intersection.h/ih))+'% of source':'No frames selected';
}
function sync(){
  $('fx').value=Math.round(fx*1000);$('fy').value=Math.round(fy*1000);
  $('fx-value').textContent=Math.round(fx*100)+'%';$('fy-value').textContent=Math.round(fy*100)+'%';
  $('fx').setAttribute('aria-valuetext',$('fx-value').textContent+' across');$('fy').setAttribute('aria-valuetext',$('fy-value').textContent+' down');
  if(!image){$('export-all').disabled=true;return;}
  const items=current();paintMap(items);
  $('variant-count').textContent=items.length+(items.length===1?' frame':' frames');
  $('export-all').disabled=busy||!items.some(f=>f.size);
  for(const f of items){
    const el=entries.get(f.key);
    const k=Math.min(620/f.crop.w,420/f.crop.h,1);
    drawCrop(el.canvas,f.crop,Math.max(1,Math.round(f.crop.w*k)),Math.max(1,Math.round(f.crop.h*k)));
    el.size.textContent=f.size?f.size.w+' × '+f.size.h:'Source too small';
    el.save.disabled=busy||!f.size;
  }
}
function syncProofs(){
  for(const [key,entry] of entries){
    entry.input.checked=selected.has(key);
    entry.article.hidden=!entry.input.checked;
  }
  $('preset-save').disabled=!selected.size;
  empty.hidden=selected.size>0;
  sync();
}
for(const f of formats){
  const label=document.createElement('label');label.className='ratio';label.style.setProperty('--accent',f.color);
  const input=document.createElement('input');input.type='checkbox';input.checked=selected.has(f.key);
  const ratio=f.w+':'+f.h;input.setAttribute('aria-label',f.name+' '+ratio);
  input.addEventListener('change',()=>{input.checked?selected.add(f.key):selected.delete(f.key);syncProofs();});
  label.append(input,ratio);$('ratios').append(label);
  const article=document.createElement('article');article.className='proof';article.style.setProperty('--accent',f.color);
  const media=document.createElement('div');media.className='proof-media';
  const canvas=document.createElement('canvas');canvas.setAttribute('aria-label',f.name+' '+ratio+' preview');canvas.setAttribute('role','img');media.append(canvas);
  const meta=document.createElement('div');meta.className='proof-meta';
  const title=document.createElement('div');title.className='proof-name';title.textContent=f.name+' · '+ratio;
  const size=document.createElement('small');size.className='proof-size';title.append(size);
  const save=document.createElement('button');save.type='button';save.className='quiet save';save.textContent='Save';save.disabled=true;
  save.setAttribute('aria-label','Save '+f.name+' '+ratio);
  save.addEventListener('click',()=>download(false,f.key));meta.append(title,save);article.append(media,meta);proofs.append(article);entries.set(f.key,{article,canvas,size,save,input});
}
const empty=document.createElement('p');empty.className='empty';empty.textContent='Choose an aspect ratio to preview its crop.';proofs.append(empty);
let raf=0;
function focusPoint(e){const r=map.getBoundingClientRect();fx=clamp((e.clientX-r.left)/r.width,0,1);fy=clamp((e.clientY-r.top)/r.height,0,1);if(!raf)raf=requestAnimationFrame(()=>{raf=0;sync();});}
map.addEventListener('pointerdown',e=>{if(!image||!e.isPrimary||e.button!==0)return;pointer=e.pointerId;map.setPointerCapture(pointer);focusPoint(e);});
map.addEventListener('pointermove',e=>{if(e.pointerId===pointer)focusPoint(e);});
for(const type of ['pointerup','pointercancel','lostpointercapture']) map.addEventListener(type,e=>{if(e.pointerId===pointer){if(type==='pointerup')focusPoint(e);pointer=null;}});
for(const [id,isX] of [['fx',true],['fy',false]])$(id).addEventListener('input',e=>{if(isX)fx=e.target.value/1000;else fy=e.target.value/1000;sync();});
$('center').addEventListener('click',()=>{fx=fy=.5;sync();});
for(const id of ['edge','encoding'])$(id).addEventListener('change',sync);
async function load(source,label,x=.5,y=.5){
  const seq=++loadId, img=new Image();
  try{
    img.src=source;await img.decode();
    if(seq!==loadId)return;
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>48000000){
      say('Use an image under 48 megapixels. The current photo is unchanged.',true);return;
    }
    image=img;name=label;fx=x;fy=y;$('image-name').textContent=label;$('image-name').title=label;
    $('image-size').textContent=img.naturalWidth+' × '+img.naturalHeight+' px';syncProofs();say('Image ready.');
  }catch{if(seq===loadId)say('Could not open that image. Try JPEG, PNG or WebP. The current photo is unchanged.',true);}
}
async function openFile(file){
  if(!file)return;
  if(!/\.(jpe?g|png|webp|avif|gif|bmp)$/i.test(file.name)||!file.size||file.size>36*1024*1024){say('Choose a supported raster image under 36 MB. The current photo is unchanged.',true);return;}
  const url=URL.createObjectURL(file);
  try{await load(url,file.name);}finally{URL.revokeObjectURL(url);}
}
$('open').addEventListener('click',()=>$('image-file').click());
$('image-file').addEventListener('change',e=>{const file=e.currentTarget.files[0];e.currentTarget.value='';void openFile(file);});
const stage=$('drop-target');
stage.addEventListener('dragover',e=>{if(!Array.from(e.dataTransfer.types).includes('Files'))return;e.preventDefault();e.dataTransfer.dropEffect='copy';stage.classList.add('dragging');});
stage.addEventListener('dragleave',e=>{if(!stage.contains(e.relatedTarget))stage.classList.remove('dragging');});
stage.addEventListener('drop',e=>{e.preventDefault();stage.classList.remove('dragging');void openFile(e.dataTransfer.files[0]);});
const demo='/* DEMO */';
$('demo').addEventListener('click',()=>load(demo,'Last Light Trail · Demo',.728,.648));
function saveFile(blob,label){
  const a=document.createElement('a'), url=URL.createObjectURL(blob);
  try{a.href=url;a.download=label;document.body.append(a);a.click();a.remove();}finally{setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
$('preset-save').addEventListener('click',()=>{
  if(!selected.size)return;
  const {edge,kind}=options();
  const preset=makePreset({ratios:[...selected],longestEdge:edge,encoding:kind});
  saveFile(new Blob([JSON.stringify(preset,null,2)+'\n'],{type:'application/json'}),'crop-chorus-preset.json');
  say('Preset download started. It contains settings only.');
});
let presetLoadId=0;
async function openPreset(file){
  if(!file)return;
  const seq=++presetLoadId;
  if(!file.size || file.size>presetMaxBytes){
    say('Choose a Crop Chorus preset under 4 KB. Current settings are unchanged.',true);return;
  }
  try{
    const preset=parsePreset(await file.text());
    if(seq!==presetLoadId)return;
    selected.clear();
    for(const key of preset.ratios)selected.add(key);
    $('edge').value=String(preset.longestEdge);
    $('encoding').value=preset.encoding;
    syncProofs();
    say('Export preset applied. Photo and focus are unchanged.');
  }catch{
    if(seq===presetLoadId)say('This is not a supported Crop Chorus preset. Current settings are unchanged.',true);
  }
}
$('preset-open').addEventListener('click',()=>$('preset-file').click());
$('preset-file').addEventListener('change',e=>{const file=e.currentTarget.files[0];e.currentTarget.value='';void openPreset(file);});
async function renderFile(img,f,kind,base){
  const canvas=document.createElement('canvas');canvas.width=f.size.w;canvas.height=f.size.h;
  const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';
  if(kind==='jpg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);}
  ctx.drawImage(img,f.crop.x,f.crop.y,f.crop.w,f.crop.h,0,0,f.size.w,f.size.h);
  const mime=kind==='jpg'?'image/jpeg':'image/png';
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b&&b.type===mime?resolve(b):reject(new Error('Could not encode this image')),mime,.92));
  return {blob,name:base+'-'+f.w+'x'+f.h+'.'+kind};
}
async function download(all,key){
  if(busy)return;
  const chosen=current().filter(f=>all||f.key===key), items=chosen.filter(f=>f.size);
  if(!items.length)return;
  const img=image, base=fileBase(name.replace(' · Demo','')), {kind}=options();
  busy=true;sync();say('Preparing download…');
  try{
    if(all){
      const files=[];
      for(const f of items){const out=await renderFile(img,f,kind,base);files.push({name:out.name,bytes:new Uint8Array(await out.blob.arrayBuffer())});}
      saveFile(new Blob(zipStore(files),{type:'application/zip'}),base+'-crops.zip');
      say('ZIP download started: '+files.length+' images.'+(items.length<chosen.length?' '+(chosen.length-items.length)+' too small, skipped.':''));
    }else{
      const out=await renderFile(img,items[0],kind,base);saveFile(out.blob,out.name);say('Download started: '+out.name+'.');
    }
  }catch{say('Could not export the selected crop. Try a smaller edge cap.',true);}
  finally{busy=false;sync();}
}
$('export-all').addEventListener('click',()=>download(true));
syncProofs();void load(demo,'Last Light Trail · Demo',.728,.648);
