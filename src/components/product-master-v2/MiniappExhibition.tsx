import {OrderedGallery,EditForm} from '../ui/fabric/Workspace';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {CircleMinus} from 'lucide-react';
import {uploadImageAsset} from '../../lib/imageAssets';
import {useConfirm} from '../ui/ConfirmDialog';
import {loadMiniapp} from './MiniappWorkspace';
import {MiniappSpotlightEditor} from './MiniappSpotlightEditor';
import {ImageUploadField} from './ImageUploadField';
import {ActionIcon} from './ActionIcon';
import './imageUploadField.css';
import './productWorkspace.css';
import './cardExhibitionLayout.css';
import {useV2DiscardGuard,useV2LeaveProtection} from './useV2LeaveProtection';

export type ExhibitionTheme={id:string;title:string;description:string;coverAssetId:string;sortOrder:number;active:boolean;backgroundColor?:string|null;patternCount?:number;featuredCount?:number;ready?:boolean};
type ThemeDraft=Omit<ExhibitionTheme,'id'|'patternCount'|'featuredCount'|'ready'>&{id?:string};
export type ExhibitionSettings={themes:ExhibitionTheme[];featuredLimit:number};
const button='v2-business-button v2-business-touch';
const primary='v2-business-button-primary v2-business-touch';
const validColor=(value:string)=>/^#[0-9a-f]{6}$/i.test(value);

const describe=(error:unknown)=>error instanceof Error?error.message:'操作未完成，请重试。';

export {ExhibitionAsset} from './ExhibitionAsset';
import {ExhibitionAsset,ExhibitionDialog} from './ExhibitionAsset';

type FeaturedItem={id:string;productNo:string;fabricName:string;theme?:string;reason?:string;coverAssetId?:string};

