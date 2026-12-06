const base='https://grandtex.vip/api/public/miniapp';
const loginKey='fabric.gallery.account';
let token='';
let restoring;
function request(path,method='GET',data,authenticated=false) {
 const sentToken=authenticated?token:'';
 return new Promise((resolve,reject)=>wx.request({
  url:base+path,method,data,timeout:12000,
  header:authenticated?{Authorization:'Bearer '+sentToken}:{},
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
 restoring=new Promise((resolve,reject)=>wx.login({
  success(result){if(result.code)resolve(result.code);else reject(new Error('login_required'));},
  fail(){reject(new Error('network'));}
 })).then(code=>request('/login','POST',{code})).then(result=>{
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
function media(path){return path?base+path:'';}
module.exports={request,privateRequest,restore,media};
