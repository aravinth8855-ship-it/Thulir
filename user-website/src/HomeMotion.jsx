import React,{useEffect,useLayoutEffect,useRef,useState} from "react";
import {ArrowUpRight,Pause,Play} from "lucide-react";
import {api,money} from "./core";
import {t} from "./language";

const mod=(x,n)=>((x%n)+n)%n;
const period=3500;

function useReduced(){
  const [reduced,set]=useState(()=>typeof matchMedia==="function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(()=>{
    const query=window.matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>set(query.matches);
    query.addEventListener("change",update);
    return ()=>query.removeEventListener("change",update);
  },[]);
  return reduced;
}

// Share the visibility lifecycle. A scrolled-away widget does no frame work.
function useFrames(ref,paint,active){
  const callback=useRef(paint);
  useLayoutEffect(()=>{callback.current=paint});
  useEffect(()=>{
    const node=ref.current;
    if(!node||!active)return;
    let id=0,last=0,visible=true;
    function frame(now){
      callback.current(last?Math.min(now-last,60):0);
      last=now;
      id=requestAnimationFrame(frame);
    }
    function sync(){
      cancelAnimationFrame(id);last=0;
      if(visible&&!document.hidden)id=requestAnimationFrame(frame);
    }
    const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}):null;
    observer?.observe(node);
    document.addEventListener("visibilitychange",sync);
    sync();
    return ()=>{observer?.disconnect();document.removeEventListener("visibilitychange",sync);cancelAnimationFrame(id)};
  },[ref,active]);
}

