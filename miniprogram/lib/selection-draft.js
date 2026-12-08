// 选样册与提交草稿的纯逻辑：提交内容永远以当前选样册为准，
// 只有内容与上次草稿完全一致时才复用 requestId（保住服务端幂等）。
const MAX_BAG=100;

const entryKey=item=>item.selectionKey||item.key||item.productId;

const draftEntries=bags=>(Array.isArray(bags)?bags:[]).map(item=>({productId:item.productId,key:entryKey(item)}));

function sameEntries(left,right){
 if(!Array.isArray(left)||!Array.isArray(right)||left.length!==right.length)return false;
 return left.every((entry,index)=>{
  const other=right[index];
  if(!entry||!other)return false;
  return entry.productId===other.productId&&(entry.key||entry.productId)===(other.key||other.productId);
 });
}

function planSubmission(draft,bags,createRequestId){
 const pending=Array.isArray(draft?.entries)?draft.entries.filter(entry=>entry&&entry.productId):[];
 if(pending.length)return {entries:pending.map(entry=>({productId:entry.productId,key:entryKey(entry)})),requestId:draft.requestId,reused:true};
 const entries=draftEntries(bags);
 if(!entries.length)return null;
 return {entries,requestId:createRequestId(),reused:false};
}

const bagRoom=bags=>Math.max(0,MAX_BAG-(Array.isArray(bags)?bags.length:0));

module.exports={MAX_BAG,entryKey,draftEntries,sameEntries,planSubmission,bagRoom};
