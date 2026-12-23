import React,{useState} from "react"
import {api} from "./core"
import tamilHeadings from "./tamil-ui.json";
const live=p=>p.status==="Live"&&p.sellerStatus==="Approved"&&p.stock>0&&p.activeSeller!==false
const move=(rows,i,j)=>{const a=[...rows];a.splice(j,0,a.splice(i,1)[0]);return a}
function Controls({rows,i,update,remove=true}){
 return <div className="sort-actions">{[-1,1].map(d=><button type="button" key={d} aria-label={d<0?"Move up":"Move down"} disabled={!rows[i+d]} onClick={()=>update(move(rows,i,i+d))}>{d<0?"↑":"↓"}</button>)}{remove&&<button type="button" onClick={()=>update(rows.filter((_,j)=>i!==j))}>Remove</button>}</div>
}
function Picker({items,ids,update,max=6}){
 const [q,search]=useState("")
 return <div className="studio-stack">
 <input value={q} placeholder="Search by product or brand" onChange={e=>search(e.target.value)}/>
 <select aria-label="Add existing product" value="" disabled={ids.length>=max} onChange={e=>update([...ids,Number(e.target.value)])}><option disabled value="">Select product · {ids.length}/{max}</option>
 {items.filter(p=>!ids.includes(p.id)&&(p.title+" "+p.brand).toLowerCase().includes(q.toLowerCase())).map(p=><option key={p.id} value={p.id}>{p.title} · {p.brand} · ₹{p.price}</option>)}</select>
 {!items.length&&<small>No eligible products available.</small>}
 {ids.map((id,i)=><div className="between" key={id}>{items.find(p=>p.id===id)?.title||"Unavailable · remove this item"}<Controls rows={ids} i={i} update={update}/></div>)}</div>
}
export function Picks({app,config:c,change,best}){
 const field=best?"bestIds":"bestSellerPicks",toggle=best?"bestEnabled":"picksEnabled";
 const eligible=app.list.filter(p=>live(p)&&(best||p.premiumSeller)).sort((a,b)=>b.deliveredUnits-a.deliveredUnits||b.id-a.id);
 const [sellerQuery,setSellerQuery]=useState("");
 const selected=best?c.bestSellerIds||[]:[];
 const ids=c[field]||[],automatic=best&&(c.bestAuto??!ids.length);
 const options=eligible.filter(p=>(!automatic||p.deliveredUnits>0)&&(!selected.length||selected.includes(Number(p.seller))));
 const rows=automatic?options.slice(0,6):ids.map(id=>options.find(p=>p.id===id)).filter(Boolean);
 const sellers=React.useMemo(()=>{
   if(!best)return [];
   const counts=new Map(),orders=new Map(),logos=new Map((app.brandProfiles||[]).map(b=>[b.brand,b.logo]));
   for(const p of app.list)counts.set(p.seller,(counts.get(p.seller)||0)+1);
   for(const o of app.orders)if(o.status==="Delivered")orders.set(o.seller,(orders.get(o.seller)||0)+1);
   return app.people.filter(a=>a.kind==="seller").map(a=>({...a,logo:logos.get(a.brand),total:counts.get(a.id)||0,delivered:orders.get(a.id)||0}));
 },[best,app.people,app.list,app.orders,app.brandProfiles]);
 const matches=sellers.filter(a=>[a.id,a.brand,a.name,a.city,a.phone,a.email].join(" ").toLowerCase().includes(sellerQuery.trim().toLowerCase()));
 const toggleSeller=id=>{const next=selected.includes(id)?selected.filter(x=>x!==id):[...selected,id];change("bestSellerIds",next);if(next.length)change(field,ids.filter(pid=>eligible.some(p=>p.id===pid&&next.includes(Number(p.seller)))));};
 return <section className="sf-panel sf-shelf-manager"><div className="sf-panel-heading"><h3>{best?"Best sellers":"Premium picks"}</h3><label className="toggle-line"><input type="checkbox" checked={c[toggle]??(!best||c.sections.includes("Best sellers"))} onChange={e=>change(toggle,e.target.checked)}/> Show on homepage</label></div>
 <div className="sf-shelf-content"><div className="studio-stack">
 {best?<><label className="toggle-line"><input type="checkbox" checked={automatic} onChange={e=>change("bestAuto",e.target.checked)}/> Rank automatically by delivered units</label>
 <div className="sf-seller-picker"><div className="between"><b>Choose sellers</b><button type="button" className="outline" disabled={!selected.length} onClick={()=>change("bestSellerIds",[])}>All sellers</button></div><small>{automatic?"Rank by delivered units across all or selected sellers.":"Choose any active seller, including those with no sales. Narrowing the list removes picks outside the selection."}</small>
 <input aria-label="Search sellers" placeholder="Search by seller, brand, city, ID or contact" value={sellerQuery} onChange={e=>setSellerQuery(e.target.value)}/>
 <div className="sf-seller-options">
 {matches.map(a=>{
   const checked=selected.includes(a.id),sub=a.subscription;
   return <label className="directory-row" key={a.id}>
    <input type="checkbox" disabled={!checked&&!a.activeSeller} checked={checked} onChange={()=>toggleSeller(a.id)}/>
    {a.logo?<img loading="lazy" alt="" src={api+a.logo}/>:<b aria-hidden="true">{(a.brand||a.name).slice(0,1)}</b>}
    <span><strong>{a.brand||a.name} · #{a.id}</strong>
      <small>{[a.name,a.city,a.email,a.phone].filter(Boolean).join(" · ")}</small>
      <small>{a.status} · {sub?.plan||a.pendingPayment?.planName||"No plan"} · {sub?(Date.parse(sub.expires)>Date.now()?"Active":"Expired"):a.pendingPayment?.status||"No subscription"}{!a.activeSeller?" · Unavailable":""}</small>
      <small>{a.total} products · {a.delivered} delivered orders</small>
    </span>
   </label>
 })}
 {!matches.length&&<small>No matching sellers.</small>}
 {selected.filter(id=>!sellers.some(p=>p.id===id)).map(id=><label className="toggle-line" key={id}><input type="checkbox" checked onChange={()=>toggleSeller(id)}/> Remove unavailable seller #{id}</label>)}</div></div></>:<small>Sponsored products from active Premium sellers only.</small>}
 {best&&!automatic&&<details className="product-browser" open><summary>Available products ({options.length})</summary>
 <div>{options.map(p=><button key={p.id} type="button" disabled={ids.includes(p.id)||ids.length>=6} onClick={()=>change(field,[...ids,p.id])}>
 <img alt="" loading="lazy" src={api+p.image}/><span><b>{p.title}</b><small>{p.brand} · ₹{p.price} · {p.stock} in stock</small></span>
 <strong>{ids.includes(p.id)?"Added":"+ Add"}</strong></button>)}</div></details>}
 {!automatic&&<Picker items={options} ids={ids} update={v=>change(field,v)}/>}
 </div><aside className="sf-shelf-preview"><div className="between"><b>Homepage preview</b><small>{rows.length}/6 products</small></div><div className="sf-preview-products">{rows.map(p=><div key={p.id}><img src={api+p.image} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility="hidden"}}/><b>{p.title}</b><small>{p.brand}</small><strong>₹{Number(p.price).toLocaleString("en-IN")}</strong><small>{best?p.deliveredUnits+" delivered":"Sponsored"}</small></div>)}</div>{!rows.length&&<p className="sf-help">No eligible products to show.</p>}</aside></div></section>
}
export function Sections({app,config:c,change,names}){
 const sourceRows=c.layout??names.map(key=>({key,title:key,ta:"",enabled:c.sections.includes(key),mode:"auto",count:6,ids:[]}));
 const rows=sourceRows.map(x=>({...x,ta:String(x.ta||tamilHeadings[x.title]||tamilHeadings[x.key]||"")}));
 const update=v=>change("layout",v)
 const [drag,start]=useState(null),[expanded,expand]=useState([])
 const items=app.list.filter(live)
 return <div className="studio-stack section-list">
 {rows.map((x,i)=>{
 const patch=v=>update(rows.map((y,j)=>i===j?{...y,...v}:y))
 const locked=["Best sellers","Premium picks"].includes(x.key)
 const open=expanded.includes(x.key);
 const visibilityKey=x.key==="Best sellers"?"bestEnabled":"picksEnabled";
 const visible=locked?(c[visibilityKey]??(x.key==="Premium picks"||c.sections.includes(x.key))):x.enabled;
 return <article className="studio-item" key={x.key} onDragOver={e=>{if(drag!==null)e.preventDefault()}} onDrop={e=>{e.preventDefault();if(drag!==null)update(move(rows,drag,i));start(null)}}>
 <div className="section-line"><b draggable onDragStart={e=>{e.dataTransfer.setData("text/plain",x.key);start(i)}} onDragEnd={()=>start(null)}>⠿ {x.title||x.key}</b>
 <label className="toggle-line"><input type="checkbox" checked={visible} onChange={e=>locked?change(visibilityKey,e.target.checked):patch({enabled:e.target.checked})}/>Visible</label>
 <button type="button" aria-expanded={open} onClick={()=>expand(open?expanded.filter(k=>k!==x.key):[...expanded,x.key])}>{open?"Close":"Edit"}</button>
 <Controls rows={rows} i={i} update={update} remove={!locked}/></div>
 <div className="section-fold" data-open={open} inert={open?undefined:true}><div><fieldset disabled={!open} className="studio-stack">
 <div className="sf-two"><label>English heading<input required maxLength={90} value={x.title} onChange={e=>{const title=e.target.value;patch({title,ta:tamilHeadings[title]||""})}}/></label><label>Tamil heading<input required maxLength={120} value={x.ta} placeholder="Enter the Tamil heading" onChange={e=>patch({ta:e.target.value})}/></label></div>
 <small className="sf-help">Enter both languages. The Tamil heading is saved with this section and displayed when customers select தமிழ். No translation API or billing is used.</small>
 {locked?<small>Manage products in the {x.key} tab.</small>:<>

 <div className="sf-two"><label>Collection<select value={x.mode} onChange={e=>patch({mode:e.target.value})}><option value="auto">{x.key.startsWith("custom-")?"New arrivals":x.key}</option><option value="category">Category</option><option value="manual">Selected products</option></select></label>
 <label>Product count<input type="number" min="1" max="24" value={x.count} onChange={e=>patch({count:Number(e.target.value)})}/></label></div>
 {x.mode==="category"&&<select required value={x.category||""} onChange={e=>patch({category:e.target.value})}><option value="">Choose category</option>{app.categories.map(k=><option key={k}>{k}</option>)}</select>}
 {x.mode==="manual"&&<Picker items={items} ids={x.ids} max={24} update={ids=>patch({ids})}/>}</>}
 </fieldset></div></div></article>})}
 <button type="button" className="outline" onClick={()=>{const row={key:"custom-"+Date.now(),title:"New collection",ta:"",mode:"manual",enabled:true,count:6,ids:[]};update([...rows,row]);expand(current=>[...current,row.key])}}>+ Add section</button>
 <details><summary>Preview section order</summary>{rows.filter(x=>x.key==="Best sellers"?(c.bestEnabled??c.sections.includes(x.key)):x.key==="Premium picks"?c.picksEnabled!==false:x.enabled).map(x=><p key={x.key}><b>{x.title}</b> · {x.ta||"Tamil heading required"} · up to {x.count}</p>)}</details></div>
}
