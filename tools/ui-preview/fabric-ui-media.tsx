import React,{useEffect,useRef,useState,type ReactNode} from 'react';
import {PatternTile} from '../../src/components/product-master-v2/PatternTile';
import {SampleProductTile} from '../../src/components/product-master-v2/SampleProductTile';
import {ProductPatternTile} from '../../src/components/product-master-v2/ProductPatternPreview';
import {SamplePatternThumbnail} from '../../src/components/product-master-v2/SamplePatternThumbnail';
import {ImageUploadField} from '../../src/components/product-master-v2/ImageUploadField';
import {Button,Tabs} from '../../src/components/ui/fabric';
import fabric from './assets/miniapp/fabric-a.webp?inline';
import detail from './assets/miniapp/detail.webp?inline';
import look from './assets/miniapp/look.webp?inline';

// Small repeat swatches keep the preview offline and independent of customer data.
function swatch(ground:string,petal:string,leaf:string){
 const flower=Array.from({length:6},(_,i)=>'<ellipse cy="-10" rx="6" ry="12" transform="rotate('+i*60+')" fill="'+petal+'"/>').join('');
 return 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 300 300">
 <defs><g id="sprig"><path fill="${leaf}" d="M0 0Q40 10 26 44Q22 18 0 0M17 22Q-7 17-6 5Q11 5 17 22M20 26Q25 1 41 8Q39 22 20 26"/>${flower}<circle r="5" fill="#e1a843"/></g>
 <pattern id="print" patternUnits="userSpaceOnUse" width="100" height="100" patternTransform="rotate(16)">
 <rect width="100" height="100" fill="${ground}"/><use href="#sprig" transform="translate(25 24)"/><use href="#sprig" transform="translate(74 74) rotate(175) scale(.83)"/><use href="#sprig" transform="translate(76 20) rotate(70) scale(.36)"/><circle cx="22" cy="81" r="3" fill="${leaf}"/></pattern></defs><rect width="300" height="300" fill="url(#print)"/></svg>`);
}
const samples=[
 ['#f8ebd9','#b74961','#64704c','顺纡绉',38],
 ['#293e55','#bfd8ef','#839d85','真丝双绉',26],
 ['#dbe2d0','#fff9ec','#507465','人丝乔其',19],
 ['#7a3248','#f5c0a8','#c7b987','顺纡绉',12],
 ['#e3eff3','#567b9e','#879681','人丝人棉富力绉',8],
] as const;
const rows=samples.map(([bg,flower,leaf,name,count],i)=>({
 code:'G1206-0'+(i+1),name,count,url:swatch(bg,flower,leaf)
}));
function Tiles({mode}:{mode:'pattern'|'pick'|'product'|'rank'}){
 const [selected,setSelected]=useState([rows[1].code]);
 const [current,setCurrent]=useState(rows[0]);
 const dialog=useRef<HTMLDialogElement>(null);
 return <>
 {mode==='pick'&&<div className="media-bar"><span aria-live="polite">本次已选 {selected.length} 款</span>
 <Button variant="quiet" disabled={!selected.length} onClick={()=>setSelected([])}>清空本次选择</Button></div>}
 <div className="media-grid">{rows.map((item,i)=>{
  const {code,url,name,count}=item;
  const open=()=>{setCurrent(item);dialog.current?.showModal()};
  const picked=selected.includes(code),locked=i===4;
  const toggle=()=>setSelected(list=>list.includes(code)?list.filter(x=>x!==code):[...list,code]);
  if(mode==='pick')return <SampleProductTile key={code} productNo={code} fabricName={name} patternNo={code} assetId={code} url={url}
   selected={picked} showSelectionMark cornerLabel={locked?'本单已有':undefined} onPreview={open} onImageClick={locked?undefined:toggle}>
   <button className="media-select" disabled={locked} aria-label={'选择 '+code} aria-pressed={picked||locked} onClick={toggle}/>
  </SampleProductTile>;
  if(mode==='product')return <ProductPatternTile key={code} productNo={code} fabricName={name} assetId={code} thumbnail={url} onOpen={open}/>;
  if(mode==='rank')return <PatternTile key={code} code={code} image={<SamplePatternThumbnail label={code} url={url}/>}
   controls={<div className="media-bar"><span>{name}</span><strong>{count} 次</strong></div>}/>;
  return <PatternTile key={code} code={code} image={<button className="pattern-grid-frame" aria-label={'放大 '+code} onClick={open}><img src={url} alt={code}/></button>}/>;
 })}</div>
 <dialog ref={dialog} className="media-zoom" aria-label="花型大图">
 <div className="media-bar">{current.code} {mode!=='pattern'&&current.name}<Button variant="quiet" onClick={()=>dialog.current?.close()}>关闭</Button></div>
 <img src={current.url} alt={current.code}/></dialog>
 </>;
}
function Photos(){
 const [value,set]=useState('fabric');
 const items=[['fabric','面料图',fabric],['detail','细节图',detail],['look','模特图',look]].map(([id,label,src])=>({id,label,panel:<img className="media-photo" alt={label} src={src}/>}));
 return <Tabs label="图片类型" items={items} value={value} onChange={set}/>;
}
function Upload(){
 const [url,set]=useState('');
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
 return <ImageUploadField label="选择配色图片" prompt="添加配色图片" preview={url?<img src={url} alt="本地预览"/>:null}
  onSelect={([file])=>set(URL.createObjectURL(file))} onRemove={()=>set('')}/>;
}
const usage=(name:string,props:string,file=name)=>'import { '+name+' } from "@/src/components/product-master-v2/'+file+'";\n\n<'+name+' '+props+'/>';
export const mediaExamples:Record<string,[string,ReactNode,string]>={
 PatternTile:['点击配色看大图，按 Esc 返回。母版下只显示配色编号。',<Tiles mode="pattern"/>,usage('PatternTile','code={code} image={thumbnail}')],
 SampleProductTile:['点图片选择或取消，点货号或品名看大图。本单已有的产品不可重复添加。',<Tiles mode="pick"/>,usage('SampleProductTile','productNo={code} patternNo={patternNo} assetId={id} url={url} fabricName={name} selected={selected} showSelectionMark onImageClick={toggle} onPreview={open}')],
 ProductPatternTile:['产品目录展示货号和品名，点图片可查看花型。',<Tiles mode="product"/>,usage('ProductPatternTile','productNo={code} fabricName={name} assetId={id} thumbnail={url} onOpen={open}','ProductPatternPreview')],
 RankingTile:['按选样次数从高到低排列，次数与品名同行。',<Tiles mode="rank"/>,"// 组合示例 · SelectionRanking\n"+usage('PatternTile','code={code} image={thumbnail} controls={nameAndCount}')],
 GalleryTabs:['切换面料、细节和模特图，保留图片原比例。',<Photos/>,'import { Tabs } from "@/src/components/ui/fabric";\n<Tabs label="图片类型" items={items} value={value} onChange={setValue}/>'],
 SamplePatternThumbnail:['从左到右为正常、未上传、加载中、加载失败。点击重试可恢复最后一张。',<div className="media-grid">
  <SamplePatternThumbnail label="原样" url={fabric}/><SamplePatternThumbnail label="空"/>
  <SamplePatternThumbnail label="加载" assetId="pending" pending/><SamplePatternThumbnail label="示例" assetId="error" failed reload={async()=>detail}/>
 </div>,usage('SamplePatternThumbnail','label={code} assetId={id} url={url} pending={pending} failed={failed} reload={reload}')],
 ImageUploadField:['单张图片最大 20 MB，可拖入、更换或移除。仅在当前页面预览。',<Upload/>,usage('ImageUploadField','label="配色图片" prompt="添加图片" preview={preview} onSelect={select} onRemove={remove}')],
};
