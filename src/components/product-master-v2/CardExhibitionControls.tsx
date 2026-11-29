import React,{useEffect,useState} from 'react';
import {ExhibitionAsset,type ExhibitionTheme} from './MiniappExhibition';
import {loadMiniapp,WorkspaceDialog} from './MiniappWorkspace';
import type {SampleCard} from './sampleCardModel';

export type CardExhibitionChange={themeId?:string|null;featured?:boolean;featuredProductId?:string|null};
export type ExhibitionEditor={kind:'theme'|'cover';card:SampleCard};
const button='v2-business-button v2-business-touch';
const field='card-filter-select w-full !max-w-full';

export function CardThemeField({card,themes,disabled,onChange}:{
 card:SampleCard;themes:ExhibitionTheme[];disabled:boolean;onChange(themeId:string|null):void
}){
 const current=card.exhibition;
 return <select className={field} aria-label={'展出主题 '+card.cardNo} value={current?.themeId??''} disabled={disabled}
  onChange={event=>onChange(event.target.value||null)}>
  <option value="">未分配</option>
  {current?.themeId&&!themes.some(theme=>theme.active&&theme.id===current.themeId)&&
   <option disabled value={current.themeId}>{current.themeTitle}（已停用）</option>}
  {themes.filter(theme=>theme.active).map(theme=><option key={theme.id} value={theme.id}>{theme.title}</option>)}
 </select>;
}

export function CardFeaturedField({card,disabled,onToggle,onCover}:{
 card:SampleCard;disabled:boolean;onToggle(value:boolean):void;onCover():void
}){
 const exhibit=card.exhibition;
 if(!exhibit)return null;
 const selected=card.colorways?.find(color=>color.productId===exhibit.coverProductId);
 const label=exhibit.status==='displayed'?'展示中':exhibit.status==='reserve'?'候补':exhibit.themeActive?'无可用封面':'主题已停用';
 return <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
  <button type="button" role="switch" aria-label={'首页精选 '+card.cardNo} aria-checked={exhibit.featured} disabled={disabled}
   className="card-featured-toggle"
   onClick={()=>onToggle(!exhibit.featured)}>
   <span aria-hidden="true"/>
  </button>
  {exhibit.featured&&<><span className="card-featured-status" data-live={exhibit.status==='displayed'}>{label}</span>
   <button type="button" disabled={disabled||!exhibit.themeActive} className="card-text-action basis-full text-left underline-offset-2 disabled:opacity-50"
    aria-label={'选择首页封面 '+card.cardNo} onClick={onCover}>{selected?card.masterNo+'-'+selected.colorwayNo:'选择封面'}</button></>}
 </div>;
}

type ColorCover={id:string;productNo:string;coverAssetId:string};
export function CardExhibitionDialog({editor,themes,apiFetch,busy,error,onSave,onClose}:{
 editor:ExhibitionEditor;themes:ExhibitionTheme[];apiFetch:typeof fetch;busy:boolean;error:string;onSave(change:CardExhibitionChange):Promise<boolean>;onClose():void
}){
 const {card,kind}=editor;
 const [theme,setTheme]=useState(''),[cover,setCover]=useState(card.exhibition?.chosenProductId??'');
 const [options,setOptions]=useState<ColorCover[]|null>(null),[loadError,setLoadError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(kind!=='cover')return;
  const controller=new AbortController();
  void loadMiniapp<ColorCover[]>(apiFetch,'/card/'+card.id+'/colors?includeCover=true',undefined,controller.signal).then(value=>{
   if(!controller.signal.aborted)setOptions(value);
  }).catch(error=>{if(!controller.signal.aborted)setLoadError(error instanceof Error?error.message:'封面读取失败。');});
  return ()=>controller.abort();
 },[apiFetch,card.id,kind,retry]);
 const activeThemes=themes.filter(item=>item.active);
 const unavailable=cover!==''&&!options?.some(color=>color.id===cover);
 return <WorkspaceDialog title={(kind==='theme'?'分配主题并加入精选':'选择首页封面')+' · '+card.cardNo} onClose={onClose} busy={busy}>
  <form className="space-y-4" onSubmit={event=>{
   event.preventDefault();
   void onSave(kind==='theme'?{themeId:theme,featured:true}:{featuredProductId:cover||null}).then(ok=>{if(ok)onClose();});
  }}>
   {kind==='theme'?<label className="block space-y-2 text-sm">展出主题
    <select className={field} value={theme} required onChange={event=>setTheme(event.target.value)}>
     <option value="">请选择启用的主题</option>
     {activeThemes.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}
    </select>
    {!activeThemes.length&&<span className="block text-slate-600">请先在小程序展厅新增或启用主题。</span>}
   </label>:<>
    <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
     <input type="radio" name="featured-cover" checked={!cover} onChange={()=>setCover('')}/>自动选择（优先成衣效果图）
    </label>
    {loadError?<p role="alert" className="text-sm text-rose-700">{loadError} <button className={button} type="button" onClick={()=>{setLoadError('');setRetry(value=>value+1);}}>重试</button></p>:
     !options?<p role="status" className="text-sm text-slate-600">正在读取配色…</p>:
     options.length===0?<p className="text-sm text-slate-600">暂无带可用成衣效果图或面料大图的配色。</p>:
     <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {options.map(color=><label key={color.id} className="card-cover-option" data-checked={cover===color.id}>
       <span className="mb-2 grid aspect-square place-items-center overflow-hidden rounded bg-slate-100">
        <ExhibitionAsset apiFetch={apiFetch} id={color.coverAssetId} alt={color.productNo+'封面'}/>
       </span>
       <span className="flex items-center gap-1.5 break-all"><input type="radio" name="featured-cover" checked={cover===color.id} onChange={()=>setCover(color.id)}/>{color.productNo}</span>
      </label>)}
     </div>}
    {unavailable&&options&&<p className="text-sm text-slate-600">原配色暂无可用封面，请改选配色或自动选择。</p>}
   </>}
   <div className="sticky -bottom-4 z-10 -mx-4 flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:-bottom-6 sm:-mx-6 sm:px-6">
    <button type="submit" className="v2-business-button-primary v2-business-touch" disabled={busy||(kind==='theme'?!theme:!options||unavailable)}>
     {kind==='theme'?'加入首页精选':'保存封面'}
    </button>
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
   </div>
  </form>
 </WorkspaceDialog>;
}
