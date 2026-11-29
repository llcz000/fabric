import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronLeft,
  ChevronRight, Layers, Plus, Search, Send, Sparkles, X
} from 'lucide-react';
import './ThemeGalleryExperiment.css';
import {FeaturedWorksCarousel} from './FeaturedWorksCarousel';
import {CanvasCircularGallery} from './CanvasCircularGallery';

type PhotoKind = 'main' | 'detail' | 'fashion';
type Variant = 'A' | 'B' | 'C';
type ExperimentGroup = 'featured' | 'carousel' | 'topics' | 'collection' | 'detail';
type Page = 'home' | 'themes' | 'collection' | 'detail' | 'selection';
type Sample = {id: string; title: string; image: PhotoKind; state: 'pending' | 'confirmed'; color: string};

const atlasUrl = new URL('./assets/fabric-atlas-mini.webp', import.meta.url).href;
const photoKinds: PhotoKind[] = ['main','detail','fashion'];
const photoLabels: Record<PhotoKind,string> = {
  main: '用户提供的蓝白印花面料主图',
  detail: '用户提供的蓝白印花面料细节实拍',
  fashion: '用户提供的蓝白印花成衣效果图'
};

// Theme names are intentionally placeholders until the twelve curated themes are confirmed.
const themes = Array.from({length:12},(_,i)=>({
  id:i,
  title:i===0?'蓝白叙事':`主题 ${String(i+1).padStart(2,'0')}`,
  subtitle:i===0?'东方纹样 · 真实素材':'代表作待配置',
  description:i===0?'本次真实蓝白印花素材，用于验证主题陈列和详情浏览。':'主题名称、代表作和完整产品范围由 Fabric 后台配置。',
  image:photoKinds[i%photoKinds.length] as PhotoKind
}));

// Mock theme assignments demonstrate the separate mini-program curation relation.
// Product 12 has no theme assignment and must therefore stay invisible in the mini program.
const demoThemeAssignments:number[][] = [[0,2],[0],[1,2],[2],[3],[4],[5],[6],[7],[8],[9],[10,11],[],[0],[1],[3],[4],[5],[6],[7]];
const previewMedia = {
  fabricA: new URL('./assets/miniapp/fabric-a.webp', import.meta.url).href,
  fabricB: new URL('./assets/miniapp/fabric-b.webp', import.meta.url).href,
  detail: new URL('./assets/miniapp/detail.webp', import.meta.url).href,
  look: new URL('./assets/miniapp/look.webp', import.meta.url).href
};
const artworks = Array.from({length:20},(_,i)=>({
  id:i,
  title:`作品 ${String(i+1).padStart(2,'0')}`,
  subtitle:[3,4,5].includes(i)?'已载入原始面料摄影样例':'演示作品 · 待关联真实花型',
  image:(i===4?'main':photoKinds[i%photoKinds.length]) as PhotoKind,
  mainImageSrc:i===3?previewMedia.fabricB:i===4?previewMedia.fabricA:i===5?previewMedia.detail:undefined,
  detailImageSrc:i===4?previewMedia.detail:undefined,
  fashionImageSrc:i===4?previewMedia.look:undefined,
  themeIds:demoThemeAssignments[i]
}));

