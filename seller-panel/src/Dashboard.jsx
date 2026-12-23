import "./seller-payments-base.css";
import {BrandLogoEditor} from "./core";
import "./notification-panel.css";
import {t,language,tamil} from "./language";
import React, { useState } from "react";
import {
  LayoutDashboard,
  Store,
  Users,
  Package,
  Receipt,
  LogOut,
  Menu,
  Plus,
  Settings,
  ArrowUpRight,
  Search,
  RefreshCw,
  ChartColumn,
  Star,
  Download,
  Moon, Sun, Mail, MessageCircle, Layers, PanelLeftClose, PanelLeftOpen, Bell, Wallet, ShieldCheck,
} from "lucide-react";
import { motion } from "motion/react";
import {
  api,
  Logo,
  Sheet,
  Field,
  Profile, PasswordForm,
  Orders,
  money,
  submit,
} from "./core";
import "./panel.css";
import "./notifications-page.css";
import "./seller-payments.css";
import "./rose.css";
import "./premium.css";
import "./market.css";
import "./seller-order-history.css";
import "./size-inventory.css";
const MAX=5*1024*1024;
function StatValue({value}){const currency=typeof value==="string"&&value.startsWith("₹"),target=Number(String(value).replace(/[^0-9.-]/g,""));const [shown,setShown]=useState(target);React.useEffect(()=>{if(!Number.isFinite(target)||window.matchMedia("(prefers-reduced-motion: reduce)").matches){setShown(target);return;}let frame,start;function tick(time){start??=time;const t=Math.min((time-start)/480,1);setShown(Math.round(target*(1-Math.pow(1-t,3))));if(t<1)frame=requestAnimationFrame(tick);}frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[target]);return <b>{Number.isFinite(target)?(currency?"₹":"")+shown.toLocaleString("en-IN"):value}</b>;}
function fileData(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)})}
function sizeOptionsFor(category){
 const value=String(category||"").toLowerCase();
 if(/shoe|footwear|sneaker|boot|sandals?/.test(value))return ["5","6","7","8","9","10","11","12","13","Free Size"];
 if(/dress|clothing|apparel|kurta|saree|ethnic|western|fashion|leggings|innerwear|tops?|shirts?/.test(value))return ["XS","S","M","L","XL","XXL","XXXL","Free Size"];
 return ["Free Size","One Size"];
}
function presetSizeRows(category){
 const value=String(category||"").toLowerCase();
 const defaults=/shoe|footwear|sneaker|boot|sandals?/.test(value)?["6","7","8","9","10"]:/dress|clothing|apparel|kurta|saree|ethnic|western|fashion|leggings|innerwear|tops?|shirts?/.test(value)?["S","M","L","XL","XXL"]:[];
 return defaults.map(size=>({size,quantity:0}));
}
function ProductForm({app,onDone}){
 const {modal:p,categories,act}=app;
 const [photo,setPhoto]=useState(null),[gallery,setGallery]=useState([]),[previews,setPreviews]=useState([]),[busy,setBusy]=useState(false),[previewState,setPreviewState]=useState("idle"),[fit,setFit]=useState("fill"),[clearGallery,setClearGallery]=useState(false),[existingGallery,setExistingGallery]=useState(()=>[...(p.gallery||[])]);
 const [category,setCategory]=useState(p.category||categories[0]||"");
 const [sizeRows,setSizeRows]=useState(()=>Array.isArray(p.sizes)&&p.sizes.length?p.sizes.map(x=>({size:String(x.size),quantity:Number(x.quantity)||0})):p.id?[]:presetSizeRows(p.category||categories[0]||""));
 const totalStock=sizeRows.reduce((sum,row)=>sum+(Number(row.quantity)||0),0);
 const sizeOptions=sizeOptionsFor(category);
 function choose(files,main=false){const selected=Array.from(files);if(selected.some(f=>f.size>MAX||!['image/jpeg','image/png','image/webp'].includes(f.type)))return app.notify("Choose JPG, PNG or WebP images up to 5 MB each");if(selected.length>(main?1:3))return app.notify("Choose up to 3 additional images");setPreviewState("loading");if(main)setPhoto(selected[0]||null);else setGallery(selected)}
 function addSize(){
  const next=sizeOptions.find(size=>!sizeRows.some(row=>row.size.toLowerCase()===size.toLowerCase()));
  if(!next)return app.notify("All standard sizes are already added. Change a row or remove one first.");
  setSizeRows(rows=>[...rows,{size:next,quantity:0}]);
 }
 function updateSize(index,field,value){setSizeRows(rows=>rows.map((row,i)=>i===index?{...row,[field]:field==="quantity"?value:value}:row));}
 function changeCategory(value){
  setCategory(value);
  const preset=presetSizeRows(value);
  setSizeRows(rows=>{
   if(!rows.length)return preset;
   const old=new Map(rows.map(row=>[row.size.toLowerCase(),Number(row.quantity)||0]));
   return preset.map(row=>({...row,quantity:old.get(row.size.toLowerCase())??0}));
  });
 }
 React.useEffect(()=>{let active=true;const files=[photo,...gallery].filter(Boolean);setPreviews([]);if(!files.length){setPreviewState("idle");return;}setPreviewState("loading");(async()=>{const result=[];for(const f of files){if(!active)return;result.push(await app.send("image-preview",{photo:await fileData(f),fit}));}if(active){setPreviews(result);setPreviewState("ready");}})().catch(e=>{if(active){setPreviewState("error");app.notify(e.message||"Image preview failed");}});return()=>{active=false}},[photo,gallery,fit]);
 return <form className="listing-editor" onSubmit={submit(async v=>{if(busy||previewState==="loading"||previewState==="error")return;if(!p.id&&!photo)return app.notify("Select a main product image");setBusy(true);try{const result=await act("product",{...v,id:p.id,category,stock:sizeRows.length?totalStock:v.stock,...((Array.isArray(p.sizes)&&p.sizes.length>0)||sizeRows.length?{sizes:sizeRows.map(row=>({size:row.size,quantity:Number(row.quantity)||0}))}:{}),photo:photo?await fileData(photo):"",gallery:await Promise.all(gallery.map(fileData)),fit,clearGallery,existingGallery:gallery.length?undefined:clearGallery?[]:existingGallery},"Product saved");if(result)onDone()}catch{app.notify("Unable to read image")}finally{setBusy(false)}})}>
  <article className="editor-fields">
   <h3>Product information</h3>
   {app.role==="admin"&&!p.id&&<label>Seller<select name="seller" required><option value="">Select approved seller</option>{app.people.filter(a=>a.kind==="seller"&&a.status==="Approved").map(a=><option key={a.id} value={a.id}>{a.brand||a.name}</option>)}</select></label>}
   <Field name="title" label="Product name" defaultValue={p.title} maxLength={160}/>
   <label>Category<select name="category" value={category} onChange={e=>changeCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
   <div className="field-pair"><Field name="price" label="Selling price (₹)" type="number" min={1} defaultValue={p.price}/>{sizeRows.length?<label className="total-stock-field">Total stock<input type="number" value={totalStock} readOnly/><small>Calculated from all size quantities</small></label>:<Field name="stock" label="Stock quantity" type="number" min={0} defaultValue={p.stock??0}/>}</div>
   {sizeRows.length>0&&<input type="hidden" name="stock" value={totalStock}/>}
   <Field name="originalPrice" label="Original price (optional)" type="number" min={1} required={false} defaultValue={p.originalPrice||""}/>
   <Field name="description" label="Product description" area maxLength={1200} defaultValue={p.description}/>
   <section className="size-inventory-card">
    <header><div><h3>Size-wise inventory</h3><p>Set the quantity available for each size. Stock totals update automatically.</p></div><button type="button" className="outline add-size-button" onClick={addSize}>＋ Add Size</button></header>
    {sizeRows.length? <>
     <div className="size-inventory-table-wrap"><table className="size-inventory-table"><thead><tr><th>Size</th><th>Available Quantity</th><th>Action</th></tr></thead><tbody>{sizeRows.map((row,index)=><tr key={index}><td><select aria-label={`Size ${index+1}`} value={row.size} onChange={e=>updateSize(index,"size",e.target.value)}>{[...new Set([...sizeOptions,row.size])].filter(size=>size===row.size||!sizeRows.some((other,j)=>j!==index&&other.size.toLowerCase()===size.toLowerCase())).map(size=><option key={size} value={size}>{size}</option>)}</select></td><td><input aria-label={`Quantity for ${row.size}`} type="number" min="0" max="1000000" value={row.quantity} onChange={e=>updateSize(index,"quantity",e.target.value)}/></td><td><button type="button" className="remove-size-button" onClick={()=>setSizeRows(rows=>rows.filter((_,i)=>i!==index))}>Remove</button></td></tr>)}</tbody></table></div>
     <div className="size-total-row"><span>Total Stock</span><strong>{totalStock.toLocaleString("en-IN")}</strong></div>
    </>:<div className="size-inventory-empty"><b>No sizes added</b><span>Add sizes for footwear, clothing, or Free Size products. Leave this empty for products that do not need a size selector.</span></div>}
   </section>
   <h3>Specifications & variants</h3>
   <Field name="variantGroup" label="Legacy variant family code (optional)" required={false} maxLength={80} defaultValue={p.variantGroup||""}/>
   <div className="field-pair"><Field name="colourLabel" label="Colour (optional)" required={false} maxLength={40} defaultValue={p.colourLabel||""}/><label>Legacy SKU size<input name="sizeLabel" defaultValue={p.sizeLabel||""} readOnly={!p.sizeLabel}/><small>Kept for older separate-size listings.</small></label></div>
   <Field name="sizeGuide" label="Size guide" area required={false} maxLength={1200} defaultValue={p.sizeGuide||""}/>
   <Field name="specifications" label="Specifications / materials / care" area required={false} maxLength={2000} defaultValue={p.specifications||""}/>
   <small>Footwear uses numeric sizes. Clothing uses XS–XXXL. Free Size can be added as a single stock row. Products without size rows will not show a size selector.</small>
  </article>
  <article className="editor-media"><h3>Product images</h3><p>JPG, PNG or WebP · Maximum 5 MB per image. Automatically compressed and fitted to 1200 × 1200.</p><label>Image fit<select value={fit} onChange={e=>setFit(e.target.value)}><option value="fill">Stretch to fill</option><option value="cover">Crop to square</option><option value="contain">Fit without cropping</option></select></label><label className="upload-zone" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();choose(e.dataTransfer.files,true)}}><Package/><b>Choose or drop main photo</b><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>choose(e.target.files,true)}/></label><div className="image-previews">{!photo&&p.image&&<img src={api+p.image} alt="Current main photo"/>}{previews.map((item,i)=><figure key={i}><img src={item.image} alt="Processed product photo"/><figcaption>1200 × 1200 · {Math.ceil(item.bytes/1024)} KB</figcaption></figure>)}{!clearGallery&&!gallery.length&&existingGallery.map((im,i)=><figure key={im}><img src={api+im} alt="Current gallery photo"/><figcaption><button type="button" disabled={i===0} onClick={()=>setExistingGallery(rows=>{const next=[...rows];[next[i-1],next[i]]=[next[i],next[i-1]];return next})}>↑</button><button type="button" disabled={i===existingGallery.length-1} onClick={()=>setExistingGallery(rows=>{const next=[...rows];[next[i],next[i+1]]=[next[i+1],next[i]];return next})}>↓</button><button type="button" onClick={()=>setExistingGallery(rows=>rows.filter((_,j)=>j!==i))}>Remove</button></figcaption></figure>)}</div>{photo&&<button type="button" onClick={()=>setPhoto(null)}>Remove selected main photo</button>}<label>Additional gallery photos (up to 3)<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>choose(e.target.files)}/></label>{gallery.length>0&&<button type="button" onClick={()=>setGallery([])}>Remove selected gallery images</button>}{!!p.gallery?.length&&<label><input type="checkbox" checked={clearGallery} onChange={e=>setClearGallery(e.target.checked)}/> Remove existing gallery on save</label>}<small>Preview uses the same server processing as the final upload. New gallery files replace the previous gallery. Stretch mode may distort proportions. New and edited products require approval.</small>{previewState==="loading"&&<p role="status" className="preview-status">Optimising preview…</p>}{previewState==="error"&&<p role="alert">Preview failed. Remove or select the image again.</p>}</article>
  <div className="editor-actions"><button className="outline" type="button" onClick={onDone}>Cancel</button><button className="primary" disabled={busy||previewState==="loading"||previewState==="error"}>{busy?"Optimising and saving…":app.role==="admin"?"Save changes":"Submit for approval"}</button></div>
 </form>
}