export function OrbitHero({slots,onShop}){
  const n=slots.length, reduced=useReduced();
  const [index,setIndex]=useState(0),[paused,pause]=useState(false);
  const stage=useRef(null),cards=useRef([]),glint=useRef(null);
  const state=useRef({pos:0,goal:0,from:0,ms:880,age:0,phase:0,depth:0,tilt:0,drag:null,focus:false,current:0}).current;
  const slot=slots[index],p=slot.product,promo=p?.promo||slot.campaign.promo;
  const heading=t(promo?.title||p?.title||slot.campaign.title);
  const description=t(promo?.description||p?.brand||slot.campaign.description||"Explore the collection");
  // Additional rear faces let the two edges slide out smoothly across the wrap.
  const faces=n===3?[...slots,...slots]:slots;
  function draw(){
    const current=mod(Math.round(state.pos),n);
    if(current!==state.current){state.current=current;setIndex(current)}
    cards.current.forEach((el,i)=>{
      if(!el)return;
      const total=faces.length;
      const d=mod(i-state.pos+total/2,total)-total/2;
      const a=Math.abs(d),front=Math.max(0,1-a);
      const x=n===2?24*(1-Math.cos(d*Math.PI))+36*Math.sin(d*Math.PI)-9:Math.sin(d*1.14)*65;
      const size=.66+.34*front-.14*Math.max(0,a-1);
      el.style.zIndex=Math.round(15-a*5);
      el.style.opacity=n===2?.72+.28*front:Math.max(0,Math.min(1,1.76-a));
      const tilt=n===2?Math.sin(d*Math.PI)+.48*(1-front):Math.sin(d*1.35);
      el.style.transform='perspective(1000px) translate3d('+x+'%,'+(a*4+front*Math.sin(state.phase)*1.1)+'%,0) rotateY('+(-30*tilt+state.depth*front)+'deg) rotateZ('+((n===2?a:d)*5)+'deg) scale('+size+')';
      el.style.setProperty("--gloss",Math.max(-120,Math.min(120,d*340+108))+"%");
    });
    glint.current.style.transform='scale('+(reduced?1:.8+.22*Math.cos(state.phase*2))+') rotate('+state.pos*90+'deg)';
  }
  function turn(goal){
    state.from=state.pos;state.goal=goal;state.age=0;state.ms=reduced||paused?880:0;
    if(state.ms===880){state.pos=goal;draw()}
  }
  useLayoutEffect(()=>{
    state.pos=state.goal;state.ms=880;state.tilt=state.depth=state.phase=0;
    draw();
  },[reduced,paused,n]);
  useFrames(stage,dt=>{
    if(!state.drag){
      if(!state.focus&&n>1){
        state.age+=dt;
        if(state.age>=period)turn(state.goal+1);
      }
      state.phase+=dt/900;
      if(state.ms<880){
        state.ms=Math.min(880,state.ms+dt);
        const u=state.ms/880;
        state.pos=state.from+(state.goal-state.from)*(1-(1-u)**4*(1+4*u));
      }
    }
    state.depth+=(state.tilt-state.depth)*.13;
    draw();
  },!reduced&&!paused);
  function down(e){
    if(n<2||!e.isPrimary||e.button!==0)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    state.drag={x:e.clientX,pos:state.pos};state.tilt=0;
  }
  function move(e){
    if(!e.isPrimary)return;
    const box=e.currentTarget.getBoundingClientRect();
    if(state.drag){
      state.pos=state.drag.pos+Math.max(-1,Math.min(1,(state.drag.x-e.clientX)/(box.width*.45)));
      state.age=0;
      if(reduced||paused)draw();
    }else if(e.pointerType==="mouse")state.tilt=9*((e.clientX-box.left)/box.width-.5);
  }
  function release(e){
    if(!state.drag||!e.isPrimary)return;
    const dx=e.clientX-state.drag.x,rect=e.currentTarget.getBoundingClientRect(),side=(e.clientX-rect.left)/rect.width-.5;
    let dest=Math.round(state.pos);
    if(Math.abs(dx)<6&&Math.abs(side)>.23)dest=state.goal+Math.sign(side);
    else if(Math.abs(dx)>28&&dest===Math.round(state.drag.pos))dest-=Math.sign(dx);
    state.drag=null;turn(dest);
  }
  return <div className="orbit-shell">
   <section className="orbit" aria-label={t("Featured collections")} aria-roledescription="carousel"
     onFocusCapture={e=>state.focus=e.target.matches(":focus-visible")} onBlurCapture={()=>state.focus=false}
     onKeyDown={e=>{if(n>1&&["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();turn(state.goal+(e.key==="ArrowLeft"?-1:1))}}}>
    <div className="o-copy">
      <div className="o-label">{p?.premiumSeller?"♛ THULIR PREMIUM SELLER":"THULIR · THE COLLECTION"}</div>
      <h1 key={index} className={heading.length>19?"long":""}>{heading.split(" ").map((word,i)=><React.Fragment key={i}><span><i style={{animationDelay:Math.min(i,6)*52+"ms"}}>{word}</i></span>{" "}</React.Fragment>)}</h1>
      <div className="o-brand" key={"description"+index}>{description}</div>
      {p&&<div className="o-price" key={"price"+index}><strong>{money(p.price)}</strong>
        {p.originalPrice>p.price&&<><del>{money(p.originalPrice)}</del><small>{Math.round((1-p.price/p.originalPrice)*100)}% {t("off")}</small></>}</div>}
      <button className="o-cta-mobile o-shop" onClick={()=>onShop(slot)}>{t("Shop now")} <ArrowUpRight size={20}/></button>
    </div>
    <div ref={stage} className="o-stage" aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={release}
      onPointerLeave={()=>state.tilt=0} onPointerCancel={()=>{state.drag=null;turn(Math.round(state.pos))}}>
      <svg className="o-ring" viewBox="0 0 640 320" preserveAspectRatio="none"><path d="M1 160A319 149 0 1 1 639 160 A319 149 0 1 1 1 160Z"/></svg>
      <svg className="o-glint" ref={glint} width="42" height="42" viewBox="0 0 40 40"><path fill="currentColor" d="M20 0Q21 19 36 20Q21 21 20 40Q19 21 4 20Q19 19 20 0"/></svg>
      {faces.map(({product,campaign},i)=>{
        const settings=product?.promo||campaign.promo;
        return <picture className="o-card" key={i} ref={el=>{cards.current[i]=el}}>
          {settings?.mobileImage&&<source media="(max-width:800px)" srcSet={api+settings.mobileImage}/>}
          <img alt="" draggable={false} fetchPriority={i===0?"high":"auto"} src={api+(settings?.image||product?.image||campaign.image||"/photos/hero.webp")}/>
        </picture>
      })}
    </div>
    {n>1&&<div className="o-controls">
      <div className="o-dots">{slots.map((s,i)=><button key={i} aria-label={t("Slide")+" "+(i+1)} aria-pressed={i===index} onClick={()=>turn(state.goal+mod(i-state.goal+1,n)-1)}/>)}</div>
        {!reduced&&<button className="o-round" aria-label={t(paused?"Resume slideshow":"Pause slideshow")} onClick={()=>pause(v=>!v)}>{paused?<Play size={13}/>:<Pause size={13}/>}</button>}
    </div>}
   </section>
  </div>
}

export function TouchLens({message}){
  const lines=[t("Made for women, inspired by women"),t(message||"Fashion, beauty, wellness, lifestyle"),t("Shop with purpose, live with confidence")];
  const reduced=useReduced(),[paused,pause]=useState(false);
  const rail=useRef(null),halo=useRef(null),words=useRef(null);
  const state=useRef({items:[],offset:0,span:1,width:1,focus:.5,target:.5,touch:false}).current;
  const label=lines.join(" · ");
  function draw(){
    const center=state.width*state.focus,range=Math.min(state.width*.23,140);
    halo.current.style.transform='translateX(-50%) translateX('+center+'px)';
    const shift=state.offset%state.span;
    for(const {node,x,gem} of state.items){
      const d=x-shift-center;
      if(Math.abs(d)>state.width+150){node.hidden=true;continue}
      node.hidden=false;
      const h=Math.tanh(d/range),gain=1-h*h,tx=center+d+.39*range*h;
      const angle=gem?state.offset*.36:-24*h*gain;
      node.style.transform='translate3d('+tx+'px,0,0) translate(-50%,-50%) perspective(560px) rotateY('+angle+'deg) scale('+(1+.39*gain)+')';
      node.style.opacity=.47+.53*gain;
    }
  }
  useLayoutEffect(()=>{
    if(reduced)return;
    let live=true;
    const node=rail.current,container=words.current;
    function build(){
      if(!live||!node.clientWidth)return;
      state.width=node.clientWidth;
      const base=[];
      container.replaceChildren();
      for(const line of lines){
        for(const [i,word] of ["✦",...line.trim().split(/\s+/)].entries()){
          const el=document.createElement("span");
          el.textContent=word;
          if(!i)el.className="lens-jewel";
          container.append(el);
          base.push({node:el,gem:!i});
        }
      }
      let cursor=0;
      for(const part of base){
        const width=part.node.offsetWidth;
        if(part.gem)cursor+=20;
        part.x=cursor+width/2;cursor+=width+(part.gem?27:6);
      }
      state.span=cursor;state.items=base.slice();
      for(let j=-1;j<=Math.ceil(state.width/cursor)+1;j++){
        if(!j)continue;
        for(const part of base){
          const clone=part.node.cloneNode(true);container.append(clone);
          state.items.push({...part,node:clone,x:part.x+j*cursor});
        }
      }
      halo.current.style.width=Math.min(350,state.width*.83)+"px";
      draw();
    }
    build();
    const observer=typeof ResizeObserver==="function"?new ResizeObserver(build):null;
    observer?.observe(node);document.fonts?.ready.then(build);
    window.addEventListener("resize",build);
    return ()=>{live=false;observer?.disconnect();window.removeEventListener("resize",build);state.items=[]};
  },[label,reduced]);
  useFrames(rail,dt=>{
    if(!state.touch)state.offset+=dt*(state.width<520?.043:.061);
    state.focus+=(state.target-state.focus)*(1-Math.exp(-dt/82));draw();
  },!paused&&!reduced);
  function aim(e){
    const rect=e.currentTarget.getBoundingClientRect();
    state.target=.15+.7*Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
    if(paused){state.focus=state.target;draw()}
  }
  function reset(){state.press=null;state.target=.5;state.touch=false;if(paused){state.focus=.5;draw()}}
  if(reduced)return <div className="lens-static">{label}</div>;
  return <div className="lens-shell"><div className="lens-band" role="region" aria-label={t("Announcements")}>
    <span className="lens-access">{label}</span>
    <div ref={rail} className="lens-view" role="button" tabIndex={0}
      aria-label={t(paused?"Resume marquee":"Pause marquee")}
      onKeyDown={e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();if(!e.repeat)pause(v=>!v)}}}
      onClick={e=>{if(e.detail===0)pause(v=>!v)}}
      onPointerMove={aim}
      onPointerDown={e=>{if(e.isPrimary){e.currentTarget.setPointerCapture(e.pointerId);state.press=e.clientX;state.touch=true;aim(e)}}}
      onPointerUp={e=>{
        if(!e.isPrimary)return;
        if(state.press!=null&&Math.abs(e.clientX-state.press)<6)pause(v=>!v);
        state.press=null;state.touch=false;if(e.pointerType!=="mouse")reset()}} onPointerLeave={reset} onPointerCancel={reset}>
      <div className="lens-halo" aria-hidden="true" ref={halo}><svg viewBox="0 0 16 16"><path fill="#b78a48" d="M8 0Q8 8 16 8Q8 8 8 16Q8 8 0 8Q8 8 8 0"/></svg></div>
      <div aria-hidden="true" ref={words}/>
    </div>
  </div></div>
}
