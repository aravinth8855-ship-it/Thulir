import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {optimizeImage} from '../backend/services/media.js';
const require=createRequire(new URL('../backend/package.json',import.meta.url));const sharp=require('sharp');
const source=await sharp({create:{width:300,height:150,channels:3,background:'#854359'}}).png().toBuffer();
for(const fit of ['fill','cover','contain']){const b=await optimizeImage('data:image/png;base64,'+source.toString('base64'),fit);const m=await sharp(b).metadata();assert.equal(m.width,1200);assert.equal(m.height,1200);assert.equal(m.format,'webp');}
await assert.rejects(()=>optimizeImage('bad','invalid'),/Invalid image fit/);
console.log('PASS: all three image fit modes');
