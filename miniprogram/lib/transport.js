const {candidateApi}=require('./environment');
const production='https://grandtex.vip/api/public/miniapp';
const version=wx.getAccountInfoSync?.()?.miniProgram?.envVersion;
const candidateHost=/^https:\/\/([a-z0-9.-]+)(?::\d+)?\/api\/public\/miniapp$/i.exec(candidateApi)?.[1]?.toLowerCase();
const localTool=version==='develop'&&/^http:\/\/(?:localhost|127\.0\.0\.1):\d+\/api\/public\/miniapp$/.test(candidateApi);
const candidateAllowed=localTool||candidateHost&&!['grandtex.vip','www.grandtex.vip','124.223.97.60'].includes(candidateHost.replace(/\.$/,''));
// 默认开发版用于真机扫码验收。显式配置候选接口时，开发版只连通过隔离检查的接口。
const usesProduction=version==='release'||version==='trial'||(version==='develop'&&!candidateApi);
const base=usesProduction?production:version==='develop'&&candidateAllowed?candidateApi:'';
if(version==='develop'&&!base)console.warn('[Fabric] 开发版候选接口地址无效。运行 node scripts/prepare-miniapp-candidate.mjs <候选域名> 后从 tmp 副本调试。');
const storageKey=key=>usesProduction?key:key+'.candidate.'+version+'.'+base;
const loginKey=storageKey('fabric.gallery.account');
let token='';
let restoring;
let candidateCheck;
function verifyCandidate(){
 if(!base)return Promise.reject(new Error('candidate_unconfigured'));
 if(usesProduction)return Promise.resolve();
 if(!candidateCheck)candidateCheck=new Promise((resolve,reject)=>wx.request({
  url:base+'/candidate-status',method:'GET',timeout:12000,header:{'X-Fabric-Miniapp-Candidate':'1'},
  success(response){
   if(response.statusCode===200&&response.data?.candidate===true)resolve();
   else reject(new Error('candidate_unconfigured'));
  },
  fail(){reject(new Error('network'));}
 })).catch(error=>{candidateCheck=null;throw error;});
 return candidateCheck;
}
async function request(path,method='GET',data,authenticated=false) {
 await verifyCandidate();
 const sentToken=authenticated?token:'';
 const header={};
 if(authenticated)header.Authorization='Bearer '+sentToken;
 if(!usesProduction)header['X-Fabric-Miniapp-Candidate']='1';
 return new Promise((resolve,reject)=>wx.request({
  url:base+path,method,data,timeout:12000,
  header,
  success(response){
   if(response.statusCode>=200&&response.statusCode<300){resolve(response.data);return;}
   if(path==='/home'&&(response.statusCode===404||response.statusCode===410)){
    reject(Object.assign(new Error('gallery_unavailable'),{status:response.statusCode}));return;
   }
   if(response.statusCode===401&&authenticated&&token===sentToken)token='';
   reject(Object.assign(new Error(response.data&&response.data.error||'unavailable'),response.data||{}, {status:response.statusCode}));
  },
  fail(){reject(new Error('network'));}
 }));
}
function restore() {
 if(restoring)return restoring;
 restoring=verifyCandidate().then(()=>new Promise((resolve,reject)=>wx.login({
  success(result){if(result.code)resolve(result.code);else reject(new Error('login_required'));},
  fail(){reject(new Error('network'));}
 }))).then(code=>request('/login','POST',{code})).then(result=>{
  token=result.token;
  wx.setStorageSync(loginKey,true);
 }).catch(error=>{if(error.message==='login_required')wx.removeStorageSync(loginKey);throw error;}).finally(()=>{restoring=null;});
 return restoring;
}
async function privateRequest(path,method,data){
 if(!token){if(!wx.getStorageSync(loginKey))throw new Error('login_required');await restore();}
 try{return await request(path,method,data,true);}
 catch(error){if(error.status!==401)throw error;if(!token)await restore();return request(path,method,data,true);}
}
function media(path){
 if(!base||!path)return '';
 return base+path+(usesProduction?'':(path.includes('?')?'&':'?')+'fabric_candidate=1');
}
module.exports={request,privateRequest,restore,media,storageKey};
