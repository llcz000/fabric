const printTurn=59;
const printDepth=86;

const wrap=(position,length)=>((position%length)+length)%length;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const round=value=>Math.round(value*100)/100;
const precise=value=>Math.round(value*10000)/10000;
const cardIndex=(position,length)=>length>0?wrap(position,length):0;
const fade=(value,start,end)=>{
 const t=clamp((value-start)/(end-start),0,1);
 return t*t*(3-2*t);
};

function nextPosition(position,direction,length){
 if(length<=1)return position;
 return length===2?clamp(position+direction,0,1):position+direction;
}

function layout(items,anchor,position){
 if(!items.length)return [];
 const positions=items.length<3?items.map((_,index)=>index):[-2,-1,0,1,2].map(offset=>anchor+offset);
 return positions.map(slot=>{
  const index=wrap(slot,items.length);
  const offset=slot-position;
  const distance=Math.abs(offset);
  const depth=1-Math.exp(-1.4*distance*distance);
  const x=offset*.73+.065*Math.tanh(offset*3);
  const side=Math.sign(offset)*Math.min(distance,1);
  const rotation=-Math.sign(offset)*printTurn*Math.tanh(distance*1.32);
  const opacity=(1-fade(distance,1.08,1.62))*(1-.05*depth);
  // Bring narrower frames together without changing their image proportions.
  const travel=`calc(var(--print-width) * ${precise(x)} + (var(--focus-width) - var(--print-width)) * ${precise(.55*side)} + (var(--frame-width) - var(--print-width)) * ${precise(.30*side)})`;
  const transform=`perspective(1350rpx) translate3d(${travel},0,${round(-printDepth*depth)}rpx) rotateY(${round(rotation)}deg) scale(${precise(1-.4*depth)})`;
  const visible=opacity>.015;
  return {
   key:String(slot),index,center:distance<.08,visible,
   style:`transform:${transform};opacity:${precise(opacity)};z-index:${100-Math.round(distance*32)};pointer-events:${visible?'auto':'none'}`
  };
 });
}

// Keep a small exhibition mounted after first sight. Large exhibitions still use five slots.
function featuredLayout(items,anchor,position,loaded){
 const frames=layout(items,anchor,position);
 if(items.length>12)return frames.map(frame=>({...frame,ready:true}));
 const count=items.length===3||items.length===4?items.length*2:items.length;
 const bySlot=new Map(frames.map(frame=>[wrap(Number(frame.key),count),frame]));
 return Array.from({length:count},(_,slot)=>{
  const index=slot%items.length;
  const {id,cover,coverProductId}=items[index];
  const key=(coverProductId||id)+':'+slot;
  const frame=bySlot.get(slot);
  if(frame&&cover)loaded.set(key,cover);
  return {...frame,key,index,ready:Boolean(cover&&loaded.get(key)===cover),
   visible:frame?.visible??false,style:frame?.style??'opacity:0;pointer-events:none'};
 });
}

function dragPosition(anchor,delta,width,length){
 const movement=Math.sign(delta)*Math.max(0,Math.abs(delta)-6);
 let progress=clamp(-movement/Math.max(1,width)*1.95,-1,1);
 if(length===2&&nextPosition(anchor,Math.sign(progress),length)===anchor)progress*=.24;
 return anchor+progress;
}

function swipeDirection(delta,elapsed,width){
 if(Math.abs(delta)<16)return 0;
 return Math.abs(delta)>=Math.min(62,width*.17)||Math.abs(delta)/Math.max(1,elapsed)>.46?-Math.sign(delta):0;
}

module.exports={cardIndex,nextPosition,layout,featuredLayout,dragPosition,swipeDirection};
