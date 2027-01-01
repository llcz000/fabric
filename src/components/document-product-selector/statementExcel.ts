import ExcelJS from 'exceljs';
import {due} from '../../lib/statement';
import type {Data} from './statementData';

export async function workbook(data:Data){
 const {s,labels,title,date,company,images,detail,totals:t,loss,pay,contact,config}=data;
 const book=new ExcelJS.Workbook();
 const sheet=book.addWorksheet('未结清对账单',{views:[{state:'frozen',ySplit:4,xSplit:3}],
  pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:4'}});
 const n=labels.length,red='FFB33924',ink='FF1E293B',light='FFF3F7FB';
 const cache=new Map<string,number>();
 const border={style:'thin' as const,color:{argb:'FFCBD8E5'}};
 const cell=(r:number,c:number,value:string|number,bold=false,warn=false,bg='FFFFFFFF',lastCol=c,lastRow=r)=>{
  if(lastCol>c||lastRow>r)sheet.mergeCells(r,c,lastRow,lastCol);
  const a=sheet.getCell(r,c);
  a.value=value;a.font={name:'Microsoft YaHei',size:r===1?13:10,bold,color:{argb:warn?red:ink}};
  a.border={top:border,bottom:border,left:border,right:border};
  a.fill={type:'pattern',pattern:'solid',fgColor:{argb:bg}};
  a.alignment={vertical:'middle',horizontal:typeof value==='number'?'right':'center',wrapText:typeof value==='string'};
  if(typeof value==='number'&&c!==8)a.numFmt='#,##0.00';
 };
 [14,8,23,10,14,9,20,7,13,...(loss?[13]:[]),11,15,16,15,16].forEach((width,i)=>sheet.getColumn(i+1).width=width);
 for(let i=1;i<=4;i++)sheet.getRow(i).height=i===1?32:24;
 cell(1,1,title,true,false,'FFFFFFFF',n-3);cell(1,n-2,'未结清',true,true,'FFFFFFFF',n);
 cell(2,1,'致　'+s.customer,true,false,'FFFFFFFF',6);
 cell(2,7,s.from+' 至 '+s.to,false,false,'FFFFFFFF',n-3);
 cell(2,n-2,'制单日期 '+date,false,false,'FFFFFFFF',n);
 cell(3,1,'单据信息',true,false,light,3);cell(3,4,'商品明细',true,false,light,n-3);cell(3,n-2,'整单结算（元）',true,false,light,n);
 labels.forEach((v,j)=>cell(4,j+1,v,true,j===n-1,light));
 let r=5;
 s.orders.forEach(o=>{
  const last=r+o.lines.length-1,bg='FFFFFFFF';
  for(const [col,value] of [[1,o.date],[2,o.type==='sample'?'样布':'大货'],[3,o.number],[n-2,o.amount],[n-1,o.deposit],[n,due(o)]] as const)
   cell(r,col,value,col===n,col===n,bg,col,last);
  for(const l of o.lines){
   sheet.getRow(r).height=42;
   const img=images.get(l.asset);
   cell(r,4,img?'':'暂无图',false,false,bg);
   if(img){
    if(!cache.has(l.asset))cache.set(l.asset,book.addImage({base64:img,extension:'png'}));
    sheet.addImage(cache.get(l.asset)!,{tl:{col:3.1,row:r-1+0.05},ext:{width:48,height:48},editAs:'oneCell'});
   }
   detail(l).forEach((v,j)=>cell(r,j+5,v,false,false,bg));r++;
  }
 });
 const full=(v:string)=>{sheet.getRow(r).height=Math.max(24,Math.ceil(v.length/70)*20);cell(r++,1,v,false,false,'FFFFFFFF',n);};
 const quantities=['本期合计 '+s.orders.length+' 单','总匹数 '+t.pieces+' 匹','总米数 '+t.meters.toFixed(2)+' 米',...(loss?['扣损 '+t.loss.toFixed(2)+' 米']:[]),'结算米数 '+t.net.toFixed(2)+' 米'];
 sheet.getRow(r).height=26;
 quantities.forEach((v,j)=>cell(r,1+Math.floor(n*j/quantities.length),v,j===0,false,'FFFFFFFF',Math.floor(n*(j+1)/quantities.length)));
 r++;
 sheet.getRow(r).height=32;
 [t.amount,t.deposit,t.due].forEach((v,j)=>{
  const first=1+Math.floor(n*j/3),last=Math.floor(n*(j+1)/3);
  cell(r,first,labels[n-3+j],true,j===2,'FFFFFFFF',last-2);
  cell(r,last-1,v,true,j===2,'FFFFFFFF',last);
 });
 r++;
 for(const text of [pay.join('　'),contact.join('　'),config.note,company.phone&&'公司电话　'+company.phone,'金额单位：元　 单价单位：元/米'])if(text)full(text);
 return book;
}
export async function excel(data:Data){
 const book=await workbook(data);
 return new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
