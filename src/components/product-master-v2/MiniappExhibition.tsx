import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,ArrowUpToLine,GripVertical,Image,Plus} from 'lucide-react';
import {fetchAssetBlob,uploadImageAsset} from '../../lib/imageAssets';
import {useConfirm} from '../ui/ConfirmDialog';
import {loadMiniapp,WorkspaceDialog} from './MiniappWorkspace';
import {MiniappSpotlightEditor} from './MiniappSpotlightEditor';
import {useV2DiscardGuard,useV2LeaveProtection} from './useV2LeaveProtection';
import {emptyCatalogFilters,fetchCatalogPage,getCatalogProductImages,type CatalogProduct} from './catalogModel';

export type ExhibitionTheme={id:string;title:string;description:string;coverAssetId:string;sortOrder:number;active:boolean};
type ThemeDraft=Omit<ExhibitionTheme,'id'>&{id?:string};
export type ExhibitionSettings={themes:ExhibitionTheme[];featuredLimit:number};
type FeaturedWork={cardId:string;cardNo:string;name:string;themeTitle:string;coverAssetId:string|null;productNo:string|null;
 status:'displayed'|'reserve'|'theme_inactive'|'unavailable'};
const button='v2-business-button v2-business-touch';
const primary='v2-business-button-primary v2-business-touch';
const field='min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const sectionClass='rounded-xl border border-slate-200 bg-white p-4 sm:p-6';
const describe=(error:unknown)=>error instanceof Error?error.message:'操作未完成，请重试。';

export function ExhibitionAsset({apiFetch,id,alt}:{apiFetch:typeof fetch;id:string;alt:string}){
 const [preview,setPreview]=useState<{id:string;url:string}|null>(null);
 const placeholder=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  if(!id)return;
  const controller=new AbortController();let url:string|undefined;
  const fetchPreview=()=>void fetchAssetBlob('/api/image-assets/'+id+'/content?variant=thumbnail',{apiFetch,signal:controller.signal}).then(blob=>{
    if(controller.signal.aborted)return;
    url=URL.createObjectURL(blob);setPreview({id,url});
   }).catch(()=>{});
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer?.disconnect();fetchPreview();}
  },{rootMargin:'240px'});
  if(observer&&placeholder.current)observer.observe(placeholder.current);else fetchPreview();
  return ()=>{controller.abort();observer?.disconnect();if(url)URL.revokeObjectURL(url);};
 },[apiFetch,id]);
 return preview?.id===id?<img className="h-full w-full object-cover" alt={alt} src={preview.url} loading="lazy"/>:
  <span ref={placeholder}><Image aria-hidden="true" size={18} className="text-slate-400"/></span>;
}

