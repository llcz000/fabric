import React,{useEffect,useRef} from 'react';
import {ArrowUpRight} from 'lucide-react';
type PhotoKind='main'|'detail'|'fashion';

type ThemeItem={id:number;title:string;subtitle:string;image:PhotoKind};
type HitRect={index:number;x:number;y:number;width:number;height:number};
const atlasUrl=new URL('./assets/fabric-atlas-mini.webp',import.meta.url).href;
const crops:Record<PhotoKind,{x:number;y:number;w:number;h:number}>={
  main:{x:0,y:0,w:250,h:420},
  detail:{x:280,y:0,w:280,h:420},
  fashion:{x:560,y:0,w:280,h:420}
};

export function CanvasCircularGallery({themes,activeIndex,onActiveChange,onOpenTopic}:{themes:ThemeItem[];activeIndex:number;onActiveChange:(index:number)=>void;onOpenTopic:(index:number)=>void}) {
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const atlasRef=useRef<HTMLImageElement|null>(null);
  const drawRef=useRef<()=>void>(()=>{});
  const hitRectsRef=useRef<HitRect[]>([]);
  const dragRef=useRef(0);
  const pointerRef=useRef<{pointerId:number;startX:number;moved:boolean}|null>(null);
  const sizeRef=useRef({width:390,height:248,dpr:1});

  useEffect(()=>{
    const image=new Image();
    image.onload=()=>{atlasRef.current=image;drawRef.current();};
    image.src=atlasUrl;
  },[]);

  useEffect(()=>{
    const canvas=canvasRef.current;
    const host=canvas?.parentElement;
    if(!canvas||!host)return;
    const resize=()=>{
      const rect=host.getBoundingClientRect();
      const dpr=Math.min(window.devicePixelRatio||1,2);
      sizeRef.current={width:Math.max(1,rect.width),height:Math.max(1,rect.height),dpr};
      canvas.width=Math.max(1,Math.round(rect.width*dpr));
      canvas.height=Math.max(1,Math.round(rect.height*dpr));
      drawRef.current();
    };
    const observer=new ResizeObserver(resize);
    observer.observe(host);resize();
    return ()=>observer.disconnect();
  },[]);

  useEffect(()=>{
    const draw=()=>{
      const canvas=canvasRef.current;
      const atlas=atlasRef.current;
      if(!canvas||!atlas||!themes.length)return;
      const context=canvas.getContext('2d',{alpha:false});
      if(!context)return;
      const {width,height,dpr}=sizeRef.current;
      context.setTransform(dpr,0,0,dpr,0,0);
      context.clearRect(0,0,width,height);
      const background=context.createLinearGradient(0,0,0,height);
      background.addColorStop(0,'#f7f5ef');
      background.addColorStop(1,'#e8e5dc');
      context.fillStyle=background;context.fillRect(0,0,width,height);
      context.save();
      context.strokeStyle='rgba(118,132,132,.18)';
      context.lineWidth=1;
      context.beginPath();context.ellipse(width/2,height*.78,width*.43,height*.18,0,0,Math.PI*2);context.stroke();
      context.restore();
      hitRectsRef.current=[];
      const offsets=[-2,-1,0,1,2];
      offsets.forEach(offset=>{
        const index=(activeIndex+offset+themes.length)%themes.length;
        const theme=themes[index];
        const depth=Math.abs(offset);
        const scale=1-depth*.13;
        const cardWidth=128*scale;
        const cardHeight=172*scale;
        const centerX=width/2+offset*112+dragRef.current*.45;
        const centerY=height*.47+depth*11;
        const x=centerX-cardWidth/2;
        const y=centerY-cardHeight/2;
        const crop=crops[theme.image]??crops.main;
        context.save();
        context.translate(centerX,centerY);
        context.rotate(offset*.035);
        context.shadowColor='rgba(40,54,61,.2)';
        context.shadowBlur=depth===0?16:9;
        context.shadowOffsetY=depth===0?8:5;
        context.fillStyle='#fbfaf6';
        context.fillRect(-cardWidth/2,-cardHeight/2,cardWidth,cardHeight);
        context.shadowColor='transparent';
        context.drawImage(atlas,crop.x,crop.y,crop.w,crop.h,-cardWidth/2+5,-cardHeight/2+5,cardWidth-10,cardHeight-10);
        const shade=context.createLinearGradient(0,cardHeight*.05,0,cardHeight/2);
        shade.addColorStop(0,'rgba(18,34,43,0)');
        shade.addColorStop(1,'rgba(18,34,43,.78)');
        context.fillStyle=shade;
        context.fillRect(-cardWidth/2+5,cardHeight*.04,cardWidth-10,cardHeight*.45);
        context.fillStyle='rgba(255,255,255,.78)';
        context.font='8px Arial, sans-serif';
        context.textAlign='left';
        context.fillText(`THEME / ${String(index+1).padStart(2,'0')}`,-cardWidth/2+12,cardHeight*.27);
        context.fillStyle='#fff';
        context.font=`${depth===0?15:12}px Georgia, serif`;
        context.fillText(theme.title,-cardWidth/2+12,cardHeight*.39,cardWidth-24);
        context.restore();
        hitRectsRef.current.push({index,x,y,width:cardWidth,height:cardHeight});
      });
      canvas.dataset.activeIndex=String(activeIndex);
      canvas.dataset.themeCount=String(themes.length);
      canvas.dataset.renderer='canvas-2d';
      canvas.dataset.ready='true';
    };
    drawRef.current=draw;draw();
  },[activeIndex,themes]);

  const onPointerDown=(event:React.PointerEvent<HTMLCanvasElement>)=>{
    const canvas=canvasRef.current;
    if(!canvas)return;
    try{canvas.setPointerCapture(event.pointerId);}catch{}
    pointerRef.current={pointerId:event.pointerId,startX:event.clientX,moved:false};
  };
  const onPointerMove=(event:React.PointerEvent<HTMLCanvasElement>)=>{
    const pointer=pointerRef.current;
    if(!pointer||pointer.pointerId!==event.pointerId)return;
    const delta=event.clientX-pointer.startX;
    if(Math.abs(delta)>5)pointer.moved=true;
    dragRef.current=clamp(delta,-150,150);
    drawRef.current();
  };
  const onPointerUp=(event:React.PointerEvent<HTMLCanvasElement>)=>{
    const pointer=pointerRef.current;
    const canvas=canvasRef.current;
    if(!pointer||pointer.pointerId!==event.pointerId||!canvas)return;
    const delta=event.clientX-pointer.startX;
    pointerRef.current=null;dragRef.current=0;drawRef.current();
    if(pointer.moved&&Math.abs(delta)>35){
      onActiveChange((activeIndex+(delta<0?1:-1)+themes.length)%themes.length);
      return;
    }
    const rect=canvas.getBoundingClientRect();
    const x=event.clientX-rect.left,y=event.clientY-rect.top;
    const hit=[...hitRectsRef.current].reverse().find(item=>x>=item.x&&x<=item.x+item.width&&y>=item.y&&y<=item.y+item.height);
    if(hit){
      if(hit.index===activeIndex)onOpenTopic(hit.index);
      else onActiveChange(hit.index);
    }
  };
  const onPointerCancel=()=>{pointerRef.current=null;dragRef.current=0;drawRef.current();};

  return <div className="tge-circular-gallery" data-testid="circular-gallery">
    <div className="tge-circular-viewport">
      <canvas
        ref={canvasRef}
        className="tge-circular-canvas"
        data-testid="circular-canvas"
        aria-label="十二个主题沿弧形画廊排列，可左右滑动切换，点击当前主题进入作品集"
        role="img"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={event=>{if(event.key==='ArrowRight')onActiveChange((activeIndex+1)%themes.length);if(event.key==='ArrowLeft')onActiveChange((activeIndex-1+themes.length)%themes.length);if(event.key==='Enter')onOpenTopic(activeIndex);}}
      />
    </div>
    <div className="tge-circular-caption">
      <span>{String(activeIndex+1).padStart(2,'0')} / {String(themes.length).padStart(2,'0')}</span>
      <strong data-testid="tge-carousel-active-title">{themes[activeIndex]?.title}</strong>
      <em>{themes[activeIndex]?.subtitle}</em>
      <small>左右滑动切换主题 · 点击中心作品进入</small>
      <button type="button" data-testid="circular-open-active" onClick={()=>onOpenTopic(activeIndex)}>进入当前主题作品集 <ArrowUpRight size={12}/></button>
    </div>
  </div>;
}

const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