const experiments: Record<ExperimentGroup,{label:string;title:string;summary:string;options:{id:Variant;name:string;component:string;url:string;description:string;mobile:string}[]}> = {
  featured:{
    label:'首页顶部精选作品',title:'21st.dev Coverflow · 面料作品展厅',summary:'直接采用 Edu Calvo 的 Coverflow Carousel 默认 3D 排列与 Motion 弹簧过渡。拖拽/滑动、键盘和前后导航切换；点击中心作品，从底部打开面料细节与成衣效果。',
    options:[
      {id:'A',name:'21st.dev Coverflow Carousel',component:'Edu Calvo Coverflow Carousel + Fabric Bottom Sheet',url:'https://dev.21st.dev/@educalvolpz/components/coverflow-carousel',description:'直接集成组件源码，保留默认 1200px 透视、45° Y 轴旋转、220px 卡片间距、180px 景深、0.15 缩放步长与 Motion spring。展厅背景独立固定，不随作品切换。',mobile:'当前本地 React 原型直接运行组件的拖拽/滑动、键盘和前后导航。点击中心作品立即弹出底部抽屉，切换面料细节/成衣效果、拖动抽屉高度、放大查看；支持 prefers-reduced-motion。'}
    ]
  },
  carousel:{
    label:'首页中部主题轮播',title:'Circular Gallery · 弧面主题画廊',summary:'12 个主题沿弧形空间排列，中心主题突出，两侧作品向空间深处弯曲。',
    options:[
      {id:'A',name:'Circular Gallery 弧面画廊',component:'Circular Gallery · Canvas 2D Renderer',url:'https://21st.dev/@ravikatiyar162/components/circular-gallery',description:'保留 21st.dev Circular Gallery 的弧形排列、中心聚焦和主题切换概念；小程序版由 Canvas 2D 绘制卡片弧线、景深比例和标题。',mobile:'手指左右拖动切换主题，点击侧边主题先聚焦，点击中心主题或“进入当前主题”打开作品集；不使用 CSS 3D transform。'}
    ]
  },
  topics:{
    label:'第 2 页主题作品墙',title:'主题作品集 · Bento 作品墙',summary:'以不规则画廊布局呈现 12 个独立策展主题，点击进入对应花型列表。',
    options:[
      {id:'A',name:'Bento 主题作品墙',component:'Bento Gallery',url:'https://henrique_e110b868.21st.dev/@ravikatiyar162/components/bento-gallery',description:'大图与小图交错，形成有节奏的主题作品墙，每个主题都是独立入口。',mobile:'两列不规则画廊，部分主题跨行或跨列；图片铺满卡片，标题常驻显示。'}
    ]
  },
  collection:{
    label:'第 3 页花型列表',title:'主题内花型 · 规则产品画廊',summary:'进入主题后以统一图片比例和双列网格展示已归属该主题的花型产品。',
    options:[
      {id:'A',name:'规则画廊网格',component:'Gallery Grid with Lightbox',url:'https://dev.21st.dev/@moumensoliman/components/gallery-grid-block-shadcnui',description:'等宽双列卡片，浏览节奏稳定，适合大量花型产品。',mobile:'两列规则网格、固定图片比例、分批加载；不把千级产品一次性渲染到页面。'}
    ]
  },
  detail:{
    label:'第 4 页花型详情',title:'滚动叙事 · 图片逐段展开',summary:'根据每个花型实际关联的图片数量，依次展开主图、细节、成衣和资料。',
    options:[
      {id:'B',name:'滚动展开',component:'Scroll Media Expansion Hero',url:'https://dev.21st.dev/@arunachalam/components/scroll-expansion-hero',description:'主图随着滚动逐步展开，后续接入细节和成衣章节。',mobile:'用原生 scroll-view 分段呈现，动效克制；低性能设备可退化为静态大图。'}
    ]
  }
};

function Photo({kind,className=''}:{kind:PhotoKind;className?:string}) {
  return <span className={`tge-photo tge-photo--${kind} ${className}`} role="img" aria-label={photoLabels[kind]} style={{backgroundImage:`url("${atlasUrl}")`}}/>;
}

function PhoneHeader({onSearch}:{onSearch?:()=>void}) {
  return <header className="tge-phone-header">
    <div className="tge-brand"><span>F</span><strong>FABRIC</strong><small>PRINT ART GALLERY</small></div>
    <button type="button" aria-label="搜索主题和作品" onClick={onSearch}><Search size={17}/></button>
  </header>;
}

