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

type FeaturedItem={id:string;productNo:string;fabricName:string};

function FeaturedList({apiFetch,onBusyChange}:{apiFetch:typeof fetch;onBusyChange(busy:boolean):void}){
 const [items,setItems]=useState<FeaturedItem[]|null>(null);
 const [revision,retry]=useState(0);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 function reload(){setError('');retry(value=>value+1);}
 useEffect(()=>{
  const controller=new AbortController();
  void loadMiniapp<{items:FeaturedItem[]}>(apiFetch,'/featured',undefined,controller.signal).then(result=>{
   if(!controller.signal.aborted)setItems(result.items);
  }).catch(error=>{if(!controller.signal.aborted)setError(describe(error));});
  return ()=>controller.abort();
 },[apiFetch,revision]);
 async function update(index:number,direction?:-1|1){
  if(!items||busy||error)return;
  const next=items.slice(),item=items[index];
  if(direction){
   const other=index+direction;
   if(!next[other])return;
   [next[index],next[other]]=[next[other],item];
  }else next.splice(index,1);
  setBusy(true);onBusyChange(true);
  try{
   if(direction)await loadMiniapp(apiFetch,'/featured/order',{expectedOrder:items.map(item=>item.id),productIds:next.map(item=>item.id)});
   else await loadMiniapp(apiFetch,'/featured/'+item.id,{featured:false});
   setItems(next);
  }catch(error){setError(describe(error));}
  finally{setBusy(false);onBusyChange(false);}
 }
 return <div className="mt-4 border-t border-slate-200 pt-2">
  {error&&<p role="alert" className="text-sm text-rose-700">{error} <button type="button" className={button} onClick={reload}>重新读取</button></p>}
  {!items&&!error&&<p role="status" className="py-2 text-sm text-slate-600">正在加载精选…</p>}
  {items?.length===0&&<p className="py-2 text-sm text-slate-600">暂无精选产品</p>}
  <ol aria-label="首页精选顺序" className="divide-y divide-slate-200">
   {items?.map((item,index)=><li className="flex flex-wrap items-center justify-between gap-2 py-2" key={item.id}>
    <span className="min-w-0 break-words text-sm"><strong className="block font-medium">{item.productNo}</strong>{item.fabricName}</span>
    <div className="flex flex-wrap gap-2">
     <button type="button" className={button} aria-label={'上移 '+item.productNo} disabled={busy||!!error||index===0} onClick={()=>void update(index,-1)}>上移</button>
     <button type="button" className={button} aria-label={'下移 '+item.productNo} disabled={busy||!!error||index===items.length-1} onClick={()=>void update(index,1)}>下移</button>
     <button type="button" className={button} aria-label={'移出精选 '+item.productNo} disabled={busy||!!error} onClick={()=>void update(index)}>移出</button>
    </div>
   </li>)}
  </ol>
 </div>;
}

type ExhibitionSection='themes'|'featured'|'spotlight';
export function MiniappExhibition({apiFetch}:{apiFetch:typeof fetch}){
 const [section,setSection]=useState<ExhibitionSection>('themes');
 const [settings,setSettings]=useState<ExhibitionSettings|null>(null);
 const [draft,setDraft]=useState<ThemeDraft|null>(null);
 const [themeBaseline,setThemeBaseline]=useState('');
 const [busy,setBusy]=useState(false),[spotlightBusy,setSpotlightBusy]=useState(false),[featuredBusy,setFeaturedBusy]=useState(false);
 const [limitDraft,setLimitDraft]=useState<string|null>(null);
 const [revision,retry]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [coverName,setCoverName]=useState('');
 const coverInput=useRef<HTMLInputElement>(null);
 const confirm=useConfirm();
 const request=useMemo(()=><T,>(path:string,body?:unknown,signal?:AbortSignal)=>loadMiniapp<T>(apiFetch,path,body,signal),[apiFetch]);
 const dirty=Boolean(draft&&JSON.stringify(draft)!==themeBaseline);
 const limitDirty=limitDraft!==null&&limitDraft!==String(settings?.featuredLimit);
 const preventDiscard=useV2DiscardGuard(dirty||limitDirty,busy||spotlightBusy||featuredBusy);
 useV2LeaveProtection(dirty||limitDirty,busy||spotlightBusy||featuredBusy);
 const preventThemeDiscard=useV2DiscardGuard(dirty,busy);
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
  setDraft(null);setLimitDraft(null);setError('');setNotice('');setSection(next);
 }
 async function saveLimit(){
  if(busy||!limitDirty||limitDraft===null||!/^\d{1,3}$/.test(limitDraft)||Number(limitDraft)>100)return;
  setBusy(true);setError('');setNotice('');
  try{
   const saved=await request<Pick<ExhibitionSettings,'featuredLimit'>>('/settings',{featuredLimit:Number(limitDraft)});
   setSettings(before=>before&&({...before,featuredLimit:saved.featuredLimit}));
   setLimitDraft(null);setNotice('首页轮播数量已保存');
  }catch(error){setError(describe(error));}finally{setBusy(false);}
 }
 async function saveTheme(){
  if(!draft||busy)return;
  setBusy(true);setError('');setNotice('');
  try{await request('/theme',draft);setDraft(null);setNotice('主题已保存');retry(value=>value+1);}
  catch(error){setError(describe(error));}finally{setBusy(false);}
 }
 async function deleteTheme(theme:ExhibitionTheme){
  if(busy||!await confirm({title:'删除主题？',message:theme.title+'。仍有花型归属时可先停用。',confirmText:'删除主题',danger:true}))return;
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
    {([['themes','主题管理'],['featured','首页精选'],['spotlight','面料近观']] as const).map(([key,label])=>
     <button type="button" key={key} className={section===key?primary:button} aria-pressed={section===key}
      disabled={busy||spotlightBusy||featuredBusy} onClick={()=>void switchSection(key)}>{label}</button>)}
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
   {settings?.themes.length===0&&<p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">暂无展出主题。新增主题后可在花型库分配。</p>}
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
  {section==='featured'&&settings&&<section className={sectionClass} aria-labelledby="featured-limit-title">
   <form className="exhibition-featured-settings" onSubmit={event=>{event.preventDefault();void saveLimit();}}>
    <div>
     <h2 id="featured-limit-title" className="text-base font-semibold">首页精选</h2>
     <p className="exhibition-cover-help">在花型库按货号加入精选。</p>
    </div>
    <div className="exhibition-limit-controls">
     <label className="exhibition-limit-label">轮播数量<input required className="card-filter-select exhibition-limit-field" type="number" min="0" max="100"
      value={limitDraft??settings.featuredLimit} disabled={busy||featuredBusy} onChange={event=>setLimitDraft(event.target.value)}/></label>
     <button className={primary} disabled={!limitDirty||busy||featuredBusy}>保存数量</button>
    </div>
   </form>
   <FeaturedList apiFetch={apiFetch} onBusyChange={setFeaturedBusy}/>
  </section>}
  {section==='spotlight'&&<div className={sectionClass}><MiniappSpotlightEditor request={request} apiFetch={apiFetch} onBusyChange={setSpotlightBusy}/></div>}
  {draft&&<WorkspaceDialog title={draft.id?'编辑主题':'新增主题'} onClose={()=>void preventThemeDiscard().then(ok=>{if(ok)setDraft(null);})} busy={busy}>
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
