const printSpacing=.94;
const printTurn=46;
const printDepth=192;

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
  const x=offset*printSpacing;
  const rotation=-Math.sign(offset)*printTurn*Math.tanh(distance*1.32);
  const opacity=(1-fade(distance,1.04,1.69))*(1-.22*depth);
  const transform=`perspective(1350rpx) translate3d(calc(var(--print-width) * ${precise(x)}),0,${round(-printDepth*depth)}rpx) rotateY(${round(rotation)}deg) scale(${precise(1-.19*depth)})`;
  const visible=opacity>.015;
  return {
   key:String(slot),index,center:distance<.08,visible,
   style:`transform:${transform};opacity:${precise(opacity)};z-index:${100-Math.round(distance*32)};pointer-events:${visible?'auto':'none'}`,
   imageStyle:`transform:translateX(${round(Math.sign(offset)*depth*9)}%) scale(${precise(1+depth*.16)})`
  };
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

module.exports={cardIndex,nextPosition,layout,dragPosition,swipeDirection};
