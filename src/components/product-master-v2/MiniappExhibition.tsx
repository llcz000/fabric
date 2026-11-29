import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Image,Plus,Upload} from 'lucide-react';
import {fetchAssetBlob,uploadImageAsset} from '../../lib/imageAssets';
import {useConfirm} from '../ui/ConfirmDialog';
import {loadMiniapp,WorkspaceDialog} from './MiniappWorkspace';
import {MiniappSpotlightEditor} from './MiniappSpotlightEditor';
import './cardExhibitionLayout.css';
import {useV2DiscardGuard,useV2LeaveProtection} from './useV2LeaveProtection';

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
 return preview?.id===id?<img className="h-full w-full object-cover" alt={alt} src={preview.url} loading="lazy" draggable={false}/>:
  <span ref={placeholder}><Image aria-hidden="true" size={18} className="text-slate-400"/></span>;
}

type ExhibitionSection='themes'|'featured'|'spotlight';
export function MiniappExhibition({apiFetch,initialSection='themes'}:{apiFetch:typeof fetch;initialSection?:ExhibitionSection}){
 const [section,setSection]=useState<ExhibitionSection>(initialSection);
 const [settings,setSettings]=useState<ExhibitionSettings|null>(null);
 const [draft,setDraft]=useState<ThemeDraft|null>(null);
 const [themeBaseline,setThemeBaseline]=useState('');
 const [busy,setBusy]=useState(false),[dirtyOrder,setDirtyOrder]=useState(false),[spotlightBusy,setSpotlightBusy]=useState(false);
 const [revision,retry]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [coverName,setCoverName]=useState('');
 const coverInput=useRef<HTMLInputElement>(null);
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
  setThemeBaseline(JSON.stringify(next));setCoverName('');setError('');setNotice('');setDraft(next);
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
  try{const asset=await uploadImageAsset(file,'product_image',{apiFetch});setDraft(before=>before&&({...before,coverAssetId:asset.id}));setCoverName(file.name);}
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
    <label className="block space-y-1 text-sm">主题名称<input required maxLength={80} className={field+' exhibition-theme-field'} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
    <label className="block space-y-1 text-sm">策展短文（可选）<textarea className={field+' exhibition-theme-field'} rows={3} maxLength={160} value={draft.description} onChange={event=>setDraft({...draft,description:event.target.value})}/></label>
    <div className="exhibition-cover-upload">
     <span className="exhibition-cover-upload-preview">{draft.coverAssetId?<ExhibitionAsset apiFetch={apiFetch} id={draft.coverAssetId} alt="主题封面"/>:<Image size={22} aria-hidden="true"/>}</span>
     <div className="exhibition-cover-upload-controls">
      <p className="text-sm font-medium">主题封面</p>
      <button type="button" className={button} disabled={busy} onClick={()=>coverInput.current?.click()}>
       <Upload size={15} aria-hidden="true"/>{draft.coverAssetId?'更换本地封面':'上传本地封面'}
      </button>
      <input ref={coverInput} className="hidden" aria-label="上传本地封面" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
       onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void attachCover(file);}}/>
      <p className="exhibition-cover-help">{coverName||'竖版图片，支持 JPG、PNG、WebP'}</p>
     </div>
    </div>
    <div className="flex flex-wrap items-end gap-3">
     <label className="block w-28 text-sm">主题顺序<input type="number" min="0" max="10000" className={field+' exhibition-theme-field'} value={draft.sortOrder} onChange={event=>setDraft({...draft,sortOrder:Number(event.target.value)})}/></label>
     <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={event=>setDraft({...draft,active:event.target.checked})}/>启用主题</label>
    </div>
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    <button className={primary} disabled={busy||!draft.title.trim()||!draft.coverAssetId}>保存主题</button>
   </form>
  </WorkspaceDialog>}
 </section>;
}

