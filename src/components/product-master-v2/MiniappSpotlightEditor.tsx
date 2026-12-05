import React,{useEffect,useState} from 'react';
import {fetchAssetBlob} from '../../lib/imageAssets';

type Request=<T>(path:string,body?:unknown,signal?:AbortSignal)=>Promise<T>;
type Kind='display'|'detail'|'effect';
type Product={id:string;number:string;fabricName:string};
type Photo={id:string;assetId:string;kind:Kind;number:string;fabricName:string};
type Slide={kind:Kind;id:string};
type Member={productId:string;slides:Slide[]};
type StoredMember=Member|{productId:string;photos:Record<Exclude<Kind,'effect'>,string|null>};
type Draft={mode:'recommend'|'compare';title:string;note:string;members:Member[]};
type Group=Omit<Draft,'members'>&{id:string;members:StoredMember[]};
type Settings={activeId:string|null;groups:Group[]};
const button='v2-business-button v2-business-touch';
const primary='v2-business-button-primary v2-business-touch';
const field='w-full min-h-10 rounded-lg border border-slate-300 px-3 py-2';
const fabricKinds=[{key:'detail',label:'细节图'},{key:'display',label:'整体图'}] as const;
const kinds=[...fabricKinds,{key:'effect',label:'成衣效果图'}] as const;
const maxSlides=6;
const emptyMember=():Member=>({productId:'',slides:[]});
const blank=():Draft=>({mode:'recommend',title:'',note:'',members:[emptyMember()]});
const message=(error:unknown)=>error instanceof Error?error.message:'操作未完成，请重试。';
const normalizeMember=(member:StoredMember):Member=>'slides' in member?member:{
 productId:member.productId,
 slides:fabricKinds.flatMap(({key})=>member.photos[key]?[{kind:key,id:member.photos[key]}]:[])
};

