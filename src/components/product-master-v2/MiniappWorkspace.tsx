import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createCustomerClient,type CustomerDTO} from '../customers/customerModel';
import {getCatalogProductImages,resolveImageUrls,type CatalogProduct} from './catalogModel';
import {fetchAssetBlob,uploadImageAsset} from '../../lib/imageAssets';
import {MiniappSpotlightEditor} from './MiniappSpotlightEditor';

const base='/api/v2/miniapp';
const button='v2-business-button v2-business-touch';
const primary='v2-business-button-primary v2-business-touch';
const field='w-full min-h-10 rounded-lg border border-slate-300 px-3 py-2';
const errors:Record<string,string>={
 cover_unavailable:'封面图片不可用，请重新上传或选择产品的面料大图。',
 spotlight_unavailable:'请核对产品的上架状态、图片归属，以及对照组的花型、配色和底布。',
 theme_unavailable:'主题已下架，请重新选择。',
 featured_color_unavailable:'这个配色已不可用于精选，请刷新后重新选择。',
 customer_name_taken:'已有同名客户，请搜索并关联原客户档案。',
 selection_conflict:'选样单已更新，重新读取后请核对最新清单。',
 match_customer:'请先确认客户归属。',
 contact_unavailable:'联系人已变更，请重新选择。',
 empty_selection:'目前没有选中的配色。',
 unavailable_colors:'部分配色已下架，请在选样明细继续核对这些配色。'
};
async function load<T>(fetcher:typeof fetch,path:string,body?:unknown,signal?:AbortSignal):Promise<T>{
 const result=await fetcher(base+path,body===undefined?{signal}:{method:'PUT',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!result.ok){const value=await result.json().catch(()=>({}));throw Error(errors[value.error]??'操作未完成，请重试。');}
 return result.json();
}
function explain(error:unknown){return error instanceof Error?error.message:'操作未完成，请重试。';}
export function useMiniappEnabled(apiFetch:typeof fetch,check=true){
 const [enabled,setEnabled]=useState(false);
 useEffect(()=>{
  if(!check)return;
  const controller=new AbortController();
  void apiFetch('/api/v2/miniapp-capability',{signal:controller.signal}).then(async response=>response.ok?response.json():null)
   .then(value=>{if(!controller.signal.aborted)setEnabled(value?.enabled===true);}).catch(()=>{});
  return ()=>controller.abort();
 },[apiFetch,check]);
 return check&&enabled;
}
function WorkspaceDialog({title,onClose,busy,children}:{title:string;onClose():void;busy:boolean;children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const previous=document.activeElement;
  const dialog=ref.current;
  dialog?.showModal();
  return ()=>{dialog?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};
 },[]);
 return <dialog ref={ref} aria-label={title} onCancel={event=>{event.preventDefault();if(!busy)onClose();}}
  className="m-auto max-h-[88dvh] w-[min(94vw,680px)] space-y-4 overflow-auto rounded-xl border border-slate-200 bg-white p-4 backdrop:bg-black/40 sm:p-6">
  <div className="flex items-start justify-between gap-2"><h2 className="text-lg font-semibold">{title}</h2><button className={button} type="button" disabled={busy} onClick={onClose}>关闭</button></div>
  {children}
 </dialog>;
}
type Theme={id?:string;title:string;description:string;coverAssetId:string;sortOrder:number;active:boolean};
type Settings={themes:Theme[];featuredLimit:number};
type Exhibit={themeId:string|null;featured:boolean;sortOrder:number;featuredProductId:string|null};
type FeaturedColor={id:string;productNo:string};
const newTheme:Theme={title:'',description:'',coverAssetId:'',sortOrder:0,active:true};
export function MiniappExhibitDialog({product,apiFetch,onClose}:{product?:CatalogProduct;apiFetch:typeof fetch;onClose():void}){
 const card=product?.sampleCard;
 const [settings,setSettings]=useState<Settings|null>(null),[exhibit,setExhibit]=useState<Exhibit>({themeId:null,featured:false,sortOrder:0,featuredProductId:null});
 const [featuredColors,setFeaturedColors]=useState<FeaturedColor[]>([]);
 const [theme,setTheme]=useState<Theme|null>(null),[photos,setPhotos]=useState<Map<string,string>>(new Map());
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [section,setSection]=useState<'exhibit'|'spotlight'>('exhibit');
 const [coverPreview,setCoverPreview]=useState('');
 const request=useMemo(()=><T,>(path:string,body?:unknown,signal?:AbortSignal)=>load<T>(apiFetch,path,body,signal),[apiFetch]);
 useEffect(()=>{
  const control=new AbortController();
  void Promise.all([load<Settings>(apiFetch,'/settings',undefined,control.signal),card?load<Exhibit|null>(apiFetch,'/card/'+card.id,undefined,control.signal):Promise.resolve(null),
   card?load<FeaturedColor[]>(apiFetch,'/card/'+card.id+'/colors',undefined,control.signal):Promise.resolve([])])
   .then(([config,work,colors])=>{
    if(control.signal.aborted)return;
    setSettings(config);setFeaturedColors(colors);if(work)setExhibit({...work,featured:Boolean(work.featured)});
   }).catch(error=>{if(!control.signal.aborted)setError(explain(error));});
  return ()=>control.abort();
 },[apiFetch,card?.id]);
 useEffect(()=>{
  if(!theme||!product)return;
  const control=new AbortController();
  void getCatalogProductImages(apiFetch,product.id,control.signal).then(value=>value.images.fabricDisplay.length?
   resolveImageUrls(apiFetch,value.images.fabricDisplay,'display',control.signal):new Map<string,string>())
   .then(value=>{if(!control.signal.aborted)setPhotos(value);}).catch(error=>{if(!control.signal.aborted)setError(explain(error));});
  return ()=>control.abort();
 },[apiFetch,product?.id,Boolean(theme)]);
 useEffect(()=>{
  setCoverPreview('');
  if(!theme?.coverAssetId)return;
  const control=new AbortController();
  let url:string|undefined;
  void fetchAssetBlob('/api/image-assets/'+theme.coverAssetId+'/content?variant=thumbnail',{apiFetch,signal:control.signal})
   .then(blob=>{if(!control.signal.aborted){url=URL.createObjectURL(blob);setCoverPreview(url);}})
   .catch(()=>{});
  return ()=>{control.abort();if(url)URL.revokeObjectURL(url);};
 },[apiFetch,theme?.coverAssetId]);
 async function uploadCover(file:File){
  setBusy(true);setError('');
  try{
   const asset=await uploadImageAsset(file,'product_image',{apiFetch});
   setTheme(before=>before?{...before,coverAssetId:asset.id}:before);
  }catch(error){setError(explain(error));}finally{setBusy(false);}
 }
 async function save(path:string,body:unknown,after?:()=>Promise<void>){
  setBusy(true);setError('');setNotice('');
  try{await load(apiFetch,path,body);await after?.();setNotice('已保存');}
  catch(error){setError(explain(error));}finally{setBusy(false);}
 }
 const reload=async()=>setSettings(await load<Settings>(apiFetch,'/settings'));
 return <WorkspaceDialog title={card?'小程序展厅 · '+card.cardNo:'小程序展厅'} onClose={onClose} busy={busy}>
  <div className="flex gap-2" aria-label="展厅设置">
   <button type="button" className={section==='exhibit'?primary:button} aria-pressed={section==='exhibit'} disabled={busy} onClick={()=>setSection('exhibit')}>作品与主题</button>
   <button type="button" className={section==='spotlight'?primary:button} aria-pressed={section==='spotlight'} disabled={busy} onClick={()=>setSection('spotlight')}>面料近观</button>
  </div>
  {section==='spotlight'&&<MiniappSpotlightEditor request={request} apiFetch={apiFetch} onBusyChange={setBusy}/>}
  {section==='exhibit'&&settings&&<>
   {card&&<form className="space-y-3 border-b pb-4" onSubmit={event=>{event.preventDefault();void save('/card/'+card.id,exhibit);}}>
    <label className="block space-y-1 text-sm"><span>展示主题</span><select className={field} value={exhibit.themeId??''} onChange={event=>setExhibit({...exhibit,themeId:event.target.value||null,featured:event.target.value?exhibit.featured:false})}>
     <option value="">不上架</option>{settings.themes.map(item=><option key={item.id} value={item.id} disabled={!item.active}>{item.title}{item.active?'':'（已下架）'}</option>)}
    </select></label>
    <div className="grid items-center gap-2 sm:grid-cols-2">
     <label className="flex items-center gap-2"><input type="checkbox" checked={exhibit.featured} disabled={!exhibit.themeId||(!exhibit.featured&&!featuredColors.length)} onChange={event=>setExhibit({...exhibit,featured:event.target.checked,featuredProductId:event.target.checked?(exhibit.featuredProductId??featuredColors[0]?.id??null):null})}/> 首页精选</label>
     <label className="grid grid-cols-[auto_1fr] items-center gap-2 text-sm">精选顺序<input className={field} type="number" min="0" max="10000" value={exhibit.sortOrder} onChange={event=>setExhibit({...exhibit,sortOrder:Number(event.target.value)})}/></label>
    </div>
    {exhibit.featured&&<label className="block space-y-1 text-sm"><span>精选代表配色</span>
     <select className={field} value={exhibit.featuredProductId??''} onChange={event=>setExhibit({...exhibit,featuredProductId:event.target.value||null})}>
      <option value="">{exhibit.featuredProductId?'自动选择':'自动选择（优先成衣效果图）'}</option>
      {exhibit.featuredProductId&&!featuredColors.some(color=>color.id===exhibit.featuredProductId)&&<option value={exhibit.featuredProductId} disabled>原配色已不可用，请重新选择</option>}
      {featuredColors.map(color=><option key={color.id} value={color.id}>{color.productNo}</option>)}
     </select>
    </label>}
    <button className={primary} disabled={busy}>保存作品设置</button>
   </form>}
   <form className="flex flex-wrap items-end gap-2 border-b pb-4" onSubmit={event=>{event.preventDefault();void save('/settings',{featuredLimit:settings.featuredLimit});}}>
    <label className="block text-sm">首页精选数量<input className={field} type="number" min="0" max="100" value={settings.featuredLimit} onChange={event=>setSettings({...settings,featuredLimit:Number(event.target.value)})}/></label>
    <button className={button} disabled={busy}>保存数量</button>
   </form>
   <div className="flex flex-wrap items-center gap-2">
    <button className={button} type="button" onClick={()=>setTheme({...newTheme,sortOrder:settings.themes.length+1})}>新增主题</button>
    <select className="min-h-10 min-w-0 flex-1 rounded border border-slate-300 px-2" aria-label="编辑展厅主题" value={theme?.id??''} onChange={event=>setTheme(settings.themes.find(item=>item.id===event.target.value)??null)}>
     <option value="">选择主题编辑</option>{settings.themes.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
    </select>
   </div>
   {theme&&<form className="space-y-2 rounded border p-3" onSubmit={event=>{event.preventDefault();void save('/theme',theme,async()=>{await reload();setTheme(null);});}}>
    <label className="block text-sm">主题标题<input required maxLength={80} className={field} value={theme.title} onChange={event=>setTheme({...theme,title:event.target.value})}/></label>
    <label className="block text-sm">策展短文（可选）<textarea className={field} rows={2} maxLength={160} value={theme.description} onChange={event=>setTheme({...theme,description:event.target.value})}/></label>
    <label className="block space-y-1 text-sm"><span>上传竖版封面</span>
     <input className="block max-w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
      onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void uploadCover(file);}}/>
    </label>
    {coverPreview&&<img src={coverPreview} alt="当前主题封面" className="max-h-40 max-w-32 object-contain"/>}
    <div className="flex flex-wrap gap-3">
     <label className="block text-sm">主题顺序<input className={field} type="number" min="0" max="10000" value={theme.sortOrder} onChange={event=>setTheme({...theme,sortOrder:Number(event.target.value)})}/></label>
     <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(theme.active)} onChange={event=>setTheme({...theme,active:event.target.checked})}/>展示主题</label>
    </div>
    {product&&<fieldset className="space-y-1"><legend className="text-sm">从当前产品选择封面</legend>
     <div className="flex flex-wrap gap-2">
     {[...photos].map(([id,src],index)=><button key={id} type="button" aria-label={'使用面料大图 '+(index+1)+' 作为封面'}
      aria-pressed={theme.coverAssetId===id} className={'rounded border-2 p-1 '+(theme.coverAssetId===id?'border-blue-700':'border-transparent')} onClick={()=>setTheme({...theme,coverAssetId:id})}>
      <img className="h-16 w-16 object-contain" src={src} alt={'面料大图 '+(index+1)}/>
     </button>)}
     </div>
     <p className="text-xs text-slate-600">{theme.coverAssetId?'已选封面':'请选择面料大图'}</p>
    </fieldset>}
    <button className={primary} disabled={busy||!theme.coverAssetId}>保存主题</button>
   </form>}
  </>}
  {section==='exhibit'&&(error?<p role="alert" className="text-sm text-rose-700">{error}</p>:notice?<p role="status" className="text-sm text-emerald-700">{notice}</p>:null)}
 </WorkspaceDialog>;
}
type Todo={id:string;date:string;profile:{company:string;contact:string;phone:string;address:string;brand:string;priceBand:string};
 items:{productId:string;patternNo:string;colorNo:number;fabricName:string}[];needsMatch:boolean;revision:number;selectionVersion:string};
