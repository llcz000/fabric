import {CustomerPicker} from '../../src/components/ui/fabric/Workspace';
import {templates} from './workspace-templates.mjs';
import React,{useEffect,useState,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowRight,Check,ChevronRight,ClipboardList,Code2,Download,Eye,Info,Layers3,LayoutGrid,MousePointer2,PanelRight,Palette,Plus,SlidersHorizontal,SquarePen,Trash2,UserRound,UsersRound} from 'lucide-react';
import {Button,IconButton,Input,Textarea,FormField,SearchInput,Checkbox,Select,DateRangePicker,Tabs,Dialog,Drawer,Tooltip,Pagination,Badge,Empty,Skeleton} from '../../src/components/ui/fabric';
import {workbenchExamples} from './fabric-ui-workbench';
import {Images,ImagePlus,ScanSearch,Table2,Bell,PanelsTopLeft} from 'lucide-react';
import {mediaExamples} from './fabric-ui-media';
import './fabric-ui.css';

import {normalize,revision,effective,approvedVersion} from './fabric-ui-reviews.mjs';
import {catalog} from './fabric-ui-catalog.mjs';
const icons:Record<string,typeof Palette>={Images,ImagePlus,ScanSearch,Table2,Bell,PanelsTopLeft,MousePointer2,SlidersHorizontal,PanelRight,Layers3,UsersRound,Palette};
const sections=catalog.map(group=>({...group,icon:icons[group.icon]}));
const groups:Record<string,string>={p0:'P0 · 业务选择与列表',p1:'P1 · 操作与展示',component:'基础组件',project:'业务组件',example:'业务示例',tokens:'基础样式'};
const items=sections.flatMap(s=>s.items);
const tones=['neutral','info','success','warning','danger'] as const;
const clients=[['江南服饰','林女士','杭州'],['梧桐制衣','周先生','苏州'],['青禾设计','陈女士','上海'],['南风女装','许女士','绍兴']];
const keys=['primary','hover','selected','border','ink','muted','danger','line','bg','linen','leaf','ochre','radius','height','ring'];
const swatches:Record<string,string>={primary:'桑葚红 · 主操作',hover:'紫檀 · 悬停',selected:'藕粉 · 选中',border:'砂砾 · 边框',ink:'墨褐 · 正文',muted:'茶灰 · 辅文',danger:'朱砂 · 警示',line:'浅驼 · 分隔',bg:'蚕丝白 · 卡片',linen:'暖麻白 · 底色',leaf:'叶绿 · 完成',ochre:'花蕊金 · 点缀',radius:'圆角',height:'控件高度',ring:'聚焦外晕'};
const storageKey='fabric-ui:desktop:0.1';
type Review={state:string;note:string;version:number};
type Book=Record<string,Review>;
const isMist=()=>location.hash.startsWith('#mist-');
const activeId=()=>location.hash.slice(isMist()?6:1);
const mistColors:Record<string,string>={
 nav:'浅灰蓝 · 导航',bg:'纯白 · 主视图',primary:'深海蓝 · 主操作',hover:'深蓝 · 悬停',
 selected:'雾蓝 · 选中',linen:'浅雾蓝 · 辅助底色',page:'主视图', 'table-head':'表头底色','row-hover':'行悬停',ink:'深蓝灰 · 正文',muted:'灰蓝 · 辅文',
 border:'浅蓝灰 · 边框',line:'淡灰蓝 · 分隔',
};
const online=location.protocol==='http:';
const initial=():Book=>{try{return normalize(JSON.parse(localStorage.getItem(storageKey)||'{}')) as Book}catch{return {}}};
async function request(payload:unknown){
 const response=await fetch('/reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive:payload!==null&&JSON.stringify(payload).length<15000,signal:AbortSignal.timeout(6000)});
 if(!response.ok)throw Error(response.status===409?'其他页面已更新，请先导出再刷新':'项目保存失败，请先导出记录');
 return response.json();
}
function Gallery(){
 const [mist,setMist]=useState(isMist);
 const palette=mist?{...swatches,...mistColors}:swatches;
 const tokenKeys=mist?[...Object.keys(mistColors),...keys.filter(k=>!(k in mistColors))]:keys;
 const [page,setPage]=useState(()=>Math.max(0,sections.findIndex(s=>s.items.some(([id])=>id===activeId())))),[query,setQuery]=useState(''),[book,setBook]=useState(initial);
 const [panel,setPanel]=useState(false),[message,setMessage]=useState(''),[volatile,setVolatile]=useState(false);
 const [selected,setSelected]=useState(''),[filter,setFilter]=useState(''),[candidate,setCandidate]=useState('');
 const [open,setOpen]=useState(''),[busy,setBusy]=useState(false),[tab,setTab]=useState('active');
 const [value,setValue]=useState(''),[search,setSearch]=useState(''),[name,setName]=useState(''),[fabric,setFabric]=useState('默认排序');
 const [dates,setDates]=useState<[string,string]>(['','']),[offset,setOffset]=useState(0);
 const [checked,setChecked]=useState(false),[note,setNote]=useState(''),[draft,setDraft]=useState(''),[drawerValue,setDrawerValue]=useState('全部'),[pending,setPending]=useState('');
 const [code,setCode]=useState(''),[review,setReview]=useState('');
 const section=sections[page];
 useEffect(()=>{document.querySelector('aside nav [aria-current]')?.scrollIntoView({block:'nearest'})},[page]);
 const [sync,setSync]=useState(online?'正在读取验收记录':'离线 · 仅存浏览器');
 const seq=React.useRef<Record<string,number>>({});
 const queue=React.useRef(Promise.resolve());
 const savingCount=React.useRef(0);
 const blocked=React.useRef(false);
 function cache(value:Book){
  try{localStorage.setItem(storageKey,JSON.stringify(value));setVolatile(false)}catch{setVolatile(true)}
 }
 useEffect(()=>{
  if(!online)return;
  request({action:'open',legacy:book}).then(data=>{
   const saved=normalize(data) as Book;
   for(const id of Object.keys(saved))seq.current[id]=data[id].seq;
   setBook(saved);cache(saved);setSync('已保存到本机项目');
  }).catch(()=>{blocked.current=true;setSync('项目不可用，请刷新后验收')});
 },[]);
 const status=(id:string)=>effective(book,id);
 const reviewed=items.filter(([id])=>['通过','需调整'].includes(status(id)));
 const rechecks=items.filter(([id])=>status(id)==='修改后待复验').length;
 const accepted=reviewed.filter(([id])=>status(id)==='通过').length;
 const matches=items.filter(([id,title])=>(id+title+(id==='ImageUploadField'?'批量上传 多图上传 单图上传 BatchUpload':'')).toLowerCase().includes(query.trim().toLowerCase()));
 useEffect(()=>{if(!message)return;const t=setTimeout(()=>setMessage(''),2100);return()=>clearTimeout(t)},[message]);
 function update(id:string,patch:Partial<Review>){
   if(blocked.current)return;
   const previous=book[id]??{state:status(id)==='通过'?'通过':'',note:'',version:approvedVersion(id)??1};
   const record={...previous,...patch,version:patch.state===undefined?previous.version:revision(id)};
   const next={...book,[id]:record};
   setBook(next);cache(next);
   if(!online||blocked.current)return;
   savingCount.current++;setSync('正在保存');
   queue.current=queue.current.then(async()=>{
    if(blocked.current)return;
    const result=await request({id,record,seq:seq.current[id]??0});
    seq.current[id]=result.seq;
    if(--savingCount.current===0)setSync('已保存到本机项目');
   }).catch(error=>{
    blocked.current=true;
    setSync(error.message.includes('其他页面')?error.message:'项目保存失败，请先导出记录');
   });
 }
 useEffect(()=>{
   const jump=()=>{
     const key=activeId();
     document.documentElement.toggleAttribute('data-mist',isMist());
     document.documentElement.toggleAttribute('data-fu-warm',!isMist());
     setMist(isMist());
     const id=key==='BatchUpload'?'ImageUploadField':key==='ColumnPicker'?'DataTable':key;
     const index=sections.findIndex(s=>s.items.some(item=>item[0]===id));
     if(index>=0)visit(index,id);
   };
   jump();
   window.addEventListener('hashchange',jump);
   return ()=>window.removeEventListener('hashchange',jump);
 },[]);
 function visit(index:number,id?:string){
   history.replaceState(null,'',(isMist()?'#mist-':'#')+(id||sections[index].items[0][0]));
   setPage(index);setQuery('');setCode('');setReview('');setPanel(false);
   requestAnimationFrame(()=>{window.scrollTo(0,0);if(id)document.getElementById(id)?.scrollIntoView({block:'start'})});
 }
 function download(){
   const blob=new Blob(['\ufeffFabric UI 0.6 · 桌面验收\n\n'+items.map(([id,t])=>t+' / '+id+' v'+revision(id)+'　'+(status(id))+'\n'+(book[id]?.note||'')).join('\n\n')],{type:'text/plain;charset=utf-8'});
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Fabric-UI-桌面验收.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 function row(...children:ReactNode[]){return <div className="row">{React.Children.toArray(children)}</div>}
 function save(){setBusy(true);setTimeout(()=>{setBusy(false);setMessage('保存成功 · 仅供演示')},1000)}
 const actions=[['预览',Eye],['编辑',SquarePen],['删除',Trash2]] as const;
 const list=clients.filter(c=>c.join('').includes(filter.trim()));
 const examples:Record<string,[string,ReactNode,string]>={
  ...mediaExamples,
  ...workbenchExamples,
  Button:['主要操作、辅助操作和不可撤销的操作使用不同层级。',<>
    {row(<Button loading={busy} onClick={save}>{busy?'保存中':'保存'}</Button>,<Button variant="secondary" onClick={()=>setMessage('已取消')}>取消</Button>,<Button variant="quiet" onClick={()=>setMessage('已刷新示例')}>刷新</Button>,<Button variant="danger" onClick={()=>setMessage('演示操作，未删除数据')}>删除</Button>)}
    {row(<Button onClick={()=>visit(sections.findIndex(s=>s.kind==='example'))}><Plus size={17}/>选择客户</Button>,<Button variant="secondary" onClick={download}><Download size={16}/>导出清单</Button>,<Button disabled>不可用</Button>,<Button loading>提交中</Button>)}
    </>,'<Button onClick={save}>保存</Button>\n<Button variant="secondary">取消</Button>\n<Button variant="danger">删除</Button>'],
  IconButton:['适用于表格行操作。悬停或键盘聚焦时显示名称。',row(...actions.map(([label,Icon])=><Tooltip key={label} text={label}><IconButton label={label} onClick={()=>setMessage(label+' · 仅供演示')}><Icon size={17}/></IconButton></Tooltip>),<IconButton label="新增" disabled><Plus size={17}/></IconButton>),'<IconButton label="编辑"><SquarePen size={17}/></IconButton>'],
  Tooltip:['悬停或聚焦信息按钮，按 Esc 收起提示。',row('选样次数',<Tooltip text="同一客户在不同选样单中选中同一配色，分别计次。"><IconButton variant="quiet" label="查看统计规则"><Info size={17}/></IconButton></Tooltip>),'<Tooltip text="统计规则"><IconButton label="说明"><Info/></IconButton></Tooltip>'],
  Input:['对照普通、只读与禁用状态。',<div className="columns"><Input aria-label="货号" placeholder="输入货号" value={value} onChange={e=>setValue(e.target.value)}/><Input aria-label="只读货号" readOnly value="G0315 · 只读"/><Input aria-label="禁用货号" value="暂不可编辑" disabled/></div>,'<Input aria-label="货号" placeholder="输入货号" />'],
  SearchInput:['输入品名或货号，点击清空后焦点留在输入框。',<><SearchInput aria-label="搜索面料" placeholder="搜索货号或品名" value={search} onChange={setSearch}/><div className="suggest" aria-live="polite">{['G0315 · 人丝顺纡绉','G0393 · 人丝顺纡绉','G0909 · 人丝乔其'].filter(s=>s.toLowerCase().includes(search.trim().toLowerCase())).join('　 /　 ')||'没有匹配的面料'}</div></>,'<SearchInput aria-label="搜索面料" value={text} onChange={setText}/>'],
  Select:['单选菜单沿用系统键盘操作。',row(<Select style={{width:200}} aria-label="排序" value={fabric} onChange={e=>setFabric(e.target.value)}><option>默认排序</option><option>按品名排序</option></Select>,<span className="secondary">当前 · {fabric}</span>),'<Select aria-label="排序"><option>默认排序</option><option>按品名排序</option></Select>'],
  Checkbox:['点击文字也可以勾选。',row(<Checkbox checked={checked} onChange={e=>setChecked(e.target.checked)}>只看已选</Checkbox>,<Checkbox defaultChecked>有货</Checkbox>,<Checkbox disabled>已停用</Checkbox>),'<Checkbox defaultChecked>有货</Checkbox>'],
  Textarea:['限制字数，支持换行。',<><Textarea aria-label="备注" maxLength={80} placeholder="输入选样备注" value={note} onChange={e=>setNote(e.target.value)}/><small>{note.length} / 80</small></>,'<Textarea aria-label="备注" maxLength={80}/>'],
  FormField:['输入客户名称，错误提示会随内容修正。',<FormField required label="客户名称" hint="使用客户档案中的名称" error={name.trim()?'':'请填写客户名称'}>{p=><Input {...p} value={name} onChange={e=>setName(e.target.value)}/>}</FormField>,'<FormField label="客户名称" required>{props => <Input {...props}/>}</FormField>'],
  DateRangePicker:['在同一个日历里依次点选起止日期。可跨月，选同一天两次可查询单日。',row(<DateRangePicker value={dates} onChange={setDates}/>),'<DateRangePicker value={dates} onChange={setDates}/>'],
  Dialog:['确认后更新示例，取消或按 Esc 放弃修改。',row(<Dialog open={open==='dialog'} onOpenChange={v=>{setOpen(v?'dialog':'');setDraft(note)}} title="编辑选样备注" trigger={<Button><SquarePen size={16}/>编辑备注</Button>} footer={<><Button variant="secondary" onClick={()=>setOpen('')}>取消</Button><Button onClick={()=>{setNote(draft);setOpen('')}}>保存备注</Button></>}><Textarea aria-label="选样备注" maxLength={80} value={draft} onChange={e=>setDraft(e.target.value)}/></Dialog>,<span className="secondary">{note||'暂无备注'}</span>),'<Dialog open={open} onOpenChange={setOpen} title="编辑" trigger={<Button>编辑</Button>}>…</Dialog>'],
  Drawer:['从右侧展开，应用后才更改筛选。',row(<Drawer title="筛选面料" open={open==='drawer'} onOpenChange={v=>{setOpen(v?'drawer':'');setPending(drawerValue)}} trigger={<Button variant="secondary"><SlidersHorizontal size={16}/>筛选面料</Button>} footer={<><Button variant="secondary" onClick={()=>setOpen('')}>取消</Button><Button onClick={()=>{setDrawerValue(pending);setOpen('')}}>应用筛选</Button></>}><FormField label="面料品名">{p=><Select {...p} value={pending} onChange={e=>setPending(e.target.value)}><option>全部</option><option>人丝顺纡绉</option><option>人丝乔其</option></Select>}</FormField></Drawer>,drawerValue),'<Drawer open={open} onOpenChange={setOpen} title="筛选" trigger={<Button>筛选</Button>}>…</Drawer>'],
  Tabs:['方向键切换，Home / End 跳到首尾。',<Tabs label="选样状态" value={tab} onChange={setTab} items={[{id:'active',label:'选样单',panel:'当前选样单 · 12 份'},{id:'pending',label:'小程序待办',panel:'待处理 · 3 份'}]}/>,'<Tabs label="选样状态" items={items} value={tab} onChange={setTab}/>'],
  Pagination:['列表顶部和底部都可以翻页或跳转，两处显示同一页。',
    <Pagination label="选样单分页" page={{offset,limit:5,total:149}} onPage={setOffset} summary={'共 149 条 · 当前 '+(offset+1)+'–'+Math.min(offset+5,149)+' 条'}>
      <table className="order-sample" aria-label="选样单示例">
        <thead><tr><th>选样单号</th><th>客户</th><th>联系人</th><th>配色数</th></tr></thead>
        <tbody>{Array.from({length:Math.min(5,149-offset)},(_,i)=>{
          const index=offset+i,[company,contact]=clients[index%clients.length];
          return <tr key={index}><td>#{149-index}</td><td>{company}</td><td>{contact}</td><td>{index%13+2}</td></tr>;
        })}</tbody>
      </table>
    </Pagination>,'<Pagination label="分页" page={page} onPage={setOffset} summary="共 149 条">\\n  <Table />\\n</Pagination>'],
  Badge:['状态同时使用文字和颜色。',row(...tones.map((t,i)=><Badge key={t} tone={t}>{['草稿','选样中','已完成','待确认','已失效'][i]}</Badge>)),'<Badge tone="success">已完成</Badge>'],
  Empty:['没有搜索结果时提供可执行的下一步。',<Empty title="未找到匹配的客户"><Button variant="secondary" onClick={()=>visit(sections.findIndex(s=>s.kind==='example'))}>重新选择客户</Button></Empty>,'<Empty title="暂无选样单"/>'],
  Skeleton:['等待数据时预留图文位置。',row(<Skeleton width={64} height={64}/>,<div className="lines"><Skeleton width={192}/><Skeleton width={126} height={12}/></div>),'<Skeleton width={192} height={16}/>'],
  CustomerPicker:['模拟客户资料。可搜索、整行点选、取消或确认，不连接业务系统。',<>
    <div className="customer"><span className="face"><UserRound size={22}/></span><div><strong>{selected||'尚未选择客户'}</strong><p>{selected?clients.find(c=>c[0]===selected)?.slice(1).join(' · '):'选择后查看联系人和所在城市'}</p></div>
    <CustomerPicker trigger={<Button>{selected?'更换客户':'选择客户'}<ChevronRight size={16}/></Button>} open={open==='client'} onOpenChange={v=>{setOpen(v?'client':'');setFilter('');setCandidate(selected)}} query={filter} onQueryChange={setFilter} selectedId={candidate} onSelect={setCandidate} rows={list.map(([n,c,city])=>({id:n,name:n,detail:c+' · '+city}))} onConfirm={()=>{setSelected(candidate);setOpen('')}}/>
</div>{selected&&<Button variant="quiet" onClick={()=>setSelected('')}>清除选择</Button>}</>,'<CustomerPicker rows={rows} selectedId={candidate} onSelect={setCandidate} onConfirm={confirm} />'],
  Tokens:[mist?'冷雾蓝 · 纯白主视图，浅灰蓝导航，深海蓝突出主操作。':'花影织色 · 以暖麻白为底，桑葚红标记主操作，叶绿表示完成，花蕊金用于点缀。',<div className="tokens">{tokenKeys.map(k=>{const v=getComputedStyle(document.documentElement).getPropertyValue('--fu-'+k).trim();return <div key={k}>{v.startsWith('#')&&<i style={{background:v}}/>}<strong>{palette[k]}</strong><code>--fu-{k}</code><span>{v}</span></div>})}</div>,'color: var(--fu-primary);\nborder: 1px solid var(--fu-border);'],
 };
 function card([id,title]:string[]){
  const [desc,example,snippet]=examples[id],entry=book[id];
  return <article key={id} id={id}>
    <header><h2>{title}</h2><code>{id}</code><div className="spacer"/>
      <button className="snippet" aria-expanded={code===id} onClick={()=>setCode(code===id?'':id)}><Code2 size={16}/>用法</button>
      {!mist&&<button className="rating" data-state={status(id)} disabled={blocked.current||sync==='正在读取验收记录'} aria-expanded={review===id} onClick={()=>setReview(review===id?'':id)}><ClipboardList size={15}/>{status(id)}</button>}
    </header>
    <p>{desc}</p><div className="play">{example}</div>
    {code===id&&<pre>{section.kind==='component'?'import { '+id+' } from "@/src/components/ui/fabric";\n\n':''}{snippet}</pre>}
    {review===id&&<div className="review"><small>桌面版 v{revision(id)} · {status(id)}{status(id)==='修改后待复验'&&' · 上版'+(entry?.state||'通过')}</small>{row(...['通过','需调整','待验收'].map(s=><Button key={s} variant={(status(id)==='新增待验收'?'待验收':status(id))===s?'primary':'secondary'} onClick={()=>update(id,{state:s==='待验收'?'':s})}>{s}</Button>))}<Textarea rows={2} aria-label={title+'意见'} placeholder="记录修改意见（自动保存在本机）" value={entry?.note||''} onChange={e=>update(id,{note:e.target.value})}/></div>}
  </article>
 }
 return <div className="gallery">
  <aside>
   <div className="brand"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="var(--fu-primary)"/><path d="M8 8H24L21 12H8ZM8 14H20L17 18H8ZM8 20H13V25H8Z" fill="white"/></svg>Fabric UI<small>0.6</small></div>
   <SearchInput value={query} onChange={setQuery} aria-label="查找组件" placeholder="查找组件"/>
   <nav aria-label="组件目录">
    {query.trim()?matches.length?matches.map(([id,t])=><button key={id} onClick={()=>visit(sections.findIndex(s=>s.items.some(i=>i[0]===id)),id)}>{t}<small>{id}</small></button>):<p>未找到组件</p>:sections.map(({title,icon:Icon,items,kind},i)=><React.Fragment key={title}>{sections[i-1]?.kind!==kind&&<h3>{groups[kind]}</h3>}<button aria-current={i===page?'page':undefined} onClick={()=>visit(i)}><Icon size={17}/>{title}{items.length>1&&<small>{items.length}</small>}</button></React.Fragment>)}
   </nav>
   {mist?<div className="summary"><b>冷雾蓝 · 主题预览</b><a className="snippet" href="#mist-Tokens">查看配色与尺寸 <ArrowRight size={14}/></a></div>:<div className="summary"><div><b>验收进度</b><span>{reviewed.length} / {items.length}</span></div><progress max={items.length} value={reviewed.length}/><small>{accepted} 项通过　{reviewed.length-accepted} 项需调整</small><small className="review-count">新增 {items.filter(([id])=>status(id)==='新增待验收').length}　待复验 {rechecks}</small></div>}
  </aside>
  <main><div className="top"><LayoutGrid size={16}/>组件库<ChevronRight size={14}/><strong>{section.title}</strong><div className="spacer"/><a className="snippet theme-link" href={(mist?'#':'#mist-')+(activeId()||section.items[0][0])}>{mist?'对比原暖色':'预览冷雾蓝'}</a>
    {!mist&&<><small role="status">{sync}</small>
    {location.protocol==='http:'&&<a href="/Fabric-UI.html" download="Fabric-UI.html" className="snippet"><Download size={15}/>下载离线版</a>}
    <Drawer title="验收清单" open={panel} onOpenChange={setPanel} trigger={<Button variant="secondary"><ClipboardList size={16}/>验收清单</Button>} footer={<Button onClick={download}><Download size={16}/>导出记录</Button>}>
    <p className="secondary">仅保存在本机，可导出后反馈。不会自动替换后台组件。</p>
    {items.map(([id,t])=><button className="record" disabled={blocked.current||sync==='正在读取验收记录'} key={id} onClick={()=>{visit(sections.findIndex(s=>s.items.some(i=>i[0]===id)),id);setReview(id)}}>{t}<span title={book[id]?.note}>{status(id)}</span><ArrowRight size={14}/></button>)}
    </Drawer></>}
  </div>
  <div className="content"><div className="heading"><h1>{section.title}</h1><Badge tone="info">{mist?'冷雾蓝预览':'桌面预览'}</Badge></div>
  <p className="intro">{['确定操作层级，检查点击、悬停、聚焦和加载状态。','核对边框、聚焦反馈和不同输入状态。','体验弹层的打开、关闭、焦点返回与页面切换。','核对状态表达及有无数据时的反馈。','对照同一套图块在花型、客户选样、产品和排行榜中的用法。货号与配色为演示数据。','体验产品多图浏览、缩略图重试和单图或多图上传。','在本地样本中查看花型，按品号、品名、题材和色系查找。','第一张表可联动操作，下面两项可分别试用。数据仅供演示。','检查确认、消息提示、键盘操作和视图切换。','查看选样汇总与明细，拖动图片调整顺序，首张即主图。','在完整操作中检查多个组件是否配合一致。','集中维护颜色、圆角、尺寸和聚焦效果。'][page]}</p>
  <details><summary>页面模板 · 7 类</summary>{templates.map(t=><p key={t.id}>{t.title} · {t.source}　{t.hint}</p>)}</details>
  {section.items.map(card)}
  <div className="bottom">{page<sections.length-1&&<Button variant="quiet" onClick={()=>visit(page+1)}>{sections[page+1].title}<ArrowRight size={16}/></Button>}</div></div></main>
  {(volatile||message)&&<div className="message" role="status">{volatile?'浏览器缓存不可用，请留意项目保存状态并导出记录':message}</div>}
 </div>
}
function PhonePreview(){
 const [wide,setWide]=useState(()=>innerWidth>699);
 useEffect(()=>{
  const resize=()=>setWide(innerWidth>699);
  window.addEventListener('resize',resize);
  return ()=>window.removeEventListener('resize',resize);
 },[]);
 return wide?<iframe className="phone-screen" title="手机预览" src="#RadioGroup"/>:<SamplingPhone/>;
}
function SamplingPhone(){
 const section=sections.find(group=>group.items.some(([id])=>id==='RadioGroup'))!;
 return <main className="sampling-phone">
  <div className="phone-title"><strong>Fabric UI</strong><Badge tone="info">手机预览</Badge></div>
  <h1>选样与详情</h1>
  {section.items.map(([id,title])=><section className="phone-card" key={id} id={id}>
    <h2>{title}</h2>
    {workbenchExamples[id][1]}
  </section>)}
 </main>;
}
const phone=location.hash==='#mobile-sampling'||(matchMedia('(max-width:699px)').matches&&['RadioGroup','Disclosure','DetailGroup'].includes(location.hash.slice(1)));
document.documentElement.toggleAttribute('data-mist',!phone&&isMist());
document.documentElement.toggleAttribute('data-fu-warm',phone||!isMist());
createRoot(document.getElementById('root')!).render(phone?<PhonePreview/>:<Gallery/>);
