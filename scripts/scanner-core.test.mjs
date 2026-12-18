import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
const source=await readFile(new URL("../scanner-core.js",import.meta.url),"utf8");
const sandbox={window:{}};
vm.runInNewContext(source,sandbox,{filename:"scanner-core.js"});
const core=sandbox.window.JCS_SCANNER_CORE;
test("permite captura manual aunque el detector no reconozca el auto",()=>{
 assert.equal(core.canCapture(0,4,true),true);
 assert.equal(core.canCapture(2,4,true),true);
});
test("bloquea captura si la cámara no está lista o se alcanzó el límite",()=>{
 assert.equal(core.canCapture(0,4,false),false);
 assert.equal(core.canCapture(4,4,true),false);
 assert.equal(core.canCapture(-1,4,true),false);
 assert.equal(core.canCapture(0,0,true),false);
});
test("reduce imágenes grandes sin deformar su proporción",()=>{
 assert.deepEqual(JSON.parse(JSON.stringify(core.imageSize(4000,3000))),{width:1600,height:1200});
 assert.deepEqual(JSON.parse(JSON.stringify(core.imageSize(3000,4000))),{width:1200,height:1600});
});
test("no amplía fotografías pequeñas",()=>{
 assert.deepEqual(JSON.parse(JSON.stringify(core.imageSize(640,480))),{width:640,height:480});
});
test("rechaza dimensiones inválidas",()=>{
 assert.throws(()=>core.imageSize(0,480),e=>e?.name==="RangeError");
 assert.throws(()=>core.imageSize(640,Number.NaN),e=>e?.name==="RangeError");
 assert.throws(()=>core.imageSize(640,480,-1),e=>e?.name==="RangeError");
});

function sample(w,h,fn){const d=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=fn(x,y),p=(y*w+x)*4;d[p]=d[p+1]=d[p+2]=v;d[p+3]=255;}return d;}
test("detecta imagen oscura",()=>{
 const q=core.imageQuality(sample(32,32,()=>20),32,32);
 assert.equal(q.light,"baja");assert.equal(q.ok,false);
});
test("detecta imagen sin detalle como borrosa",()=>{
 const q=core.imageQuality(sample(32,32,()=>128),32,32);
 assert.equal(q.focus,"borrosa");assert.equal(q.ok,false);
});
test("acepta imagen con buena luz y bordes nítidos",()=>{
 const q=core.imageQuality(sample(32,32,(x,y)=>((x>>2)+(y>>2))%2?200:60),32,32);
 assert.equal(q.light,"ok");assert.equal(q.focus,"nítida");assert.equal(q.ok,true);
});
test("rechaza muestras de calidad inválidas",()=>{
 assert.throws(()=>core.imageQuality(new Uint8ClampedArray(4),2,2),e=>e?.name==="RangeError");
});