export default function Dashboard({ app }) {
  const { role, user, orders, list, people, modal, open, act } = app,
    admin = role === "admin";
  const [page, setPage] = useState(()=>{const p=decodeURIComponent(window.location.hash.slice(1));return ["Overview","Products","Orders","Payments","Sellers","Customers","Categories","Newsletter","Coupons","Analytics","Reviews","Support","Notifications","Settings"].includes(p)?p:"Overview"}),
    [q, search] = useState(""),
    [status, filter] = useState("");
  const [collapsed,setCollapsed]=useState(true);
  const [ta,setTa]=useState(tamil);
  const [monthly,setMonthly]=useState(false);
  const [welcome,setWelcome]=useState(()=>!admin&&!user.email.endsWith("@thulir.test")&&!localStorage.getItem("seller-welcome-"+user.id));
  const [pageLimit,setPageLimit]=useState(20);
  const [dark,setDark]=useState(()=>localStorage.getItem("thulir-panel-theme")==="dark");
  React.useEffect(()=>{document.documentElement.dataset.theme=dark?"dark":"light";localStorage.setItem("thulir-panel-theme",dark?"dark":"light")},[dark]);
  React.useEffect(()=>setPageLimit(20),[page,q,status]);
  React.useEffect(()=>{if(collapsed)return;const previous=document.body.style.overflow;document.body.style.overflow="hidden";const esc=e=>{if(e.key==="Escape")setCollapsed(true)};window.addEventListener("keydown",esc);return()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",esc)}},[collapsed]);
  function go(next, s = "") {
    setCollapsed(true);
    open(null);
    search("");
    filter(s);
    if(next!==page) window.history.pushState(null,"","#"+encodeURIComponent(next));
    setPage(next);
    requestAnimationFrame(()=>{window.scrollTo(0,0);document.querySelector(".panel main")?.scrollTo(0,0)});
  }
  React.useEffect(()=>{const sync=()=>{const p=decodeURIComponent(window.location.hash.slice(1));setPage(["Overview","Products","Orders","Payments","Sellers","Customers","Categories","Newsletter","Coupons","Analytics","Reviews","Support","Notifications","Settings"].includes(p)?p:"Overview");open(null);setCollapsed(true);search("");filter("");};window.addEventListener("popstate",sync);window.addEventListener("hashchange",sync);return()=>{window.removeEventListener("popstate",sync);window.removeEventListener("hashchange",sync)}},[]);
  const tabs = [
    ["Overview", LayoutDashboard],
    ["Products", Package],
    ["Orders", Receipt],
    ["Notifications", Bell],
    ...(admin ? [] : [["Payments", Receipt]]),
    ...(admin
      ? [
          ["Sellers", Store],
          ["Customers", Users],
          ["Categories", Layers],
          ["Newsletter", Mail],
          ["Coupons", Receipt],
        ]
      : []),
    ["Analytics", ChartColumn],
    ["Reviews", Star],
    ["Support", MessageCircle],
    ["Settings", Settings],
  ];
  const nav = (
    <>
      <Logo />
      <small>{admin ? "Marketplace admin" : user.brand}</small>
      {tabs.map(([label, I]) => (
        <button
          key={label}
          className={page === label ? "active" : ""}
          onClick={() => go(label)}
        >
          <I />
          <span>{t(label)}</span>
        </button>
      ))}
      <button onClick={app.logout}>
        <LogOut />
        <span>Sign out</span>
      </button>
    </>
  );
  const valid = orders.filter(
    (o) => !["Returned", "Cancelled"].includes(o.status),
  );
  const sales = (rows) => rows.reduce((n, o) => n + o.price * o.qty - (o.discount||0), 0);
  const commission=valid.reduce((n,o)=>n+(o.commission||0),0);
  const pending = list.filter((p) => p.status === "Pending"),
    queue = admin
      ? pending
      : list
          .filter((p) => p.status === "Live")
          .sort((a, b) => a.stock - b.stock);
  const days = monthly ? Array.from({length:6},(_,i)=>{const date=new Date();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()-(5-i));return {label:date.toLocaleDateString("en",{month:"short",timeZone:"UTC"}),value:sales(valid.filter(o=>o.created.slice(0,7)===date.toISOString().slice(0,7)))}}) : Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.now() - (6 - i) * 86400000);
    return {
      label: date.toLocaleDateString("en", {
        weekday: "short",
        timeZone: "UTC",
      }),
      value: sales(
        valid.filter(
          (o) => o.created.slice(0, 10) === date.toISOString().slice(0, 10),
        ),
      ),
    };
  });
  const stats = [
    ["Order value", money(sales(valid)), "Analytics"],
    ["Orders", orders.length, "Orders"],
    [
      "Live products",
      list.filter((p) => p.status === "Live" && p.sellerStatus === "Approved")
        .length,
      "Products",
      "Live",
    ],
    ["Awaiting review", pending.length, "Products", "Pending"],
    [admin?"Commission estimate":"Commission estimate",money(commission),"Analytics"],
    ...(!admin?[["Net order value (estimate)",money(sales(valid)-commission),"Analytics"]]:[]),
    ["Pending orders", orders.filter(o=>["Placed","Packed","Shipped"].includes(o.status)).length,"Orders"],
    ["Delivered orders",orders.filter(o=>o.status==="Delivered").length,"Orders","Delivered"],
    ["Low stock (≤5)",list.filter(p=>p.stock<=5&&p.status==="Live").length,"Products","Live"],
    ["Return requests",orders.filter(o=>o.status==="Return requested").length,"Orders","Return requested"],
    ...(admin?[["Customers",people.filter(p=>p.kind==="buyer").length,"Customers"],["Sellers",people.filter(p=>p.kind==="seller").length,"Sellers"],["Pending sellers",people.filter(p=>p.kind==="seller"&&p.status==="Pending").length,"Sellers","Pending"],["Newsletter subscribers",app.subscribers?.length||0,"Newsletter"]]:[["Available stock",list.reduce((n,p)=>n+p.stock,0),"Products"],["Delivered order value",money(sales(orders.filter(o=>o.status==="Delivered"))),"Analytics"]]),
  ];
  const matches = (p) =>
    (!status || status === p.status) &&
    [
      p.title,
      p.email,
      p.name,
      p.brand,
      p.city,
      p.category,
      p.id,
      p.status,
      p.body,
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase());
  const overview = ["Overview", "Analytics"].includes(page);
  function actions(p, url, opts) {
    return opts
      .filter((s) => s !== p.status)
      .map((s) => (
        <button
          className="outline"
          key={s}
          onClick={() => {
            if (s === "Archived" && !confirm("Archive this listing?")) return;
            act(url, { id: p.id, status: s }, "Status updated");
          }}
        >
          {
            {
              Live: "Approve",
              Approved: "Approve",
              Suspended: "Suspend",
              Rejected: "Reject",
              Archived: "Archive",
            }[s]
          }
        </button>
      ));
  }
  function products(rows, short = false) {
    return (
      <>
        {rows.length === 0 && <p>No products here.</p>}
        {rows.map((p) => (
          <div className="line" key={p.id}>
            <img src={api + p.image} />
            <button className="grow" onClick={() => open({ ...p, view: true })}>
              <div>
                <b>{p.title}</b>
                <small>
                  {admin ? p.brand + " · " : ""}
                  {p.stock} left
                </small>
              </div>
            </button>
            {!short && (
              <>
                <b>{money(p.price)}</b>
                <span className="badge">{p.status}</span>
              </>
            )}
            {admin ? (
              <>{actions(p, "publish", short ? ["Live"] : ["Live", "Rejected"])}{!short&&<button className="outline" onClick={()=>{open(p);window.scrollTo(0,0)}}>Edit</button>}</>
            ) : (
              <>
                <button className="outline" onClick={() => {open(p);window.scrollTo(0,0)}}>
                  Edit
                </button>
                {!short && actions(p, "publish", ["Archived"])}
                {!short&&<button className="outline" style={{color:"#df4558"}} onClick={()=>{if(confirm(t("Delete")+" “"+p.title+"”?"))act("delete-product",{id:p.id},"Product deleted")}}>{t("Delete")}</button>}
              </>
            )}
          </div>
        ))}
      </>
    );
  }
  const peak=Math.max(1,...days.map(d=>d.value));const points=days.map((d,i)=>[40+i*500/Math.max(1,days.length-1),145-110*d.value/peak]);const line=points.map(([x,y],i)=>`${i?"L":"M"}${x} ${y}`).join(" ");const area=line+` L540 145 L40 145 Z`;
  const chart=(<article className="sales-visual"><div className="between"><h3>{t("Order value")}</h3><button className="outline" onClick={()=>setMonthly(!monthly)}>{monthly?"Last 6 months":"Last 7 days"} · UTC</button></div><small>Includes unpaid COD; excludes cancelled and returned orders.</small><svg className="sales-svg" viewBox="0 0 570 180" preserveAspectRatio="none" role="img" aria-label="Order value chart"><defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#c85d91" stopOpacity=".35"/><stop offset="100%" stopColor="#c85d91" stopOpacity=".02"/></linearGradient></defs>{[35,72,108,145].map(y=><line key={y} x1="40" y1={y} x2="540" y2={y} stroke="currentColor" opacity=".15"/>)}<path d={area} fill="url(#salesFill)"/><motion.path d={line} fill="none" stroke="#ba497e" strokeWidth="3" strokeLinecap="round" initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:.8}}/>{points.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="4" fill="#ba497e"><title>{days[i].label}: {money(days[i].value)}</title></circle><text x={x} y="166" fontSize="11" textAnchor="middle" fill="currentColor">{days[i].label}</text></g>)}</svg><div className="chart-values">{days.map(d=><span key={d.label}>{d.label} <b>{money(d.value)}</b></span>)}</div></article>);
  const rank = list
    .map((p) => ({
      ...p,
      value: sales(valid.filter((o) => o.product === p.id)),
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          [
            "Order,Date,Product,Qty,Total INR,Status,Unit price INR,Discount INR",
            ...orders.map((o) =>
              [
                o.id,
                o.created,
                o.product,
                o.qty,
                o.qty * o.price - (o.discount||0),
                o.status,
                o.price,
                o.discount||0,
              ].join(","),
            ),
          ].join("\n"),
        ],
        { type: "text/csv" },
      ),
    );
    a.download = "order-report.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <div className={"panel " + role + (collapsed?" collapsed":"")}>
      {!collapsed&&<><button className="nav-scrim" aria-label="Close navigation" onClick={()=>setCollapsed(true)}/><aside className="nav-drawer"><button className="nav-close" onClick={()=>setCollapsed(true)}>Close menu ×</button>{nav}</aside></>}
      <main>
        <div className="between top">
          <div className="flex panel-brand"><button className="collapse-toggle" aria-label="Open navigation" aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}><Menu/></button><Logo/><small>{role.toUpperCase()}</small></div>
          <div className="flex">
            <button aria-label="Switch language" onClick={()=>{language(!ta);setTa(!ta)}}>{ta?"EN":"தமிழ்"}</button><button aria-label={dark?"Light theme":"Dark theme"} onClick={()=>setDark(!dark)}>{dark?<Sun/>:<Moon/>}</button>
            <SellerBell items={app.sellerNotifications||[]} onOpen={()=>go("Notifications")}/>
            <button aria-label="Refresh" onClick={app.load}>
              <RefreshCw />
            </button>
            <button onClick={() => go("Settings")}>
              <b className="avatar">{user.name[0]}</b>
              {user.name}
            </button>
          </div>
        </div>
        {modal&&typeof modal==="object"&&!modal.view?<><div className="between title"><h1>{modal.id?"Edit product":"Add new product"}</h1><button className="outline" onClick={()=>open(null)}>Back to products</button></div><ProductForm key={modal.id||"new"} app={app} onDone={()=>go("Products")}/></>:<>
        <div className="between title">
          <h1>
            {page === "Overview"
              ? admin
                ? t("Marketplace overview")
                : "Welcome, " + user.name.split(" ")[0]
              : page}
          </h1>
          {(!admin&&["Overview","Products"].includes(page)||admin&&page==="Products")?<button className="primary" onClick={()=>{open({});window.scrollTo(0,0)}}><Plus/> Add product</button>:page==="Orders"||page==="Analytics"?<button className="outline" onClick={download}><Download/> Export orders</button>:null}
        </div>
        {!admin&&<div className="between approved-banner"><span>Seller account · Approved</span>{app.subscription&&<span className="subscription-summary">{app.subscription.plan} · {app.subscription.paymentMode==="demo"?"Demo subscription":app.subscription.paymentMode==="test"?"Test subscription":"Paid subscription"} · Valid until {new Date(app.subscription.expires).toLocaleDateString("en-IN")} · {app.subscription.productLimit||"Unlimited"} products</span>}{welcome&&<motion.div initial={{opacity:0,scale:.9}} animate={{opacity:1,scale:1}}><b>Congratulations! Your store is approved.</b> <button className="outline" onClick={()=>{localStorage.setItem("seller-welcome-"+user.id,"1");setWelcome(false)}}>Dismiss</button></motion.div>}</div>}
        <motion.div
          key={page}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {overview ? (
            <>
              <section className="stats">
                {(page==="Overview"?(admin?[stats[0],stats[1],stats.find(x=>x[0]==="Customers"),stats.find(x=>x[0]==="Pending sellers")].filter(Boolean):stats.slice(0,4)):stats).map(([label, v, next, s]) => (
                  <button key={label} onClick={() => go(next, s)}>
                    <div>
                      <small>{t(label)}</small>
                      <StatValue value={v}/>
                    </div>
                    <ArrowUpRight />
                  </button>
                ))}
              </section>
              <article className="dashboard-actions"><h3>{t("Quick actions")}</h3><div>{(admin?[["Add product","Products"],["Approve sellers","Sellers","Pending"],["Approve products","Products","Pending"],["Create offer","Coupons"],["Send newsletter","Newsletter"],["Manage banners","Storefront"]]:[["Add bank details","Settings"],["Add product","Products"],["Manage orders","Orders"],["Manage inventory","Products","Live"],["View analytics","Analytics"]]).map(([label,next,status])=><button className="outline" key={label} onClick={()=>{go(next,status);if(label==="Add product")open({})}}>{t(label)} <ArrowUpRight/></button>)}</div></article>
              <div className="duo">
                {chart}
                <article><div className="between"><h3>Product performance</h3><button onClick={()=>go("Analytics")}>View all ↗</button></div>{rank.filter(p=>p.value>0).length?rank.filter(p=>p.value>0).slice(0,4).map(p=><div key={p.id} className="line"><img src={api+p.image} alt=""/><b className="grow">{p.title}</b><b>{money(p.value)}</b></div>):<p>No completed sales data yet.</p>}</article>
              </div><div className="dashboard-extra"><article>
                  <div className="between">
                    <h3>{admin ? "Review queue" : "Lowest stock"}</h3>
                    <button
                      onClick={() => go("Products", admin ? "Pending" : "Live")}
                    >
                      View all ↗
                    </button>
                  </div>
                  {products(queue.slice(0, 3), true)}
                </article>
              </div>
              {page==="Overview"&&<details className="more-metrics"><summary>More marketplace metrics</summary><section className="stats">{stats.map(([label,v,next,status])=><button key={label} onClick={()=>go(next,status)}><div><small>{t(label)}</small><StatValue value={v}/></div><ArrowUpRight/></button>)}</section></details>}
              {page === "Analytics" ? (
                <article>
                  <h3>Top products by order value</h3>
                  {rank.map((p) => (
                    <div className="line" key={p.id}>
                      <img src={api + p.image} />
                      <b className="grow">{p.title}</b>
                      {money(p.value)}
                    </div>
                  ))}
                  <small>
                    Excludes cancelled and returned orders. Order value includes
                    unpaid cash-on-delivery orders.
                  </small>
                </article>
              ) : (
                <article>
                  <div className="between">
                    <h3>{t("Recent orders")}</h3>
                    <button onClick={() => go("Orders")}>View all ↗</button>
                  </div>
                  <Orders app={app} items={orders.slice(0, 5)} />
                </article>
              )}
            </>
          ) : page === "Coupons" && admin ? (
            <article className="stack"><h3>Coupon management</h3><form onSubmit={submit(v=>act("coupon",v,"Coupon saved"))}><Field name="code" label="Coupon code" minLength={3} maxLength={32}/><Field name="percent" label="Discount (%)" type="number" min={1} max={90}/><Field name="minimum" label="Minimum order (₹)" type="number" min={0} defaultValue={0}/><label>Status<select name="active"><option value="1">Active</option><option value="0">Inactive</option></select></label><button className="primary">Save coupon</button></form>{(app.coupons||[]).map(x=><div className="line" key={x.id}><b className="grow">{x.code}</b><small>{x.percent}% · Min {money(x.minimum)}</small><button className="outline" onClick={()=>act("coupon",{...x,active:x.active?0:1},"Coupon updated")}>{x.active?"Deactivate":"Activate"}</button></div>)}</article>
          ) : page === "Categories" && admin ? (
            <article className="stack"><h3>Catalog categories</h3><form onSubmit={submit(async v=>{await act("category",v,"Category added")})}><Field name="name" label="Category name" maxLength={80}/><label>Parent category (optional)<select name="parent"><option value="">Top-level category</option>{app.categoryRecords?.map(c=><option key={c.name}>{c.name}</option>)}</select></label><button className="primary">Add category</button></form><div className="management-list">{app.categoryRecords?.map(c=><div className="line" key={c.name}><b className="grow">{c.name}</b><small>{c.parent||"Top-level"}</small><span>{list.filter(p=>p.category===c.name).length} products</span></div>)}</div></article>
          ) : page === "Newsletter" && admin ? (
            <article className="stack"><h3>Newsletter subscribers ({app.subscribers?.length||0})</h3><input placeholder="Search email" value={q} onChange={e=>search(e.target.value)}/>{!(app.subscribers||[]).length&&<p>No subscribers yet.</p>}{(app.subscribers||[]).filter(x=>x.email.toLowerCase().includes(q.toLowerCase())).slice(0,pageLimit).map(x=><div className="line" key={x.id}><b className="grow">{x.email}</b><small>{x.created.slice(0,10)}</small></div>)}{(app.subscribers||[]).length>pageLimit&&<button className="outline" onClick={()=>setPageLimit(n=>n+20)}>Show more</button>}</article>
          ) : page === "Notifications" ? (
            <article className="stack seller-notifications-page">
              <div className="between"><div><h3>Notifications</h3><small>{(app.sellerNotifications||[]).filter(x=>!x.readAt).length} unread · {(app.sellerNotifications||[]).length} total</small></div>{(app.sellerNotifications||[]).some(x=>!x.readAt)&&<button className="outline" onClick={()=>act("seller-notice-read",{id:0},"All notifications marked as read")}>Mark all as read</button>}</div>
              {!(app.sellerNotifications||[]).length?<div className="notification-empty"><Bell/><b>No notifications yet</b><p>Order updates, payment settlements and seller account messages will appear here.</p></div>:(app.sellerNotifications||[]).map(x=><button type="button" key={x.id} className={"seller-notification-row "+(x.readAt?"read":"unread")} onClick={()=>{if(!x.readAt)act("seller-notice-read",{id:x.id});}}><span className="notification-status-dot"/><span className="seller-notification-copy"><b>{x.title}</b><small>{x.body}</small><small>{String(x.created||"").slice(0,16).replace("T"," ")} UTC</small></span><span className="badge">{x.readAt?"Read":"New"}</span></button>)}
            </article>
          ) : page === "Payments" && !admin ? (
            <article className="stack payments-section"><PayoutHistory payouts={app.sellerPayouts||[]}/></article>
          ) : page === "Support" ? (
            <article className="stack"><h3>{admin?"Customer & seller enquiries":"Contact marketplace support"}</h3>{!admin&&<form onSubmit={submit(v=>act("contact",{...v,email:user.email},"Message received"))}><Field name="body" label="Message" area maxLength={1200}/><button className="primary">Send message</button></form>}<input placeholder="Search messages" value={q} onChange={e=>search(e.target.value)}/>{!(app.enquiries||[]).length&&<p>No enquiries yet.</p>}{(app.enquiries||[]).filter(x=>(x.email+" "+x.body).toLowerCase().includes(q.toLowerCase())).slice(0,pageLimit).map(x=><div className="line" key={x.id}><div className="grow"><b>{x.email}</b><p>{x.body}</p><small>{x.created.slice(0,10)}</small></div><span className="badge">{x.status}</span>{admin&&<button className="outline" onClick={()=>act("enquiry",{id:x.id,status:x.status==="Open"?"Resolved":"Open"},"Enquiry updated")}>{x.status==="Open"?"Resolve":"Reopen"}</button>}</div>)}{(app.enquiries||[]).length>pageLimit&&<button className="outline" onClick={()=>setPageLimit(n=>n+20)}>Show more</button>}</article>
          ) : page === "Settings" ? (
            <div className="settings-layout"><article className="stack"><h3>Account profile</h3><Profile app={app}/></article>{!admin&&<article className="stack"><BrandLogoEditor app={app}/></article>}<article className="stack"><PasswordForm app={app}/></article>{!admin&&<article className="stack"><h3>Bank details for payouts</h3><p>Add the bank account where THULIR should send your earnings.</p><BankForm key={JSON.stringify(app.bankDetails||{})} app={app} act={act}/></article>}{admin&&<article className="stack"><h3>Platform commission</h3><form onSubmit={submit(v=>act("commission",v,"Commission rate saved"))}><Field name="rate" label="Commission rate for future orders (%)" type="number" min={0} max={100} defaultValue={app.commissionRate||0}/><small>Applies to future orders. All approved sellers are notified when it changes.</small><button className="primary">Save commission rate</button></form></article>}<article className="stack"><h3>Appearance</h3><p>Choose your dashboard theme.</p><button className="outline" onClick={()=>setDark(!dark)}>{dark?"Switch to light theme":"Switch to dark theme"}</button></article></div>
          ) : (
            <article>
              <div className="flex tools">
                <Search />
                <input
                  placeholder="Search"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
                {page !== "Reviews" && (
                  <select
                    aria-label="Status"
                    value={status}
                    onChange={(e) => filter(e.target.value)}
                  >
                    <option value="">All statuses</option>
                    {(page === "Products"
                      ? ["Pending", "Live", "Rejected", "Archived"]
                      : page === "Orders"
                        ? [
                            "Placed",
                            "Packed",
                            "Shipped",
                            "Delivered",
                            "Cancelled",
                            "Return requested",
                            "Returned",
                            "Return declined",
                          ]
                        : ["Approved", "Pending", "Suspended", "Rejected"]
                    ).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                )}
              </div>
              {page === "Products" ? (
                products(list.filter(matches).slice(0,pageLimit))
              ) : page === "Orders" ? (
                <Orders app={app} items={orders.filter(matches).slice(0,pageLimit)} />
              ) : page === "Reviews" ? (
                <>
                  <small>Verified customer reviews</small>
                  {app.reviews
                    .filter(
                      (r) => matches(r) && list.some((p) => p.id === r.product),
                    )
                    .map((r, i) => (
                      <div key={i} className="line">
                        <b>{list.find((p) => p.id === r.product).title}</b>
                        {"★".repeat(r.stars)} {r.name} · {r.body}
                      </div>
                    ))}
                </>
              ) : (
                people
                  .filter(
                    (a) =>
                      a.kind === (page === "Sellers" ? "seller" : "buyer") &&
                      matches(a),
                  ).slice(0,pageLimit)
                  .map((a) => (
                    <div className="line" key={a.id}>
                      <div className="grow">
                        <b>{a.brand || a.name}</b>
                        <small>
                          {a.email} · {a.city}
                        </small>
                        {a.story && (
                          <details>
                            <summary>{a.name}</summary>
                            {a.story}
                          </details>
                        )}
                      </div>
                      <span className="badge">{a.status}</span>
                      {actions(
                        a,
                        "account",
                        a.status === "Pending"
                          ? ["Approved", "Rejected"]
                          : ["Approved", "Suspended"],
                      )}
                    </div>
                  ))
              )}
              {(["Products","Orders","Sellers","Customers"].includes(page)) && (page==="Products"?list.filter(matches).length:page==="Orders"?orders.filter(matches).length:people.filter(a=>a.kind===(page==="Sellers"?"seller":"buyer")&&matches(a)).length)>pageLimit&&<button className="outline" onClick={()=>setPageLimit(n=>n+20)}>Show more</button>}
            </article>
          )}
        </motion.div>
        </>}
      </main>
      {modal?.view && (
        <Sheet
          title={
            modal === "Navigation"
              ? "Menu"
              : modal.view
                ? "Listing"
                : modal.id
                  ? "Edit product"
                  : "Add product"
          }
          close={() => open(null)}
        >
          {modal === "Navigation" ? (
            nav
          ) : modal.view ? (
            <>
              <img
                style={{ height: 220, objectFit: "contain" }}
                src={api + modal.image}
              />
              <h3>{modal.title}</h3>
              <b>
                {money(modal.price)} · {modal.brand}
              </b>
              <p>{modal.description}</p>
              <small>
                {modal.status} · Seller {modal.sellerStatus}
              </small>
            </>
          ) : (
            <ProductForm app={app} onDone={()=>go("Products")}/>
          )}
        </Sheet>
      )}
    </div>
  );
}


