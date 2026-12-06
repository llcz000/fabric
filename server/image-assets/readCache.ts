/** Bounded in-process cache for image bytes. Callers must still authorize each read. */
export function createImageReadCache<T>(
 maxBytes:number,ttlMs:number,sizeOf:(value:T)=>number,clock=Date.now,
){
 const cache=new Map<string,{value:T;size:number;expires:number}>();
 const pending=new Map<string,Promise<T>>();
 let bytes=0;

 function get(key:string):T|undefined{
  const cached=cache.get(key);
  if(cached){
   cache.delete(key);
   if(cached.expires>clock()){
    cache.set(key,cached);
    return cached.value;
   }
   bytes-=cached.size;
  }
 }

 async function read(key:string,load:()=>Promise<T>):Promise<T>{
  const cached=get(key);
  if(cached!==undefined)return cached;
  const existing=pending.get(key);
  if(existing)return existing;

  const task=load();
  pending.set(key,task);
  try{
   const value=await task;
   const size=sizeOf(value);
   if(size>0&&size<=maxBytes){
    while(bytes+size>maxBytes||cache.size>=512){
     const oldest=cache.keys().next().value!;
     bytes-=cache.get(oldest)!.size;
     cache.delete(oldest);
    }
    cache.set(key,{value,size,expires:clock()+ttlMs});
    bytes+=size;
   }
   return value;
  }finally{pending.delete(key);}
 };
 return Object.assign(read,{get});
}