function CarouselRegion({activeIndex,onActiveChange,onOpenTopic}:{activeIndex:number;onActiveChange:(n:number)=>void;onOpenTopic:(n:number)=>void}) {
  const move=(delta:number)=>onActiveChange((activeIndex+delta+themes.length)%themes.length);
  return <section className="tge-carousel-region">
    <div className="tge-section-heading">
      <div><span>THEME RECOMMENDATIONS / 12</span><h2>主题推荐</h2><p>从十二个策展主题中继续探索春夏印花灵感</p></div>
      <div className="tge-carousel-arrows"><button type="button" aria-label="上一主题" onClick={()=>move(-1)}><ChevronLeft size={17}/></button><button type="button" aria-label="下一主题" onClick={()=>move(1)}><ChevronRight size={17}/></button></div>
    </div>
    <div className="tge-carousel tge-carousel--a" data-testid="gallery-carousel" data-variant="A">
      <CanvasCircularGallery themes={themes} activeIndex={activeIndex} onActiveChange={onActiveChange} onOpenTopic={onOpenTopic}/>
    </div>
  </section>;
}

function TopicGrid({onOpenTopic}:{onOpenTopic:(n:number)=>void}) {
  return <section className="tge-topic-region">
    <div className="tge-section-heading tge-section-heading--topics"><div><span>EXPLORE ALL THEMES</span><h2>十二个主题，十二种灵感</h2><p>选择一个主题，浏览完整花型作品</p></div><span className="tge-count">12 THEMES</span></div>
    <div className="tge-topic-grid tge-topic-grid--a" data-testid="topic-entry-grid" data-variant="A">
      {themes.map((theme,i)=><button type="button" key={theme.id} data-testid={`tge-topic-${String(i+1).padStart(2,'0')}`}
        className="tge-topic-card" onClick={()=>onOpenTopic(i)}>
        <Photo kind={theme.image}/>
        <span className="tge-topic-card__copy"><small>{String(i+1).padStart(2,'0')} / COLLECTION</small><strong>{theme.title}</strong><em>{theme.subtitle}</em></span>
        <span className="tge-topic-card__mark"><ArrowUpRight size={15}/></span>
      </button>)}
    </div>
  </section>;
}

function HomeThemeIndex({onOpenTopic}:{onOpenTopic:(n:number)=>void}) {
  return <section className="tge-home-theme-index" data-testid="home-theme-index">
    <div className="tge-section-heading tge-section-heading--index">
      <div><span>THEME INDEX / 12</span><h2>循着主题，继续探索</h2><p>以主题为线索，发现更多原创印花作品</p></div>
      <span className="tge-count">12 THEMES</span>
    </div>
    <div className="tge-home-theme-grid">
      {themes.map((theme,i)=><button type="button" key={theme.id} data-testid={`tge-home-theme-${String(i+1).padStart(2,'0')}`} onClick={()=>onOpenTopic(i)}>
        <span className="tge-home-theme-number">{String(i+1).padStart(2,'0')}</span>
        <span className="tge-home-theme-copy"><strong>{theme.title}</strong><small>EXPLORE COLLECTION</small></span>
        <ArrowUpRight size={15}/>
      </button>)}
    </div>
  </section>;
}

function ThemeHome({activeCarousel,onActiveCarouselChange,onOpenTopic,onOpenArtwork,onShowToast}:{activeCarousel:number;onActiveCarouselChange:(n:number)=>void;onOpenTopic:(n:number)=>void;onOpenArtwork:(n:number,photo?:PhotoKind)=>void;onShowToast:(message:string)=>void}) {
  return <div className="tge-screen tge-home-screen">
    <FeaturedWorksCarousel works={artworks} onOpenArtwork={onOpenArtwork} onShowToast={onShowToast}/>
    <CarouselRegion activeIndex={activeCarousel} onActiveChange={onActiveCarouselChange} onOpenTopic={onOpenTopic}/>
    <HomeThemeIndex onOpenTopic={onOpenTopic}/>
    <p className="tge-demo-note">首页结构：沉浸式面料展厅 → Circular Gallery 主题轮播 → 12 个纯文字主题索引。精选展厅配置 20 个作品位；当前本机素材提供 3 张原始面料主图，其余作品位明确标记待关联，不生成或重绘产品图片。</p>
  </div>;
}

