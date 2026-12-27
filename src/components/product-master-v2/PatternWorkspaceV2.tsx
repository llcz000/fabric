import {Plus,Trash2} from 'lucide-react';
import {ImageUploadField} from './ImageUploadField';
import React,{useEffect,useRef,useState} from 'react';
import {useConfirm} from '../ui/ConfirmDialog';
import {useToast} from '../ui/Toast';
import {PatternLibraryV2,type PatternLibraryV2Props} from './PatternLibraryV2';
import {TopicTagPicker} from './TopicTagPicker';
import {normalizePatternNumber,savePatternDraft,type PatternCreationProgress,type PatternColorDraft} from './patternCreateModel';
import {ColorNames,TagSelector,masterColorChoices,masterColorPayload} from './PatternTagControls';
import {loadCatalogTags,resolveImageUrls,type CatalogTag} from './catalogModel';
import {uploadImageAsset} from '../../lib/imageAssets';
import {parsePatternDimensionDraft} from '../../lib/patternDimensions';
import {PatternDimensionFields} from './PatternDimensionFields';
import {verifyPatternThumbnail} from './PatternThumbnail';

type Draft=PatternColorDraft&{file?:File;thumbnail?:string};
type UploadStep={key:string;stage:'upload'|'check'};


function DraftImage({file,thumbnail}:{file:File;thumbnail?:string}){
 const zoom=useRef<HTMLDialogElement>(null);
 const [url,setUrl]=useState(''),[broken,setBroken]=useState(false);
 useEffect(()=>{
  setBroken(false);
  const local=URL.createObjectURL(file);
  setUrl(local);
  return()=>URL.revokeObjectURL(local);
 },[file]);
 return <div className="pattern-create-preview">
  {(!broken||thumbnail)&&(thumbnail||url)?<>
   <button type="button" aria-label="放大花型图" onClick={()=>zoom.current?.showModal()}>
    <img src={thumbnail??url} alt="待保存花型图" onError={()=>setBroken(true)}/>
   </button>
   <dialog ref={zoom} className="pattern-draft-zoom" aria-label="花型图预览">
    <button type="button" onClick={()=>zoom.current?.close()}>关闭预览</button>
    <img loading="lazy" src={url||undefined} alt="花型原图"/>
   </dialog>
  </>:
   <span className="pattern-preview-unavailable">本机未预览</span>}
 </div>;
}

