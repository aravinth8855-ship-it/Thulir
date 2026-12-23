import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../backend/package.json',import.meta.url));const sharp=require('sharp');
const {optimizeImage}=await import('../backend/services/media.js');
const inner=await sharp({create:{width:360,height:120,channels:3,background:'#a23b63'}}).png().toBuffer();
const padded=await sharp({create:{width:400,height:400,channels:3,background:'#ffffff'}}).composite([{input:inner,top:140,left:20}]).png().toBuffer();
const landscape=await sharp({create:{width:900,height:300,channels:3,background:'#a23b63'}}).png().toBuffer();
const portrait=await sharp({create:{width:300,height:900,channels:3,background:'#a23b63'}}).png().toBuffer();
for(const original of [padded,landscape,portrait]){const data='data:image/png;base64,'+original.toString('base64'),out=await optimizeImage(data),again=await optimizeImage(data);assert(out.equals(again));const meta=await sharp(out).metadata();assert.equal(meta.width,1200);assert.equal(meta.height,1200);assert.equal(meta.format,'webp');const pixel=await sharp(out).extract({left:0,top:0,width:1,height:1}).raw().toBuffer();assert(pixel[0]<200&&pixel[1]<100&&pixel[2]<150,'No white padding');}
await assert.rejects(()=>optimizeImage('data:image/png;base64,'+Buffer.alloc(5*1024*1024+1).toString('base64')),/5 MB/);await assert.rejects(()=>optimizeImage('data:image/png;base64,abcd'),/decoded/);console.log('PASS Sharp: padded, portrait and landscape images filled 1200 x 1200 WebP; deterministic preview; oversized/invalid uploads rejected');
