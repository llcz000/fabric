import {useEffect,useId,useRef,useState} from 'react';
import {ExhibitionAsset,type ExhibitionSettings} from './MiniappExhibition';
import {loadMiniapp,WorkspaceDialog} from './MiniappWorkspace';
import {useV2DiscardGuard,useV2LeaveProtection} from './useV2LeaveProtection';
import type {PatternExhibitionSection,PatternMasterItem} from './patternModel';

type FeaturedProduct={id:string;productNo:string;fabricName:string;coverAssetId:string|null};
type PatternExhibition={themeId:string|null;featuredProductId:string|null;products:FeaturedProduct[]};
const primary='v2-business-button-primary v2-business-touch';

export function PatternExhibitionDialog({apiFetch,master,section,onClose}:{
 apiFetch:typeof fetch;master:PatternMasterItem;section?:PatternExhibitionSection;onClose(changed:boolean):void;
}){
 const route='/pattern/'+master.id;
 const [data,setData]=useState<PatternExhibition|null>(null);
 const [themes,setThemes]=useState<ExhibitionSettings['themes']>([]);
 const [theme,setTheme]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [revision,retry]=useState(0);
 const [changed,setChanged]=useState(false);
 const themeRef=useRef<HTMLSelectElement>(null);
 const featuredRef=useRef<HTMLFieldSetElement>(null);
 const featuredGroup=useId();
 const loaded=data!==null;
 const dirty=data!==null&&theme!==(data.themeId??'');
 const canClose=useV2DiscardGuard(dirty,busy);
 useV2LeaveProtection(dirty,busy);
 useEffect(()=>{
  const controller=new AbortController();
  void Promise.all([
   loadMiniapp<ExhibitionSettings>(apiFetch,'/settings',undefined,controller.signal),
   loadMiniapp<PatternExhibition>(apiFetch,route,undefined,controller.signal)
  ]).then(([settings,value])=>{
   if(controller.signal.aborted)return;
   setThemes(settings.themes);setData(value);setTheme(value.themeId??'');
  }).catch((failure:Error)=>{if(!controller.signal.aborted)setError(failure.message);});
  return ()=>controller.abort();
 },[apiFetch,route,revision]);
 useEffect(()=>{
  if(!loaded)return;
  if(section==='theme')themeRef.current?.focus();
  if(section==='featured'){
   const fieldset=featuredRef.current;
   (fieldset?.querySelector<HTMLInputElement>('input:checked')??fieldset?.querySelector('input')??fieldset)?.focus();
  }
 },[loaded,section]);
 async function saveTheme(){
  if(busy||!dirty)return;
  setBusy(true);setError('');setNotice('');
  try{
   const saved=await loadMiniapp<{themeId:string|null}>(apiFetch,route+'/theme',{themeId:theme||null});
   setData(current=>current&&({...current,themeId:saved.themeId}));
   setChanged(true);
   setNotice('展出主题已保存');
  }catch(failure){setError((failure as Error).message);}
  finally{setBusy(false);}
 }
 async function setFeatured(product:FeaturedProduct|null){
  const id=product?.id??data?.featuredProductId;
  if(busy||!id)return;
  setBusy(true);setError('');setNotice('');
  try{
   await loadMiniapp(apiFetch,'/featured/'+id,{featured:product!==null});
   setData(current=>current&&({...current,featuredProductId:product?.id??null}));
   setChanged(true);
   setNotice(product?product.productNo+' 已设为首页精选':'已取消该花型的首页精选');
  }catch(failure){setError((failure as Error).message);}
  finally{setBusy(false);}
 }
 const title=section==='theme'?'修改展出主题':section==='featured'?'修改精选作品':'小程序展出';
 return <WorkspaceDialog title={title+' · '+master.masterNo} busy={busy} onClose={()=>void canClose().then(ok=>{if(ok)onClose(changed);})}>
  {error&&<div role="alert" className="text-sm text-rose-700">{error} {!data&&
   <button type="button" className="v2-business-button" onClick={()=>{setError('');retry(value=>value+1);}}>重试</button>}</div>}
  {notice&&<p role="status" className="text-sm text-emerald-700">{notice}</p>}
  {!data&&!error&&<p role="status" className="text-sm text-slate-600">正在加载展出设置…</p>}
  {data&&<>
   {section!=='featured'&&<form className="flex flex-wrap items-end gap-2" onSubmit={event=>{event.preventDefault();void saveTheme();}}>
    <label className="min-w-0 flex-1 text-sm font-medium">展出主题
     <select ref={themeRef} className="card-filter-select mt-1 block w-full" value={theme} disabled={busy} onChange={event=>setTheme(event.target.value)}>
      <option value="">未分配主题</option>
      {themes.filter(item=>item.active||item.id===data.themeId).map(item=><option key={item.id} value={item.id} disabled={!item.active}>
       {item.title}{item.active?'':'（已下架）'}
      </option>)}
     </select>
    </label>
    <button className={primary} disabled={!dirty||busy}>保存主题</button>
   </form>}
   {section!=='theme'&&<fieldset ref={featuredRef} tabIndex={-1} className="min-w-0 border-t border-slate-200 pt-2">
    <legend className="pr-2 text-sm font-semibold">首页精选</legend>
    {!data.products.length&&<p className="py-2 text-sm text-slate-600">暂无可选产品</p>}
    <div className="divide-y divide-slate-200">
     {(data.products.length>0||data.featuredProductId)&&<label className="flex min-h-11 cursor-pointer items-center gap-3 px-1 text-sm">
      <input type="radio" name={featuredGroup} className="size-4 shrink-0" checked={!data.featuredProductId}
       aria-disabled={busy} onChange={()=>void setFeatured(null)}/>
      不设精选
     </label>}
     {data.products.map(product=><label key={product.id} className="flex min-h-11 cursor-pointer items-center gap-3 px-1 py-2">
      <input type="radio" name={featuredGroup} className="size-4 shrink-0" aria-label={'首页精选 '+product.productNo} checked={data.featuredProductId===product.id}
       aria-disabled={busy} onChange={()=>void setFeatured(product)}/>
      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded bg-slate-100">
       <ExhibitionAsset apiFetch={apiFetch} id={product.coverAssetId??''} alt=""/>
      </span>
      <span className="min-w-0 break-words text-sm"><strong className="block font-medium">{product.productNo}</strong>
       <span className="text-slate-600">{product.fabricName}</span></span>
     </label>)}
    </div>
   </fieldset>}
  </>}
 </WorkspaceDialog>;
}
