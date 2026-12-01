import {useCallback,useEffect,useMemo,useRef,useState,type RefObject} from 'react';

type GalleryPage<Item>={items:Item[];offset:number;limit:number;total:number};
type PageRequest<Item>=(offset:number,signal:AbortSignal)=>Promise<GalleryPage<Item>>;
type GalleryRequestState={offset:number;hasMore:boolean;request:AbortController|null};

/** Append in server order and keep the last successful batch visible during retries. */
export function useGalleryPages<Item extends {id:string}>(loadPage:PageRequest<Item>,enabled=true,onError?:(error:unknown)=>void){
 const scope=useMemo<GalleryRequestState>(()=>({offset:0,hasMore:true,request:null}),[loadPage,enabled]);
 const [state,setState]=useState<{scope:GalleryRequestState;page:GalleryPage<Item>|null;loading:boolean;failed:boolean}>();
 const current=state?.scope===scope?state:undefined;
 const page=current?.page??null;
 const reportError=useRef(onError);
 reportError.current=onError;

 const loadNext=useCallback(async()=>{
  if(!enabled||scope.request||!scope.hasMore)return;
  const controller=new AbortController();
  scope.request=controller;
  setState(previous=>({scope,page:previous?.scope===scope?previous.page:null,loading:true,failed:false}));
  try{
   const next=await loadPage(scope.offset,controller.signal);
   if(controller.signal.aborted)return;
   if(next.offset!==scope.offset||next.limit<1)throw Error('Invalid gallery page');
   scope.offset=next.offset+next.limit;
   scope.hasMore=next.items.length>0&&scope.offset<next.total;
   setState(previous=>{
    const items=previous?.scope===scope?previous.page?.items??[]:[];
    const cards=new Map(items.map(item=>[item.id,item]));
    for(const item of next.items)cards.set(item.id,item);
    return {scope,page:{...next,items:[...cards.values()],offset:0},loading:false,failed:false};
   });
  }catch(error){
   if(controller.signal.aborted)return;
   setState(previous=>({scope,page:previous?.scope===scope?previous.page:null,loading:false,failed:true}));
   reportError.current?.(error);
  }finally{
   if(scope.request===controller)scope.request=null;
  }
 },[enabled,loadPage,scope]);

 useEffect(()=>{
  if(enabled)void loadNext();
  return ()=>{scope.request?.abort();scope.request=null;};
 },[enabled,loadNext,scope]);

 return {page,loadNext,loading:enabled&&(current?.loading??true),hasMore:enabled&&scope.hasMore,failed:current?.failed??false};
}

export function GalleryPageEnd({root,hasMore,loading,failed,paused=false,loadNext,errorText,retryText='重试'}:{
 root?:RefObject<HTMLDivElement|null>;
 hasMore:boolean;loading:boolean;failed:boolean;paused?:boolean;loadNext():void;
 errorText:string;retryText?:string;
}){
 const end=useRef<HTMLDivElement>(null);
 const canObserve=typeof IntersectionObserver==='function';
 useEffect(()=>{
  if(!canObserve||!hasMore||loading||failed||paused||!end.current)return;
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting))loadNext();
  },{root:root?.current??null,rootMargin:root?'160px 0px':'240px 0px'});
  observer.observe(end.current);
  return ()=>observer.disconnect();
 },[canObserve,hasMore,loading,failed,paused,root,loadNext]);

 if(failed)return <p role="alert" className="pattern-grid-message text-rose-700">
  {errorText} <button type="button" className="pattern-text-action" disabled={paused} onClick={loadNext}>{retryText}</button>
 </p>;
 if(loading)return <p role="status" className="pattern-grid-message">正在加载色卡…</p>;
 if(!hasMore)return null;
 if(!canObserve)return <button type="button" className="v2-business-button" disabled={paused} onClick={loadNext}>加载更多</button>;
 return <div ref={end} className="pattern-grid-end"/>;
}