function ThemeIndex({onOpenTopic}:{onOpenTopic:(n:number)=>void}) {
  return <div className="tge-screen tge-index-screen">
    <PhoneHeader/>
    <div className="tge-page-heading"><span>THE COLLECTION INDEX</span><h1>主题作品集</h1><p>从十二个主题出发，进入每一组花型作品。</p></div>
    <TopicGrid onOpenTopic={onOpenTopic}/>
    <p className="tge-demo-note">主题名称与封面均为演示配置，正式内容由后台维护。</p>
  </div>;
}

function ThemeCollection({topicIndex,onBack,onOpenArtwork}:{topicIndex:number;onBack:()=>void;onOpenArtwork:(n:number)=>void}) {
  const topic=themes[topicIndex];
  const visibleArtworks=artworks.filter(art=>art.themeIds.includes(topicIndex));
  return <div className="tge-screen tge-collection-screen" data-testid="theme-collection-screen">
    <PhoneHeader/>
    <button type="button" className="tge-back" onClick={onBack}><ArrowLeft size={14}/>全部主题</button>
    <div className="tge-page-heading tge-page-heading--collection"><span>THEME / {String(topicIndex+1).padStart(2,'0')}</span><h1 data-testid="theme-collection-title">{topic.title}</h1><p>{topic.description}</p><div className="tge-collection-meta"><strong>{visibleArtworks.length}</strong><span>件已归属该主题的演示作品</span></div></div>
    <div className="tge-product-wall tge-product-wall--a" data-testid="product-wall" data-variant="A">
      {visibleArtworks.map((art,i)=><button type="button" key={art.id} data-product-id={art.id} data-testid={`tge-product-${String(i+1).padStart(2,'0')}`} className="tge-product-card" onClick={()=>onOpenArtwork(art.id)}>
        <Photo kind={art.image}/>
        <span className="tge-product-card__caption"><small>{art.subtitle}</small><strong>{art.title}</strong><em>查看作品 <ArrowUpRight size={12}/></em></span>
      </button>)}
    </div>
    <p className="tge-demo-note">当前列表只显示已勾选当前小程序主题的演示作品；未勾选主题的产品不会出现在小程序。</p>
  </div>;
}