function SpotlightMember({member,index,anchor,request,apiFetch,onChange,disabled,compare}:{
 member:Member;index:number;anchor?:string;request:Request;apiFetch:typeof fetch;onChange:(member:Member)=>void;disabled:boolean;compare:boolean
}){
 const [query,setQuery]=useState(''),[results,setResults]=useState<Product[]|null>(null);
 const [images,setImages]=useState<Photo[]>([]),[urls,setUrls]=useState<Map<string,string>>(new Map());
 const [error,setError]=useState(''),[loading,setLoading]=useState(false);
 useEffect(()=>{
  setResults(null);
 },[anchor]);
 useEffect(()=>{
  setImages([]);setUrls(new Map());setError('');
  if(!member.productId)return;
  const control=new AbortController();
  const previews=new Map<string,string>();
  void request<Photo[]>('/spotlights/products/'+member.productId,undefined,control.signal)
   .then(async photos=>{
    if(control.signal.aborted)return;
    setImages(photos);
    await Promise.allSettled([...new Set(photos.map(photo=>photo.assetId))].map(async id=>{
     const blob=await fetchAssetBlob('/api/image-assets/'+id+'/content?variant=thumbnail',{apiFetch,signal:control.signal});
     if(!control.signal.aborted)previews.set(id,URL.createObjectURL(blob));
    }));
    if(!control.signal.aborted)setUrls(new Map(previews));
   }).catch(error=>{if(!control.signal.aborted)setError(message(error));});
  return ()=>{control.abort();previews.forEach(url=>URL.revokeObjectURL(url));};
 },[member.productId,request,apiFetch]);
 async function search(){
  setLoading(true);setError('');
  try{setResults(await request<Product[]>('/spotlights/products?q='+encodeURIComponent(query)+(anchor?'&anchor='+anchor:'')));}
  catch(error){setError(message(error));}finally{setLoading(false);}
 }
 const picked=images[0];
 const canSearch=index===0||Boolean(anchor);
 const memberKinds=compare?fabricKinds:kinds;
 const labels=new Map(memberKinds.flatMap(({key,label})=>images.filter(image=>image.kind===key)
  .map((image,i)=>[image.id,label+' '+(i+1)] as const)));
 function togglePhoto(image:Photo){
  if(member.slides.some(slide=>slide.id===image.id)){
   onChange({...member,slides:member.slides.filter(slide=>slide.id!==image.id)});
   return;
  }
  const slides=compare?member.slides.filter(slide=>slide.kind!==image.kind):member.slides;
  onChange({...member,slides:[...slides,{id:image.id,kind:image.kind}]});
 }
 function movePhoto(from:number,to:number){
  const slides=[...member.slides];
  [slides[from],slides[to]]=[slides[to],slides[from]];
  onChange({...member,slides});
 }
 return <div className="space-y-2 rounded-lg border border-slate-200 p-3">
  <div className="flex flex-wrap items-baseline justify-between gap-2">
   <h4 className="text-sm font-semibold">{index===0?'产品 A':'产品 B'}</h4>
   {picked&&<span className="text-xs text-slate-600">{picked.fabricName} · {picked.number}</span>}
  </div>
  {canSearch?<div className="flex gap-2">
   <input aria-label={'搜索产品 '+(index===0?'A':'B')} placeholder="货号、面料品号或名称" className={field+' min-w-0'} value={query}
    onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();if(!loading&&!disabled)void search();}}}/>
   <button type="button" className={button+' shrink-0'} onClick={()=>void search()} disabled={loading||disabled}>{loading?'搜索中…':'搜索'}</button>
  </div>:<p className="text-xs text-slate-600">先选择产品 A，再查找同配色的其他底布。</p>}
  {results&&canSearch&&(results.length?<select className={field} aria-label={'选择产品 '+(index===0?'A':'B')}
   value={results.some(item=>item.id===member.productId)?member.productId:''}
   onChange={event=>{if(event.target.value)onChange({...emptyMember(),productId:event.target.value});}}>
   <option value="">选择已上架产品</option>{results.map(product=><option key={product.id} value={product.id}>{product.number} · {product.fabricName}</option>)}
  </select>:<p className="text-xs text-slate-600">没有匹配的已上架产品。</p>)}
  {member.productId&&!compare&&<p className="text-sm text-slate-600">最多选 {maxSlides} 张，至少包含一张面料图。已选 {member.slides.length} 张。</p>}
  {member.productId&&memberKinds.map(({key,label})=>{
   const candidates=images.filter(image=>image.kind===key);
   return candidates.length>0&&<fieldset key={key}><legend className="text-xs text-slate-600">{label}</legend>
    <div className="flex flex-wrap gap-2">
     {candidates.map((image,i)=>{
      const selected=member.slides.some(slide=>slide.id===image.id);
      return <button key={image.id} className={'min-h-12 min-w-12 rounded border-2 p-1 '+(selected?'border-blue-700':'border-slate-200')}
       type="button" aria-label={'产品 '+(index===0?'A':'B')+' '+label+' '+(i+1)} aria-pressed={selected}
       disabled={disabled||(!compare&&!selected&&member.slides.length>=maxSlides)} onClick={()=>togglePhoto(image)}>
       {urls.get(image.assetId)?<img className="h-14 w-14 object-contain" src={urls.get(image.assetId)} alt=""/>:<span className="px-2 text-xs">{i+1}</span>}
      </button>;
     })}
    </div>
   </fieldset>;
  })}
  {!compare&&member.slides.length>0&&<div>
   <h5 className="text-sm font-semibold">播放顺序</h5>
   <ol className="mt-1 divide-y divide-slate-200" aria-label="图片播放顺序">
    {member.slides.map((slide,position)=>{
     const title=labels.get(slide.id)??kinds.find(kind=>kind.key===slide.kind)?.label??'图片';
     return <li key={slide.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
      <span className="text-sm text-slate-700">{position+1}. {title}</span>
      <div className="flex gap-1">
       <button type="button" className={button} aria-label={title+'上移'} disabled={disabled||position===0} onClick={()=>movePhoto(position,position-1)}>上移</button>
       <button type="button" className={button} aria-label={title+'下移'} disabled={disabled||position===member.slides.length-1} onClick={()=>movePhoto(position,position+1)}>下移</button>
      </div>
     </li>;
    })}
   </ol>
  </div>}
  {error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}
 </div>;
}

