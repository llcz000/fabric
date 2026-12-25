import {ActionIcon} from '../product-master-v2/ActionIcon';
import React,{useEffect,useRef,useState} from 'react';
export function initialPieceSlots(value:string):string[]{
 const pieces=value.trim()?value.trim().split(/[,，\s]+/):[];
 return [...pieces,...Array.from({length:Math.max(0,10-pieces.length)},()=>'')];
}
export function salesPieceDraft(slots:readonly string[]){
 const filled=slots.map(value=>value.trim()).filter(Boolean),rollNo=filled.join(', ');
 if(filled.some(value=>! /^(0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value)||!Number.isFinite(Number(value))||Number(value)<=0||Number(value)>999999999.99))
  return {rollNo,meters:0,pieces:filled.length,error:'每匹米数须大于0，最多两位小数'};
 const cents=filled.reduce((sum,value)=>sum+Math.round(Number(value)*100),0);
 if(!Number.isSafeInteger(cents)||cents>99999999999)return {rollNo,meters:0,pieces:filled.length,error:'分匹合计米数超出可保存范围'};
 return {rollNo,meters:cents/100,pieces:filled.length,error:''};
}
/** Keep blank positions in UI; only filled pieces are serialized to the existing V2 contract. */
export function SalesPieceInputs({value,grossMeters,disabled,onChange}:{value:string;grossMeters:number;disabled:boolean;onChange:(patch:{rollNo:string;meters:number})=>void}){
 const [slots,setSlots]=useState(()=>initialPieceSlots(value)),lastSent=useRef(value);
 useEffect(()=>{if(value!==lastSent.current){lastSent.current=value;setSlots(initialPieceSlots(value));}},[value]);
 const state=salesPieceDraft(slots);
 const update=(next:string[])=>{
  setSlots(next);const nextState=salesPieceDraft(next);lastSent.current=nextState.rollNo;
  onChange({rollNo:nextState.rollNo,meters:nextState.meters});
 };
 return <section aria-label="逐匹米数">
  <div className="dw-pieces">
   {slots.map((text,index)=><input key={index} type="text" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" aria-label={'第'+(index+1)+'匹米数'} value={text} disabled={disabled}
     onChange={event=>update(slots.map((value,i)=>i===index?event.target.value:value))}/>
   )}
   <button type="button" disabled={disabled} aria-label="增加10匹输入位" title="增加10匹输入位"
    onClick={()=>setSlots(previous=>[...previous,...Array.from({length:10},()=>'')])}><ActionIcon name="add"/></button>
  </div>
  {state.error?<p role="alert" className="mt-2 text-xs text-rose-700">{state.error}</p>:null}
  {!state.pieces&&grossMeters>0?<p className="mt-2 text-xs text-amber-700">历史明细未记录分匹，暂保留原毛米数；填写后按各匹米数合计。</p>:null}
 </section>;
}
