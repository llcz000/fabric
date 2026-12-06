import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
const [apiOrigin,...extra]=process.argv.slice(2);
if(!apiOrigin||extra.length)throw Error('Usage: node scripts/prepare-miniapp-candidate.mjs https://candidate.example');
const url=new URL(apiOrigin);
const host=url.hostname.replace(/\.$/,'');
const loopback=url.protocol==='http:'&&['localhost','127.0.0.1'].includes(host)&&Boolean(url.port);
if((url.protocol!=='https:'&&!loopback)||url.username||url.password||url.pathname!=='/'||url.search||url.hash||
 ['grandtex.vip','www.grandtex.vip','124.223.97.60'].includes(host))throw Error('An isolated candidate API origin is required');

const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
if(git(['status','--porcelain','--','miniprogram']))throw Error('Commit the miniapp source before building a release candidate');
const sha=git(['rev-parse','HEAD']);
const output=resolve(root,'tmp','fabric-miniapp-candidate-'+sha.slice(0,12)+'-'+Date.now());
mkdirSync(dirname(output),{recursive:true});
mkdirSync(output);
const files=git(['ls-tree','-r','--name-only','-z',sha,'--','miniprogram']).split('\0').filter(Boolean);
for(const file of files){
 const target=join(output,file.slice('miniprogram/'.length));
 mkdirSync(dirname(target),{recursive:true});
 const bytes=execFileSync('git',['show',sha+':'+file],{cwd:root,maxBuffer:16*1024*1024});
 writeFileSync(target,bytes);
}
const candidateApi=url.origin+'/api/public/miniapp';
writeFileSync(join(output,'lib','environment.js'),'module.exports='+JSON.stringify({candidateApi})+';\n');
console.log(JSON.stringify({sourceCommit:sha,output,candidateApi,localDeveloperToolsOnly:loopback}));
