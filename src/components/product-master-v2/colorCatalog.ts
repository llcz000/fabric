import type {CatalogTag} from './catalogModel';
import {swatches} from './ColorFilter';
export function isCustomColor(tag:CatalogTag){return !swatches.has(tag.name);}
const normalize=(value:string)=>value.trim().normalize('NFKC').toLowerCase();
export async function ensureColorTag(apiFetch:typeof fetch,tags:CatalogTag[],rawName:string,swatch:string):Promise<CatalogTag>{
 const name=rawName.trim();
 if(!name||[...name].length>32||/[\p{Cc}\p{Cf}]/u.test(name)||!/^#[0-9a-f]{6}$/i.test(swatch))throw Error('请输入有效的色系名称与色值');
 const found=tags.find(tag=>normalize(tag.name)===normalize(name));
 if(found){if(found.isArchived)throw Error('已删除的色系不可新增关联');return found;}
 const response=await apiFetch('/api/v2/tags',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dimension:'color',name,swatch})});
 if(!response.ok)throw Error('创建色系失败，请重试');
 const item=await response.json() as Record<string,unknown>;
 if(typeof item.id!=='string'||!/^[1-9]\d*$/.test(item.id)||item.dimension!=='color'||typeof item.name!=='string'||item.isArchived!==false)throw Error('色系服务返回数据无效');
 return {id:item.id,name:item.name,isArchived:false,...(typeof item.swatch==='string'&&/^#[0-9a-f]{6}$/i.test(item.swatch)?{swatch:item.swatch}:{})};
}
function parseImpact(raw:unknown,tag:CatalogTag,archived:boolean){
 if(!raw||typeof raw!=='object')throw Error('色系关联统计无效');
 const data=raw as Record<string,unknown>;
 if(data.id!==tag.id||data.dimension!=='color'||data.isArchived!==archived||!Number.isSafeInteger(data.affectedCount)||Number(data.affectedCount)<0)throw Error('色系关联统计无效，请刷新重试');
 return Number(data.affectedCount);
}
function custom(tag:CatalogTag){if(!isCustomColor(tag)||!/^[1-9]\d*$/.test(tag.id))throw Error('预设色系不可删除');}
export async function previewCustomColorDeletion(apiFetch:typeof fetch,tag:CatalogTag){
 custom(tag);const response=await apiFetch('/api/v2/tags/'+tag.id+'/impact');
 if(!response.ok)throw Error('无法查询色系关联情况，请刷新重试');
 return parseImpact(await response.json(),tag,tag.isArchived);
}
export async function deleteCustomColor(apiFetch:typeof fetch,tag:CatalogTag,affectedCount:number){
 custom(tag);if(!Number.isSafeInteger(affectedCount)||affectedCount<0)throw Error('删除前必须确认关联记录数量');
 const response=await apiFetch('/api/v2/tags/'+tag.id+'/delete-color',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmAffectedCount:affectedCount})});
 if(!response.ok)throw Error('删除自定义色系失败，请刷新重试');
 return parseImpact(await response.json(),tag,true);
}