function FeaturedOrder({apiFetch,onDirty,onBusy}:{apiFetch:typeof fetch;onDirty(dirty:boolean):void;onBusy(busy:boolean):void}){
 const [items,setItems]=useState<FeaturedWork[]>([]),[expected,setExpected]=useState<string[]>([]);
 const [limit,setLimit]=useState(20),[savedLimit,setSavedLimit]=useState(20);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[ready,setReady]=useState(false);
 const [reload,setReload]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [dragging,setDragging]=useState<string|null>(null),[dropTarget,setDropTarget]=useState<string|null>(null);
 const [announcement,setAnnouncement]=useState('');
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
  setAnnouncement('已移至第 '+(target+1)+' 位');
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
 return <section className="exhibition-order" aria-labelledby="miniapp-order-title">
  <div className="exhibition-order-bar">
   <div><h2 id="miniapp-order-title">首页精选顺序</h2>
    <p id="miniapp-order-help">{items.length} 件已精选，首页{dirty?'预计':''}展示 {displayCount} 件。拖动缩略图调整顺序。</p>
    <span id="miniapp-order-keyboard" className="sr-only">聚焦作品后，可用方向键调整位置。</span>
   </div>
   <form className="exhibition-order-controls" onSubmit={event=>{event.preventDefault();void save();}}>
    <label className="block text-sm">展示数量<input className="card-filter-select exhibition-order-limit" type="number" min="0" max="100" value={limit} disabled={saving||loading||!ready}
     onChange={event=>setLimit(Number(event.target.value))}/></label>
    <button className={primary} disabled={!dirty||saving||loading||!ready}>{saving?'保存中…':'保存排序'}</button>
   </form>
  </div>
  {error&&<p role="alert" className="mb-3 text-sm text-rose-700">{error} <button className={button} disabled={saving} onClick={()=>setReload(value=>value+1)}>重新读取</button></p>}
  {notice&&<p role="status" className="mb-3 text-sm text-emerald-700">{notice}</p>}
  {loading?<p role="status" className="text-sm text-slate-600">正在读取精选作品…</p>:ready&&items.length===0?<p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">暂无精选作品。可在色卡库勾选首页精选。</p>:null}
  <span className="sr-only" aria-live="polite">{announcement}</span>
  <ol aria-label="首页精选作品" className="exhibition-order-grid">
   {items.map((item,index)=>{
    const position=item.coverAssetId?++rank:0;
    const status=position?position<=limit?'首页展示':'候补':item.status==='theme_inactive'?'主题已停用':'无可用封面';
    return <li key={item.cardId} className="exhibition-order-tile" data-dragging={dragging===item.cardId||undefined} data-drop-target={dropTarget===item.cardId||undefined}
     tabIndex={saving?-1:0} aria-describedby="miniapp-order-keyboard" draggable={!saving}
     onKeyDown={event=>{
      const shift={ArrowUp:-1,ArrowLeft:-1,ArrowDown:1,ArrowRight:1}[event.key];
      if(shift===undefined||saving||index+shift<0||index+shift>=items.length)return;
      event.preventDefault();move(item.cardId,index+shift);
     }}
     onDragStart={event=>{event.dataTransfer.setData('text/plain',item.cardId);event.dataTransfer.effectAllowed='move';setDragging(item.cardId);}}
     onDragOver={event=>{if(!dragging)return;event.preventDefault();event.dataTransfer.dropEffect='move';setDropTarget(item.cardId===dragging?null:item.cardId);}}
     onDragEnd={()=>{setDragging(null);setDropTarget(null);}}
     onDrop={event=>{event.preventDefault();if(dragging)move(dragging,index);setDragging(null);setDropTarget(null);}}>
      <div className="exhibition-order-image">
       {item.coverAssetId?<ExhibitionAsset apiFetch={apiFetch} id={item.coverAssetId} alt=""/>:<Image size={18} aria-hidden="true" className="text-slate-400"/>}
       <span className="exhibition-order-position" aria-label={'第 '+(index+1)+' 位'}>{index+1}</span>
      </div>
      <div className="exhibition-order-caption">
       <p className="exhibition-tile-title">{item.cardNo}</p>
       <p className="exhibition-tile-meta">{item.name}</p>
       <p className="exhibition-order-status" data-live={position>0&&position<=limit}>{status}</p>
      </div>
    </li>;
   })}
  </ol>
 </section>;
}
