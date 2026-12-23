import {Sections,Picks} from "./Shelves"
import React,{useEffect,useRef,useState} from "react";
import {api} from "./core";
import tamilHeadings from "./tamil-ui.json";
import "./storefront-editor.css";

const slots=["Hero 1","Hero 2","Hero 3","Offer banner A","Offer banner B"];
const sectionNames=["New arrivals","Trending products","Best sellers","Premium picks","Daily essentials","Special offers","Sweets, snacks & bakery","Under ₹1,500","Recommended for you"];
const imageSrc=x=>!x?"":/^(data:|https?:)/.test(x)?x:api+x;
const localTime=x=>{if(!x||!Number.isFinite(Date.parse(x)))return "";const d=new Date(x);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
const promoState=v=>v.enabled===false?"Disabled":v.start&&Date.parse(v.start)>Date.now()?"Scheduled":v.end&&Date.parse(v.end)<=Date.now()?"Ended":"Enabled";

// Decode before publishing, resize without cropping, and keep the original aspect ratio.
async function preparePhoto(file,maxWidth=1800,maxHeight=1200){
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>15*1024*1024)throw Error("Choose JPG, PNG or WebP up to 15 MB.");
 const url=URL.createObjectURL(file);
 try{
   const img=new Image();img.src=url;await img.decode();
   if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>40000000)throw Error("Image is too large (maximum 40 megapixels).");
   const ratio=Math.min(1,maxWidth/img.naturalWidth,maxHeight/img.naturalHeight);
   const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL("image/webp",.82);
   if(!/^data:image\/(webp|png|jpeg);base64,/.test(data)||data.length>6.5*1024*1024)throw Error("Image is too large after optimisation.");
   return data;
 }finally{URL.revokeObjectURL(url)}
}
function BannerImage({value,mobile,onChange,notify,category=false,onProcessing=()=>{}}){
 const fileInput=useRef(null),generation=useRef(0);
 const [processing,setProcessing]=useState(false);
 const key=mobile?"mobilePhoto":"photo",img=mobile?"mobileImage":"image",clear=mobile?"clearMobilePhoto":"clearPhoto";
 const current=value[clear]?"":imageSrc(value[key]||value[img]);
 useEffect(()=>()=>{generation.current++},[]);
 async function file(e){
   const f=e.target.files?.[0];e.target.value="";if(!f)return;
   const turn=++generation.current;setProcessing(true);onProcessing(true);
   try{const data=await preparePhoto(f,category?850:mobile?850:1800,category?850:mobile?1200:1000);if(generation.current===turn)onChange({[key]:data,[clear]:false})}
   catch(err){if(generation.current===turn)notify(err.message||"Image could not be decoded.")}
   finally{onProcessing(false);if(generation.current===turn)setProcessing(false)}
 }
 return <div className="sf-upload">
   <div><b>{category?"Category image":mobile?"Mobile image":"Desktop image"}</b><small>{category?"Optional square image":mobile?"Optional portrait image":"Optional wide banner image"} · JPG / PNG / WebP</small></div>
   {current?<img src={current} alt="Image preview"/>:<div className="sf-image-empty">{category?"Uses catalogue category image":`Uses the ${mobile?"desktop":"collection or product"} image`}</div>}
   <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={file}/>
   <div className="sf-upload-actions"><button type="button" className="outline" disabled={processing} onClick={()=>fileInput.current?.click()}>{processing?"Optimising…":current?"Replace image":"Choose image"}</button>
   {(current||value[clear])&&<button type="button" disabled={processing} onClick={()=>onChange({[key]:"",[clear]:!value[clear]})}>{value[clear]?"Restore saved image":"Remove"}</button>}</div>
 </div>;
}

