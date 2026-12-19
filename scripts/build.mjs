import {readFile,writeFile,mkdir} from 'node:fs/promises';
const read=file=>readFile(new URL('../src/'+file,import.meta.url),'utf8');
const [template,style,core,ui,svg]=await Promise.all(['index.html','style.css','core.mjs','ui.js','demo.svg'].map(read));
const out=template.replace('/* STYLES */',()=>style).replace('/* SCRIPT */',()=>core.replace(/^export /gm,'')+'\n'+ui.replace('/* DEMO */',()=> 'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')));
await mkdir(new URL('../dist/',import.meta.url),{recursive:true});
await writeFile(new URL('../dist/CropChorus.html',import.meta.url),out);
