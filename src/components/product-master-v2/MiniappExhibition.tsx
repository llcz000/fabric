import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Image,Plus,Upload,ArrowLeft,ArrowRight} from 'lucide-react';
import {uploadImageAsset} from '../../lib/imageAssets';
import {useConfirm} from '../ui/ConfirmDialog';
import {loadMiniapp,WorkspaceDialog} from './MiniappWorkspace';
import {MiniappSpotlightEditor} from './MiniappSpotlightEditor';
import './cardExhibitionLayout.css';
import {useV2DiscardGuard,useV2LeaveProtection} from './useV2LeaveProtection';

export type ExhibitionTheme={id:string;title:string;description:string;coverAssetId:string;sortOrder:number;active:boolean;patternCount?:number;featuredCount?:number;ready?:boolean};
type ThemeDraft=Omit<ExhibitionTheme,'id'|'patternCount'|'featuredCount'|'ready'>&{id?:string};
export type ExhibitionSettings={themes:ExhibitionTheme[];featuredLimit:number};
const button='v2-business-button v2-business-touch';
const primary='v2-business-button-primary v2-business-touch';
const field='min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';

const describe=(error:unknown)=>error instanceof Error?error.message:'操作未完成，请重试。';

export {ExhibitionAsset} from './ExhibitionAsset';
import {ExhibitionAsset,ZoomAsset} from './ExhibitionAsset';

type FeaturedItem={id:string;productNo:string;fabricName:string;theme?:string;reason?:string;coverAssetId?:string};

function move<T>(items:T[],from:number,to:number){
 const next=items.slice();
 next.splice(to,0,...next.splice(from,1));
 return next;
}
function sameOrder(a:{id:string}[],b:{id:string}[]){
 return a.length===b.length&&a.every((item,i)=>item.id===b[i].id);
}
function SortTile({name,index,count,disabled,onMove,children}:{name:string;index:number;count:number;disabled:boolean;onMove:(from:number,to:number)=>void;children:React.ReactNode}){
 const [over,setOver]=useState(false);
 return <li className={'expo-tile'+(over?' expo-over':'')} draggable={!disabled}
  onDragStart={e=>{e.dataTransfer.setData('application/x-exhibition',String(index));e.dataTransfer.effectAllowed='move';}}
  onDragOver={e=>{if(!disabled&&e.dataTransfer.types.includes('application/x-exhibition')){e.preventDefault();setOver(true);}}}
  onDragLeave={()=>setOver(false)} onDragEnd={()=>setOver(false)}
  onDrop={e=>{e.preventDefault();setOver(false);const value=e.dataTransfer.getData('application/x-exhibition');
   if(!disabled&&/^\d+$/.test(value)&&Number(value)<count)onMove(Number(value),index);
  }}>
  {children}
  <div className="expo-move">
   <span>顺序 {index+1}</span>
   <button type="button" disabled={disabled||index===0} aria-label={'上移 '+name} onClick={()=>onMove(index,index-1)}><ArrowLeft size={16}/></button>
   <button type="button" disabled={disabled||index===count-1} aria-label={'下移 '+name} onClick={()=>onMove(index,index+1)}><ArrowRight size={16}/></button>
  </div>
 </li>;
}