const preferredCategories=["Sarees","Kurtas","Dresses","Jewellery","Bags","Skincare","Footwear","Home"];
const initialTiles=app=>[...(app.categoryRecords||[])].filter(c=>Number(c.active)&&Number(c.homepage)).sort((a,b)=>a.position-b.position||(preferredCategories.indexOf(a.name)<0?99:preferredCategories.indexOf(a.name))-(preferredCategories.indexOf(b.name)<0?99:preferredCategories.indexOf(b.name))).slice(0,10).map(c=>({categoryId:Number(c.id),label:"",ta:"",image:"",enabled:true}));
const scopePart=(c,n)=>{
 if(!c)return {};
 if(n<5){const hero=n<3,i=hero?n:n-3;return {scope:"campaign",slot:n,settings:c[hero?"heroSettings":"offerSettings"]?.[i]||{},productId:Number(c[hero?"premiumProductIds":"offerProductIds"]?.[i]||0),...(hero?{slide:c.slides[i]}:{})}}
 if(n===5)return {scope:"sections",bestEnabled:c.bestEnabled,picksEnabled:c.picksEnabled,layout:c.layout,sections:c.sections,marquee:c.marquee,festivalTitle:c.festivalTitle,festivalCategory:c.festivalCategory};
 if(n===6)return {scope:"delivery",pins:c.pins,minDays:c.minDays,maxDays:c.maxDays};
 if(n===9)return {scope:"best",enabled:c.bestEnabled??c.sections.includes("Best sellers"),auto:c.bestAuto??(!c.bestIds?.length),ids:c.bestAuto?[]:(c.bestIds||[]),sellerIds:c.bestSellerIds||[]};
 if(n===7)return {scope:"premium-picks",ids:c.bestSellerPicks||[],enabled:c.picksEnabled!==false,autoFill:false};
 return {scope:"homepage-categories",tiles:c.homepageCategories??null};
};
function mergeScope(c,from,n){
 if(n<5){const hero=n<3,i=hero?n:n-3,kind=hero?"heroSettings":"offerSettings",ids=hero?"premiumProductIds":"offerProductIds",size=hero?3:2;return {...c,[kind]:Array.from({length:size},(_,j)=>j===i?from[kind]?.[i]||{}:c[kind]?.[j]||{}),[ids]:Array.from({length:size},(_,j)=>j===i?from[ids]?.[i]||0:c[ids]?.[j]||0),...(hero?{slides:c.slides.map((x,j)=>j===i?from.slides[i]:x)}:{})}}
 const keys=n===9?["bestIds","bestEnabled","bestAuto","bestSellerIds"]:n===5?["bestEnabled","picksEnabled","layout","sections","marquee","festivalTitle","festivalCategory"]:n===6?["pins","minDays","maxDays"]:n===7?["picksEnabled","bestSellerPicks","bestSellerAutoFill"]:["homepageCategories"];
 return {...c,...Object.fromEntries(keys.map(k=>[k,from[k]]))};
}
function BudgetEditor({app}){
 const saved=app.storefront?.budgets?.length?app.storefront.budgets:[{max:500},{max:1000},{max:1500},{max:3000}];
 const [rows,setRows]=useState(()=>saved.map(x=>({max:String(x.max),image:x.image||"",photo:"",clear:false})));
 const [busy,setBusy]=useState(false);
 const setRow=(i,patch)=>setRows(rs=>rs.map((x,j)=>j===i?{...x,...patch}:x));
 const pick=async(i,file)=>{try{setRow(i,{photo:await preparePhoto(file,800,800),clear:false})}catch(err){app.notify(err.message)}};
 const save=async()=>{
   if(rows.some(r=>!(Number(r.max)>0)))return app.notify("Enter a price limit for every budget card");
   if(new Set(rows.map(r=>Number(r.max))).size!==rows.length)return app.notify("Each budget price limit must be different");
   setBusy(true);
   try{await app.act("storefront-placement",{scope:"budget",budgets:rows.map(r=>({max:Number(r.max),photo:r.photo||"",clearPhoto:r.clear}))},"Shop by budget saved")}finally{setBusy(false)}
 };
 return <section className="sf-panel sf-budgets"><h3>Shop by budget</h3><p>Set the price limit and optional image for each card on the homepage. Without an image, the card uses the catalogue category image.</p>
  <div className="sf-budget-grid">{rows.map((r,i)=>{const src=r.clear?"":(r.photo||imageSrc(r.image));return <article key={i} className="sf-budget-card">
   <label>Maximum price (₹)<input type="number" min={1} max={1000000} value={r.max} onChange={e=>setRow(i,{max:e.target.value})}/></label>
   <div className="sf-budget-image">{src?<img src={src} alt=""/>:<span>Uses catalogue category image</span>}</div>
   <label>Image (optional)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files[0];e.target.value="";if(f)pick(i,f)}}/></label>
   <div className="sf-budget-row">{src&&<button type="button" className="outline" onClick={()=>setRow(i,{photo:"",image:"",clear:true})}>Remove image</button>}<button type="button" className="outline" disabled={rows.length<=1} onClick={()=>setRows(rs=>rs.filter((_,j)=>j!==i))}>Remove card</button></div>
  </article>})}</div>
  <div className="sf-budget-row"><button type="button" className="outline" disabled={rows.length>=8} onClick={()=>setRows(rs=>[...rs,{max:"",image:"",photo:"",clear:false}])}>Add budget card</button><button type="button" className="primary" disabled={busy} onClick={save}>{busy?"Publishing…":"Publish budget cards"}</button></div>
 </section>
}
const eligiblePick=p=>p&&p.status==="Live"&&p.sellerStatus==="Approved"&&p.activeSeller!==false&&p.stock>0&&p.premiumSeller;
function HomeCategories({app,config,change,onAddCategory,onProcessing}){
 const tiles=config.homepageCategories??initialTiles(app);
 const records=app.categoryRecords||[],[candidate,setCandidate]=useState(""),[editing,setEditing]=useState(null),drag=useRef(null);
 const available=records.filter(c=>Number(c.active)&&!tiles.some(x=>Number(x.categoryId)===Number(c.id)));
 const update=(id,patch)=>change("homepageCategories",old=>(old??initialTiles(app)).map(x=>x.categoryId===id?{...x,...patch}:x));
 function move(i,j){const next=[...tiles];next.splice(j,0,next.splice(i,1)[0]);change("homepageCategories",next)}
 return <section className="sf-panel"><div className="sf-panel-heading"><h3>Shop by category</h3><button type="button" className="outline" onClick={onAddCategory}>Manage / create catalogue categories</button></div><p className="sf-help">Choose the homepage tiles, adjust their text and image, and drag or use the arrows to reorder. Catalogue products and filters are not changed.</p>
 <div className="sf-pick-add"><label>Catalogue category<select value={candidate} onChange={e=>setCandidate(e.target.value)}><option value="">Choose a category</option>{available.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label><button type="button" className="primary" disabled={!candidate||tiles.length>=40} onClick={()=>{const id=Number(candidate);if(available.some(c=>Number(c.id)===id)){change("homepageCategories",[...tiles,{categoryId:id,label:"",ta:"",image:"",enabled:true}]);setEditing(id)}setCandidate("")}}>Add tile</button></div>
 <div className="sf-category-preview" aria-label="Homepage category preview">{tiles.filter(x=>x.enabled!==false).map(x=>{const c=records.find(c=>Number(c.id)===x.categoryId);if(!Number(c?.active))return null;const img=x.clearPhoto?"":x.photo||x.image;const fallback=c.image||app.list.find(p=>p.category===c.name)?.image||app.list.find(p=>records.find(r=>r.name===p.category)?.parent===c.name)?.image;return <div key={x.categoryId}>{img||fallback?<img src={imageSrc(img||fallback)} alt=""/>:<span>{c.name.slice(0,1)}</span>}<small>{x.label||c.name}</small></div>})}</div>
 {tiles.map((x,i)=>{const c=records.find(c=>Number(c.id)===x.categoryId);return <div className="sf-category-row" key={x.categoryId}><div className="sf-order-row" draggable onDragStart={e=>{drag.current=i;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(i))}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag.current!==null){move(drag.current,i);drag.current=null}}} onDragEnd={()=>drag.current=null}><span className="sf-grip" aria-hidden="true">⠿</span><div><b>{x.label||c?.name||"Unavailable category"}</b><small>{c?.name||"Removed from catalogue"} · {x.enabled!==false&&Number(c?.active)?"Visible":"Hidden"}</small></div><div className="sf-order-actions"><button type="button" className="outline" disabled={!i} aria-label="Move up" onClick={()=>move(i,i-1)}>↑</button><button type="button" className="outline" disabled={i===tiles.length-1} aria-label="Move down" onClick={()=>move(i,i+1)}>↓</button><button type="button" className="outline" onClick={()=>setEditing(editing===x.categoryId?null:x.categoryId)}>{editing===x.categoryId?"Close":"Edit"}</button><button type="button" className="outline" onClick={()=>change("homepageCategories",tiles.filter(t=>t.categoryId!==x.categoryId))}>Remove</button></div></div>
 {editing===x.categoryId&&<div className="sf-category-edit"><label className="toggle-line"><input type="checkbox" checked={x.enabled!==false} onChange={e=>update(x.categoryId,{enabled:e.target.checked})}/> Show on homepage</label><label>English label<input maxLength={80} value={x.label||""} placeholder={c?.name||""} onChange={e=>update(x.categoryId,{label:e.target.value})}/></label><label>Tamil label<input maxLength={160} value={x.ta||""} placeholder={c?.ta||"Automatic translation"} onChange={e=>update(x.categoryId,{ta:e.target.value})}/></label><BannerImage category value={x} notify={app.notify} onProcessing={onProcessing} onChange={patch=>update(x.categoryId,patch)}/></div>}</div>})}
 </section>
}

