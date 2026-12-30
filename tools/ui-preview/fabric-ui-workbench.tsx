import {ColorFilter} from '../../src/components/product-master-v2/ColorFilter';
import React,{useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowDown,ArrowUp,GripVertical,Trash2,Check,Ellipsis,Expand,Minus,Plus,RotateCcw,X} from 'lucide-react';
import {Badge,Button,Input,IconButton,Tooltip,Dialog,Empty,SearchInput,Select} from '../../src/components/ui/fabric';
import {FabricSearchSelect} from '../../src/components/product-master-v2/FabricSearchSelect';
import type {FabricCatalogItem} from '../../src/components/product-master-v2/fabricModel';
import {ColorNames} from '../../src/components/product-master-v2/PatternTagControls';
import {ImageUploadField} from '../../src/components/product-master-v2/ImageUploadField';
import a from './assets/miniapp/fabric-a.webp?inline';
import b from './assets/miniapp/fabric-b.webp?inline';
import detail from './assets/miniapp/detail.webp?inline';

const products=[
 {code:'G0315',name:'人丝顺纡绉',count:26,color:'蓝色',img:a},
 {code:'G0393',name:'人丝顺纡绉',count:13,color:'粉色',img:b},
 {code:'G0909',name:'人丝乔其',count:21,color:'绿色',img:detail},
 {code:'G0609',name:'人丝人棉富力绉',count:8,color:'蓝色',img:b},
];
const tags=['红色','橙色','黄色','绿色','蓝色','紫色','粉色','大地色','黑色','白色','灰色','多彩'].map(name=>({id:name,name,isArchived:false}));
const toggle=(list:string[],key:string)=>list.includes(key)?list.filter(x=>x!==key):[...list,key];
function PatternPreview(){
 const [index,setIndex]=useState(0),[zoom,setZoom]=useState(1),[open,setOpen]=useState(false);
 const show=(i:number)=>{setIndex(i);setZoom(1)};
 const item=products[index];
 return <div className="wb-row">
 <Dialog title={'花型原图 · '+item.code} open={open} onOpenChange={v=>{setOpen(v);setZoom(1)}}
  trigger={<button className="wb-original"><img src={item.img} alt=""/><Expand size={16}/>查看原图</button>}
  footer={<><Button variant="secondary" disabled={!index} onClick={()=>show(index-1)}>上一张</Button>
   <Button disabled={index===products.length-1} onClick={()=>show(index+1)}>下一张</Button></>}>
  <div key={item.code} className="wb-photo" tabIndex={0}><img alt={item.code} src={item.img} style={{width:zoom*100+'%'}}/></div>
  <div className="wb-row"><span>{item.name} · {index+1} / {products.length}</span>
   <Button variant="quiet" aria-label="缩小" disabled={zoom<=1} onClick={()=>setZoom(zoom-.5)}><Minus size={16}/></Button>
   <button onClick={()=>setZoom(1)} title="还原比例">{zoom*100}%</button>
   <Button variant="quiet" aria-label="放大" disabled={zoom>=3} onClick={()=>setZoom(zoom+.5)}><Plus size={16}/></Button>
  </div>
 </Dialog><span>{item.code} · {item.name}</span></div>;
}
const fabrics:FabricCatalogItem[]=['人丝顺纡绉','人丝乔其','人丝人棉富力绉','真丝双绉'].map((fabricName,i)=>({
 id:String(i+1),fabricNo:'F00'+(i+1),fabricName,composition:['100% 人丝','100% 人丝','55% 人丝 45% 人棉','100% 桑蚕丝'][i],
 weightValue:[63,63,85,78][i],weightUnit:'gsm',widthValue:128,remark:null,isActive:true,productCount:1
}));
const localSearch:typeof fetch=async input=>{
 const query=new URL(String(input),'https://example.invalid').searchParams.get('query')?.toLowerCase()||'';
 const items=fabrics.filter(x=>(x.fabricNo+x.fabricName).toLowerCase().includes(query));
 return Response.json({items,total:items.length,offset:0,limit:50});
};
function FabricChoice(){
 const [item,set]=useState<FabricCatalogItem|null>(null);
 return <div className="wb-search"><FabricSearchSelect fabric={item} apiFetch={localSearch} onSelect={set}/>
 {item&&<div className="wb-row">{item.composition} · {item.weightValue} gsm · {item.widthValue} cm<Button variant="quiet" onClick={()=>set(null)}>清除面料</Button></div>}</div>;
}
type CustomTag={name:string;swatch?:string};
const topics=['花卉','枝叶','几何','条纹','波点','动物','抽象','水彩'];
const tagKey=(name:string)=>name.trim().normalize('NFKC').toLowerCase();
function DemoColors(){
 const key='fabric-ui:demo:颜色';
 const [selected,setSelected]=useState(['蓝色']);
 const [custom,setCustom]=useState<import('../../src/components/product-master-v2/catalogModel').CatalogTag[]>(()=>{
  try{return JSON.parse(sessionStorage.getItem(key)||'[]').filter((t:CustomTag)=>typeof t?.name==='string'&&/^#[0-9a-f]{6}$/i.test(t.swatch??''))
   .map((t:CustomTag)=>({...t,id:'custom:'+t.swatch+':'+t.name,isArchived:false}));}catch{return [];}
 });
 return <ColorFilter options={tags.map(t=>({...t,id:t.name}))} selected={selected} onChange={setSelected}
  ariaLabel="色系" custom={custom} onCustom={next=>{setCustom(next);try{sessionStorage.setItem(key,JSON.stringify(next));}catch{/* preview only */}}}/>;
}
function TagMultiSelect(){
 const label='题材';
 const key='fabric-ui:demo:'+label;
 const presets=topics;
 const [custom,setCustom]=useState<CustomTag[]>(()=>{
  try{
   const saved=JSON.parse(sessionStorage.getItem(key)||'[]');
   return Array.isArray(saved)?saved.filter(t=>typeof t?.name==='string'&&t.name.trim()):[];
  }catch{return []}
 });
 const [values,set]=useState(['花卉','枝叶']);
 const [name,setName]=useState('');
 const [notice,tell]=useState('');
 const input=useRef<HTMLInputElement>(null);
 const full=values.length>=10;
 function save(next:CustomTag[]){
  setCustom(next);
  try{sessionStorage.setItem(key,JSON.stringify(next))}catch{tell('浏览器无法暂存，切换页面后自定义项将清空')}
 }
 function add(){
  const text=name.trim();
  if(!text)return;
  const match=[...presets,...custom.map(t=>t.name)].find(v=>tagKey(v)===tagKey(text));
  if(match&&values.includes(match)){tell('“'+match+'”已选中');input.current?.select();return}
  if(full){tell('已选满 10 项，请先取消一项');return}
  tell(match?'已选中已有标签“'+match+'”':'');
  if(!match)save([...custom,{name:text}]);
  set([...values,match||text]);setName('');input.current?.focus();
 }
 function chip(text:string,content:ReactNode){
  const selected=values.includes(text);
  return <button type="button" key={text} className="wb-chip" disabled={full&&!selected} aria-pressed={selected}
   onClick={()=>{tell('');set(toggle(values,text))}}>{selected&&<Check size={14}/>}{content}</button>;
 }
 return <div className="wb-stack wb-tags">
  <div className="wb-row">
   {topics.map(t=>chip(t,t))}
   {custom.map(t=><div key={t.name} className="wb-custom">
    {chip(t.name,t.name)}
    <button type="button" aria-label={'移除自定义'+label+' '+t.name} title="移除自定义标签"
     onClick={()=>{tell('');save(custom.filter(x=>x!==t));set(values.filter(v=>v!==t.name))}}><X size={14}/></button>
   </div>)}
  </div>
  <form className="wb-row" onSubmit={e=>{e.preventDefault();add()}}>
   <Input ref={input} aria-label={'自定义'+label} placeholder={'输入题材，如山茶花'} value={name} maxLength={32}
    onChange={e=>{setName(e.target.value);tell('')}} onKeyDown={e=>{if(e.key==='Enter'&&e.nativeEvent.isComposing)e.preventDefault()}}/>
   <Button type="submit" variant="secondary" disabled={!name.trim()}><Plus size={15}/>添加{label}</Button>
   <span aria-live="polite" className="secondary">已选 {values.length} 项</span>
   <Button type="button" variant="quiet" disabled={!values.length} onClick={()=>{tell('');set([])}}>清空标签</Button>
  </form>
  {(notice||full)&&<span role="status" className="secondary">{notice||'已选满 10 项，请先取消一项'}</span>}
 </div>;
}

const columns=['品名','色系','选样次数'];
type Mode='table'|'filters'|'batch';
function DataTable({mode='table'}:{mode?:Mode}){
 const [query,setQuery]=useState(''),[color,setColor]=useState('');
 const [desc,setDesc]=useState(true),[selected,setSelected]=useState<string[]>(mode==='batch'?['G0315','G0393']:[]);
 const [removed,setRemoved]=useState<string[]>([]);
 const filters=mode==='filters'||mode==='table',batch=mode==='batch'||mode==='table';
 const rows=products.filter(x=>!removed.includes(x.code)&&(!color||x.color===color)&&(x.code+x.name).toLowerCase().includes(query.trim().toLowerCase()))
  .sort((a,b)=>desc?b.count-a.count:a.count-b.count);
 const reset=()=>{setQuery('');setColor('');setSelected([])};
 const all=!!rows.length&&selected.length===rows.length;
 return <div className="wb-stack">
 <div className="wb-row">
 {filters&&<><SearchInput aria-label="筛选货号或品名" placeholder="搜索货号或品名" value={query} onChange={q=>{setQuery(q);setSelected([])}}/>
 <Select aria-label="筛选色系" value={color} onChange={e=>{setColor(e.target.value);setSelected([])}}><option value="">全部色系</option>
 {[...new Set(products.map(x=>x.color))].map(c=><option key={c}>{c}</option>)}</Select>
 <Button variant="quiet" onClick={reset}><RotateCcw size={14}/>重置</Button></>}
 <span className="secondary">共 {rows.length} 款</span>

 </div>
 {batch&&<div className="wb-row wb-batch"><span aria-live="polite">已选 {selected.length} 款</span>
 <Button variant="secondary" disabled={!selected.length} onClick={()=>{setRemoved([...removed,...selected]);setSelected([])}}>批量移除</Button>
 {!!removed.length&&<Button variant="quiet" onClick={()=>setRemoved([])}>恢复已移除</Button>}</div>}
 <table className="wb-table" aria-label="选样明细"><thead><tr>
 {batch&&<th><input type="checkbox" aria-label="全选当前结果" checked={all} disabled={!rows.length} ref={el=>{if(el)el.indeterminate=!!selected.length&&!all}}
  onChange={()=>setSelected(all?[]:rows.map(x=>x.code))}/></th>}<th>货号</th>
 {columns.map(c=><th key={c} aria-sort={c==='选样次数'?(desc?'descending':'ascending'):undefined}>
 {c==='选样次数'?<button onClick={()=>setDesc(!desc)}>{c}{desc?<ArrowDown size={14}/>:<ArrowUp size={14}/>}</button>:c}</th>)}
 </tr></thead><tbody>{rows.map(x=><tr key={x.code} data-picked={selected.includes(x.code)}>
 {batch&&<td><input type="checkbox" aria-label={'选择 '+x.code} checked={selected.includes(x.code)} onChange={()=>setSelected(toggle(selected,x.code))}/></td>}
 <td>{x.code}</td><td>{x.name}</td><td><ColorNames tags={tags.filter(t=>t.name===x.color)}/></td>
 <td>{x.count} 次</td></tr>)}</tbody></table>
 {!rows.length&&<Empty title="没有符合条件的产品"><Button variant="secondary" onClick={()=>{reset();setRemoved([])}}>显示全部</Button></Empty>}
 </div>;
}

function ConfirmDialog(){
 const [open,setOpen]=useState(false),[removed,setRemoved]=useState(false);
 return <div className="wb-row">{removed?<Badge>已移除 G0315</Badge>:
 <><span>G0315 · 人丝顺纡绉</span><Dialog title="移除这款面料？" open={open} onOpenChange={setOpen}
 trigger={<Button variant="secondary">移除面料</Button>} footer={<><Button variant="secondary" onClick={()=>setOpen(false)}>取消</Button>
 <Button variant="danger" onClick={()=>{setOpen(false);setRemoved(true)}}>确认移除</Button></>}>将从演示选样单移除 G0315，产品资料仍会保留。</Dialog></>}</div>;
}
function Toast(){
 const [notice,set]=useState<{error:boolean}|null>(null);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>set(null),4000);return()=>clearTimeout(t)},[notice]);
 return <div className="wb-row"><Button onClick={()=>set({error:false})}>模拟保存成功</Button>
 <Button variant="secondary" onClick={()=>set({error:true})}>模拟保存失败</Button>
 {notice&&<div className="wb-notice" role={notice.error?'alert':'status'}>{notice.error?'保存失败，请重试':'选样单已保存'}
 {notice.error&&<button onClick={()=>set({error:false})}>重试</button>}<button aria-label="关闭通知" onClick={()=>set(null)}><X size={16}/></button></div>}</div>;
}
function ActionMenu(){
 const [open,set]=useState(false),[pinned,pin]=useState(false),[more,show]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 function close(){set(false);root.current?.querySelector('button')?.focus()}
 useEffect(()=>{if(open)root.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus()},[open]);
 return <div className="wb-row"><div className="wb-dropdown" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))set(false)}}
 onKeyDown={e=>{if(e.key==='Escape')close();
 if(open&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const list=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitem]'));
 list[(list.indexOf(document.activeElement as HTMLButtonElement)+(e.key==='ArrowDown'?1:-1)+list.length)%list.length].focus()}}}>
 <Button variant="secondary" aria-label="更多操作" aria-expanded={open} aria-haspopup="menu" onClick={()=>set(!open)}><Ellipsis size={18}/></Button>
 {open&&<div role="menu"><button role="menuitem" onClick={()=>{pin(!pinned);close()}}>{pinned?'取消置顶':'置顶选样单'}</button>
 <button role="menuitem" onClick={()=>{show(!more);close()}}>{more?'收起详情':'展开详情'}</button></div>}</div>
 {pinned&&<Badge tone="info">已置顶</Badge>}<span>选样单 SY-026{more&&' · 江南服饰 · 4 款面料'}</span></div>;
}
function SegmentedControl(){
 const [view,set]=useState('平铺');
 return <div className="wb-stack"><div className="wb-switch" role="group" aria-label="显示方式">{['平铺','列表'].map(v=>
 <button key={v} aria-pressed={view===v} onClick={()=>set(v)}>{v}</button>)}</div>
 {view==='平铺'?<div className="wb-products" data-grid="true">{products.map(x=><div key={x.code}><img src={x.img} alt={x.code}/><span>{x.code}</span>{x.name}</div>)}</div>:
 <table className="wb-table wb-product-list" aria-label="产品列表"><thead><tr>{['缩略图','货号','品名','色系','选样次数'].map(t=><th key={t}>{t}</th>)}</tr></thead>
 <tbody>{products.map(x=><tr key={x.code}><td><img src={x.img} alt={x.code}/></td><td>{x.code}</td><td>{x.name}</td>
 <td><ColorNames tags={tags.filter(tag=>tag.name===x.color)}/></td><td>{x.count} 次</td></tr>)}</tbody></table>}</div>;
}
function StatCard(){
 const [period,set]=useState('7');
 const values=period==='7'?[18,9,68]:[74,32,249];
 return <div className="wb-stack"><Select aria-label="统计周期" value={period} onChange={e=>set(e.target.value)}><option value="7">近 7 天</option><option value="30">近 30 天</option></Select>
 <div className="wb-stats" aria-live="polite">{['选样单','选样客户','选样次数'].map((title,i)=><div key={title}>{title}<strong>{values[i]} <small>{['份','位','次'][i]}</small></strong></div>)}</div></div>;
}
function DetailGroup(){
 return <div className="wb-stack"><div className="wb-row"><strong>G0315 · 人丝顺纡绉</strong><Badge tone="success">可选样</Badge></div>
 <dl className="wb-details">{[['成分','100% 人丝'],['克重','63 gsm'],['门幅','128 cm'],['备注','—']].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>;
}
type Photo={id:number;name:string;url:string};
const initialPhotos=[a,b,detail].map((url,id)=>({id,url,name:['面料图 A','面料图 B','细节图'][id]}));
export function ImageManager({batch=false}:{batch?:boolean}){
 const [photos,set]=useState<Photo[]>(batch?[]:initialPhotos);
 const source=useRef<number|null>(null);
 const [target,mark]=useState<number|null>(null);
 function move(from:number,to:number){
  if(from<0||to<0||from>=photos.length||to>=photos.length||from===to)return;
  const ordered=[...photos];
  ordered.splice(to,0,...ordered.splice(from,1));
  update(ordered);
 }
 const urls=useRef(new Set<string>()),next=useRef(3);
 useEffect(()=>()=>{urls.current.forEach(url=>URL.revokeObjectURL(url));urls.current.clear()},[]);
 function update(list:Photo[]){
  for(const url of urls.current)if(!list.some(p=>p.url===url)){URL.revokeObjectURL(url);urls.current.delete(url)}
  set(list);
 }
 function add(files:File[]){
  update([...photos,...files.map(file=>{const url=URL.createObjectURL(file);urls.current.add(url);return {id:next.current++,name:file.name,url}})]);
 }
 return <div className="wb-stack wb-files">
 {batch&&<ImageUploadField label="批量选择图片" multiple prompt="点击选择或拖入多张图片" onSelect={add}/>}
 <div className="wb-row"><span aria-live="polite">共 {photos.length} 张</span>
 {batch?<Button variant="quiet" disabled={!photos.length} onClick={()=>update([])}>清空图片</Button>:
 <Button variant="quiet" onClick={()=>update(initialPhotos)}>恢复默认图片</Button>}</div>
 <div className="wb-gallery">{photos.map((photo,i)=><div key={photo.id} draggable={!batch} data-target={target===i}
  onDragStart={e=>{if(batch)return;source.current=i;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',photo.name)}}
  onDragOver={e=>{if(source.current===null)return;e.preventDefault();e.dataTransfer.dropEffect='move';mark(i)}}
  onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))mark(null)}}
  onDrop={e=>{if(source.current===null)return;e.preventDefault();move(source.current,i);source.current=null;mark(null)}}
  onDragEnd={()=>{source.current=null;mark(null)}}>
 {!batch&&<button className="wb-grip" aria-label={'调整顺序 '+photo.name} title="拖动排序，也可用左右方向键"
  onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(i,i+(e.key==='ArrowLeft'?-1:1))}}}><GripVertical size={16}/>{i+1}</button>}
 <img draggable={batch} src={photo.url} alt={photo.name}/><div title={photo.name}>{photo.name}</div>
 <div className="wb-row">{!batch&&i===0&&<Badge tone="info">主图</Badge>}
 <Tooltip text="移除图片"><IconButton variant="quiet" label={'移除 '+photo.name} onClick={()=>update(photos.filter(x=>x!==photo))}><Trash2 size={16}/></IconButton></Tooltip></div></div>)}</div>
 </div>;
}
export const workbenchExamples:Record<string,[string,ReactNode,string]>={
 PatternPreview:['使用演示素材查看大图，支持缩放、还原与前后切换。',<PatternPreview/>,'<PatternPreview />  // 演示组合：Dialog + 可滚动图片 + 缩放控制'],
 FabricSearchSelect:['输入 F002 或品名，点击匹配项查看规格。',<FabricChoice/>,'<FabricSearchSelect apiFetch={apiFetch} fabric={fabric} onSelect={setFabric}/>'],
 TagMultiSelect:['输入新题材后按回车添加。最多选 10 项，自定义标签在当前标签页暂存。',<TagMultiSelect/>,'<TagMultiSelect />  // 题材按钮使用 aria-pressed 表示选中'],
 ColorFilter:['点击色块选色并输入名称，添加后自动选中。最多选 10 项，自定义颜色在当前标签页暂存。',<DemoColors/>,'<ColorFilter options={colors} selected={ids} onChange={setIds} custom={drafts} onCustom={setDrafts} ariaLabel="花型色系" />'],
 DataTable:['按选样次数排序。筛选和批量移除可组合使用。',<DataTable/>,'<DataTable />'],
 FilterBar:['组合搜索货号、品名和色系。重置后恢复所有结果。',<DataTable mode="filters"/>,'<DataTable mode="filters" />'],
 BatchActions:['支持逐条勾选、全选、部分选中和恢复本次移除的产品。',<DataTable mode="batch"/>,'<DataTable mode="batch" />'],
 ConfirmDialog:['取消或按 Esc 保留原内容，确认后直接移除。',<ConfirmDialog/>,'<ConfirmDialog />'],
 Toast:['消息在 4 秒后关闭。失败时可立即重试。',<Toast/>,'<Toast />'],
 ActionMenu:['点击或使用上下方向键选操作，Esc 关闭。',<ActionMenu/>,'<ActionMenu />'],
 SegmentedControl:['同一批产品切换平铺和列表视图。',<SegmentedControl/>,'<SegmentedControl />'],
 StatCard:['切换统计周期，对比选样单、客户和选样次数。数值为演示数据。',<StatCard/>,'<StatCard />'],
 DetailGroup:['按名称与数值对齐展示面料规格，缺失项用短横线表示。',<DetailGroup/>,'<DetailGroup />'],
 ImageManager:['拖动图片排序，或聚焦序号后按左右方向键。第一张为主图。',<ImageManager/>,'<ImageManager />'],
};