function ThemeDetail({topicIndex,artworkIndex,selectedPhoto,onBack,onAdd}:{topicIndex:number;artworkIndex:number;selectedPhoto:PhotoKind;onBack:()=>void;onAdd:()=>void}) {
  const art=artworks[artworkIndex];
  const detailRef=useRef<HTMLElement>(null);
  const fashionRef=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(selectedPhoto==='main') return;
    const target=selectedPhoto==='detail'?detailRef.current:fashionRef.current;
    const timer=window.setTimeout(()=>target?.scrollIntoView({behavior:'auto',block:'start'}),80);
    return ()=>window.clearTimeout(timer);
  },[artworkIndex,selectedPhoto]);
  return <div className="tge-screen tge-detail-screen" data-testid="theme-detail-screen">
    <PhoneHeader/>
    <button type="button" className="tge-back" onClick={onBack}><ArrowLeft size={14}/>{themes[topicIndex].title}</button>
    <div className="tge-detail-heading"><span>PRINT / {String(artworkIndex+1).padStart(2,'0')}</span><h1>{art.title}</h1><p>{themes[topicIndex].title} · 原创印花作品</p></div>
    <div className="tge-detail-presentation tge-detail-presentation--b" data-testid="detail-presentation" data-variant="B" data-selected-photo={selectedPhoto}>
      <div className="tge-detail-scroll">
        <div className={`tge-detail-sticky ${selectedPhoto==='main'?'is-selected':''}`}><Photo kind="main"/><span>让作品在滚动中逐步展开</span></div>
        <section className={selectedPhoto==='detail'?'is-selected':''} ref={detailRef}><small>01 / TEXTURE</small><h2>走近织物肌理</h2><Photo kind="detail"/><p>以真实面料细节观察纹样线条、织物肌理与自然褶皱。</p></section>
        <section className={selectedPhoto==='fashion'?'is-selected':''} ref={fashionRef}><small>02 / APPLICATION</small><h2>看见穿着表达</h2><Photo kind="fashion"/><p>从面料延伸至成衣效果，理解图案在服装中的视觉比例。</p></section>
      </div>
    </div>
    <div className="tge-detail-facts"><span>花型身份 <b>待关联真实编号</b></span><span>配色信息 <b>由现有产品库提供</b></span><span>面料规格 <b>由现有面料库提供</b></span></div>
    <div className="tge-detail-action"><button type="button" onClick={onAdd}><Plus size={16}/>加入选样册</button><small>加入后可在选样册中区分待选与已明确。</small></div>
    <p className="tge-demo-note">原图按原始比例展示；此原型不连接真实产品资料或图片 API。</p>
  </div>;
}

function ThemeSelection({items,onConfirm,onSubmit}:{items:Sample[];onConfirm:(id:string)=>void;onSubmit:()=>void}) {
  const pending=items.filter(item=>item.state==='pending');
  const confirmed=items.filter(item=>item.state==='confirmed');
  const render=(item:Sample)=><article className="tge-sample-item" key={item.id}>
    <Photo kind={item.image}/><div><strong>{item.title}</strong><span>{item.state==='pending'?'待选':'已明确'}</span><small>{item.color}</small>{item.state==='pending'?<button type="button" onClick={()=>onConfirm(item.id)}>明确配色</button>:<em>配色已明确</em>}</div>
  </article>;
  return <div className="tge-screen tge-selection-screen" data-testid="theme-selection-screen">
    <PhoneHeader/>
    <div className="tge-page-heading"><span>YOUR SELECTION</span><h1>选样册</h1><p>把感兴趣的花型放在一起，再逐一明确配色。</p><div className="tge-selection-count"><b>{pending.length}</b> 待选 <i/> <b>{confirmed.length}</b> 已明确</div></div>
    <section className="tge-sample-group tge-sample-pending"><header><h2>待选</h2><span>{pending.length} 件</span></header>{pending.length?pending.map(render):<p>暂时没有待选作品。</p>}</section>
    <section className="tge-sample-group"><header><h2>已明确</h2><span>{confirmed.length} 件</span></header>{confirmed.length?confirmed.map(render):<p>明确配色的作品会显示在这里。</p>}</section>
    <button type="button" className="tge-submit" disabled={!confirmed.length} onClick={onSubmit}><Send size={15}/>提交已明确选样（{confirmed.length}）</button>
    <p className="tge-demo-note">演示提交只显示本机反馈，不写入 Fabric 生产系统。</p>
  </div>;
}