export function MiniappTodo({apiFetch,onOpen}:{apiFetch:typeof fetch;onOpen?:(id:string)=>void}){
 const enabled=useMiniappEnabled(apiFetch);
 const api=useMemo(()=>createCustomerClient(apiFetch),[apiFetch]);
 const [items,setItems]=useState<Todo[]>([]),[active,setActive]=useState<Todo|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [keyword,setKeyword]=useState(''),[candidates,setCandidates]=useState<CustomerDTO[]>([]),[customer,setCustomer]=useState<CustomerDTO|null>(null),[contact,setContact]=useState('');
 const [open,setOpen]=useState(false),[more,setMore]=useState(false),[page,setPage]=useState(1);
 async function refresh(requestedPage=1,signal?:AbortSignal){
  const data=await load<{items:Todo[];more:boolean}>(apiFetch,'/todo?page='+requestedPage,undefined,signal);
  if(!signal?.aborted){setItems(data.items);setMore(data.more);setPage(requestedPage);setActive(before=>before?data.items.find(item=>item.id===before.id)??null:null);}
 }
 useEffect(()=>{
  if(!enabled)return;
  const control=new AbortController();
  void refresh(1,control.signal).catch(error=>{if(!control.signal.aborted)setError(explain(error));});
  return ()=>control.abort();
 },[enabled,apiFetch]);
 async function search(q:string){
  setError('');
  try{const data=await api.list({query:q,offset:0});setCandidates(data.items.filter(item=>item.canEdit&&!item.archived));}
  catch(error){setError(explain(error));}
 }
 async function openOrder(order:Todo){
  setActive(order);setCustomer(null);setContact('');setCandidates([]);setKeyword(order.profile.company);setError('');
  if(order.needsMatch){const q=order.profile.company;await search(q);}
 }
 async function save(operation:'customer'|'start',payload:object){
  if(!active)return;
  try{
   setBusy(true);setError('');
   await load(apiFetch,'/todo/'+active.id+'/'+operation,{revision:active.revision,...(operation==='start'?{selectionVersion:active.selectionVersion}:{}),...payload});
   if(operation==='start'){setActive(null);onOpen?.(active.id);}
   await refresh(page);
  }catch(error){setError(explain(error));}
  finally{setBusy(false);}
 }
 if(!enabled)return null;
 return <>
  <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
   <div className="flex flex-wrap items-center justify-between gap-2"><button className={button} aria-expanded={open} onClick={()=>{setOpen(!open);if(!open)void refresh(1).catch(error=>setError(explain(error)));}}>小程序待办{items.length?' · '+items.length+(more?'+':''):''}</button>
    {open&&error?<button className={button} onClick={()=>void refresh(1).then(()=>setError('')).catch(error=>setError(explain(error)))}>重试读取</button>:null}</div>
   {open&&items.map(order=><button key={order.id} className={button+' w-full justify-start whitespace-normal text-left'} onClick={()=>void openOrder(order)}>{order.profile.company} · {order.profile.contact} · {order.items.length} 色{order.needsMatch?' · 待核对客户':''}</button>)}
   {open&&!items.length&&!error?<p className="text-sm text-slate-600">暂无待办</p>:null}
   {open&&(page>1||more)&&<div className="flex justify-end gap-2">
    <button className={button} disabled={page===1} onClick={()=>void refresh(page-1).catch(error=>setError(explain(error)))}>上一页</button>
    <button className={button} disabled={!more} onClick={()=>void refresh(page+1).catch(error=>setError(explain(error)))}>下一页</button>
   </div>}
   {!active&&error?<p role="alert" className="text-sm text-rose-700">{error}</p>:null}
  </div>
  {active&&<WorkspaceDialog title={'小程序选样单 '+active.id} onClose={()=>setActive(null)} busy={busy}>
   <div className="space-y-1 break-words text-sm">
    <p>{active.profile.company} · {active.profile.contact} · {active.profile.phone}</p><p>{active.profile.address}</p>
    {active.profile.brand&&<p>品牌 {active.profile.brand}</p>}{active.profile.priceBand&&<p>偏好价格段 {active.profile.priceBand}</p>}
   </div>
   <ul className="max-h-44 divide-y overflow-auto rounded border px-3 text-sm">{active.items.map(item=><li className="py-2" key={item.productId}>{item.patternNo}-{item.colorNo} · {item.fabricName}</li>)}</ul>
   {active.needsMatch?<div className="space-y-2">
    <form className="flex items-center gap-2" onSubmit={event=>{event.preventDefault();void search(keyword);}}>
     <input className={field+' min-w-0'} value={keyword} aria-label="搜索客户名称或手机号" onChange={event=>setKeyword(event.target.value)}/><button className={button+' shrink-0 whitespace-nowrap'}>搜索</button>
    </form>
    <select className={field} aria-label="选择客户档案" value={customer?.id??''} onChange={event=>{setCustomer(candidates.find(item=>item.id===event.target.value)??null);setContact('');}}>
     <option value="">选择已有客户</option>{candidates.map(item=><option key={item.id} value={item.id}>{item.profile.displayName}</option>)}
    </select>
    {customer&&<select className={field} aria-label="选择现有或新增联系人" value={contact} onChange={event=>setContact(event.target.value)}>
     <option value="">使用本次信息新增联系人</option>{customer.profile.contacts.map(person=><option key={person.id} value={person.id}>{person.name}{person.phone?' · '+person.phone:''}</option>)}
    </select>}
    <div className="flex flex-wrap gap-2">
     <button className={primary} disabled={busy||!customer} onClick={()=>void save('customer',{customerId:customer!.id,...(contact?{contactId:contact}:{})})}>确认客户归属</button>
     <button className={button} disabled={busy} onClick={()=>void save('customer',{})}>按提交资料新建客户</button>
    </div>
   </div>:<button className={primary} disabled={busy} onClick={()=>void save('start',{})}>备样</button>}
   {error&&<p role="alert" className="text-sm text-rose-700">{error} {onOpen&&<button className={button} onClick={()=>onOpen(active.id)}>查看选样明细</button>}</p>}
  </WorkspaceDialog>}
 </>;
}
type Shipping={profile:Todo['profile'];revision:number;started:boolean;prepared:boolean};
export function MiniappShipping({apiFetch,id,readOnly}:{apiFetch:typeof fetch;id:string;readOnly:boolean}){
 const enabled=useMiniappEnabled(apiFetch);
 const [value,setValue]=useState<Shipping|null>(null);
 const [draft,setDraft]=useState<string|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  if(!enabled)return;
  const controller=new AbortController();
  void load<Shipping|null>(apiFetch,'/order/'+id+'/shipping',undefined,controller.signal)
   .then(result=>{if(!controller.signal.aborted)setValue(result);}).catch(()=>{});
  return ()=>controller.abort();
 },[apiFetch,id,enabled]);
 if(!value)return null;
 async function save(){
  if(draft===null||!value)return;
  try{setBusy(true);setError('');setValue(await load(apiFetch,'/order/'+id+'/shipping',{value:draft,revision:value.revision}));setDraft(null);}
  catch(error){setError(explain(error));}finally{setBusy(false);}
 }
 return <section aria-label="小程序收货信息" className="rounded border border-slate-200 bg-white p-3 text-sm">
  <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">小程序收货信息</h3>
   {!readOnly&&draft===null&&<button className={button} onClick={()=>setDraft(value.profile.address)}>修改本单地址</button>}</div>
  <p className="mt-2 break-words">{value.profile.contact} · {value.profile.phone}</p>
  {draft===null?<p className="break-words">{value.profile.address}</p>:<form onSubmit={event=>{event.preventDefault();void save();}}>
   <textarea aria-label="本单收货地址" className={field} required maxLength={500} disabled={busy} value={draft} onChange={event=>setDraft(event.target.value)}/>
   <div className="flex flex-wrap gap-2"><button className={primary} disabled={busy}>保存</button><button className={button} disabled={busy} type="button" onClick={()=>{setDraft(null);setError('');}}>取消</button></div>
  </form>}
  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3">
   <span>{value.prepared||value.started?'已备样':'已提交'}</span>
  </div>
  {error&&<p role="alert" className="text-rose-700">{error}</p>}
 </section>;
}
