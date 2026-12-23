// Optional migration for previous product uploads. Run in backend after backing up the database.
import {readdir,mkdir,readFile,writeFile,copyFile,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {optimizeImage} from './services/media.js';
const apply=process.argv.includes('--apply');
const files=(await readdir('photos',{withFileTypes:true})).filter(x=>x.isFile()&&/^(?:\d+|u\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/i.test(x.name));
if(!apply){console.log(`Found ${files.length} product WebP images. Run npm run images:normalize -- --apply to create backups and update them. Non-product assets are excluded.`);process.exit(0);}
const backup='photo-backup-'+new Date().toISOString().replace(/[:.]/g,'-');await mkdir(backup,{recursive:true});await mkdir("photos/thumbs",{recursive:true});let changed=0,failed=0;
for(const f of files){const name=join('photos',f.name),tmp=name+'.r4tmp';try{const original=await readFile(name);const output=await optimizeImage('data:image/webp;base64,'+original.toString('base64'));await copyFile(name,join(backup,f.name));await writeFile(tmp,output);await rename(tmp,name);await sharp(output).resize(480,480).webp({quality:78}).toFile(join("photos/thumbs",f.name));changed++;}catch(e){failed++;console.warn('Skipped',f.name,e.message);await unlink(tmp).catch(()=>{});}}
console.log(`Updated ${changed}, skipped ${failed}. Originals: ${backup}. Product paths and database references unchanged.`);if(failed)process.exitCode=1;