export function MiniappExhibition({apiFetch}:{apiFetch:typeof fetch}){
 const [section,setSection]=useState<'themes'|'featured'|'spotlight'>('themes');
 const [settings,setSettings]=useState<ExhibitionSettings|null>(null);
 const [draft,setDraft]=useState<ThemeDraft|null>(null);
 const [themeBaseline,setThemeBaseline]=useState('');
 const [chooseCover,setChooseCover]=useState(false);
 const [busy,setBusy]=useState(false),[dirtyOrder,setDirtyOrder]=useState(false),[spotlightBusy,setSpotlightBusy]=useState(false);
 const [revision,retry]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const confirm=useConfirm();
 const request=useMemo(()=><T,>(path:string,body?:unknown,signal?:AbortSignal)=>loadMiniapp<T>(apiFetch,path,body,signal),[apiFetch]);
 const dirty=Boolean(draft&&JSON.stringify(draft)!==themeBaseline);
 const preventDiscard=useV2DiscardGuard(dirty||dirtyOrder,busy||spotlightBusy);
 useV2LeaveProtection(dirty||dirtyOrder,busy||spotlightBusy);
 useEffect(()=>{
  const controller=new AbortController();
  void request<ExhibitionSettings>('/settings',undefined,controller.signal).then(value=>{
   if(!controller.signal.aborted)setSettings(value);
  }).catch(error=>{if(!controller.signal.aborted)setError(describe(error));});
  return ()=>controller.abort();
 },[request,revision]);
 function editTheme(next:ThemeDraft){
  setThemeBaseline(JSON.stringify(next));setChooseCover(false);setError('');setNotice('');setDraft(next);
 }
 async function switchSection(next:typeof section){
  if(next===section||!await preventDiscard())return;
  setDraft(null);setDirtyOrder(false);setError('');setNotice('');setSection(next);
 }
 async function saveTheme(){
  if(!draft||busy)return;
  setBusy(true);setError('');setNotice('');
  try{await request('/theme',draft);setDraft(null);setNotice('主题已保存');retry(value=>value+1);}
  catch(error){setError(describe(error));}finally{setBusy(false);}
 }
 async function deleteTheme(theme:ExhibitionTheme){
  if(busy||!await confirm({title:'删除主题？',message:theme.title+'。仍有色卡归属时可先停用。',confirmText:'删除主题',danger:true}))return;
  setBusy(true);setError('');setNotice('');
  try{await loadMiniapp(apiFetch,'/theme/'+theme.id,{},undefined,'DELETE');setNotice('主题已删除');retry(value=>value+1);}
  catch(error){setError(describe(error));}finally{setBusy(false);}
 }
 async function attachCover(file:File){
  setBusy(true);setError('');
  try{const asset=await uploadImageAsset(file,'product_image',{apiFetch});setDraft(before=>before&&({...before,coverAssetId:asset.id}));}
  catch(error){setError(describe(error));}finally{setBusy(false);}
 }
 return <section className="mx-auto max-w-6xl space-y-4 p-4 text-slate-900 sm:p-6">
  <header className="border-b border-slate-200 pb-4">
   <h1 className="text-xl font-semibold">小程序展厅</h1>
   <nav aria-label="展厅配置" className="mt-4 flex flex-wrap gap-2">
    {([['themes','主题管理'],['featured','首页排序'],['spotlight','面料近观']] as const).map(([key,label])=>
     <button type="button" key={key} className={section===key?primary:button} aria-pressed={section===key}
      disabled={busy||spotlightBusy} onClick={()=>void switchSection(key)}>{label}</button>)}
   </nav>
  </header>
  {error&&!draft&&<p role="alert" className="text-sm text-rose-700">{error} {!settings&&<button className={button} onClick={()=>{setError('');retry(value=>value+1);}}>重试</button>}</p>}
  {notice&&<p role="status" className="text-sm text-emerald-700">{notice}</p>}
  {section==='themes'&&<section className={sectionClass}>
   <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
    <h2 className="text-base font-semibold">展出主题</h2>
    <button className={primary} type="button" disabled={!settings||busy} onClick={()=>editTheme({
     title:'',description:'',coverAssetId:'',sortOrder:Math.min(10000,Math.max(0,...(settings?.themes??[]).map(theme=>theme.sortOrder))+1),active:true
    })}><Plus size={16} aria-hidden="true"/>新增主题</button>
   </div>
   {!settings&&!error&&<p role="status" className="text-sm text-slate-600">正在读取主题…</p>}
   {settings?.themes.length===0&&<p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">暂无展出主题。新增主题后可在色卡库分配作品。</p>}
   <ul className="divide-y divide-slate-200">
    {settings?.themes.map(theme=><li key={theme.id} className="flex flex-wrap items-center gap-3 py-3">
     <div className="grid h-14 w-11 shrink-0 place-items-center overflow-hidden rounded bg-slate-100"><ExhibitionAsset apiFetch={apiFetch} id={theme.coverAssetId} alt={theme.title+'封面'}/></div>
     <div className="min-w-0 flex-1">
      <p className="break-words text-sm font-semibold">{theme.title}</p>
      <p className="text-xs text-slate-600">{theme.active?'展出中':'已停用'} · 顺序 {theme.sortOrder}</p>
     </div>
     <div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={()=>editTheme(theme)} aria-label={'编辑主题 '+theme.title}>编辑</button>
      <button className={button} disabled={busy} onClick={()=>void deleteTheme(theme)} aria-label={'删除主题 '+theme.title}>删除</button></div>
    </li>)}
   </ul>
  </section>}
  {section==='featured'&&<FeaturedOrder apiFetch={apiFetch} onDirty={setDirtyOrder} onBusy={setBusy}/>}
  {section==='spotlight'&&<div className={sectionClass}><MiniappSpotlightEditor request={request} apiFetch={apiFetch} onBusyChange={setSpotlightBusy}/></div>}
  {draft&&<WorkspaceDialog title={draft.id?'编辑主题':'新增主题'} onClose={()=>void preventDiscard().then(ok=>{if(ok)setDraft(null);})} busy={busy}>
   <form className="space-y-4" onSubmit={event=>{event.preventDefault();void saveTheme();}}>
    <label className="block space-y-1 text-sm">主题名称<input required maxLength={80} className={field} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
    <label className="block space-y-1 text-sm">策展短文（可选）<textarea className={field} rows={3} maxLength={160} value={draft.description} onChange={event=>setDraft({...draft,description:event.target.value})}/></label>
    <div className="flex flex-wrap items-start gap-3">
     {draft.coverAssetId&&<div className="grid h-24 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100"><ExhibitionAsset apiFetch={apiFetch} id={draft.coverAssetId} alt="主题封面"/></div>}
     <label className="min-w-0 flex-1 space-y-1 text-sm">上传竖版封面<input className="block max-w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
      onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void attachCover(file);}}/></label>
     <button type="button" className={button} aria-expanded={chooseCover} disabled={busy} onClick={()=>setChooseCover(value=>!value)}>从产品选封面</button>
    </div>
    {chooseCover&&<ThemeProductCover apiFetch={apiFetch} onSelect={id=>{setDraft({...draft,coverAssetId:id});setChooseCover(false);}}/>}
    <div className="flex flex-wrap items-end gap-3">
     <label className="block w-28 text-sm">主题顺序<input type="number" min="0" max="10000" className={field} value={draft.sortOrder} onChange={event=>setDraft({...draft,sortOrder:Number(event.target.value)})}/></label>
     <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={event=>setDraft({...draft,active:event.target.checked})}/>启用主题</label>
    </div>
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    <button className={primary} disabled={busy||!draft.title.trim()||!draft.coverAssetId}>保存主题</button>
   </form>
  </WorkspaceDialog>}
 </section>;
}

