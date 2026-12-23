import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { writeFile, mkdir } from "node:fs/promises";
export const MAX_IMAGE=5*1024*1024;
const invalid=(message)=>Object.assign(new Error(message),{status:400});
export async function optimizeImage(photo,fit="fill"){
 if(!["fill","cover","contain"].includes(fit))throw invalid("Invalid image fit");
 const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(photo||"");
 if(!match)throw invalid("Use JPG, PNG or WebP images");
 const buffer=Buffer.from(match[2],"base64");
 if(!buffer.length||buffer.length>MAX_IMAGE)throw invalid("Maximum upload size is 5 MB per image");
 try {
  const image=sharp(buffer,{limitInputPixels:40000000,failOn:"error"});
  const meta=await image.metadata();if(!["jpeg","png","webp"].includes(meta.format)||meta.pages>1)throw Error("Invalid image");
  let result;
  for(const quality of [85,78,70,60]){
   result=await image.clone().rotate().flatten({background:"#fff8f6"}).trim({threshold:12}).resize(1200,1200,{fit,background:"#ffffff"}).webp({quality}).toBuffer();
   if(result.length<=300*1024)break;
  }
  return result;
 }catch{throw invalid("Image could not be decoded. Use a valid JPG, PNG or WebP image.");}
}
export async function saveImage(photo,fit="fill"){const buffer=await optimizeImage(photo,fit);const id=randomUUID(),image="/photos/"+id+".webp";await mkdir("photos/thumbs",{recursive:true});await mkdir("private-originals",{recursive:true,mode:0o700});await writeFile("private-originals/"+id+".bin",Buffer.from(photo.split(",")[1],"base64"),{mode:0o600});await writeFile("photos/thumbs/"+id+".webp",await sharp(buffer).resize(480,480).webp({quality:78}).toBuffer());await writeFile("."+image,buffer);return image;}

export async function savePromotionImage(photo,mobile=false){const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(photo||"");if(!match)throw invalid("Use JPG, PNG or WebP images");const data=Buffer.from(match[2],"base64");if(!data.length||data.length>MAX_IMAGE)throw invalid("Maximum upload size is 5 MB per image");let output;try{const image=sharp(data,{limitInputPixels:40000000,failOn:"error"});const meta=await image.metadata();if(!["jpeg","png","webp"].includes(meta.format)||meta.pages>1)throw Error();output=await image.rotate().resize({width:mobile?850:1800,height:mobile?1200:1000,fit:"inside",withoutEnlargement:true}).webp({quality:82}).toBuffer();}catch{throw invalid("Image could not be decoded. Choose a valid, non-animated JPG, PNG or WebP (maximum 40 megapixels).")};const id=randomUUID();await mkdir("photos",{recursive:true});await writeFile("photos/"+id+".webp",output);return "/photos/"+id+".webp";}
