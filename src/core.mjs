export const formats = [
  {key:'square', name:'Square', w:1, h:1, color:'#f1c75c'},
  {key:'portrait', name:'Tall feed', w:4, h:5, color:'#e98fbf'},
  {key:'story', name:'Full height', w:9, h:16, color:'#baf263'},
  {key:'wide', name:'Wide', w:16, h:9, color:'#86cfff'},
  {key:'classic', name:'Classic photo', w:4, h:3, color:'#ecaa83'},
  {key:'landscape', name:'Landscape', w:3, h:2, color:'#b6a2f8'}
];
export const presetMaxBytes=4096;
const presetType='crop-chorus-export-preset';
function presetSettings(value) {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new TypeError('Invalid export preset');
  const {ratios,longestEdge,encoding}=value;
  if (!Array.isArray(ratios) || !ratios.length || ratios.length>formats.length ||
      new Set(ratios).size!==ratios.length || ratios.some(key=>!formats.some(f=>f.key===key)) ||
      ![720,1080,1600,2400].includes(longestEdge) || !['jpg','png'].includes(encoding)) {
    throw new TypeError('Invalid export preset settings');
  }
  return {ratios:formats.filter(f=>ratios.includes(f.key)).map(f=>f.key),longestEdge,encoding};
}
export function makePreset(value) {
  return {type:presetType,version:1,...presetSettings(value)};
}
export function parsePreset(text) {
  if (typeof text!=='string' || new TextEncoder().encode(text).length>presetMaxBytes) throw new RangeError('Export preset is too large');
  const value=JSON.parse(text);
  if (value?.type!==presetType || value.version!==1 ||
      Object.keys(value).length!==5 || !['ratios','longestEdge','encoding'].every(key=>Object.hasOwn(value,key))) {
    throw new TypeError('Not a supported Crop Chorus export preset');
  }
  return presetSettings(value);
}
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function frame(width,height,rw,rh,fx,fy) {
  if (![width,height,rw,rh].every(v=>Number.isFinite(v)&&v>0) || ![fx,fy].every(Number.isFinite)) throw new RangeError('Invalid crop geometry');
  let w=Math.min(width,height*rw/rh), h=Math.min(height,width*rh/rw);
  return {x:clamp(width*fx-w/2,0,width-w),y:clamp(height*fy-h/2,0,height-h),w,h};
}
export function shared(frames) {
  if(!frames.length) return null;
  const x=Math.max(...frames.map(f=>f.x)), y=Math.max(...frames.map(f=>f.y));
  return {x,y,w:Math.max(0,Math.min(...frames.map(f=>f.x+f.w))-x),h:Math.max(0,Math.min(...frames.map(f=>f.y+f.h))-y)};
}
export function pixels(crop,rw,rh,edge) {
  const scale=Math.floor(Math.min(crop.w/rw,crop.h/rh,edge/Math.max(rw,rh))+1e-9);
  if(scale<1) return null;
  return {w:rw*scale,h:rh*scale};
}
export const fileBase=name=>name.replace(/\.[^.]+$/,'').normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'image';
const crcTable=Uint32Array.from({length:256},(_,i)=>{ let c=i; for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);return c;});
export function crc32(bytes) {let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export function zipStore(entries) {
  const parts=[], records=[];
  let offset=0;
  const header=n=>{const a=new Uint8Array(n);return [a,new DataView(a.buffer)]};
  for (const {name,bytes} of entries) {
    if(!/^[A-Za-z0-9_.-]+$/.test(name)) throw new Error('Invalid output file name');
    const label=new TextEncoder().encode(name), length=bytes.length, crc=crc32(bytes);
    const [local,l]=header(30);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);
    l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,length,true);l.setUint32(22,length,true);l.setUint16(26,label.length,true);
    const [central,c]=header(46);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);
    c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,length,true);c.setUint32(24,length,true);
    c.setUint16(28,label.length,true);c.setUint32(42,offset,true);
    parts.push(local,label,bytes);records.push(central,label);offset+=local.length+label.length+length;
  }
  const [end,e]=header(22);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,records.reduce((a,b)=>a+b.length,0),true);e.setUint32(16,offset,true);
  return [...parts,...records,end];
}
