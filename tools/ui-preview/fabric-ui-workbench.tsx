import {RowActions} from '../../src/components/ui/fabric/RowActions';
import {ActionMenu,RadioGroup,Disclosure,DetailGroup,TagMultiSelect,DataTable,FilterBar,BatchActions,SegmentedControl,StatCard,ImageManager} from '../../src/components/ui/fabric/Workspace';
import {TOPIC_PRESETS} from '../../src/components/product-master-v2/topicCatalog';
import {ColorFilter,Swatch} from '../../src/components/product-master-v2/ColorFilter';
import React,{useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowDown,ArrowUp,GripVertical,Trash2,Check,Expand,Minus,Plus,RotateCcw,X} from 'lucide-react';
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
function DemoColors(){
 const [selected,setSelected]=useState(['蓝色']);
 return <div style={{width:'100%',maxWidth:660}}><ColorFilter tagLayout options={tags} selected={selected}
  onChange={setSelected} ariaLabel="色系"/></div>;
}
function TagDemo({color=false}:{color?:boolean}){
 const preset:string[]=color?tags.map(t=>t.name):[...TOPIC_PRESETS];
 const key='fabric-ui:fields:'+(color?'颜色':'题材');
 const [custom,setCustom]=useState<CustomTag[]>(()=>{
  try{
   const saved=JSON.parse(sessionStorage.getItem(key)||'[]');
   return saved.filter((t:CustomTag)=>typeof t?.name==='string'&&t.name.trim()&&!preset.includes(t.name)&&(!color||/^#[0-9a-f]{6}$/i.test(t.swatch??'')));
  }catch{return []}
 });
 const [values,set]=useState<string[]>(color?['蓝色','绿色']:preset.slice(0,2));
 const [notice,tell]=useState('');
 function save(next:CustomTag[]){
  setCustom(next);
  try{sessionStorage.setItem(key,JSON.stringify(next))}catch{tell('浏览器无法暂存，切换页面后自定义项将清空')}
 }
 const options:CustomTag[]=[...preset.map(name=>({name})),...custom];
 return <><TagMultiSelect field={color?'color':'topic'} label={color?'花型色系':'题材标签'} items={options.map(t=>({
  name:t.name,selected:values.includes(t.name),removable:!preset.includes(t.name),icon:color?<Swatch {...t}/>:undefined
 }))} onToggle={(text,swatch)=>{
  if(!options.some(t=>t.name===text))save([...custom,{name:text,swatch}]);
  set(toggle(values,text));return true;
 }} onRemove={name=>{save(custom.filter(t=>t.name!==name));set(values.filter(v=>v!==name));}} onClear={()=>set([])}/>
 {notice&&<span role="status">{notice}</span>}</>;
}

const columns=['品名','色系','选样次数'];
type Mode='table'|'filters'|'batch';
function TableDemo({mode='table'}:{mode?:Mode}){
 const [query,setQuery]=useState(''),[color,setColor]=useState('');
 const [desc,setDesc]=useState(true),[selected,setSelected]=useState<string[]>(mode==='batch'?['G0315','G0393']:[]);
 const [removed,setRemoved]=useState<string[]>([]);
 const filters=mode==='filters'||mode==='table',batch=mode==='batch'||mode==='table';
 const rows=products.filter(x=>!removed.includes(x.code)&&(!color||x.color===color)&&(x.code+x.name).toLowerCase().includes(query.trim().toLowerCase()))
  .sort((a,b)=>desc?b.count-a.count:a.count-b.count);
 const reset=()=>{setQuery('');setColor('');setSelected([])};
 const all=!!rows.length&&selected.length===rows.length;
 return <div className="wb-stack">
 <FilterBar className="wb-row">
 {filters&&<><SearchInput aria-label="筛选货号或品名" placeholder="搜索货号或品名" value={query} onChange={q=>{setQuery(q);setSelected([])}}/>
 <Select aria-label="筛选色系" value={color} onChange={e=>{setColor(e.target.value);setSelected([])}}><option value="">全部色系</option>
 {[...new Set(products.map(x=>x.color))].map(c=><option key={c}>{c}</option>)}</Select>
 <Button variant="quiet" onClick={reset}><RotateCcw size={14}/>重置</Button></>}
 <span className="secondary">共 {rows.length} 款</span>

 </FilterBar>
 {batch&&<BatchActions className="wb-row wb-batch"><span aria-live="polite">已选 {selected.length} 款</span>
 <Button variant="secondary" disabled={!selected.length} onClick={()=>{setRemoved([...removed,...selected]);setSelected([])}}>批量移除</Button>
 {!!removed.length&&<Button variant="quiet" onClick={()=>setRemoved([])}>恢复已移除</Button>}</BatchActions>}
 <DataTable className="wb-table" aria-label="选样明细"><thead><tr>
 {batch&&<th><input type="checkbox" aria-label="全选当前结果" checked={all} disabled={!rows.length} ref={el=>{if(el)el.indeterminate=!!selected.length&&!all}}
  onChange={()=>setSelected(all?[]:rows.map(x=>x.code))}/></th>}<th>货号</th>
 {columns.map(c=><th key={c} aria-sort={c==='选样次数'?(desc?'descending':'ascending'):undefined}>
 {c==='选样次数'?<button onClick={()=>setDesc(!desc)}>{c}{desc?<ArrowDown size={14}/>:<ArrowUp size={14}/>}</button>:c}</th>)}
 </tr></thead><tbody>{rows.map(x=><tr key={x.code} data-picked={selected.includes(x.code)}>
 {batch&&<td><input type="checkbox" aria-label={'选择 '+x.code} checked={selected.includes(x.code)} onChange={()=>setSelected(toggle(selected,x.code))}/></td>}
 <td>{x.code}</td><td>{x.name}</td><td><ColorNames tags={tags.filter(t=>t.name===x.color)}/></td>
 <td>{x.count} 次</td></tr>)}</tbody></DataTable>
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
function RowActionsDemo(){
 const [notice,setNotice]=useState('');
 const [limited,setLimited]=useState(false);
 const rows=[
  ['单据列表','大货码单 XS-026',['预览','编辑'],limited?['复制为新单']:['复制为新单','删除']],
  ['客户选样','选样单 SY-026',['导出','删除'],[]],
  ['客户档案','江南服饰',['详情','编辑','删除'],[]],
  ['面料库','F002 · 人丝顺纡绉',['编辑','删除'],[]],
  ['产品库','G0315-1 · 水漾蓝',['看图','换装','编辑','分享','删除'],[]]
 ] as const;
 return <div className="wb-row-actions">
  <div className="wb-row"><SegmentedControl label="操作状态" value={limited?'limited':'normal'}
   items={[{label:'常规',value:'normal'},{label:'存在引用',value:'limited'}]}
   onChange={v=>{setLimited(v==='limited');setNotice('')}}/></div>
  <DataTable className="wb-table"><thead><tr><th>模块</th><th>记录</th><th>操作</th></tr></thead>
   <tbody>{rows.map(([module,record,actions,more])=>{
    const item=<T extends string,>(label:T)=>({label,danger:label==='删除',onSelect:()=>setNotice(
     label==='查看删除限制'?'该产品已有开单记录，不能删除。':record+' · '+(label==='删除'?'删除前需确认':label)
    )});
    return <tr key={module}><td>{module}</td><td>{record}</td><td>
     <RowActions label={module} actions={actions.map(label=>({...item(limited&&module==='产品库'&&label==='删除'?'查看删除限制':label),label,
      ariaLabel:limited&&module==='产品库'&&label==='删除'?'查看删除限制':undefined,tooltip:limited&&module==='产品库'&&label==='删除'?'查看删除限制':undefined,
      disabledReason:limited&&module==='面料库'&&label==='删除'?'已有产品引用，不能删除':undefined
     }))} more={more.map(label=>({...item(label),icon:label}))}/>
    </td></tr>;
   })}</tbody></DataTable>
   <small role="status">{notice||'点击操作可查看反馈，示例不会修改数据。'}</small>
 </div>;
}
function MenuDemo(){
 const [pinned,pin]=useState(false),[more,show]=useState(false);
 return <div className="wb-row"><ActionMenu actions={[
  {label:pinned?'取消置顶':'置顶选样单',onSelect:()=>pin(!pinned)},
  {label:more?'收起详情':'展开详情',onSelect:()=>show(!more)}
 ]}/>
 {pinned&&<Badge tone="info">已置顶</Badge>}<span>选样单 SY-026{more&&' · 江南服饰 · 4 款面料'}</span></div>;
}
function ViewDemo(){
 const [view,set]=useState('平铺');
 return <div className="wb-stack"><SegmentedControl label="显示方式" items={['平铺','列表'].map(value=>({value,label:value}))} value={view} onChange={set}/>
 {view==='平铺'?<div className="wb-products" data-grid="true">{products.map(x=><div key={x.code}><img src={x.img} alt={x.code}/><span>{x.code}</span>{x.name}</div>)}</div>:
 <DataTable className="wb-table wb-product-list" aria-label="产品列表"><thead><tr>{['缩略图','货号','品名','色系','选样次数'].map(t=><th key={t}>{t}</th>)}</tr></thead>
 <tbody>{products.map(x=><tr key={x.code}><td><img src={x.img} alt={x.code}/></td><td>{x.code}</td><td>{x.name}</td>
 <td><ColorNames tags={tags.filter(tag=>tag.name===x.color)}/></td><td>{x.count} 次</td></tr>)}</tbody></DataTable>}</div>;
}
function StatDemo(){
 const [period,set]=useState('7');
 const values=period==='7'?[18,9,68]:[74,32,249];
 return <div className="wb-stack"><Select aria-label="统计周期" value={period} onChange={e=>set(e.target.value)}><option value="7">近 7 天</option><option value="30">近 30 天</option></Select>
 <div className="wb-stats" aria-live="polite">{['选样单','选样客户','选样次数'].map((title,i)=><StatCard key={title}>{title}<strong>{values[i]} <small>{['份','位','次'][i]}</small></strong></StatCard>)}</div></div>;
}
function RadioDemo(){
 const [choice,setChoice]=useState('existing');
 return <RadioGroup label="客户关联方式" value={choice} onChange={setChoice} options={[
  {label:'关联已有客户',value:'existing'},{label:'新建客户',value:'new'},{label:'暂不关联',value:'skip',disabled:true}
 ]}/>;
}
function DisclosureDemo(){
 return <Disclosure summary="已选作品（2 款）">
  <div className="wb-stack">{[[a,'G0315-1','人丝顺纡绉'],[b,'G0626-2','真丝双绉']].map(([url,code,name])=>
   <div key={code} className="wb-row"><img src={url} width={48} height={60} className="sampling-preview-image" alt={name}/><strong>{code}</strong>{name}</div>)}</div>
 </Disclosure>;
}
function DetailDemo(){
 const [extended,setExtended]=useState(false);
 return <DetailGroup title="G0315 · 人丝顺纡绉"
  extra={<Button variant="quiet" aria-pressed={extended} onClick={()=>setExtended(!extended)}>{extended?'恢复空备注':'查看长备注'}</Button>}
  items={[{label:'成分',value:'100% 人丝'},{label:'克重',value:'63 gsm'},{label:'门幅',value:'128 cm'},
   {label:'备注',value:extended?'春夏连衣裙用料，需同时确认自然光下的透感、垂坠效果和印花比例。寄样时请将同花型的其他配色一并附上。':null}]}/>;
}
type Photo={id:number;name:string;url:string};
const initialPhotos=[a,b,detail].map((url,id)=>({id,url,name:['面料图 A','面料图 B','细节图'][id]}));
export function ImageDemo({batch=false}:{batch?:boolean}){
 const [photos,set]=useState<Photo[]>(batch?[]:initialPhotos);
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
 <div className="wb-gallery"><ImageManager ids={photos.map(p=>p.id)} disabled={batch} onMove={move}>{(_,i,{drag,drop,moveKey})=>{
 const photo=photos[i];return <div {...drag} {...drop}>
 {!batch&&<button className="wb-grip" aria-label={'调整顺序 '+photo.name} title="拖动排序，也可用左右方向键"
  onKeyDown={moveKey}><GripVertical size={16}/>{i+1}</button>}
 <img draggable={batch} src={photo.url} alt={photo.name}/><div title={photo.name}>{photo.name}</div>
 <div className="wb-row">{!batch&&i===0&&<Badge tone="info">主图</Badge>}
 <Tooltip text="移除图片"><IconButton variant="quiet" label={'移除 '+photo.name} onClick={()=>update(photos.filter(x=>x!==photo))}><Trash2 size={16}/></IconButton></Tooltip></div></div>;}}</ImageManager></div>
 </div>;
}
export const workbenchExamples:Record<string,[string,ReactNode,string]>={
 PatternPreview:['使用演示素材查看大图，支持缩放、还原与前后切换。',<PatternPreview/>,'<PatternPreview />  // 演示组合：Dialog + 可滚动图片 + 缩放控制'],
 FabricSearchSelect:['输入 F002 或品名，点击匹配项查看规格。',<FabricChoice/>,'<FabricSearchSelect apiFetch={apiFetch} fabric={fabric} onSelect={setFabric}/>'],
 TagMultiSelect:['每组最多选 10 项。输入名称后按回车添加，点击色块可取色。自定义项在当前标签页暂存。',<div style={{display:'grid',gap:24,width:'100%',maxWidth:660}}><TagDemo/><TagDemo color/></div>,'<TagMultiSelect field="color" label="花型色系" items={tags} onToggle={toggleTag} />'],
 ColorFilter:['与花型色系共用标签多选。筛选只选择已有颜色，清空后恢复全部。',<DemoColors/>,'<ColorFilter tagLayout options={colors} selected={ids} onChange={setIds} ariaLabel="色系" />'],
 DataTable:['按选样次数排序。筛选和批量移除可组合使用。',<TableDemo/>,'<DataTable />'],
 FilterBar:['组合搜索货号、品名和色系。重置后恢复所有结果。',<TableDemo mode="filters"/>,'<FilterBar as="form" onSubmit={apply}>{fields}</FilterBar>'],
 BatchActions:['支持逐条勾选、全选、部分选中和恢复本次移除的产品。',<TableDemo mode="batch"/>,'<BatchActions>{actions}</BatchActions>'],
 ConfirmDialog:['取消或按 Esc 保留原内容，确认后直接移除。',<ConfirmDialog/>,'<ConfirmDialog />'],
 Toast:['消息在 4 秒后关闭。失败时可立即重试。',<Toast/>,'<Toast />'],
 RowActions:['常用操作使用无边框图标按钮，悬停或键盘聚焦查看名称。低频操作至少两项才收进更多；单一动作直接展示图标。切换到「存在引用」可查看删除限制。',<RowActionsDemo/>,'<RowActions label="单据列表" actions={primary} more={secondary} />'],
 ActionMenu:['点击或使用上下方向键选操作，Esc 关闭。',<MenuDemo/>,'<ActionMenu actions={actions} />'],
 SegmentedControl:['同一批产品切换平铺和列表视图。',<ViewDemo/>,'<SegmentedControl label="视图" items={views} value={view} onChange={setView}/>'],
 StatCard:['切换统计周期，对比选样单、客户和选样次数。数值为演示数据。',<StatDemo/>,'<StatCard />'],
 RadioGroup:['点击文字或用方向键切换，禁用项不可选。',<RadioDemo/>,'import { RadioGroup } from "@/src/components/ui/fabric/Workspace";\n<RadioGroup label="客户关联方式" value={value} onChange={setValue} options={options}/>'],
 Disclosure:['点击标题或按 Enter、空格键展开和收起作品。',<DisclosureDemo/>,'import { Disclosure } from "@/src/components/ui/fabric/Workspace";\n<Disclosure summary="已选作品">{works}</Disclosure>'],
 DetailGroup:['切换空备注和长备注，核对缺失值与换行对齐。',<DetailDemo/>,'import { DetailGroup } from "@/src/components/ui/fabric/Workspace";\n<DetailGroup title="面料规格" items={[{label:"门幅",value:"128 cm"}]}/>'],
 ImageManager:['拖动图片排序，或聚焦序号后按左右方向键。第一张为主图。',<ImageDemo/>,'<ImageManager ids={ids} onMove={move}>{renderImage}</ImageManager>'],
};
