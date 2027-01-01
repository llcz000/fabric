import {DataTable} from '../ui/fabric/Workspace';
import React,{useState,useRef,useLayoutEffect} from 'react';
import {createPortal} from 'react-dom';
import {Button} from '../ui/fabric';
import {due,paginate} from '../../lib/statement';
import type {Data} from './statementData';
import {statementStyles} from './statementStyles';

const number=(v:number)=>v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
export function StatementPages({data}:{data:Data}){
 const {s,company,config,images,title,labels,widths,detail,totals:t,loss,pay,contact,date}=data;
 const pages=paginate(s);
 return <>{pages.map((page,i)=>{
  const end=i===pages.length-1;
  return <section key={i} className="st-page">
   <header><strong>{title}</strong><span>制单日期　{date}　　 <b>未结清</b></span></header>
   <div className="st-info"><b>致　{s.customer}</b><span>对账期间　{s.from} 至 {s.to}</span>{company.phone&&<span>公司电话　{company.phone}</span>}</div>
   <DataTable><colgroup>{widths.map((w,j)=><col key={j} style={{width:w+'px'}}/>)}</colgroup>
    <thead><tr><th colSpan={3}>单据信息</th><th colSpan={loss?9:8}>商品明细</th><th colSpan={3}>整单结算（元）</th></tr>
     <tr>{labels.map(l=><th key={l}>{l}</th>)}</tr></thead>
    {page.map(({order:o,index,lines,continued,last})=><tbody key={index}>
     {lines.map((l,k)=><tr key={k}>
      {!k&&<><td rowSpan={lines.length}>{s.from.slice(0,4)===s.to.slice(0,4)?o.date.slice(5).replace('-','/'):o.date}</td>
       <td rowSpan={lines.length}>{o.type==='bulk'?'大货':'样布'}</td>
       <td rowSpan={lines.length}>{o.number}{continued&&'（续）'}</td></>}
      <td>{images.has(l.asset)?<img src={images.get(l.asset)} alt={l.product}/>:'暂无图'}</td>
      {detail(l).map((v,j)=><td key={j} className={j>=4?'st-n':''}>{typeof v==='number'&&j>=4?number(v):v}</td>)}
      {!k&&(last?[o.amount,o.deposit,due(o)].map((v,j)=><td className={'st-n '+(j===2?'st-due':'')} rowSpan={lines.length} key={j}>{number(v)}</td>):
       <td colSpan={3} rowSpan={lines.length}>本单续下页</td>)}
     </tr>)}
    </tbody>)}
    {end&&<tfoot>
     <tr><td colSpan={labels.length} className="st-summary-cell">
      <div className="st-qty"><b>本期合计　{s.orders.length} 单</b><span>总匹数　{t.pieces} 匹</span><span>总米数　{number(t.meters)} 米</span>
       {loss&&<span>扣损　{number(t.loss)} 米</span>}<span>结算米数　{number(t.net)} 米</span></div>
     </td></tr>
     <tr><td colSpan={labels.length} className="st-summary-cell">
      <div className="st-totals">{[t.amount,t.deposit,t.due].map((v,j)=><div key={j}><span>{labels.at(j-3)}</span><b>¥{number(v)}</b></div>)}</div>
     </td></tr>
    </tfoot>}
   </DataTable>
   {end&&<>
    <footer><div>{pay.map(x=><div key={x}>{x}</div>)}</div><div>{contact.join('　　')}</div></footer>
    {config.note&&<div>{config.note}</div>}
   </>}
   <div className="st-foot"><span>金额单位：元　　单价单位：元/米</span><span>{end?'全单汇总':'下页续表'}　 {i+1} / {pages.length}</span></div>
  </section>;
 })}</>;
}
export default function StatementView({data,back}:{data:Data;back:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const root=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const container=root.current!;
  const fit=()=>{
   for(const sheet of container.querySelectorAll<HTMLElement>('.st-page')){
    sheet.style.zoom='1';
    sheet.style.zoom=String(Math.min(1,780/sheet.scrollHeight,1122/sheet.scrollWidth));
   }
  };
  fit();
  window.addEventListener('beforeprint',fit);
  return ()=>window.removeEventListener('beforeprint',fit);
 },[data]);
 const save=async(kind:'pdf'|'xlsx'|'print')=>{
  setBusy(true);setError('');
  try{
   const sheets=Array.from(root.current!.querySelectorAll<HTMLElement>('.st-page'));
   await document.fonts.ready;
   for(const sheet of sheets){
    await Promise.all([...sheet.querySelectorAll('img')].map(image=>image.decode()));

   }
   if(kind==='print'){window.print();return;}
   const blob=kind==='pdf'?await (await import('./statementPdf')).pdf(sheets):await (await import('./statementExcel')).excel(data);
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download=data.file+'.'+kind;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch{setError('输出失败，请重试或使用浏览器打印。');}
  finally{setBusy(false);}
 };
 const missing=data.s.orders.some(o=>o.lines.some(l=>!data.images.has(l.asset)));
 return createPortal(<div className="st-view" role="dialog" aria-modal="true" aria-label="对账单预览" ref={root}>
  <style>{statementStyles}</style>
  <div className="st-tools">
   <Button autoFocus variant="secondary" disabled={busy} onClick={back}>返回列表</Button>
   <strong>对账单预览</strong>
   <span role="status">{error||(busy?'正在输出…':missing?'部分花型图不可用，已保留明细。':'')}</span>
   <Button variant="secondary" disabled={busy} onClick={()=>save('xlsx')}>导出 Excel</Button>
   <Button variant="secondary" disabled={busy} onClick={()=>save('pdf')}>下载 PDF</Button>
   <Button disabled={busy} onClick={()=>save('print')}>打印</Button>
  </div>
  <StatementPages data={data}/>
 </div>,document.body);
}