function SellerBell({ items, onOpen }) {
  const unread = items.filter((x) => !x.readAt).length;
  return <button type="button" className="notice-bell" aria-label="Open notifications" title="Notifications" onClick={onOpen}>
    <Bell />{unread > 0 && <b className="badge">{unread}</b>}
  </button>;
}

function BankForm({ app, act }) {
  const b = app.bankDetails || {};
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        act("bank-details", Object.fromEntries(new FormData(e.currentTarget)), "Bank details saved");
      }}
    >
      <Field name="holder" label="Account holder name" defaultValue={b.holder || ""} required />
      <Field name="bankName" label="Bank name" defaultValue={b.bankName || ""} required />
      <Field name="accountNumber" label="Bank account number" inputMode="numeric" defaultValue={b.accountNumber || ""} required />
      <Field name="ifsc" label="IFSC code" defaultValue={b.ifsc || ""} required />
      <button className="primary">Save bank details</button>
    </form>
  );
}

function PayoutHistory({ payouts }) {
  const [from,setFrom]=useState(""), [to,setTo]=useState(""), [query,setQuery]=useState("");
  const [detail,setDetail]=useState(null);
  const rows=(payouts||[]).filter(x=>{
    const day=String(x.paidAt||x.updated||x.created||"").slice(0,10);
    const haystack=[x.product,x.reference,x.method,x.status,x.id].join(" ").toLowerCase();
    return (!from||day>=from)&&(!to||day<=to)&&haystack.includes(query.toLowerCase());
  }).sort((a,b)=>String(b.paidAt||b.updated||b.created||"").localeCompare(String(a.paidAt||a.updated||a.created||"")));
  const completed=rows.filter(x=>x.status==="Completed"||x.paidAt);
  const total=completed.reduce((sum,x)=>sum+Number(x.payable||0),0);
  const latest=rows[0];
  const dateLabel=value=>value?String(value).slice(0,10):"—";
  return <div className="payout-dashboard">
    <div className="payout-heading"><div><span className="payout-eyebrow">SELLER FINANCE</span><p>Track completed settlements and payment references in one place.</p></div><span className="payout-secure"><ShieldCheck size={16}/> Secure settlement records</span></div>
    <div className="payout-summary">
      <div className="payout-summary-primary"><small>Total received</small><strong>{money(total)}</strong><span>{completed.length} completed {completed.length===1?"payment":"payments"}</span></div>
      <div><small>Completed payments</small><strong>{completed.length}</strong><span>Verified settlement records</span></div>
      <div><small>Latest settlement</small><strong>{latest?dateLabel(latest.paidAt||latest.updated||latest.created):"—"}</strong><span>{latest?(latest.product||"Payment record"):"No settlement yet"}</span></div>
    </div>
    <section className="payout-history-card">
      <div className="payout-history-heading"><div><h2>Payment history</h2><p>Review each settlement and its transfer details.</p></div><span className="payout-record-count">{rows.length} records</span></div>
      <div className="payout-filters">
        <label className="payout-search"><span>Search</span><input type="search" placeholder="Search product or reference" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <label><span>From</span><input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label><span>To</span><input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
        <button className="outline" onClick={()=>{setFrom("");setTo("");setQuery("")}}>Clear filters</button>
      </div>
      {!rows.length?<div className="payout-empty"><span className="payout-empty-icon"><Wallet/></span><b>No payment records found</b><p>Your settlement history will appear here once you receive payments.</p></div>:
        <>
          <div className="payout-table-wrap"><table className="payout-table"><thead><tr><th>Date</th><th>Product</th><th>Amount</th><th>Status</th><th>Method</th><th>Reference</th><th></th></tr></thead><tbody>{rows.map(x=><tr key={x.id}><td>{dateLabel(x.paidAt||x.updated||x.created)}</td><td className="payout-product-cell">{x.product||"Product order"}</td><td className="payout-amount-cell">{money(x.payable)}</td><td><span className={"payout-status "+String(x.status||"Pending").toLowerCase()}>{x.status||"Completed"}</span></td><td>{x.method||"Bank transfer"}</td><td>{x.reference||"—"}</td><td><button className="outline" onClick={()=>setDetail(x)}>Details</button></td></tr>)}</tbody></table></div>
          <div className="payout-mobile-list">{rows.map(x=><article className="payout-mobile-row" key={x.id}><div className="payout-mobile-top"><b>{x.product||"Product order"}</b><span className={"payout-status "+String(x.status||"Completed").toLowerCase()}>{x.status||"Completed"}</span></div><strong>{money(x.payable)}</strong><small>{dateLabel(x.paidAt||x.updated||x.created)} · {x.method||"Bank transfer"}</small><button className="outline" onClick={()=>setDetail(x)}>View payment details</button></article>)}</div>
        </>}
    </section>
    {detail&&<Sheet title="Payment details" close={()=>setDetail(null)}><div className="payout-detail"><p><b>Product:</b> {detail.product||"Product order"}</p><p><b>Quantity:</b> {detail.qty??"—"}</p><p><b>Amount:</b> {money(detail.payable)}</p><p><b>Status:</b> {detail.status||"Completed"}</p><p><b>Method:</b> {detail.method||"Bank transfer"}</p><p><b>Reference:</b> {detail.reference||"—"}</p><p><b>Cleared:</b> {String(detail.paidAt||detail.updated||detail.created||"").slice(0,16).replace("T"," ")} UTC</p></div></Sheet>}
  </div>;
}
