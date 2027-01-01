import {useCallback,useEffect,useRef,useState} from 'react';
import type {CompanyProfile,CompanyImageRole} from '../../types';
import {applyCompanyImageMutations} from '../../lib/imageAssets';
import type {CompanyImageMutation} from '../../lib/companyImageState';
import {COMPANY_IMAGE_ROLES} from '../../lib/companyImageRoles';
import {mapV2Company,parseV2AppPrincipal,type V2AppPrincipal} from './v2AppModel';

type Workspace={token:string;actor:V2AppPrincipal;company:CompanyProfile;shareEnabled:boolean};
const companyRole=(value:string):value is CompanyImageRole=>
 COMPANY_IMAGE_ROLES.some(role=>role===value);

/** Loads the current account/company together and owns all temporary image URLs. */
export function useV2Company(apiFetch:typeof fetch,token:string){
 const [data,setData]=useState<Workspace|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const currentToken=useRef(token);currentToken.current=token;
 const reload=useCallback(()=>setRevision(n=>n+1),[]);
 useEffect(()=>{
  if(!token){setData(null);setError('');return;}
  const controller=new AbortController(),urls:string[]=[];
  setData(null);setError('');
  const active=()=>!controller.signal.aborted&&currentToken.current===token;
  void (async()=>{
   try{
    const identity=await apiFetch('/api/v2/access/me',{signal:controller.signal});
    if(!identity.ok)throw Error('登录验证失败，请重新登录');
    const actor=parseV2AppPrincipal(await identity.json());
    if(!active())return;
    const response=await apiFetch('/api/company',{signal:controller.signal});
    if(!response.ok)throw Error('公司设置读取失败');
    const raw=await response.json(),company=mapV2Company(raw);
    const capabilities=await apiFetch('/api/v2/pattern-sharing',{signal:controller.signal});
    const shareEnabled=capabilities.ok&&(await capabilities.json()).cardsEnabled===true;
    if(!active())return;
    setData({token,actor,company,shareEnabled});
    // Images are optional display resources. Load independently after the
    // authenticated text workspace is ready; a missing image cannot lock it.
    await Promise.all(Object.entries(raw.images??{}).map(async([role,value])=>{
     if(!companyRole(role)||!value||typeof value!=='object')return;
     const image=value as {source:'asset'|'legacy';assetId?:string;displayUrl:string};
     if(image.displayUrl!==`/api/company/images/${role}/content`)return;
     try{
      const imageResponse=await apiFetch(image.displayUrl,{signal:controller.signal});
      if(!imageResponse.ok)return;
      const blob=await imageResponse.blob();
      if(!active())return;
      const url=URL.createObjectURL(blob);urls.push(url);
      setData(previous=>{
       if(!previous||previous.token!==token||!active())return previous;
       const next={...previous.company,companyImages:{...previous.company.companyImages,[role]:{role,source:image.source,assetId:image.assetId,displayUrl:url}}};
       if(role==='brand_logo'){next.logoType='image';next.logoUrl=url;}
       else if(role==='wechat_qr')next.weChatPayUrl=url;
       else if(role==='alipay_qr')next.aliPayUrl=url;
       return {...previous,company:next};
      });
     }catch{ /* Optional image failure leaves the text/empty fallback in place. */ }
    }));
   }catch(cause){if(active())setError(cause instanceof Error?cause.message:'资料读取失败');}
  })();
  return()=>{controller.abort();urls.forEach(url=>URL.revokeObjectURL(url));};
 },[token,apiFetch,revision]);
 const reloadActor=async()=>{
  const issuedFor=token,response=await apiFetch('/api/v2/access/me');
  if(!response.ok)throw Error('身份读取失败');
  const actor=parseV2AppPrincipal(await response.json());
  if(currentToken.current===issuedFor)setData(previous=>previous?.token===issuedFor?{...previous,actor}:previous);
 };
 const saveCompany=async(profile:CompanyProfile,mutations:CompanyImageMutation[])=>{
  const issuedFor=token;
  const response=await apiFetch('/api/company',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({company_name:profile.name,brand_name:profile.logoText,address:profile.address,phone:profile.phone,default_terms:profile.defaultTerms,deposit_terms:profile.depositTerms??'',issuer_label:profile.issuerLabel,receiver_label:profile.receiverLabel,statement_settings:profile.statement,miniappContact:profile.miniappContact})});
  if(!response.ok)throw Error('公司资料保存失败');
  const reloadIfCurrent=async()=>{if(currentToken.current===issuedFor)reload();};
  await applyCompanyImageMutations(mutations,{apiFetch,reloadCompanyProfile:reloadIfCurrent});
  await reloadIfCurrent();
 };
 // Never render the prior account for one frame while a new token's effect starts.
 const ready=data?.token===token?data:null;
 return {actor:ready?.actor??null,company:ready?.company??null,shareEnabled:ready?.shareEnabled??false,error,reload,reloadActor,saveCompany};
}