function Inspector({group,variant}:{group:ExperimentGroup;variant:Variant}) {
  const config=experiments[group];
  const option=config.options.find(item=>item.id===variant)!;
  return <aside className="tge-inspector">
    <span className="tge-inspector-kicker">VISUAL IMPLEMENTATION STUDY</span>
    <div className="tge-inspector-index">{variant}</div>
    <h2>{option.name}</h2><p>{option.description}</p>
    <div className="tge-inspector-component"><small>实现参考</small><strong>{option.component}</strong><a href={option.url} target="_blank" rel="noreferrer">打开技术参考 <ArrowUpRight size={13}/></a></div>
    <div className="tge-inspector-note"><strong>微信小程序适配</strong><p>{option.mobile}</p></div>
    <div className="tge-inspector-note"><strong>主题与题材标签分离</strong><p>小程序策展主题是独立内容。产品只有在 Fabric 后台勾选至少一个小程序主题后才会展示；现有题材标签继续独立用于分类检索。</p></div>
    <div className="tge-inspector-note"><strong>素材与数据边界</strong><p>背景只使用一张独立展厅摄影图；产品主图直接引用 Fabric 现有图片资产，不重绘、不调色、不裁切、不加滤镜。图片内容不做识别，20 件作品共用同一套 Carousel 容器。当前本机模拟数据仅配置 3 张真实主图，其余 17 件显示待关联状态，不伪造产品图片。</p></div>
    {group==='featured'?<div className="tge-inspector-note"><strong>21st.dev 组件参考</strong><p><a href="https://dev.21st.dev/@educalvolpz/components/coverflow-carousel" target="_blank" rel="noreferrer">Coverflow Carousel</a> 负责 3D 透视、缩放和拖动；<a href="https://21st.dev/@kedhareswer/components/focus-pull-carousel" target="_blank" rel="noreferrer">Focus Blur Image Carousel</a> 参考中心聚焦与侧图弱化。底部抽屉独立适配微信触摸手势。</p></div>:null}
    <div className="tge-inspector-flow"><span>发现</span><ArrowRight size={13}/><span>主题</span><ArrowRight size={13}/><span>花型</span><ArrowRight size={13}/><span>选样册</span></div>
  </aside>;
}