type ExhibitionSection='themes'|'featured'|'spotlight';
export function MiniappExhibition({apiFetch}:{apiFetch:typeof fetch}){
 const [section,setSection]=useState<ExhibitionSection>('themes');
 const [settings,setSettings]=useState<ExhibitionSettings|null>(null);
 const [draft,setDraft]=useState<ThemeDraft|null>(null);
 const [themeBaseline,setThemeBaseline]=useState('');
 const [busy,setBusy]=useState(false),[spotlightBusy,setSpotlightBusy]=useState(false);
 const [themeOrder,setThemeOrder]=useState<ExhibitionTheme[]|null>(null);
 const [saved,setSaved]=useState<FeaturedItem[]|null>(null),[items,setItems]=useState<FeaturedItem[]>([]);
 const [more,setMore]=useState('');
 const themes=themeOrder??settings?.themes??[];
 const themeDirty=!!themeOrder&&!sameOrder(themes,settings?.themes??[]);
 const orderDirty=!!saved&&!sameOrder(saved,items);
 const [limitDraft,setLimitDraft]=useState<string|null>(null);
 const [revision,retry]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [coverName,setCoverName]=useState('');
 const coverInput=useRef<HTMLInputElement>(null);
 const confirm=useConfirm();
 const request=useMemo(()=><T,>(path:string,body?:unknown,signal?:AbortSignal)=>loadMiniapp<T>(apiFetch,path,body,signal),[apiFetch]);
 const dirty=Boolean(draft&&JSON.stringify(draft)!==themeBaseline);
 const limitDirty=limitDraft!==null&&limitDraft!==String(settings?.featuredLimit);
 const preventDiscard=useV2DiscardGuard(dirty||limitDirty||themeDirty||orderDirty,busy||spotlightBusy);
 useV2LeaveProtection(dirty||limitDirty||themeDirty||orderDirty,busy||spotlightBusy);
 const preventThemeDiscard=useV2DiscardGuard(dirty,busy);
 useEffect(()=>{
  const controller=new AbortController();
  void request<ExhibitionSettings>('/settings',undefined,controller.signal).then(value=>{
   if(!controller.signal.aborted)setSettings(value);
  }).catch(error=>{if(!controller.signal.aborted)setError(describe(error));});
  return ()=>controller.abort();
 },[request,revision]);
 useEffect(()=>{
  if(section!=='featured')return;
  const control=new AbortController();
  void request<{items:FeaturedItem[]}>('/featured',undefined,control.signal).then(result=>{
   if(!control.signal.aborted){setSaved(result.items);setItems(result.items);}
  }).catch(err=>{if(!control.signal.aborted)setError(describe(err));});
  return ()=>control.abort();
 },[section,revision,request]);
 function editTheme({id,title,description,sortOrder,coverAssetId,active}:ThemeDraft){
  const next={id,title,description,sortOrder,coverAssetId,active};
  setThemeBaseline(JSON.stringify(next));setCoverName('');setError('');setNotice('');setDraft(next);
 }
 async function switchSection(next:typeof section){
  if(next===section||!await preventDiscard())return;
  setThemeOrder(null);setSaved(null);setItems([]);setMore('');setDraft(null);setLimitDraft(null);setError('');setNotice('');setSection(next);
 }
 const limit=limitDraft??String(settings?.featuredLimit??20);
 const validLimit=/^\d{1,3}$/.test(limit)&&Number(limit)<=100;
 const eligible=items.filter(item=>!item.reason);
 const playing=eligible.slice(0,Number(limit));
 async function write(path:string,body:object,done:()=>void,message:string){
  if(busy)return;
  setBusy(true);setError('');setNotice('');
  try{await request(path,body);done();setNotice(message);}
  catch(err){setError(describe(err));}finally{setBusy(false);}
 }
 function saveOrder(){
  if(!settings)return;
  if(section==='themes'){
   void write('/theme/order',{ids:themes.map(t=>t.id),expected:settings.themes.map(t=>t.id)},()=>{
    setSettings({...settings,themes:themes.map((t,i)=>({...t,sortOrder:i+1}))});setThemeOrder(null);
   },'主题排序已保存');
  }else if(saved&&validLimit){
   void write('/featured/order',{productIds:items.map(i=>i.id),expectedOrder:saved.map(i=>i.id),featuredLimit:Number(limit),expectedLimit:settings.featuredLimit},()=>{
    setSettings({...settings,featuredLimit:Number(limit)});setSaved(items);setLimitDraft(null);
   },'精选排序和轮播数量已保存');
  }
 }
 async function toggle(t:ExhibitionTheme){
  if(!settings||(!t.active&&t.ready===false))return;
  if(t.active&&!await confirm({title:'停用「'+t.title+'」？',message:'关联 '+(t.patternCount??0)+' 个花型、'+(t.featuredCount??0)+' 款精选将一并隐藏，重新启用后恢复有效作品。',confirmText:'停用主题',danger:true}))return;
  void write('/theme/active',{id:t.id,active:!t.active},()=>{
   setThemeOrder(null);setSettings({...settings,themes:themes.map(item=>item===t?{...item,active:!t.active}:item)});
  },t.active?'主题已停用':'主题已启用');
 }
 async function remove(item:FeaturedItem){
  if(!await confirm({title:'移出精选？',message:item.productNo+' 将从精选中移出，可在花型库重新加入。',confirmText:'移出精选',danger:true}))return;
  void write('/featured/'+item.id,{featured:false},()=>{
   const next=items.filter(i=>i!==item);setItems(next);setSaved(next);
  },'已移出精选');
 }
 async function saveTheme(){
  if(!draft||busy)return;
  setBusy(true);setError('');setNotice('');
  try{await request('/theme',draft);setDraft(null);setThemeOrder(null);setNotice('主题已保存');retry(value=>value+1);}
  catch(error){setError(describe(error));}finally{setBusy(false);}
 }
 async function deleteTheme(theme:ExhibitionTheme){
  if(busy||!await confirm({title:'删除主题？',message:theme.title+'。仍有花型归属时可先停用。',confirmText:'删除主题',danger:true}))return;
  setBusy(true);setError('');setNotice('');
  try{await loadMiniapp(apiFetch,'/theme/'+theme.id,{},undefined,'DELETE');setThemeOrder(null);setNotice('主题已删除');retry(value=>value+1);}
  catch(error){setError(describe(error));}finally{setBusy(false);}
 }
 async function attachCover(file:File){
  setBusy(true);setError('');
  try{const asset=await uploadImageAsset(file,'product_image',{apiFetch});setDraft(before=>before&&({...before,coverAssetId:asset.id}));setCoverName(file.name);}
  catch(error){setError(describe(error));}finally{setBusy(false);}
 }
 const changed=themeDirty||limitDirty||orderDirty;
 const displayThemes=themes.filter(t=>t.active&&t.ready!==false).slice(0,100);
 return <section className="expo-page">
  <nav aria-label="展厅配置" className="expo-tabs">
   {([['themes','主题管理'],['featured','首页精选'],['spotlight','面料近观']] as const).map(([key,label])=>
    <button type="button" key={key} aria-pressed={section===key} disabled={busy||spotlightBusy} onClick={()=>void switchSection(key)}>{label}</button>)}
  </nav>
  {error&&!draft&&<p role="alert" className="text-sm text-rose-700">{error}
   <button className={button} onClick={async()=>{if(!await preventDiscard())return;setThemeOrder(null);setLimitDraft(null);setSaved(null);setItems([]);setError('');retry(value=>value+1);}}>重新读取</button></p>}
  {notice&&!changed&&<p role="status" className="text-sm text-emerald-700">{notice}</p>}
  {section!=='spotlight'&&<div className="expo-bar">
   {section==='themes'?<>
    <span>主题 {themes.length}　展出 {displayThemes.length}</span>
    <button className={primary} type="button" disabled={!settings||busy||changed} onClick={()=>editTheme({
     title:'',description:'',coverAssetId:'',sortOrder:Math.min(10000,Math.max(0,...themes.map(theme=>theme.sortOrder))+1),active:true
    })}><Plus size={16} aria-hidden="true"/>新增主题</button>
   </>:<>
    <span>{changed?'调整后 · ':''}首页轮播 {playing.length}　候补 {eligible.length-playing.length}　暂不可展示 {items.length-eligible.length}</span>
    <label className="exhibition-limit-label">轮播数量<input required className="card-filter-select exhibition-limit-field" type="number" min="0" max="100"
     value={limit} disabled={busy||!saved} onChange={e=>setLimitDraft(e.target.value)}/></label>
    {!validLimit&&<span role="alert">请输入 0 至 100 的整数</span>}
   </>}
   {changed&&<div className="flex gap-2">
    <button className={button} disabled={busy} onClick={()=>{setThemeOrder(null);setItems(saved??[]);setLimitDraft(null);setNotice('');}}>取消修改</button>
    <button className={primary} disabled={busy||!validLimit} onClick={saveOrder}>{busy?'保存中…':'保存排序'}</button>
   </div>}
  </div>}
  {section!=='spotlight'&&!error&&(!settings||(section==='featured'&&!saved))&&<p role="status">正在读取…</p>}
  {section==='themes'&&settings&&<>
   {!themes.length&&<p>暂无展出主题。新增主题后可在花型库分配。</p>}
   <ol className="expo-grid" aria-label="主题顺序">
    {themes.map((t,i)=><SortTile key={t.id} name={t.title} index={i} count={themes.length} disabled={busy} onMove={(from,to)=>{setMore('');setThemeOrder(move(themes,from,to));}}>
     <ZoomAsset apiFetch={apiFetch} id={t.coverAssetId} label={t.title+'封面'}/>
     <strong>{t.title}</strong>
     <div className="expo-row">
      <span className={displayThemes.includes(t)?'expo-live':''}>{!t.active?'已停用':t.ready===false?'封面不可用':displayThemes.includes(t)?'展出中':'超出展示上限'}</span>
      <a href={'#/pattern?themeId='+t.id} target="_blank" rel="noopener">{t.patternCount??0} 个花型</a>
     </div>
     <div className="expo-actions">
      <button disabled={busy||changed} onClick={()=>{setMore('');editTheme(t);}} aria-label={'编辑主题 '+t.title}>编辑</button>
      <button disabled={busy||changed||(!t.active&&t.ready===false)} onClick={()=>void toggle(t)}>{t.active?'停用':'启用'}</button>
      <button aria-expanded={more===t.id} disabled={busy||changed} onClick={()=>setMore(more===t.id?'':t.id)}>更多</button>
      {more===t.id&&<button className="expo-delete" disabled={busy} onClick={()=>{setMore('');void deleteTheme(t);}}>删除主题</button>}
     </div>
    </SortTile>)}
   </ol>
  </>}
  {section==='featured'&&saved&&<>
   {!items.length&&<p>暂无精选作品，请在花型库按货号加入精选。</p>}
   <ol aria-label="首页精选顺序" className="expo-grid">
    {items.map((item,index)=>{
     const position=playing.indexOf(item);
     return <SortTile key={item.id} name={item.productNo} index={index} count={items.length} disabled={busy} onMove={(from,to)=>setItems(move(items,from,to))}>
      {item.coverAssetId?<ZoomAsset apiFetch={apiFetch} id={item.coverAssetId} label={item.productNo+' 成衣效果图'}/>:<div className="expo-cover">缺成衣效果图</div>}
      <strong>{item.productNo}</strong>
      <p>{item.fabricName} · {item.theme||'未分配主题'}</p>
      <div className="expo-row">
       <span className={position>=0?'expo-live':''}>{item.reason|| (position>=0?'轮播 '+(position+1):'候补 '+(eligible.indexOf(item)-playing.length+1))}</span>
       <button disabled={busy||changed} aria-label={'移出精选 '+item.productNo} onClick={()=>void remove(item)}>移出</button>
      </div>
     </SortTile>;
    })}
   </ol>
  </>}
  {section==='spotlight'&&<MiniappSpotlightEditor request={request} apiFetch={apiFetch} onBusyChange={setSpotlightBusy}/>}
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
     {!draft.id&&<label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={event=>setDraft({...draft,active:event.target.checked})}/>启用主题</label>}
    </div>
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    <button className={primary} disabled={busy||!draft.title.trim()||!draft.coverAssetId}>保存主题</button>
   </form>
  </WorkspaceDialog>}
 </section>;
}
