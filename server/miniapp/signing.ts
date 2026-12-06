import {createHmac,timingSafeEqual} from 'node:crypto';

export type MiniappSigningKeys={current:Buffer;previous?:{key:Buffer;until:number}};

export function miniappSigner(purpose:'account'|'media',keys:Buffer|MiniappSigningKeys,clock=Date.now){
 const {current,previous}=Buffer.isBuffer(keys)?{current:keys,previous:undefined}:keys;
 const mac=(key:Buffer,value:string)=>createHmac('sha256',key).update('fabric:miniapp:'+purpose+':'+value).digest('base64url');
 return {
  sign:(value:string)=>mac(current,value),
  verify(value:string,signature:string){
   if(typeof signature!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(signature))return false;
   const matches=(key:Buffer)=>timingSafeEqual(Buffer.from(signature),Buffer.from(mac(key,value)));
   return matches(current)||Boolean(previous&&clock()<previous.until&&matches(previous.key));
  }
 };
}