export function ThemeGalleryExperiment() {
  const [group,setGroup]=useState<ExperimentGroup>('featured');
  const [variants,setVariants]=useState<Record<ExperimentGroup,Variant>>({featured:'A',carousel:'A',topics:'A',collection:'A',detail:'B'});
  const [page,setPage]=useState<Page>('home');
  const [activeCarousel,setActiveCarousel]=useState(0);
  const [topicIndex,setTopicIndex]=useState(0);
  const [artworkIndex,setArtworkIndex]=useState(0);
  const [selectedPhoto,setSelectedPhoto]=useState<PhotoKind>('main');
  const [samples,setSamples]=useState<Sample[]>([]);
  const [toast,setToast]=useState('');
  const [detailReturnPage,setDetailReturnPage]=useState<Page>('collection');
  const deviceScrollRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{deviceScrollRef.current?.scrollTo({top:0,behavior:'auto'});},[page,group]);

  const variant=variants[group];
  const setVariant=(next:Variant)=>setVariants(previous=>({...previous,[group]:next}));
  const chooseGroup=(next:ExperimentGroup)=>{
    setGroup(next);
    setPage(next==='featured'||next==='carousel'?'home':next==='topics'?'themes':next);
  };
  const openTopic=(index:number)=>{setTopicIndex(index);setPage('collection');setGroup('collection');};
  const openArtwork=(index:number,photo?:PhotoKind)=>{setDetailReturnPage(page);setArtworkIndex(index);setSelectedPhoto(photo??artworks[index].image);setPage('detail');setGroup('detail');};
  const goHome=()=>{setPage('home');setGroup('featured');};
  const goThemes=()=>{setPage('themes');setGroup('topics');};
  const addSample=()=>{
    const item:Sample={id:`theme-${topicIndex}-art-${artworkIndex}`,title:`${themes[topicIndex].title} · ${artworks[artworkIndex].title}`,image:selectedPhoto,state:'pending',color:'配色待明确'};
    setSamples(previous=>previous.some(old=>old.id===item.id)?previous.map(old=>old.id===item.id?{...old,state:'pending'}:old):[...previous,item]);
    setToast('已加入选样册 · 当前状态：待选');
  };
  const confirmSample=(id:string)=>{setSamples(previous=>previous.map(item=>item.id===id?{...item,state:'confirmed'}:item));setToast('配色已明确');};
  const submitSamples=()=>setToast('模拟提交成功 · 未写入生产系统');
  const activeNav=page==='home'?'discover':page==='selection'?'sample':'portfolio';
  const currentConfig=experiments[group];

  return <div className="tge-root" data-testid="theme-gallery-experiment">
    <div className="tge-experiment-header">
      <div><span>MOBILE WECHAT MINI PROGRAM EXPERIENCE</span><h2>移动端 · 印花艺术策展画廊</h2><p>真实摄影展厅 → Canvas 弧面主题轮播 → 主题文字索引 → 主题作品墙 → 花型列表 → 作品详情。</p></div>
      <span className="tge-prototype-badge">本机交互实验</span>
    </div>
    <div className="tge-control-panel">
      <div className="tge-family-tabs" role="group" aria-label="选择实验区域">
        {(Object.keys(experiments) as ExperimentGroup[]).map(id=><button type="button" key={id} data-testid={`tge-family-${id}`} className={group===id?'is-active':''} aria-pressed={group===id} onClick={()=>chooseGroup(id)}>{experiments[id].label}</button>)}
      </div>
      {currentConfig.options.length>1?<div className="tge-variant-tabs" data-testid="variant-tabs" role="group" aria-label="选择组件方案">
        {currentConfig.options.map(option=><button type="button" key={option.id} data-testid={`tge-variant-${option.id}`} className={variant===option.id?'is-active':''} aria-pressed={variant===option.id} onClick={()=>setVariant(option.id)}><b>{option.id}</b><span>{option.name}</span></button>)}
      </div>:null}
    </div>
    <div className="tge-preview-layout">
      <div className="tge-device-wrap">
        <div className="tge-device" data-testid="theme-gallery-phone">
          <div className="tge-device-status"><span>9:41</span><span>●●● ◖ ▰</span></div>
          <div className="tge-device-scroll" ref={deviceScrollRef}>
            {page==='home'?<ThemeHome activeCarousel={activeCarousel} onActiveCarouselChange={setActiveCarousel} onOpenTopic={openTopic} onOpenArtwork={openArtwork} onShowToast={setToast}/>:null}
            {page==='themes'?<ThemeIndex onOpenTopic={openTopic}/>:null}
            {page==='collection'?<ThemeCollection topicIndex={topicIndex} onBack={goThemes} onOpenArtwork={openArtwork}/>:null}
            {page==='detail'?<ThemeDetail topicIndex={topicIndex} artworkIndex={artworkIndex} selectedPhoto={selectedPhoto} onBack={()=>{setPage(detailReturnPage);setGroup(detailReturnPage==='home'?'featured':'collection');}} onAdd={addSample}/>:null}
            {page==='selection'?<ThemeSelection items={samples} onConfirm={confirmSample} onSubmit={submitSamples}/>:null}
          </div>
          <nav className="tge-bottom-nav" aria-label="小程序主导航">
            <button type="button" className={activeNav==='discover'?'is-active':''} onClick={goHome}><Sparkles size={17}/><span>发现</span></button>
            <button type="button" className={activeNav==='portfolio'?'is-active':''} onClick={goThemes} data-testid="tge-bottom-portfolio"><Layers size={17}/><span>作品集</span></button>
            <button type="button" className={activeNav==='sample'?'is-active':''} onClick={()=>setPage('selection')} data-testid="tge-bottom-sample"><BookOpen size={17}/><span>选样册</span>{samples.length>0?<i>{samples.length}</i>:null}</button>
          </nav>
        </div>
      </div>
      <Inspector group={group} variant={variant}/>
    </div>
    {toast?<div className="tge-toast" role="status"><Check size={14}/>{toast}<button type="button" aria-label="关闭提示" onClick={()=>setToast('')}><X size={13}/></button></div>:null}
  </div>;
}