export function CreatePattern({apiFetch,onCancel,onSaved,onUpload,resolveImages}:{
 apiFetch:typeof fetch;onCancel(refreshCatalog:boolean):void;onSaved(no:string):void;onUpload?(file:File):Promise<string>;
 resolveImages?:PatternLibraryV2Props['resolvePatternImages'];
}){
 const confirm=useConfirm();
 const dialog=useRef<HTMLDialogElement>(null),progress=useRef<PatternCreationProgress>({}),sequence=useRef(1);
 const submitting=useRef(false);
 const [number,setNumber]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [width,setWidth]=useState(''),[height,setHeight]=useState('');
 const [drafts,setDrafts]=useState<Draft[]>([{key:'1',remark:''}]);
 const [step,setStep]=useState<UploadStep|null>(null);
 const [imageErrors,setImageErrors]=useState<Record<string,string>>({});
 const [colors,setColors]=useState<CatalogTag[]>([]),[colorIds,setColorIds]=useState<string[]>([]);
 const [topics,setTopics]=useState<CatalogTag[]>([]),[topicIds,setTopicIds]=useState<string[]>([]);
 const [tagsLoading,setTagsLoading]=useState(true),[tagsError,setTagsError]=useState(''),[tagRevision,setTagRevision]=useState(0);

 useEffect(()=>{
  const abort=new AbortController();
  setTagsLoading(true);setTagsError('');
  Promise.all([loadCatalogTags(apiFetch,'topic',abort.signal),loadCatalogTags(apiFetch,'color',abort.signal)]).then(([tags,palette])=>{
   if(!abort.signal.aborted){setTopics(tags);setColors(masterColorChoices(palette));}
  }).catch(()=>{
   if(!abort.signal.aborted)setTagsError('花型标签读取失败。');
  }).finally(()=>{
   if(!abort.signal.aborted)setTagsLoading(false);
  });
  return()=>abort.abort();
 },[apiFetch,tagRevision]);

 useEffect(()=>{
  const dismiss=(event:MouseEvent)=>{
   const panel=dialog.current?.querySelector('details[open]');
   if(panel&&!panel.contains(event.target as Node))panel.removeAttribute('open');
  };
  document.addEventListener('click',dismiss);
  const node=dialog.current,trigger=document.activeElement;
  node?.showModal();
  node?.querySelector<HTMLInputElement>('input[name=masterNo]')?.focus({preventScroll:true});
  return()=>{document.removeEventListener('click',dismiss);node?.close();if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus();};
 },[]);

 const selectImages=(key:string,[file,...rest]:File[])=>{
  const extra=rest.map(file=>({key:String(++sequence.current),file,remark:''}));
  setImageErrors(current=>({...current,[key]:''}));
  setDrafts(current=>[...current.map(draft=>draft.key===key?{...draft,file,thumbnail:undefined,patternImageAssetId:undefined}:draft),...extra]);
 };
 const removeImage=(key:string)=>{
  setImageErrors(current=>({...current,[key]:''}));
  setDrafts(current=>current.map(draft=>draft.key===key?{...draft,file:undefined,thumbnail:undefined,patternImageAssetId:undefined}:draft));
 };

 const cancel=async()=>{
  if(submitting.current)return;
  if(number||width||height||drafts.some(item=>item.file||item.remark)||topicIds.length||colorIds.length||drafts.length>1){
   const ok=await confirm({
    title:progress.current.master?'关闭新增花型？':'放弃未保存的花型资料？',
    message:progress.current.master?'花型编号及已保存配色已入库，关闭后请在花型库继续编辑。':'当前资料尚未保存，放弃后无法恢复。',
    confirmText:'确认关闭',danger:true
   });
   if(!ok)return;
  }
  onCancel(Boolean(progress.current.master||progress.current.uncertain));
 };
 const submit=async(event:React.FormEvent<HTMLFormElement>)=>{
  event.preventDefault();
  if(submitting.current||tagsLoading||tagsError||progress.current.uncertain)return;
  submitting.current=true;setBusy(true);setError('');
  try{
   const masterNo=normalizePatternNumber(number);
   const dimensions=parsePatternDimensionDraft(width,height);
   for(const draft of drafts){
    if(!draft.file||draft.thumbnail)continue;
    setImageErrors(current=>({...current,[draft.key]:''}));
    try{
     if(!draft.patternImageAssetId){
      setStep({key:draft.key,stage:'upload'});
      draft.patternImageAssetId=onUpload?await onUpload(draft.file):(await uploadImageAsset(draft.file,'product_image',{apiFetch})).id;
     }
     const id=draft.patternImageAssetId;
     setStep({key:draft.key,stage:'check'});
     const urls=resolveImages?await resolveImages([id],'thumbnail'):await resolveImageUrls(apiFetch,[id],'thumbnail');
     draft.thumbnail=await verifyPatternThumbnail(urls.get(id));
    }catch(cause){
     const detail=cause instanceof Error?cause.message:'请重试。';
     setImageErrors(current=>({...current,[draft.key]:draft.patternImageAssetId?'缩略图读取失败。可重试保存或更换图片。':'上传失败。'+detail}));
     dialog.current?.querySelector(`[data-colorway-error="${draft.key}"]`)?.scrollIntoView({block:'nearest'});
     return;
    }
   }
   setStep(null);
   const saved=await savePatternDraft(apiFetch,masterNo,drafts,progress.current,{topicTagIds:topicIds,...(colorIds.length?masterColorPayload(colorIds):{}),...dimensions});
   onSaved(saved.masterNo);
  }catch(cause){
   setError((cause instanceof Error?cause.message:'新增失败。')+(progress.current.master?'。已保存花型 '+progress.current.master.masterNo+'，已完成 '+(progress.current.saved?.length??0)+' 个配色。':''));
  }finally{
   submitting.current=false;setStep(null);setBusy(false);
  }
 };

 const topicNames=topicIds.map(id=>topics.find(topic=>topic.id===id)?.name).filter(Boolean).join('、');
 const currentIndex=step?drafts.findIndex(draft=>draft.key===step.key)+1:0;
 const footerStatus=busy?(step?'配色 '+currentIndex+' / '+drafts.length+' · '+(step.stage==='upload'?'上传中':'核对缩略图中'):'正在保存花型…'):'';
 return <dialog ref={dialog} aria-label="新增花型" className="pattern-create-dialog" onCancel={event=>{
  if(event.target===event.currentTarget){event.preventDefault();void cancel();}
 }}>
  <form onSubmit={event=>void submit(event)}>
   <header className="pattern-create-header"><h2>新增花型</h2></header>
   <div className="pattern-create-body">
    <section aria-label="花型资料" className="pattern-create-base" onKeyDown={event=>{
     if(event.key!=='Escape')return;
     const panel=event.currentTarget.querySelector('details[open]');
     if(panel){event.preventDefault();panel.removeAttribute('open');panel.querySelector('summary')?.focus();}
    }}>
     <div className="pattern-create-fields">
      <label className="pattern-create-number">花型编号 <span aria-hidden="true">*</span>
       <input required name="masterNo" maxLength={64} placeholder="例如 G0909"
        value={number} disabled={busy||!!progress.current.master} onChange={event=>setNumber(event.target.value)}/>
      </label>
      <PatternDimensionFields width={width} height={height} disabled={busy||!!progress.current.master}
       onChange={(w,h)=>{setWidth(w);setHeight(h);}}/>
     </div>
     <details name="pattern-create-tags" className="pattern-create-topics">
      <summary><span>题材标签</span><span className="pattern-create-topic-selection">{topicNames||'选填'}</span></summary>
      <div className="pattern-create-topic-body">
       <TopicTagPicker apiFetch={apiFetch} ariaLabel="新增花型题材标签" options={topics} selected={topicIds} onChange={setTopicIds}
        onTagCreated={tag=>setTopics(items=>[...items.filter(item=>item.id!==tag.id),tag])}
        disabled={busy||tagsLoading||!!tagsError||!!progress.current.topicSaved}/>
      </div>
     </details>
     <details name="pattern-create-tags" className="pattern-create-topics">
      <summary><span>花型色系</span><span className="pattern-create-topic-selection"><ColorNames tags={colors.filter(t=>colorIds.includes(t.id))} empty="选填"/></span></summary>
      <div className="pattern-create-topic-body">
       <TagSelector ariaLabel="新增花型色系" options={colors} selected={colorIds} onChange={setColorIds}
        disabled={busy||tagsLoading||!!tagsError||!!progress.current.colorSaved}/>
      </div>
     </details>
     {tagsLoading&&<p role="status" className="pattern-create-note">正在读取题材标签…</p>}
     {tagsError&&<p role="alert" className="pattern-create-error">{tagsError} <button type="button" className="pattern-text-action"
      onClick={()=>setTagRevision(n=>n+1)}>重试</button></p>}
    </section>
    <section aria-labelledby="pattern-create-colorways-label" className="pattern-create-colors">
     <div className="pattern-create-section-head">
      <div><h3 id="pattern-create-colorways-label">配色与图片</h3><p className="pattern-create-note">可多选，每张对应一个配色 · JPG、PNG、WebP、GIF ≤ 20 MB</p></div>
      <button type="button" disabled={busy||!!progress.current.master} className="pattern-action pattern-action-secondary"
       onClick={()=>setDrafts(items=>[...items,{key:String(++sequence.current),remark:''}])}><Plus size={16} aria-hidden="true"/>添加配色</button>
     </div>
     <div className="pattern-create-drafts pattern-tile-grid">
      {drafts.map((draft,index)=>{
       const applied=progress.current.saved?.includes(draft.key);
       const working=step?.key===draft.key;
       const state=working?(step.stage==='upload'?'正在上传…':'正在核对缩略图…'):applied?'已保存':draft.thumbnail?'图片已验证':draft.patternImageAssetId?'已上传，缩略图待核对':'已选图，保存时上传';
       return <fieldset key={draft.key} disabled={busy||applied} className="pattern-create-draft">
        <div className="pattern-create-draft-head">
         <strong>配色 {index+1}</strong>
         {!progress.current.master&&drafts.length>1&&<button type="button" className="pattern-text-action pattern-remove-draft"
          aria-label={'移除配色 '+(index+1)} onClick={()=>setDrafts(items=>items.filter(item=>item.key!==draft.key))}>
          <Trash2 size={15} aria-hidden="true"/>移除配色</button>}
        </div>
        <div className="pattern-create-draft-grid">
         <ImageUploadField label={'配色 '+(index+1)+' 花型图'} prompt="选择花型图"
          multiple={!draft.file&&!progress.current.master} disabled={busy||applied}
          onSelect={files=>selectImages(draft.key,files)} onRemove={()=>removeImage(draft.key)}
          preview={draft.file&&<DraftImage file={draft.file} thumbnail={draft.thumbnail}/>}
          status={draft.file&&<>
           <span className="pattern-create-filename" title={draft.file.name}>{draft.file.name}</span>
           <span role="status" className="pattern-create-note">{state}</span>
          </>}/>
         <label className="pattern-create-remark">配色备注
          <input aria-label={'配色 '+(index+1)+' 备注'} maxLength={500} placeholder="选填" value={draft.remark}
           onChange={event=>setDrafts(items=>items.map(item=>item.key===draft.key?{...item,remark:event.target.value}:item))}/>
         </label>
        </div>
        <div data-colorway-error={draft.key}>{imageErrors[draft.key]&&<p role="alert" className="pattern-create-error">{imageErrors[draft.key]}</p>}</div>
       </fieldset>;
      })}
     </div>
    </section>
   </div>
   <footer className="pattern-create-footer">
    {error&&<p role="alert" className="pattern-create-error">{error}</p>}
    <div className="pattern-create-footer-line">
     <div role="status" className="pattern-create-note">{footerStatus}</div>
     <div className="pattern-create-footer-actions">
      <button type="button" disabled={busy} className="pattern-action pattern-action-secondary" onClick={()=>void cancel()}>取消</button>
      <button type="submit" disabled={busy||tagsLoading||!!tagsError||progress.current.uncertain} className="pattern-action pattern-action-primary">
       保存花型
      </button>
     </div>
    </div>
   </footer>
  </form>
 </dialog>;
}

export function PatternWorkspaceV2(props:Omit<PatternLibraryV2Props,'onCreateMaster'>){
 const [creating,setCreating]=useState(false),[revision,setRevision]=useState(0);
 const toast=useToast();
 return <>
  <PatternLibraryV2 {...props} catalogRevision={revision} onCreateMaster={props.canManage?()=>setCreating(true):undefined}/>
  {creating&&props.canManage&&<CreatePattern apiFetch={props.apiFetch} onUpload={props.onUploadPatternImage} resolveImages={props.resolvePatternImages}
   onCancel={refreshCatalog=>{setCreating(false);if(refreshCatalog)setRevision(n=>n+1);}}
   onSaved={no=>{setCreating(false);setRevision(n=>n+1);toast.success('花型 '+no+' 及配色已保存。');}}/>}
 </>;
}