function ThemeProductCover({apiFetch,onSelect}:{apiFetch:typeof fetch;onSelect(id:string):void}){
 const [code,setCode]=useState(''),[results,setResults]=useState<CatalogProduct[]|null>(null);
 const [photos,setPhotos]=useState<string[]|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 async function load(work:(signal:AbortSignal)=>Promise<void>){
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setError('');setBusy(true);
  try{await work(controller.signal);}catch(error){if(!controller.signal.aborted)setError(describe(error));}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 return <div className="space-y-2 rounded-lg border border-slate-200 p-3">
  <div className="flex gap-2">
   <input className={field} aria-label="搜索封面产品货号" placeholder="输入产品货号" value={code} maxLength={80} onChange={event=>setCode(event.target.value)}/>
   <button type="button" className={button} disabled={busy||!code.trim()} onClick={()=>{
    setResults(null);setPhotos(null);
    void load(async signal=>{const page=await fetchCatalogPage(apiFetch,{...emptyCatalogFilters,productNo:code.trim(),limit:20},signal);if(!signal.aborted)setResults(page.items);});
   }}>搜索</button>
  </div>
  {results?.length===0&&<p className="text-xs text-slate-600">没有匹配的产品。</p>}
  {Boolean(results?.length)&&<select className={field} aria-label="选取封面的产品" defaultValue="" onChange={event=>{
   const id=event.target.value;setPhotos(null);if(!id){request.current?.abort();setBusy(false);return;}
   void load(async signal=>{const product=await getCatalogProductImages(apiFetch,id,signal);if(!signal.aborted)setPhotos(product.images.fabricDisplay);});
  }}>
   <option value="">选择产品</option>{results?.map(item=><option key={item.id} value={item.id}>{item.productNo} · {item.fabricName}</option>)}
  </select>}
  {photos?.length===0&&<p className="text-xs text-slate-600">这个产品暂无面料大图。</p>}
  {Boolean(photos?.length)&&<div className="flex flex-wrap gap-2">{photos?.map((id,index)=><button type="button" key={id}
   aria-label={'使用面料大图 '+(index+1)+' 作为封面'} className="grid h-16 w-16 place-items-center overflow-hidden rounded border border-slate-300 bg-slate-100"
   onClick={()=>onSelect(id)}><ExhibitionAsset apiFetch={apiFetch} id={id} alt={'面料大图 '+(index+1)}/></button>)}</div>}
  {busy&&<p role="status" className="text-xs text-slate-600">正在读取…</p>}
  {error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}
 </div>;
}

function FeaturedOrder({apiFetch,onDirty,onBusy}:{apiFetch:typeof fetch;onDirty(dirty:boolean):void;onBusy(busy:boolean):void}){
 const [items,setItems]=useState<FeaturedWork[]>([]),[expected,setExpected]=useState<string[]>([]);
 const [limit,setLimit]=useState(20),[savedLimit,setSavedLimit]=useState(20);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[ready,setReady]=useState(false);
 const [reload,setReload]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const drag=useRef<string|null>(null);
 const dirtyOrder=items.some((item,index)=>item.cardId!==expected[index]);
 const dirty=dirtyOrder||limit!==savedLimit;
 useEffect(()=>{onDirty(dirty);},[onDirty,dirty]);
 useEffect(()=>{onBusy(saving);return ()=>onBusy(false);},[onBusy,saving]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');
  void loadMiniapp<{limit:number;items:FeaturedWork[]}>(apiFetch,'/featured',undefined,controller.signal).then(data=>{
   if(controller.signal.aborted)return;
   setItems(data.items);setExpected(data.items.map(item=>item.cardId));setLimit(data.limit);setSavedLimit(data.limit);setReady(true);
  }).catch(error=>{if(!controller.signal.aborted)setError(describe(error));})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[apiFetch,reload]);
 function move(id:string,target:number){
  if(saving)return;
  setItems(old=>{
   const index=old.findIndex(item=>item.cardId===id);
   if(index<0||index===target||target<0||target>=old.length)return old;
   const next=old.slice(),[item]=next.splice(index,1);next.splice(target,0,item);return next;
  });
  setNotice('');
 }
 async function save(){
  setSaving(true);setError('');setNotice('');
  try{
   const cardIds=items.map(item=>item.cardId);
   await loadMiniapp(apiFetch,'/featured/order',{cardIds,expectedOrder:expected,featuredLimit:limit,expectedLimit:savedLimit});
   setExpected(cardIds);setSavedLimit(limit);
   setNotice('已保存首页顺序和展示数量');
  }catch(error){setError(describe(error));}finally{setSaving(false);}
 }
 let rank=0;
 const displayCount=Math.min(limit,items.filter(item=>item.coverAssetId).length);
 return <section className={sectionClass}>
  <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
   <div><h2 className="text-base font-semibold">首页精选顺序</h2><p className="mt-1 text-sm text-slate-600">已选入 {items.length} 件 · {dirty?'保存后预计展示':'首页展示'} {displayCount} 件</p></div>
   <form className="flex flex-wrap items-end gap-2" onSubmit={event=>{event.preventDefault();void save();}}>
    <label className="block text-sm">展示数量<input className={field+' !w-24'} type="number" min="0" max="100" value={limit} disabled={saving||loading||!ready}
     onChange={event=>setLimit(Number(event.target.value))}/></label>
    <button className={primary} disabled={!dirty||saving||loading||!ready}>保存排序</button>
   </form>
  </div>
  {error&&<p role="alert" className="mb-3 text-sm text-rose-700">{error} <button className={button} disabled={saving} onClick={()=>setReload(value=>value+1)}>重新读取</button></p>}
  {notice&&<p role="status" className="mb-3 text-sm text-emerald-700">{notice}</p>}
  {loading?<p role="status" className="text-sm text-slate-600">正在读取精选作品…</p>:ready&&items.length===0?<p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">暂无精选作品。可在色卡库勾选首页精选。</p>:null}
  <ol aria-label="首页精选作品" className="divide-y divide-slate-200">
   {items.map((item,index)=>{
    const position=item.coverAssetId?++rank:0;
    const status=position?position<=limit?'首页展示':'候补':item.status==='theme_inactive'?'主题已停用':'无可用封面';
    return <li key={item.cardId} onDragOver={event=>{if(drag.current)event.preventDefault();}} onDrop={event=>{
     event.preventDefault();if(drag.current)move(drag.current,index);drag.current=null;
    }}>
     {position===limit+1&&<p className="border-t border-slate-300 pt-2 text-xs font-medium text-slate-600">候补作品</p>}
     <div className="flex flex-wrap items-center gap-3 py-3">
      <span className="w-6 text-center text-xs tabular-nums text-slate-500">{index+1}</span>
      <span draggable={!saving} className="hidden cursor-grab text-slate-500 sm:inline-block" title="拖动调整顺序"
       onDragStart={event=>{drag.current=item.cardId;event.dataTransfer.setData('text/plain',item.cardId);event.dataTransfer.effectAllowed='move';}} onDragEnd={()=>{drag.current=null;}}><GripVertical size={18} aria-hidden="true"/></span>
      <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100">
       {item.coverAssetId?<ExhibitionAsset apiFetch={apiFetch} id={item.coverAssetId} alt=""/>:<Image size={18} aria-hidden="true" className="text-slate-400"/>}
      </div>
      <div className="min-w-0 flex-1">
       <p className="break-words text-sm font-semibold">{item.cardNo} · {item.name}</p>
       <p className="break-words text-xs text-slate-600">{item.themeTitle}{item.productNo&&' · '+item.productNo}</p>
       <span className={position&&position<=limit?'text-xs font-medium text-emerald-800':'text-xs text-slate-600'}>{status}</span>
      </div>
      <div className="ml-auto flex flex-wrap gap-1">
       <button className={button} aria-label={'置顶 '+item.cardNo} title="置顶" disabled={saving||index===0} onClick={()=>move(item.cardId,0)}><ArrowUpToLine size={16}/></button>
       <button className={button} aria-label={'上移 '+item.cardNo} title="上移" disabled={saving||index===0} onClick={()=>move(item.cardId,index-1)}><ArrowUp size={16}/></button>
       <button className={button} aria-label={'下移 '+item.cardNo} title="下移" disabled={saving||index===items.length-1} onClick={()=>move(item.cardId,index+1)}><ArrowDown size={16}/></button>
      </div>
     </div>
    </li>;
   })}
  </ol>
 </section>;
}
