import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Image as ImageIcon, X, ZoomIn, ArrowUpRight} from 'lucide-react';
import {CoverflowCarousel} from './CoverflowCarousel';
type PhotoKind='main'|'detail'|'fashion';
import './FeaturedWorksCarousel.css';

export type FeaturedCarouselWork = {
  id: number;
  title: string;
  subtitle: string;
  image: PhotoKind;
  mainImageSrc?: string;
  detailImageSrc?: string;
  fashionImageSrc?: string;
};

type FeaturedWorksCarouselProps = {
  works: FeaturedCarouselWork[];
  onOpenArtwork: (index:number, photo?:PhotoKind) => void;
  onShowToast?: (message:string) => void;
};

type DrawerHeight = 'short' | 'tall';
type MediaTab = 'detail' | 'fashion';

const galleryBackgroundUrl = new URL('./assets/miniapp/spring-gallery-background.jpg', import.meta.url).href;

function readPreviewState() {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('featuredState') ?? '';
}

function readInitialIndex(length:number) {
  if (typeof window === 'undefined' || length < 1) return 0;
  const requested = Number(new URLSearchParams(window.location.search).get('featuredIndex'));
  if (Number.isFinite(requested) && requested >= 1 && requested <= length) return requested - 1;
  return Math.min(4, length - 1);
}

function MissingArtwork({title,side=false}:{title:string;side?:boolean}) {
  return <span className={`fwc-missing-artwork ${side?'is-side':''}`}>
    <ImageIcon size={side?17:24} strokeWidth={1.25}/>
    <small>{title}</small>
    {!side?<em>真实产品主图待关联</em>:null}
  </span>;
}

function WorkPhoto({work,kind,className='',side=false}:{work:FeaturedCarouselWork;kind:PhotoKind;className?:string;side?:boolean}) {
  const source=kind==='main'?work.mainImageSrc:kind==='detail'?work.detailImageSrc:work.fashionImageSrc;
  const label=kind==='main'?'面料主图':kind==='detail'?'面料细节':'成衣效果';
  if(source) return <img className={`fwc-direct-photo ${className}`} src={source} alt={`${work.title} · ${label}`} loading={kind==='main'?'eager':'lazy'} draggable={false}/>;
  return <MissingArtwork title={work.title} side={side}/>;
}