function move<T>(items:T[],from:number,to:number){
 const next=items.slice();
 next.splice(to,0,...next.splice(from,1));
 return next;
}
function sameOrder(a:{id:string}[],b:{id:string}[]){
 return a.length===b.length&&a.every((item,i)=>item.id===b[i].id);
}
function SortTile({index,count,disabled,onMove,children}:{index:number;count:number;disabled:boolean;onMove:(from:number,to:number)=>void;children:React.ReactNode}){
 const [over,setOver]=useState(false);
 const drag=useRef<{pointer:number;target:HTMLElement|null;frame:number;x:number;y:number}|null>(null);
 function stop(){
  const current=drag.current;
  if(!current)return;
  cancelAnimationFrame(current.frame);
  current.target?.classList.remove('expo-drop');
  drag.current=null;
 }
 const grip=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  const handle=grip.current!;
  // Cancel the native gesture only on the grip so the first tap after a drag still clicks.
  const preventNative=(event:TouchEvent)=>{if(drag.current&&event.cancelable)event.preventDefault();};
  handle.addEventListener('touchstart',preventNative,{passive:false});
  return ()=>{handle.removeEventListener('touchstart',preventNative);stop();};
 },[]);
 function begin(e:React.PointerEvent<HTMLSpanElement>){
  if(disabled||!e.isPrimary||e.pointerType==='mouse')return;
  const handle=e.currentTarget,tile=handle.parentElement!,grid=tile.parentElement!;
  handle.setPointerCapture(e.pointerId);
  const state:NonNullable<typeof drag.current>={pointer:e.pointerId,target:null,frame:0,x:e.clientX,y:e.clientY};
  drag.current=state;
  let scroller:HTMLElement|null=grid;
  while(scroller&&!/(auto|scroll)/.test(getComputedStyle(scroller).overflowY))scroller=scroller.parentElement;
  const update=()=>{
   const target=document.elementFromPoint(state.x,state.y)?.closest<HTMLElement>('.expo-tile');
   const next=target&&target.parentElement===grid&&target!==tile?target:null;
   if(state.target!==next){
    state.target?.classList.remove('expo-drop');
    state.target=next;
    next?.classList.add('expo-drop');
   }
   const bounds=scroller?.getBoundingClientRect();
   const dy=state.y<(bounds?.top??0)+42?-9:state.y>(bounds?.bottom??window.innerHeight)-42?9:0;
   if(dy)(scroller??window).scrollBy(0,dy);
   state.frame=requestAnimationFrame(update);
  };
  update();
 }
 return <li className={'expo-tile'+(over?' expo-over':'')} draggable={!disabled}
  onDragStart={e=>{if(drag.current){e.preventDefault();return;}e.dataTransfer.setData('application/x-exhibition',String(index));e.dataTransfer.effectAllowed='move';}}
  onDragOver={e=>{if(!disabled&&e.dataTransfer.types.includes('application/x-exhibition')){e.preventDefault();setOver(true);}}}
  onDragLeave={()=>setOver(false)} onDragEnd={()=>setOver(false)}
  onDrop={e=>{e.preventDefault();setOver(false);const value=e.dataTransfer.getData('application/x-exhibition');
   if(!disabled&&/^\d+$/.test(value)&&Number(value)<count)onMove(Number(value),index);
  }}>
  <span ref={grip} className="expo-position"
   onPointerDown={begin}
   onPointerMove={e=>{const state=drag.current;if(state?.pointer===e.pointerId){state.x=e.clientX;state.y=e.clientY;}}}
   onPointerCancel={stop} onLostPointerCapture={stop}
   onPointerUp={e=>{
    if(drag.current?.pointer!==e.pointerId)return;
    const grid=e.currentTarget.parentElement!.parentElement!;
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.expo-tile');
    stop();
    if(!disabled&&target?.parentElement===grid)onMove(index,Array.from(grid.children).indexOf(target));
   }}><span className="sr-only">顺序 </span>{index+1}</span>
  {children}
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
 const originals=settings?.themes??[];
 const byId=new Map(originals.map(t=>[t.id,t]));
 const orderedIds=new Set(themeOrder?.map(t=>t.id));
 const themes=themeOrder?[...themeOrder.flatMap(t=>byId.get(t.id)??[]),...originals.filter(t=>!orderedIds.has(t.id))]:originals;
 const original=draft?.id?byId.get(draft.id):undefined;
 const invalidColor=!!draft?.backgroundColor&&!validColor(draft.backgroundColor);
 const themeDirty=!!themeOrder&&!sameOrder(themes,settings?.themes??[]);
 const orderDirty=!!saved&&!sameOrder(saved,items);
 const [limitDraft,setLimitDraft]=useState<string|null>(null);
 const [revision,retry]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [coverName,setCoverName]=useState('');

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
 function editTheme({id,title,description,sortOrder,coverAssetId,active,backgroundColor=null}:ThemeDraft){
  const next={id,title,description,sortOrder,coverAssetId,active,backgroundColor};
  setThemeBaseline(JSON.stringify(next));setCoverName('');setError('');setNotice('');setDraft(next);
 }
 async function switchSection(next:typeof section){
  if(next===section||!await preventDiscard())return;
  setThemeOrder(null);setSaved(null);setItems([]);setDraft(null);setLimitDraft(null);setError('');setNotice('');setSection(next);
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
 async function closeTheme(){
  if(await preventThemeDiscard()){setError('');setDraft(null);}
 }
 async function remove(item:FeaturedItem){
  if(!await confirm({title:'移出精选？',message:item.productNo+' 将从精选中移出，可在花型库重新加入。',confirmText:'移出精选',danger:true}))return;
  void write('/featured/'+item.id,{featured:false},()=>{
   const next=items.filter(i=>i!==item);setItems(next);setSaved(next);
  },'已移出精选');
 }
 async function saveTheme(){
  if(!draft||busy||invalidColor||!draft.coverAssetId||!draft.title.trim())return;
  if(original?.active&&!draft.active&&!await confirm({title:'停用「'+original.title+'」？',
   message:'关联 '+(original.patternCount??0)+' 个花型、'+(original.featuredCount??0)+' 款精选将一并隐藏，重新启用后恢复有效作品。',confirmText:'停用主题',danger:true}))return;
  setBusy(true);setError('');setNotice('');
  try{
   await request('/theme',{...draft,backgroundColor:draft.backgroundColor||null});
   setDraft(null);setNotice('主题已保存');
   setSettings(await request<ExhibitionSettings>('/settings'));
  }
  catch(error){setError(describe(error));}finally{setBusy(false);}
 }
 async function deleteTheme(theme:ExhibitionTheme){
  if(busy||!await confirm({title:'删除主题？',message:theme.title+'。仍有花型归属时可先停用。',confirmText:'删除主题',danger:true}))return;
  setBusy(true);setError('');setNotice('');
  try{await loadMiniapp(apiFetch,'/theme/'+theme.id,{},undefined,'DELETE');setNotice('主题已删除');setSettings(await request<ExhibitionSettings>('/settings'));}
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
  {section!=='spotlight'&&<div className="expo-bar expo-sort-bar">
   {section==='featured'&&<>
    <label className="prd-library exhibition-limit-label">轮播数量<input required className="exhibition-limit-field" type="number" min="0" max="100"
     value={limit} disabled={busy||!saved} onChange={e=>setLimitDraft(e.target.value)}/></label>
    {!validLimit&&<span role="alert">请输入 0 至 100 的整数</span>}
   </>}
   {notice&&(!changed||section==='themes')&&<span role="status" className="text-sm text-emerald-700">{notice}</span>}
   {!changed&&!notice&&<small className="expo-sort-hint">拖动序号排序</small>}
   <div className="expo-sort-actions">
   {changed&&<div className="flex gap-2">
    <button className={button} disabled={busy} onClick={()=>{setThemeOrder(null);setItems(saved??[]);setLimitDraft(null);setNotice('');}}>取消修改</button>
    <button className={primary} disabled={busy||!validLimit} onClick={saveOrder}>{busy?'保存中…':'保存排序'}</button>
   </div>}
   {section==='themes'&&
    <button className={primary} type="button" disabled={!settings||busy} onClick={()=>editTheme({
     title:'',description:'',coverAssetId:'',sortOrder:Math.min(10000,Math.max(0,...themes.map(theme=>theme.sortOrder))+1),active:true
    })}><ActionIcon name="add"/>新增主题</button>
   }
   </div>
  </div>}
  {section!=='spotlight'&&!error&&(!settings||(section==='featured'&&!saved))&&<p role="status">正在读取…</p>}
  {section==='themes'&&settings&&<>
   {!themes.length&&<p>暂无展出主题。新增主题后可在花型库分配。</p>}
   <OrderedGallery className="expo-grid" aria-label="主题顺序">
    {themes.map((t,i)=><SortTile key={t.id} index={i} count={themes.length} disabled={busy} onMove={(from,to)=>{setNotice('');setThemeOrder(move(themes,from,to));}}>
     <div className="expo-theme-cover" style={{backgroundColor:t.backgroundColor??undefined}}>
      <ExhibitionAsset variant="preview" apiFetch={apiFetch} id={t.coverAssetId} alt={t.title+'封面'}/>
     </div>
     <strong>{t.title}</strong>
     <div className="expo-row">
      <span className={displayThemes.includes(t)?'expo-live':''}>{!t.active?'已停用':t.ready===false?'封面不可用':displayThemes.includes(t)?'展出中':'超出展示上限'}</span>
      <a href={'#/pattern?themeId='+t.id} target="_blank" rel="noopener">{t.patternCount??0} 个花型</a>
     </div>
     <div className="expo-actions">
      <button type="button" className="v2-icon-button" disabled={busy} onClick={()=>editTheme(t)}
       aria-label={'编辑主题 '+t.title} data-prd-tip="编辑主题"><ActionIcon name="edit"/></button>
      <button type="button" className="v2-icon-button v2-icon-danger" disabled={busy} onClick={()=>void deleteTheme(t)}
       aria-label={'删除主题 '+t.title} data-prd-tip="删除主题"><ActionIcon name="delete"/></button>
     </div>
    </SortTile>)}
   </OrderedGallery>
  </>}
  {section==='featured'&&saved&&<>
   {!items.length&&<p>暂无精选作品，请在花型库按货号加入精选。</p>}
   <OrderedGallery aria-label="首页精选顺序" className="expo-grid">
    {items.map((item,index)=>{
     const position=playing.indexOf(item);
     return <SortTile key={item.id} index={index} count={items.length} disabled={busy} onMove={(from,to)=>setItems(move(items,from,to))}>
      <div className="expo-theme-cover">
       {item.coverAssetId?<ExhibitionAsset apiFetch={apiFetch} id={item.coverAssetId} alt={item.productNo+' 成衣效果图'}/>:'缺成衣效果图'}
      </div>
      <strong>{item.productNo}</strong>
      <p>{item.fabricName} · {item.theme||'未分配主题'}</p>
      <div className="expo-row">
       <span className={position>=0?'expo-live':''}>{item.reason||(position>=0?'轮播中':'候补')}</span>
       <button type="button" className="v2-icon-button v2-icon-danger" data-prd-tip="移出精选" disabled={busy||changed}
        aria-label={'移出精选 '+item.productNo} onClick={()=>void remove(item)}><CircleMinus size={16} aria-hidden="true"/></button>
      </div>
     </SortTile>;
    })}
   </OrderedGallery>
  </>}
  {section==='spotlight'&&<MiniappSpotlightEditor request={request} apiFetch={apiFetch} onBusyChange={setSpotlightBusy}/>}
  {draft&&<ExhibitionDialog title={draft.id?'编辑主题':'新增主题'} busy={busy} className="expo-theme-dialog" onClose={()=>void closeTheme()}>
   <EditForm id="expo-theme-editor" className="prd-media-dialog-body" onSubmit={event=>{event.preventDefault();void saveTheme();}}>
    <fieldset disabled={busy} className="expo-theme-fields">
     <div className="expo-details">
      <label>主题名称<input required maxLength={80} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
      <label>策展短文（可选）<textarea rows={3} maxLength={160} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
      <div>
       <label htmlFor="expo-paper">主题底色</label>
       <div className="expo-color">
        <input id="expo-paper" type="color" value={draft.backgroundColor&&!invalidColor?draft.backgroundColor:'#efebe0'}
         onChange={e=>setDraft({...draft,backgroundColor:e.target.value.toUpperCase()})}/>
        <input aria-label="底色色号" placeholder="自动配色" spellCheck={false} maxLength={7} aria-invalid={invalidColor}
         value={draft.backgroundColor??''} onChange={e=>setDraft({...draft,backgroundColor:e.target.value.trim()||null})}/>
        <button type="button" disabled={!draft.backgroundColor} onClick={()=>setDraft({...draft,backgroundColor:null})}>恢复默认</button>
       </div>
       {invalidColor&&<p role="alert">请输入 # 加六位十六进制色号，如 #E2EEE8。</p>}
      </div>
      <label className="expo-enable"><input type="checkbox" checked={draft.active} onChange={e=>setDraft({...draft,active:e.target.checked})}/>启用主题</label>
     </div>
     <div className="prd-media expo-upload">
      <h3>主题封面</h3>
      <div className={draft.coverAssetId?'prd-image-card':''}>
       <ImageUploadField label={draft.coverAssetId?'更换主题封面':'上传主题封面'} prompt="上传封面" iconActions disabled={busy}
        preview={draft.coverAssetId?<div className="expo-theme-cover" style={{backgroundColor:!invalidColor&&draft.backgroundColor||undefined}}>
         <ExhibitionAsset variant="preview" apiFetch={apiFetch} id={draft.coverAssetId} alt="主题封面"/>
        </div>:undefined}
        onSelect={files=>void attachCover(files[0])} removeLabel="移除主题封面"
        onRemove={()=>{setCoverName('');setDraft({...draft,coverAssetId:''});setError('');}}/>
      </div>
      <small>{coverName||'请使用竖版图片'}</small>
     </div>
    </fieldset>
    {error&&<p role="alert">{error}</p>}
   </EditForm>
   <footer>
    <small>{themeDirty?'排序需单独保存':''}</small>
    <div className="flex gap-2">
     <button className="prd-outline" type="button" disabled={busy} onClick={()=>void closeTheme()}>取消</button>
     <button className="prd-primary" type="submit" form="expo-theme-editor" disabled={busy||invalidColor||!draft.title.trim()||!draft.coverAssetId}>
      <ActionIcon name="save"/>保存主题
     </button>
    </div>
   </footer>
  </ExhibitionDialog>}
 </section>;
}
