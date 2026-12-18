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

test("frameQuality detecta imagen borrosa (uniforme) y sin aviso con bordes marcados",()=>{
 const w=20,h=20;
 const flat=new Uint8ClampedArray(w*h).fill(128);
 const q1=core.frameQuality(flat,w,h);
 assert.equal(q1.sharpness,0);
 assert.ok(q1.warnings.includes("borrosa"));
 const sharp=new Uint8ClampedArray(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)sharp[y*w+x]=((x+y)%2)?255:0;
 const q2=core.frameQuality(sharp,w,h);
 assert.ok(q2.sharpness>=60);
 assert.ok(!q2.warnings.includes("borrosa"));
});
test("frameQuality avisa poca luz y sobreexposición",()=>{
 const dark=new Uint8ClampedArray(100).fill(20);
 assert.ok(core.frameQuality(dark,10,10).warnings.includes("poca luz"));
 const bright=new Uint8ClampedArray(100).fill(250);
 assert.ok(core.frameQuality(bright,10,10).warnings.includes("sobreexpuesta"));
});
test("frameQuality rechaza datos inválidos",()=>{
 assert.throws(()=>core.frameQuality(new Uint8ClampedArray(4),2,2),e=>e?.name==="RangeError");
 assert.throws(()=>core.frameQuality(new Uint8ClampedArray(5),10,10),e=>e?.name==="RangeError");
});