export function FeaturedWorksCarousel({works,onOpenArtwork,onShowToast}:FeaturedWorksCarouselProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const handleStartYRef = useRef<number|null>(null);
  const handleDraggedRef = useRef(false);

  const previewState = readPreviewState();
  const [activeIndex,setActiveIndex] = useState(()=>readInitialIndex(works.length));
  const [portalHost,setPortalHost] = useState<HTMLElement|null>(null);
  const [drawerOpen,setDrawerOpen] = useState(()=>previewState==='drawer');
  const [drawerHeight,setDrawerHeight] = useState<DrawerHeight>('tall');
  const [activeTab,setActiveTab] = useState<MediaTab>('detail');
  const [lightboxOpen,setLightboxOpen] = useState(false);

  const activeWork = works[activeIndex] ?? works[0];
  const hasDetailImage = Boolean(activeWork?.detailImageSrc);
  const hasFashionImage = Boolean(activeWork?.fashionImageSrc);
  const hasMedia = hasDetailImage || hasFashionImage;
  const realWorkCount = works.filter(work=>Boolean(work.mainImageSrc)).length;
  const closeDrawer = () => {setDrawerOpen(false);setLightboxOpen(false);};
  const carouselItems = works.map(work=>({
    id:String(work.id),
    alt:work.title,
    image:work.mainImageSrc,
    content:work.mainImageSrc?undefined:<MissingArtwork title={work.title}/>
  }));

  const handleIndexChange=(index:number)=>{
    setActiveIndex(index);
    setDrawerOpen(false);
    setLightboxOpen(false);
    setActiveTab('detail');
  };

  const handleItemClick=(index:number)=>{
    const work=works[index]??works[0];
    if(index!==activeIndex){setActiveIndex(index);return;}
    if(!work?.mainImageSrc){onShowToast?.('这件作品尚未关联真实产品主图，暂不能查看细节');return;}
    setDrawerHeight('tall');
    setDrawerOpen(true);
  };

  useEffect(()=>{
    const stage=stageRef.current;
    if(!stage) return;
    setPortalHost(stage.closest<HTMLElement>('.tge-device') ?? stage);
  },[]);

  useEffect(()=>{
    if(activeTab==='detail'&&!hasDetailImage&&hasFashionImage) setActiveTab('fashion');
    else if(activeTab==='fashion'&&!hasFashionImage&&hasDetailImage) setActiveTab('detail');
  },[activeIndex,activeTab,hasDetailImage,hasFashionImage]);

  useEffect(()=>{
    if (!drawerOpen && !lightboxOpen) return;
    const onKeyDown=(event:KeyboardEvent)=>{
      if (event.key==='Escape') {
        if (lightboxOpen) setLightboxOpen(false);
        else closeDrawer();
      }
    };
    window.addEventListener('keydown',onKeyDown);
    return ()=>window.removeEventListener('keydown',onKeyDown);
  },[drawerOpen,lightboxOpen]);

  const handleDrawerPointerDown=(event:React.PointerEvent<HTMLButtonElement>)=>{
    handleStartYRef.current=event.clientY;
    handleDraggedRef.current=false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleDrawerPointerUp=(event:React.PointerEvent<HTMLButtonElement>)=>{
    const start=handleStartYRef.current;
    handleStartYRef.current=null;
    if (start===null) return;
    const delta=event.clientY-start;
    if (Math.abs(delta)<24) return;
    handleDraggedRef.current=true;
    if (delta>0) {
      if (drawerHeight==='tall') setDrawerHeight('short');
      else closeDrawer();
    } else {
      setDrawerHeight('tall');
    }
  };

  const handleDrawerHandleClick=()=>{
    if (handleDraggedRef.current) {
      handleDraggedRef.current=false;
      return;
    }
    setDrawerHeight(current=>current==='tall'?'short':'tall');
  };

  return <section
    className={`fwc-root ${drawerOpen?'has-drawer':''}`}
    data-testid="featured-gallery"
    data-work-count={works.length}
    data-real-image-count={realWorkCount}
    data-placeholder-count={works.length-realWorkCount}
    data-active-index={activeIndex+1}
  >
    <div className="fwc-stage" ref={stageRef}>
      <img className="fwc-stage__background" src={galleryBackgroundUrl} alt="" aria-hidden="true" loading="eager"/>
      <span className="fwc-stage__veil" aria-hidden="true"/>

      <header className="fwc-header">
        <div className="fwc-brand">
          <strong>Fabric</strong>
          <small>TEXTILE ART GALLERY</small>
        </div>
      </header>

      <div className="fwc-coverflow-host">
        <CoverflowCarousel
          items={carouselItems}
          index={activeIndex}
          onIndexChange={handleIndexChange}
          onItemClick={handleItemClick}
          className="fwc-coverflow"
        />
      </div>
    </div>
    {drawerOpen&&portalHost?createPortal(
      <>
        <button className="fwc-scrim" type="button" aria-label="关闭细节抽屉" data-testid="featured-drawer-scrim" onClick={closeDrawer}/>
        <section className={`fwc-drawer ${drawerHeight==='short'?'is-short':'is-tall'}`} role="dialog" aria-modal="true" aria-label="面料作品细节" data-testid="featured-drawer" onPointerDown={event=>event.stopPropagation()}>
          <button
            type="button"
            className="fwc-drawer__handle"
            aria-label="调整抽屉高度"
            onPointerDown={handleDrawerPointerDown}
            onPointerUp={handleDrawerPointerUp}
            onClick={handleDrawerHandleClick}
          ><i/></button>
          <header className="fwc-drawer__header">
            <div><small>面料作品 · 原始图片</small><strong>{activeWork.title}</strong></div>
            <button type="button" aria-label="关闭抽屉" onClick={closeDrawer}><X size={19}/></button>
          </header>
          {hasMedia
            ? <>
                <div className="fwc-drawer__tabs" role="tablist" aria-label="作品图片类型">
                  {hasDetailImage?<button type="button" role="tab" aria-selected={activeTab==='detail'} aria-controls="featured-media-panel" className={activeTab==='detail'?'is-active':''} onClick={()=>setActiveTab('detail')}>面料细节</button>:null}
                  {hasFashionImage?<button type="button" role="tab" aria-selected={activeTab==='fashion'} aria-controls="featured-media-panel" className={activeTab==='fashion'?'is-active':''} onClick={()=>setActiveTab('fashion')}>成衣效果</button>:null}
                </div>
                <button type="button" id="featured-media-panel" role="tabpanel" className="fwc-drawer__media" aria-label="全屏查看图片" onClick={()=>setLightboxOpen(true)}>
                  <WorkPhoto work={activeWork} kind={activeTab}/>
                  <span><ZoomIn size={14}/> 放大查看</span>
                </button>
                <div className="fwc-drawer__thumbnails">
                  {hasDetailImage?<button type="button" className={activeTab==='detail'?'is-active':''} onClick={()=>setActiveTab('detail')} aria-label="查看面料细节"><WorkPhoto work={activeWork} kind="detail"/></button>:null}
                  {hasFashionImage?<button type="button" className={activeTab==='fashion'?'is-active':''} onClick={()=>setActiveTab('fashion')} aria-label="查看成衣效果"><WorkPhoto work={activeWork} kind="fashion"/></button>:null}
                </div>
                <button type="button" className="fwc-drawer__cta" onClick={()=>onOpenArtwork(activeWork.id,activeTab)}>
                  查看完整作品资料 <ArrowUpRight size={14}/>
                </button>
              </>
            : <div className="fwc-drawer__empty">该作品暂未关联面料细节图或成衣效果图。</div>}
        </section>
        {lightboxOpen
          ? <div className="fwc-lightbox" role="dialog" aria-modal="true" aria-label="图片全屏预览" data-testid="featured-lightbox" onClick={()=>setLightboxOpen(false)}>
              <button type="button" aria-label="关闭全屏预览" onClick={event=>{event.stopPropagation();setLightboxOpen(false);}}><X size={22}/></button>
              <WorkPhoto work={activeWork} kind={activeTab}/>
            </div>
          : null}
      </>,portalHost
    ):null}
  </section>;
}
