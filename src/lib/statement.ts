export type StatementSettings={title:string;accountName:string;bank:string;account:string;contact:string;mobile:string;note:string};
export const emptyStatement:StatementSettings={title:'',accountName:'',bank:'',account:'',contact:'',mobile:'',note:''};
export type StatementLine={asset:string;product:string;color:string;name:string;pieces:number;meters:number;loss:number;price:number;amount:number};
export type StatementOrder={date:string;number:string;type:'bulk'|'sample';lines:StatementLine[];amount:number;deposit:number};
export type Statement={customer:string;from:string;to:string;orders:StatementOrder[]};
export const cents=(n:number)=>Math.round(n*100);
export const due=(o:StatementOrder)=>(cents(o.amount)-cents(o.deposit))/100;
export function summarize(s:Statement){
 let amount=0,deposit=0,pieces=0,meters=0,loss=0,net=0;
 for(const o of s.orders){
  amount+=cents(o.amount);deposit+=cents(o.deposit);
  for(const l of o.lines){
   pieces+=l.pieces;meters+=l.meters;loss+=l.loss;net+=Math.max(0,l.meters-l.loss);
  }
 }
 return {amount:amount/100,deposit:deposit/100,due:(amount-deposit)/100,pieces,meters,loss,net};
}
export type Fragment={order:StatementOrder;lines:StatementLine[];continued:boolean;last:boolean;index:number};
export function paginate(s:Statement){
 const pages:Fragment[][]=[[]];
 let free=11;
 const next=()=>{pages.push([]);free=11;};
 s.orders.forEach((order,index)=>{
  if(order.lines.length<=11&&order.lines.length>free)next();
  for(let start=0;start<order.lines.length;){
   if(!free)next();
   const lines=order.lines.slice(start,start+free);
   pages.at(-1)!.push({order,lines,continued:start>0,last:start+lines.length===order.lines.length,index});
   start+=lines.length;free-=lines.length;
  }
 });
 // Keep the settlement summary with its detail rows whenever possible.
 if(free<3){
  const page=pages.at(-1)!;
  const tail:Fragment[]=[];
  let count=0;
  while(page.length>1&&count+page.at(-1)!.lines.length<=8){
   count+=page.at(-1)!.lines.length;tail.unshift(page.pop()!);
   if(count>=3)break;
  }
  if(!tail.length){
   const f=page.at(-1)!;
   tail.push({...f,continued:true,lines:f.lines.slice(-4)});
   f.lines=f.lines.slice(0,-4);f.last=false;
  }
  pages.push(tail);
 }
 return pages;
}
