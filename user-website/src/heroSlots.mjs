const defaultCampaigns=[
    {title:"Find your kind of beautiful.",description:"Fashion, beauty and everyday essentials, thoughtfully brought together.",category:"",image:"/photos/hero.webp"},
    {title:"The finishing touch.",description:"Discover jewellery for every occasion.",category:"Jewellery",image:"/photos/jewellery-edit.webp"},
    {title:"Made for everyday living.",description:"Explore contemporary fashion and lifestyle finds.",category:"Western Wear",image:"/photos/fashion-edit.webp"}
  ];

export function resolveHeroes(home,list,now=Date.now()){
  const slots=[];
  let next=Infinity;
  defaultCampaigns.forEach((fallback,index)=>{
    const promo=home?.heroSettings?.[index];
    if(promo?.enabled===false)return;
    const start=Date.parse(promo?.start),end=Date.parse(promo?.end);
    if(end<=now)return;
    if(start>now){next=Math.min(next,start);return}
    if(end>now)next=Math.min(next,end);
    const id=Number(home?.premiumProductIds?.[index]);
    const item=id&&list.find(p=>Number(p.id)===id&&p.stock>0&&
      (promo?.source==="manual"||p.premiumSeller));
    // Keep each fallback in its original position, without stale campaign images or prices.
    const campaign={...fallback,...home?.slides?.[index],promo:id&&!item?undefined:promo};
    slots.push({index,campaign,product:item?{...item,promo}:null});
  });
  return {slots,next};
}