function CampaignPreview({hero,index,v,p,collection,device}){
 const [offerTitle,offerImage]=collection;
 const desktop=v.clearPhoto?"":v.photo||v.image;
 const mobile=v.clearMobilePhoto?"":v.mobilePhoto||v.mobileImage;
 const source=(device==="mobile"&&mobile)||desktop||p?.image||offerImage;
 const image=source?.startsWith("/storefront-preview/")?source:imageSrc(source);
 const title=v.title||(hero?(p?.title||offerTitle):offerTitle);
 const body=hero?(p?v.description||p.brand:v.description||collection[2]):p?.title||v.description||"Explore the collection";
 const discount=p?.originalPrice>p?.price?Math.round(100*(1-p.price/p.originalPrice)):0;
 if(!hero)return <div className={"offer-mock "+(device==="mobile"?"phone":"")}>
   <div className={"campaign-tile offer-"+index}>
    <div className="campaign-copy">
     <span className="eyebrow">{discount?v.badge||"SPECIAL OFFERS":"Explore the collection"}</span>
     <h2>{title}</h2><p>{body}</p>
     {p&&<div className="price"><strong>₹{Number(p.price).toLocaleString("en-IN")}</strong>{discount>0&&<><del>₹{Number(p.originalPrice).toLocaleString("en-IN")}</del><span>{discount}% off</span></>}</div>}
     <span className="primary">Shop now ↗</span>
    </div>
    {image&&<picture><img src={image} alt="Offer preview"/></picture>}
   </div>
 </div>;
 return <div className={"sf-preview "+(device==="mobile"?"sf-preview-mobile":"")+(hero?"":" sf-preview-offer")}>
   {image&&<img src={image} alt="Campaign image preview"/>}
   <div className="sf-preview-copy">
     <small>{hero?(p?.premiumSeller?"THULIR PREMIUM SELLER":"THULIR · THE COLLECTION"):discount?"SPECIAL OFFERS":"Explore the collection"}</small>
     <strong>{title}</strong><p>{body}</p>
     {p&&<div className="sf-preview-price">₹{p.price.toLocaleString("en-IN")} {discount>0&&<><del>₹{p.originalPrice.toLocaleString("en-IN")}</del> <small>{discount}% off</small></>}</div>}
     <span className="sf-preview-cta">Shop now ↗</span>
   </div>
 </div>
}
export default function StorefrontEditor({app,onAddProduct,onAddCategory,draftRef}){
 const withDefaultTamilHeadings=value=>{
   if(!value)return value;
   const copy=structuredClone(value);
   if(Array.isArray(copy.layout))copy.layout=copy.layout.map(x=>({...x,ta:String(x.ta||tamilHeadings[x.title]||tamilHeadings[x.key]||"")}));
   return copy;
 };
 const initial=()=>withDefaultTamilHeadings(draftRef?.current?.config||app.storefront);
 const [config,set]=useState(initial),[baseline,setBaseline]=useState(()=>draftRef?.current?.baseline||JSON.stringify(withDefaultTamilHeadings(app.storefront))),[busy,setBusy]=useState(false),[tab,T]=useState(()=>draftRef?.current?.tab??0),[device,setDevice]=useState("desktop");
 const [filters,setFilters]=useState({});
 const [modes,setModes]=useState(()=>draftRef?.current?.modes||{});
 const [error,setError]=useState(""),[processing,setProcessing]=useState(0);
 const onProcessing=v=>setProcessing(n=>Math.max(0,n+(v?1:-1)));
 const dirtyAt=n=>JSON.stringify(scopePart(config,n))!==JSON.stringify(scopePart(JSON.parse(baseline||"null"),n))||(n<5&&modes[n]==="product"&&!scopePart(config,n).productId);
 const dirty=dirtyAt(tab);
 useEffect(()=>{if(draftRef)draftRef.current={config,baseline,tab,modes}},[config,baseline,tab,modes,draftRef]);
 useEffect(()=>{if(!config&&app.storefront){const ready=withDefaultTamilHeadings(app.storefront);set(ready);setBaseline(JSON.stringify(ready))}},[app.storefront,config]);
 if(!config)return <p>Storefront settings unavailable. Refresh the dashboard.</p>;
 const change=(k,v)=>set(c=>({...c,[k]:typeof v==="function"?v(c[k]):v}));
 const slide=(i,patch)=>set(c=>({...c,slides:c.slides.map((x,j)=>i===j?{...x,...patch}:x)}));
 const promo=(kind,i,patch)=>set(c=>({...c,[kind]:Array.from({length:kind==="heroSettings"?3:2},(_,j)=>i===j?{...(c[kind]?.[j]||{}),...patch}:c[kind]?.[j]||{})}));
 const pick=(kind,i,id)=>set(c=>({...c,[kind]:Array.from({length:kind==="premiumProductIds"?3:2},(_,j)=>i===j?Number(id):c[kind]?.[j]||0)}));
 const cats=(value,onChange)=><select value={value||""} onChange={e=>onChange(e.target.value)}><option value="">All products</option>{app.categories.map(c=><option key={c}>{c}</option>)}</select>;
 function slot(n){const hero=n<3,i=hero?n:n-3,kind=hero?"heroSettings":"offerSettings",ids=hero?"premiumProductIds":"offerProductIds";return {hero,i,kind,ids,v:config[kind]?.[i]||{},selected:Number(config[ids]?.[i]||0)}}
 function liveEligible(v,p,hero){return p&&p.status==="Live"&&p.sellerStatus==="Approved"&&p.activeSeller!==false&&p.stock>0&&(v.source==="manual"||(hero?p.premiumSeller:p.offerSeller))}
 function validate(){
   if(tab<5){const {v,selected}=slot(tab);
     if(v.enabled!==false&&modes[tab]==="product"&&!selected)return "Select a featured product or choose Collection banner.";
     if(v.enabled!==false&&selected&&!liveEligible(v,app.list.find(p=>Number(p.id)===selected),tab<3))return "The linked product is unavailable. Choose an eligible product or a Collection banner.";
     if(v.start&&v.end&&Date.parse(v.start)>=Date.parse(v.end))return "End time must be after start time.";
     if(tab<3&&(!config.slides[tab].title.trim()||!config.slides[tab].description.trim()))return "Enter a collection title and description.";
   }else if(tab===5){
     if((config.layout||[]).some(x=>!String(x.title||"").trim()||!String(x.ta||"").trim()))return "Enter both English and Tamil headings for every homepage section.";
     if(!config.marquee.trim()||!config.festivalTitle.trim())return "Enter the announcement and festival title.";
   }
   else if(tab===6&&(config.minDays<1||config.maxDays>90||Number(config.maxDays)<Number(config.minDays)))return "Enter a valid delivery window (1–90 days).";
   return "";
 }
 async function publish(e){
   e.preventDefault();if(busy||processing)return;
   const n=tab,invalid=validate();setError(invalid);if(invalid)return;
   const body=scopePart(config,n);if(n===8&&body.tiles===null)body.tiles=initialTiles(app);
   if(n===5){
     const original=JSON.parse(baseline);
     for(const key of ["bestEnabled","picksEnabled"])if(body[key]===original[key])delete body[key];
   }
   setBusy(true);
   try{
     const result=await app.send("storefront-placement",body);
     const saved=result.storefront;
     set(c=>mergeScope(c,saved,n));setBaseline(old=>JSON.stringify(mergeScope(JSON.parse(old),saved,n)));setModes(old=>{const next={...old};delete next[n];return next});
     app.notify((n<5?slots[n]:["Homepage sections","Shop by budget","Premium picks","Homepage categories","Best sellers"][n-5])+" saved");await app.load();
   }catch(err){setError(err.message||"Publishing failed. Your draft is still available.");}
   finally{setBusy(false)}
 }
 function placement(n){
   const {hero,i,kind,ids,v,selected}=slot(n),product=app.list.find(p=>Number(p.id)===selected);
   const mode=modes[n]||(selected?"product":"collection"),eligible=app.list.filter(p=>liveEligible(v,p,hero));
   const sellers=new Map(eligible.map(p=>[String(p.seller),p.brand||"Seller "+p.seller]));
   const filter=hero&&sellers.has(filters[n])?filters[n]:"";
   const visible=filter?eligible.filter(p=>String(p.seller)===filter):eligible;
   const status=promoState(v);
   const collection=hero?[config.slides[i].title,config.slides[i].image,config.slides[i].description]:[i===0?"Everyday Essentials":config.festivalTitle||"The Celebration Edit",i===0?"/storefront-preview/beauty-edit.webp":"/storefront-preview/fashion-edit.webp","Explore the collection"];
   const setMode=m=>{setModes(old=>({...old,[n]:m}));if(m==="collection")pick(ids,i,0);};
   const update=patch=>promo(kind,i,patch);
   return <div className="sf-editor-grid" key={n}>
      <div className="sf-fields">
        <section className="sf-panel"><div className="sf-panel-heading"><h3>{slots[n]} · Campaign</h3><label className="sf-switch"><input type="checkbox" checked={v.enabled!==false} onChange={e=>update({enabled:e.target.checked})}/> Enabled</label></div>
          {hero&&status!=="Enabled"&&<div className="sf-help" role="status">
            {status==="Disabled"?"Hidden on the homepage.":status==="Ended"?"This slot has ended and is hidden.":"Scheduled for "+new Date(v.start).toLocaleString()+"."}
            <button type="button" className="outline" onClick={()=>update({enabled:true,start:"",...(Date.parse(v.end)<=Date.now()?{end:""}:{})})}>Start now on publish</button>
          </div>}
          <label>Campaign type</label><div className="sf-mode"><button type="button" className={mode==="collection"?"sf-selected":""} aria-pressed={mode==="collection"} onClick={()=>setMode("collection")}><b>Collection banner</b><small>Link shoppers to a collection.</small></button><button type="button" className={mode==="product"?"sf-selected":""} aria-pressed={mode==="product"} onClick={()=>setMode("product")}><b>Product promotion</b><small>Show a specific item and its live price.</small></button></div>
          {mode==="product"?<><label>Product source<select value={v.source||"premium"} onChange={e=>{setFilters({...filters,[n]:""});setModes({...modes,[n]:"product"});update({source:e.target.value});pick(ids,i,0)}}><option value="premium">{hero?"Premium plan · Hero eligible":"Growth / Premium plan · Offer Banner eligible"}</option><option value="manual">Admin-curated catalog product</option></select></label>
          {hero&&<label>Seller<select value={filter} onChange={e=>{
            const id=e.target.value;
            setFilters({...filters,[n]:id});
            if(id&&String(product?.seller)!==id){setModes({...modes,[n]:"product"});pick(ids,i,0)}
          }}><option value="">All eligible sellers</option>{Array.from(sellers,([id,brand])=><option key={id} value={id}>{brand}</option>)}</select></label>}
          <label>Featured product<select value={selected} onChange={e=>pick(ids,i,e.target.value)}><option value="0">Select an available product</option>{selected&&!eligible.some(p=>Number(p.id)===selected)&&<option value={selected}>Unavailable product — choose another</option>}{visible.map(p=><option value={p.id} key={p.id}>{hero?p.brand+" · ":""}{p.title} · ₹{p.price}</option>)}</select></label>
          {hero&&product&&(v.title||v.description||(!v.clearPhoto&&(v.photo||v.image))||(!v.clearMobilePhoto&&(v.mobilePhoto||v.mobileImage)))&&
           <div className="sf-help">Custom banner content overrides the product defaults.
             <button type="button" className="outline" onClick={()=>update({title:"",description:"",photo:"",mobilePhoto:"",clearPhoto:true,clearMobilePhoto:true})}>Use product text and photos</button>
           </div>}
          {product&&<div className="sf-product"><img src={imageSrc(product.image)} alt=""/><div><b>{product.title}</b><span>₹{product.price.toLocaleString("en-IN")}</span><small>Price and stock are managed in Products.</small></div></div>}
          </>:hero?<label>Collection category{cats(config.slides[i].category,x=>slide(i,{category:x}))}</label>:<p className="sf-help">{i===0?"Links to Beauty.":"Links to the festival category in Homepage sections."}</p>}
        </section>
        <section className="sf-panel"><h3>Banner content</h3>
          {hero&&mode==="collection"?<><label>Heading<input required maxLength={100} value={v.title||config.slides[i].title} onChange={e=>{slide(i,{title:e.target.value});update({title:""})}}/></label><label>Description<textarea required maxLength={250} value={v.description||config.slides[i].description} onChange={e=>{slide(i,{description:e.target.value});update({description:""})}}/></label></>:<>
          <label>Heading (optional)<input maxLength={100} value={v.title||""} placeholder={mode==="product"&&hero?product?.title||"Product title":collection[0]} onChange={e=>update({title:e.target.value})}/></label>
          <label>Description (optional)<textarea maxLength={250} value={v.description||""} placeholder="Use default description" onChange={e=>update({description:e.target.value})}/></label></>}
          <div className="sf-media-pair"><BannerImage value={v} onChange={update} notify={app.notify} onProcessing={onProcessing}/><BannerImage value={v} mobile onChange={update} notify={app.notify} onProcessing={onProcessing}/></div>
        </section>
        <details className="sf-panel sf-advanced"><summary>Advanced settings <small>Scheduling and offer label</small></summary><div className="sf-two"><label>Starts (local time)<input type="datetime-local" value={localTime(v.start)} onChange={e=>update({start:e.target.value?new Date(e.target.value).toISOString():""})}/></label><label>Ends (local time)<input type="datetime-local" value={localTime(v.end)} onChange={e=>update({end:e.target.value?new Date(e.target.value).toISOString():""})}/></label></div><label>Offer label<select value={v.badge||""} onChange={e=>update({badge:e.target.value})}><option value="">Automatic</option><option>Special deal</option><option>Special offers</option>{v.badge&&!["Special deal","Special offers"].includes(v.badge)&&<option>{v.badge}</option>}</select></label>
          {hero&&mode==="product"&&<><h4>Fallback collection (if product unavailable)</h4><label>Collection title<input required maxLength={100} value={config.slides[i].title} onChange={e=>slide(i,{title:e.target.value})}/></label><label>Collection description<textarea required maxLength={250} value={config.slides[i].description} onChange={e=>slide(i,{description:e.target.value})}/></label><label>Collection category{cats(config.slides[i].category,x=>slide(i,{category:x}))}</label></>}
        </details>
      </div>
      <section className="sf-panel sf-preview-panel" aria-label="Campaign preview"><div className="sf-panel-heading"><h3>Live preview</h3><div className="sf-device"><button type="button" aria-pressed={device==="desktop"} onClick={()=>setDevice("desktop")}>Desktop</button><button type="button" aria-pressed={device==="mobile"} onClick={()=>setDevice("mobile")}>Mobile</button></div></div>
        <CampaignPreview index={i} hero={hero} v={v} p={mode==="product"?product:null} collection={collection} device={device}/><p className="sf-help">Preview only. Customers see changes after publishing. Actual crop varies by screen size.</p>{mode==="product"&&!product&&<p role="status">Select a product to preview its price and image.</p>}
      </section>
   </div>;
 }
 return <div className="sf-editor"><form className="sf-form" onSubmit={publish}>
   <div className="sf-toolbar"><div><h2>Homepage campaign manager</h2><p>Choose a placement. Edit, preview and save it independently.</p></div><div className="sf-publish"><span role="status">{dirty?"Unsaved changes":"Up to date"}</span><button className="primary" disabled={busy||processing>0}>{busy?"Saving…":processing?"Preparing image…":"Publish "+([...slots,"sections","delivery","premium picks","categories","best sellers"][tab])}</button>{dirty&&<button type="button" className="outline" disabled={busy||processing>0} onClick={()=>{if(confirm("Discard changes to this placement only?")){setFilters({...filters,[tab]:""});set(c=>mergeScope(c,JSON.parse(baseline),tab));setModes(old=>{const next={...old};delete next[tab];return next});setError("")}}}>Discard changes</button>}</div></div>
   {error&&<p className="sf-error" role="alert">{error}</p>}
   <nav className="sf-tabs" aria-label="Storefront settings">{[...slots,"Homepage sections","Shop by budget","Premium picks","Homepage categories","Best sellers"].map((x,i)=><button type="button" key={x} disabled={busy||processing>0} className={tab===i?"sf-tab-active":""} aria-current={tab===i?"page":undefined} onClick={()=>{T(i);setError("")}}><b>{x}</b><small>{dirtyAt(i)?"Unsaved":i<5?promoState(slot(i).v):"Manage"}</small></button>)}</nav>
   <fieldset className="sf-active-fields" disabled={busy}>{tab<5?placement(tab):tab===5?<section className="sf-panel sf-sections"><h3>Homepage sections</h3><p>Choose which collections appear on the customer homepage.</p><Sections app={app} config={config} change={change} names={sectionNames}/><label>Announcement text<input required maxLength={150} value={config.marquee} onChange={e=>change("marquee",e.target.value)}/></label><label>Festival title<input required maxLength={100} value={config.festivalTitle} onChange={e=>change("festivalTitle",e.target.value)}/></label><label>Festival category{cats(config.festivalCategory,v=>change("festivalCategory",v))}</label></section>:tab===6?<><BudgetEditor app={app}/><section className="sf-panel sf-settings"><h3>Delivery serviceability</h3><div className="sf-two"><label>Minimum days<input type="number" min="1" max="90" value={config.minDays} onChange={e=>change("minDays",e.target.value)}/></label><label>Maximum days<input type="number" min="1" max="90" value={config.maxDays} onChange={e=>change("maxDays",e.target.value)}/></label></div></section></>:tab===7||tab===9?<Picks key={tab} best={tab===9} app={app} config={config} change={change}/>:<HomeCategories app={app} config={config} change={change} onAddCategory={onAddCategory} onProcessing={onProcessing}/>}</fieldset>
 </form></div>;
}