export function MiniappSpotlightEditor({request,apiFetch,onBusyChange}:{request:Request;apiFetch:typeof fetch;onBusyChange:(busy:boolean)=>void}){
 const [settings,setSettings]=useState<Settings|null>(null),[id,setId]=useState(''),[draft,setDraft]=useState<Draft>(blank);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{
  const control=new AbortController();
  void request<Settings>('/spotlights',undefined,control.signal)
   .then(value=>{if(!control.signal.aborted)setSettings(value);})
   .catch(error=>{if(!control.signal.aborted)setError(message(error));});
  return ()=>control.abort();
 },[request]);
 function select(id:string){
  setId(id);setError('');setNotice('');
  const group=settings?.groups.find(item=>item.id===id);
  setDraft(group?{mode:group.mode,title:group.title,note:group.note,members:group.members.map(normalizeMember)}:blank());
 }
 async function write(path:string,payload:object,success:string){
  setBusy(true);onBusyChange(true);setError('');setNotice('');
  try{
   await request(path,payload);
   setSettings(await request<Settings>('/spotlights'));
   setNotice(success);
  }catch(error){setError(message(error));}
  finally{setBusy(false);onBusyChange(false);}
 }
 const [first,second]=draft.members;
 const hasPhotos=draft.members.every(member=>member.productId&&member.slides.some(slide=>slide.kind!=='effect'));
 const matched=!second||fabricKinds.every(({key})=>first.slides.some(slide=>slide.kind===key)===second.slides.some(slide=>slide.kind===key));
 const label=(group:Group)=>group.title||(group.mode==='compare'?'同一花型，两种底布':'面料推荐')+' #'+group.id;
 return <section aria-label="面料近观" className="space-y-4">
  <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
   <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">首页展示</h3>
    <span className="text-xs text-slate-600">{settings?(settings.activeId?'当前已开启':'当前已关闭'):'载入中…'}</span></div>
   <select className={field} aria-label="首页展示组" value={settings?.activeId??''} disabled={busy||!settings}
    onChange={event=>void write('/spotlights/selection',{id:event.target.value||null},event.target.value?'首页展示已更新':'已关闭面料近观')}>
    <option value="">关闭面料近观</option>{settings?.groups.map(group=><option key={group.id} value={group.id}>{label(group)}</option>)}
   </select>
  </div>
  <div className="space-y-2">
   <label className="block text-sm">编辑展示组<select className={field} value={id} disabled={busy} onChange={event=>select(event.target.value)}>
    <option value="">新建展示组</option>{settings?.groups.map(group=><option key={group.id} value={group.id}>{label(group)}</option>)}
   </select></label>
   <label className="block text-sm">展示方式<select className={field} disabled={busy} value={draft.mode} onChange={event=>{
    const mode=event.target.value==='compare'?'compare':'recommend';
    const firstViews=fabricKinds.flatMap(({key})=>first.slides.find(slide=>slide.kind===key)??[]);
    setDraft({...draft,mode,members:mode==='compare'?[{...first,slides:firstViews},second??emptyMember()]:[first]});
   }}><option value="recommend">推荐一款面料</option><option value="compare">同花型底布对照</option></select></label>
   <label className="block text-sm">标题（可选）<input className={field} maxLength={80} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
   <label className="block text-sm">说明（可选）<textarea className={field} maxLength={240} rows={2} value={draft.note} onChange={event=>setDraft({...draft,note:event.target.value})}/></label>
  </div>
  <div className={second?'grid gap-3 sm:grid-cols-2':'grid gap-3'}>
   {draft.members.map((member,index)=><SpotlightMember key={index} member={member} index={index} anchor={index?first.productId:undefined}
    request={request} apiFetch={apiFetch} disabled={busy} compare={draft.mode==='compare'} onChange={updated=>{
     const members=[...draft.members];members[index]=updated;
     if(index===0&&second&&updated.productId!==first.productId)members[1]=emptyMember();
     setDraft({...draft,members});
    }}/>)}
  </div>
  {!matched&&<p className="text-sm text-slate-600">请选择两边对应的整体图或细节图。</p>}
  <button type="button" className={primary} disabled={!settings||busy||!hasPhotos||!matched}
   onClick={()=>void write('/spotlights',{...(id?{id}:{}),config:draft},'展示组已保存')}>保存展示组</button>
  {error?<p role="alert" className="text-sm text-rose-700">{error}</p>:notice&&<p role="status" className="text-sm text-emerald-700">{notice}</p>}
 </section>;
}
