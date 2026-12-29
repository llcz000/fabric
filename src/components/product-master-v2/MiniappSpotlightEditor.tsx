import React,{useEffect,useState} from 'react';
import {Check} from 'lucide-react';
import './patternTile.css';
import {ActionIcon} from './ActionIcon';
import {ExhibitionAsset,ZoomAsset,ExhibitionDialog} from './ExhibitionAsset';
import {useV2DiscardGuard,useV2LeaveProtection} from './useV2LeaveProtection';

type Request=<T>(path:string,body?:unknown,signal?:AbortSignal)=>Promise<T>;
type Kind='display'|'detail'|'effect';
type Product={assetId?:string;id:string;number:string;fabricName:string};
type Photo={id:string;assetId:string;kind:Kind;number:string;fabricName:string};
type Slide={kind:Kind;id:string};
type Member={productId:string;slides:Slide[]};
type StoredMember=Member|{productId:string;photos:Record<Exclude<Kind,'effect'>,string|null>};
type Draft={mode:'recommend'|'compare';title:string;note:string;members:Member[]};
type Group=Omit<Draft,'members'>&{id:string;members:StoredMember[];products?:{number:string;fabricName:string;assets:string[]}[]};
type Settings={activeId:string|null;groups:Group[]};
const button='v2-business-button v2-business-touch';
const primary='v2-business-button-primary v2-business-touch';
const field='w-full px-3 py-2';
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
 const [images,setImages]=useState<Photo[]>([]);
 const [error,setError]=useState(''),[loading,setLoading]=useState(false);
 useEffect(()=>{
  setResults(null);
 },[anchor]);
 useEffect(()=>{
  setImages([]);setError('');
  if(!member.productId)return;
  const control=new AbortController();

  void request<Photo[]>('/spotlights/products/'+member.productId,undefined,control.signal)
   .then(photos=>{if(!control.signal.aborted)setImages(photos);})
   .catch(error=>{if(!control.signal.aborted)setError(message(error));});
  return ()=>control.abort();
 },[member.productId,request]);
 async function search(){
  setLoading(true);setError('');
  try{setResults(await request<Product[]>('/spotlights/products?q='+encodeURIComponent(query)+(anchor?'&anchor='+anchor:'')));}
  catch(error){setError(message(error));}finally{setLoading(false);}
 }
 const picked=images[0];
 const canSearch=index===0||Boolean(anchor);
 const memberKinds=compare?fabricKinds:kinds;
 function togglePhoto(image:Photo){
  if(member.slides.some(slide=>slide.id===image.id)){
   onChange({...member,slides:member.slides.filter(slide=>slide.id!==image.id)});
   return;
  }
  const slides=compare?member.slides.filter(slide=>slide.kind!==image.kind):member.slides;
  onChange({...member,slides:[...slides,{id:image.id,kind:image.kind}]});
 }
 return <div className="space-y-2 rounded-lg border border-slate-200 p-3">
  <div className="flex flex-wrap items-baseline justify-between gap-2">
   <h4 className="text-sm font-semibold">{index===0?'产品 A':'产品 B'}</h4>
   {picked&&<span className="text-xs text-slate-600">{picked.fabricName} · {picked.number}</span>}
  </div>
  {canSearch?<div className="flex gap-2">
   <input aria-label={'搜索产品 '+(index===0?'A':'B')} placeholder="货号、面料品号或名称" className={field+' min-w-0'} value={query}
    onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();if(!loading&&!disabled)void search();}}}/>
   <button type="button" className="prd-outline shrink-0" onClick={()=>void search()} disabled={loading||disabled}><ActionIcon name="search"/>{loading?'搜索中…':'搜索'}</button>
  </div>:<p className="text-xs text-slate-600">先选择产品 A，再查找同配色的其他底布。</p>}
  {results&&canSearch&&(results.length?<div className="expo-results">
   {results.map(product=><button type="button" key={product.id} disabled={disabled} onClick={()=>{
    if(product.id!==member.productId)onChange({...emptyMember(),productId:product.id});
    setResults(null);setQuery('');
   }}>
    {product.assetId&&<span className="size-12 shrink-0"><ExhibitionAsset apiFetch={apiFetch} id={product.assetId} alt=""/></span>}
    {product.number} · {product.fabricName}
   </button>)}
  </div>:<p className="text-xs text-slate-600">没有匹配的已上架产品。</p>)}
  {member.productId&&!compare&&<p className="text-sm text-slate-600">最多选 {maxSlides} 张，至少包含一张面料图。已选 {member.slides.length} 张。</p>}
  {member.productId&&<div className="flex flex-wrap gap-6">{memberKinds.map(({key,label})=>{
   const candidates=images.filter(image=>image.kind===key);
   return candidates.length>0&&<fieldset key={key} className="min-w-0"><legend className="mb-2 text-xs text-slate-600">{label}</legend>
    <div className="flex flex-wrap gap-2">
     {candidates.map((image,i)=>{
      const selected=member.slides.some(slide=>slide.id===image.id);
      return <div key={image.id} className="expo-photo"><button className="expo-select"
       type="button" aria-label={'产品 '+(index===0?'A':'B')+' '+label+' '+(i+1)} aria-pressed={selected}
       disabled={disabled||(!compare&&!selected&&member.slides.length>=maxSlides)} onClick={()=>togglePhoto(image)}>
       <ExhibitionAsset apiFetch={apiFetch} id={image.assetId} alt=""/>
       {selected&&<span className="fabric-tile-mark" aria-hidden="true"><Check size={13} strokeWidth={2.5}/>已选</span>}
      </button>
      <ZoomAsset iconOnly apiFetch={apiFetch} id={image.assetId} label={label+' '+(i+1)}/>
      </div>;
     })}
    </div>
   </fieldset>;
  })}</div>}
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
 const [editing,setEditing]=useState(false),[baseline,setBaseline]=useState('');
 const dirty=editing&&JSON.stringify(draft)!==baseline;
 const discard=useV2DiscardGuard(dirty,busy);
 useV2LeaveProtection(dirty,busy);
 async function closeEditor(){
  if(!busy&&await discard()){setError('');setEditing(false);}
 }
 function edit(group?:Group){
  const next=group?{mode:group.mode,title:group.title,note:group.note,members:group.members.map(normalizeMember)}:blank();
  setId(group?.id??'');setDraft(next);setBaseline(JSON.stringify(next));setEditing(true);setError('');setNotice('');
 }
 async function write(path:string,payload:object,success:string){
  if(busy)return;
  setBusy(true);onBusyChange(true);setError('');setNotice('');
  try{
   const result=await request<{id?:string}>(path,payload);
   if(editing){
    setId(result.id??id);setEditing(false);
   }
   setNotice(success);
   try{setSettings(await request<Settings>('/spotlights'));}
   catch{setSettings(null);setError('已保存，展示组刷新失败，请重新读取。');}
  }catch(error){setError(message(error));}
  finally{setBusy(false);onBusyChange(false);}
 }
 const [first,second]=draft.members;
 const hasPhotos=draft.members.every(member=>member.productId&&member.slides.some(slide=>slide.kind!=='effect'));
 const matched=!second||fabricKinds.every(({key})=>first.slides.some(slide=>slide.kind===key)===second.slides.some(slide=>slide.kind===key));
 const editingPublished=Boolean(id&&id===settings?.activeId);
 const label=(group:Group)=>group.title||(group.mode==='compare'?'同一花型，两种底布':'面料推荐')+' #'+group.id;
 return <section aria-label="面料近观">
  <div className="expo-bar">
   <span>{settings?(settings.activeId?'首页展示中':'首页已关闭'):'读取展示组'}</span>
   <button className={primary} disabled={!settings||busy} onClick={()=>edit()}>新增展示组</button>
  </div>
  {!editing&&error&&<p role="alert">{error} {!settings&&<button className={button} onClick={()=>void request<Settings>('/spotlights').then(value=>{setSettings(value);setError('');}).catch(err=>setError(message(err)))}>重新读取</button>}</p>}
  {notice&&<p role="status" className="text-sm text-emerald-700">{notice}</p>}
  {settings&&!settings.groups.length&&<p>暂无展示组</p>}
  {settings?.groups.map(group=>{
   const active=group.id===settings.activeId;
   return <article key={group.id} className="expo-group">
    <div className="flex-1 min-w-0">
     <strong>{label(group)}</strong> · {group.mode==='compare'?'同花异底':'单款推荐'}
     {group.members.map((member,i)=>{
      const product=group.products?.[i];
      return <div key={member.productId} className="expo-member">
       <div className="flex flex-wrap gap-1">{product?.assets.map(asset=><ZoomAsset key={asset} apiFetch={apiFetch} id={asset} label={(product.number||'面料')+' 选图'}/>)}</div>
       {product?.number?product.number+' · '+product.fabricName:'产品资料不可用'}
      </div>;
     })}
    </div>
    <span className={active?'expo-live':''}>{active?'当前展示':'未展示'}</span>
    <button className={button} disabled={busy} aria-label={'编辑 '+label(group)} onClick={()=>edit(group)}>编辑</button>
    <button className={button} disabled={busy} onClick={()=>void write('/spotlights/selection',{id:active?null:group.id},active?'已关闭面料近观':'首页展示已更新')}>{active?'关闭首页展示':'设为首页展示'}</button>
   </article>;
  })}
  {editing&&<ExhibitionDialog title={id?'编辑展示组':'新增展示组'} busy={busy} className="expo-spotlight-dialog" onClose={closeEditor}>
  <div className="prd-media-dialog-body space-y-4">
  <div className="expo-editor grid gap-3">
   <label className="block text-sm">展示方式<select className={field} disabled={busy} value={draft.mode} onChange={event=>{
    const mode=event.target.value==='compare'?'compare':'recommend';
    const firstViews=fabricKinds.flatMap(({key})=>first.slides.find(slide=>slide.kind===key)??[]);
    setDraft({...draft,mode,members:mode==='compare'?[{...first,slides:firstViews},second??emptyMember()]:[first]});
   }}><option value="recommend">推荐一款面料</option><option value="compare">同花型底布对照</option></select></label>
   <label className="block text-sm">标题（可选）<input className={field} maxLength={80} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
   <label className="block text-sm">说明（可选）<textarea className={field} maxLength={240} rows={2} value={draft.note} onChange={event=>setDraft({...draft,note:event.target.value})}/></label>
  </div>
  <div className={second?'grid gap-3 sm:grid-cols-2':'grid gap-3'}>
   {draft.members.map((member,index)=><SpotlightMember key={index===0?'first':first.productId} member={member} index={index} anchor={index?first.productId:undefined}
    request={request} apiFetch={apiFetch} disabled={busy} compare={draft.mode==='compare'} onChange={updated=>{
     const members=[...draft.members];members[index]=updated;
     if(index===0&&second&&updated.productId!==first.productId)members[1]=emptyMember();
     setDraft({...draft,members});
    }}/>)}
  </div>
  {!matched&&<p className="text-sm text-slate-600">请选择两边对应的整体图或细节图。</p>}
  {editingPublished&&<p id="spotlight-live-note" className="text-sm text-slate-600">此展示组正在首页展示，保存后客户即可看到更新。</p>}
  </div>
  <footer>
   {error&&<p role="alert">{error}</p>}
   <div className="flex gap-2 ml-auto shrink-0">
   <button type="button" className="prd-outline" disabled={busy} onClick={closeEditor}>取消</button>
   <button type="button" className="prd-primary" disabled={!settings||busy||!hasPhotos||!matched} aria-describedby={editingPublished?'spotlight-live-note':undefined}
   onClick={()=>void write('/spotlights',{...(id?{id}:{}),config:draft},editingPublished?'已保存并更新首页展示':'展示组已保存')}><ActionIcon name="save"/>保存展示组</button>
   </div>
  </footer>
  </ExhibitionDialog>}
 </section>;
}
