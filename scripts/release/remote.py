"""Versioned Fabric release executor. JSON protocol, no arbitrary shell commands."""
import datetime,gzip,hashlib,json,os,pathlib,re,shutil,subprocess,sys,tarfile,time,urllib.error,urllib.request

def must(value,message):
    if not value:raise RuntimeError(message)
def sha(file):return hashlib.sha256(pathlib.Path(file).read_bytes()).hexdigest()
def allowed_browser_file(name):
    return (name=='dist/index.html' or name in ('dist/favicon.svg','dist/favicon.ico') or
            re.fullmatch(r'dist/favicon-[0-9a-f]{8}\.svg',name) is not None or
            re.fullmatch(r'dist/assets/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:js|css|woff2?|png|jpe?g|webp|svg|ico)',name) is not None)
def writable(value):
    must(isinstance(value,dict) and value.get('mode')=='v2' and ('readOnly' not in value or value['readOnly'] is False),'Writable runtime contract failed')
def http_contract(value):
    route=lambda p:isinstance(p,str) and re.fullmatch(r'/[a-z0-9]+(?:[-/][a-z0-9]+)*',p) is not None
    must(isinstance(value,dict) and set(value)=={'version','retiredRoutes','anonymousDenied'} and value['version']==1,'Invalid release HTTP contract')
    retired=value['retiredRoutes'];denied=value['anonymousDenied']
    must(isinstance(retired,list) and bool(retired) and isinstance(denied,list) and bool(denied),'Invalid release HTTP contract')
    must(all(isinstance(r,dict) and set(r)=={'path','status'} and route(r['path']) and r['status'] in [404,410] for r in retired) and all(route(p) for p in denied),'Invalid release HTTP contract')
    paths=[r['path'] for r in retired]+denied;must(len(set(paths))==len(paths),'Duplicate release HTTP contract route')
    return value

def failure_response(error,state=None):
    result={'ok':False,'error':str(error)}
    if state and state.get('automaticRollback'):result['automaticRollback']=state['automaticRollback']
    return result

def preserved_columns(before,after,migrations):
    if before==after:return True
    if 'statement-settings' in migrations:
        key=['company_config','statement_settings']
        if not any(line.split('\t')[:2]==key for line in before.splitlines()):
            new=after.splitlines()
            added=[line for line in new if line.split('\t')[:2]==key]
            if len(added)!=1 or added[0].split('\t')[2:]!=['json','YES','NULL','']:return False
            after='\n'.join(line for line in new if line.split('\t')[:2]!=key)
            if before==after:return True
    if 'fabric-price' in migrations:
        key=['v2_fabrics','price']
        if not any(line.split('\t')[:2]==key for line in before.splitlines()):
            new=after.splitlines()
            added=[line for line in new if line.split('\t')[:2]==key]
            if len(added)!=1 or added[0].split('\t')[2:]!=['decimal(12,2)','YES','NULL','']:return False
            after='\n'.join(line for line in new if line.split('\t')[:2]!=key)
            if before==after:return True
    if 'color-swatch' in migrations:
        key=['shared_tags','color_hex']
        if not any(line.split('\t')[:2]==key for line in before.splitlines()):
            new=after.splitlines()
            added=[line for line in new if line.split('\t')[:2]==key]
            if len(added)!=1 or added[0].split('\t')[2:]!=['char(7)','YES','NULL','']:return False
            after='\n'.join(line for line in new if line.split('\t')[:2]!=key)
            if before==after:return True
    if 'active-sample-product-reference' in migrations:
        old=set(before.splitlines());new=after.splitlines()
        expected={
            ('customer_sample_items','active_product_id'):['bigint unsigned','YES','NULL','STORED GENERATED'],
            ('customer_sample_items','session_deleted'):['tinyint(1)','NO','0',''],
        }
        additions=[line for line in new if line not in old and tuple(line.split('\t')[:2]) in expected]
        if len(set(additions))!=len(additions) or any(line.split('\t')[2:]!=expected[tuple(line.split('\t')[:2])] for line in additions):return False
        after='\n'.join(line for line in new if line not in additions)
        if before==after:return True
    if 'pattern-number-reuse' in migrations:
        old=before.splitlines();new=after.splitlines()
        key=['pattern_masters','active_master_no']
        added=[line for line in new if line.split('\t')[:2]==key]
        if not any(line.split('\t')[:2]==key for line in old):
            if len(added)!=1 or added[0].split('\t')[2:]!=['varchar(64)','YES','NULL','STORED GENERATED']:return False
            after='\n'.join(line for line in new if line.split('\t')[:2]!=key)
            if before==after:return True
    if 'pattern-deletion' in migrations:
        old=before.splitlines();new=after.splitlines()
        key=['pattern_masters','deleted_at']
        added=[line for line in new if line.split('\t')[:2]==key]
        if not any(line.split('\t')[:2]==key for line in old):
            if len(added)!=1 or added[0].split('\t')[2:]!=['datetime','YES','NULL','']:return False
            after='\n'.join(line for line in new if line.split('\t')[:2]!=key)
            if before==after:return True
    if 'fabric-deletion' in migrations:
        old=before.splitlines();new=after.splitlines()
        key=['v2_fabrics','deleted_at']
        added=[line for line in new if line.split('\t')[:2]==key]
        if not any(line.split('\t')[:2]==key for line in old):
            if len(added)!=1 or added[0].split('\t')[2:]!=['datetime','YES','NULL','']:return False
            after='\n'.join(line for line in new if line.split('\t')[:2]!=key)
            if before==after:return True
    if 'sample-contact' in migrations:
        old=before.splitlines();new=after.splitlines()
        key=['customer_sample_sessions','contact_name']
        added=[line for line in new if line.split('\t')[:2]==key]
        if not any(line.split('\t')[:2]==key for line in old):
            if len(added)!=1 or added[0].split('\t')[2:]!=['varchar(110)','YES','NULL','']:return False
            after='\n'.join(line for line in new if line.split('\t')[:2]!=key)
            if before==after:return True
    if 'sample-contact-identity' in migrations:
        old=before.splitlines();new=after.splitlines()
        key=['customer_sample_sessions','contact_id']
        added=[line for line in new if line.split('\t')[:2]==key]
        if not any(line.split('\t')[:2]==key for line in old):
            if len(added)!=1 or added[0].split('\t')[2:]!=['char(32)','YES','NULL','']:return False
            after='\n'.join(line for line in new if line.split('\t')[:2]!=key)
            if before==after:return True
    if 'sample-card-review' in migrations:
        old=before.splitlines();new=after.splitlines()
        key=['customer_sample_sessions','card_review']
        added=[line for line in new if line.split('\t')[:2]==key]
        if not any(line.split('\t')[:2]==key for line in old):
            if len(added)!=1 or added[0].split('\t')[2:]!=['json','YES','NULL','']:return False
            after='\n'.join(line for line in new if line.split('\t')[:2]!=key)
            if before==after:return True
    if 'customer-v12' not in migrations:return False
    a=before.splitlines();b=after.splitlines()
    if len(a)!=len(b):return False
    changed=0
    for old,new in zip(a,b):
        if old==new:continue
        x=old.split('\t');y=new.split('\t')
        if len(x)!=6 or len(y)!=6 or x[:2]!=['orders','receiving_unit'] or y[:2]!=x[:2] or x[3:]!=y[3:]:return False
        width=re.fullmatch(r'varchar\((\d+)\)',x[2])
        if not width or int(width[1])>=160 or y[2]!='varchar(160)':return False
        changed+=1
    return changed==1
def safe_extract(archive,folder,expected_sha):
    must(sha(archive)==expected_sha,'Archive digest mismatch')
    with tarfile.open(archive,'r:gz') as tar:
        for m in tar.getmembers():
            must((folder/m.name).resolve().is_relative_to(folder) and (m.isfile() or m.isdir()),'Unsafe archive member')
            must(m.name.startswith('./') or not m.name.startswith('/'),'Absolute archive member')
        tar.extractall(folder)

class Release:
    def __init__(self,request):
        self.r=request;self.p=request['profile'];self.b=request.get('baseline');self.id=request.get('id');self.archive_sha=request.get('archiveSha256');self.manifest_sha=request.get('manifestSha256')
        p=self.p
        for k in ['production','stageRoot','backupRoot','nginx']:
            value=p[k];must(isinstance(value,str) and re.fullmatch(r'/[\w/.-]+',value) and pathlib.PurePosixPath(value).as_posix()==value and '..' not in pathlib.PurePosixPath(value).parts and len(pathlib.PurePosixPath(value).parts)>2,'Unsafe target path')
        must(p['name']=='production' and (p['production'],p['process'],p['recoveryProcess'],p['starter'])==('/opt/fabric','fabric','fabric-readonly','start-v2.cjs'),'Production must use the fixed Fabric runtime')
        must(p['backupRoot']=='/opt/fabric-backups' and p['stageRoot']==p['backupRoot']+'/releases','Release storage must use the fixed Fabric backup directory')
        self.frozen_profile=request.get('frozenProfile',p)
        if self.frozen_profile!=p:
            legacy_storage={**p,'stageRoot':'/opt/fabric-releases','backupRoot':'/var/backups/fabric'}
            legacy_runtime={**legacy_storage,'production':'/opt/fabric-v2-production-20261019-11910f5f','process':'fabric-v2-production-20261019','recoveryProcess':'fabric-v2-production-readonly-20261019'}
            must(self.frozen_profile in (legacy_storage,legacy_runtime) and request['action'] in ('status','verify','rollback'),'Historical deployment target refused')
        for k in ['process','recoveryProcess','starter','database']:must(re.fullmatch(r'[A-Za-z0-9_-]+(?:\.cjs)?',p[k]) is not None,'Unsafe identity')
        must(re.fullmatch(r'[a-f0-9-]{36}',p['serverUuid']) is not None,'Invalid database UUID')
        must(p['url'].startswith('https://') and '@' not in p['url'],'Invalid public URL')
        for k in ['port','recoveryPort']:must(type(p[k]) is int and 1024<=p[k]<=65535,'Invalid port')
        must(p['port']!=p['recoveryPort'],'Production and recovery ports must differ')
        self.prod=pathlib.Path(p['production']);self.local='http://127.0.0.1:'+str(p['port']);self.recovery='http://127.0.0.1:'+str(p['recoveryPort'])
        self.state={}
        if self.id:
            must(re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,63}',self.id) is not None,'Unsafe release ID')
            self.stage=pathlib.Path(p['stageRoot'])/self.id
            self.state_path=self.stage/'state.json'
            self.state=json.loads(self.state_path.read_text()) if self.state_path.exists() else {'id':self.id,'phases':{}}
        self.token=None
    def save(self):
        self.stage.mkdir(mode=0o700,parents=True,exist_ok=True)
        tmp=self.state_path.with_suffix('.next');tmp.write_text(json.dumps(self.state,indent=2));os.replace(tmp,self.state_path)
    def sql(self,sql,database=None):
        r=subprocess.run(['mysql','--batch','--skip-column-names',database or self.p['database']],input=sql,text=True,capture_output=True,timeout=90)
        must(r.returncode==0,'MySQL operation failed');return r.stdout.strip()
    def request(self,base,path,method='GET',payload=None,token=None):
        headers={'Content-Type':'application/json'} if payload is not None else {}
        if token:headers['Authorization']='Bearer '+token
        req=urllib.request.Request(base+path,data=json.dumps(payload).encode() if payload is not None else None,method=method,headers=headers)
        try:
            with urllib.request.urlopen(req,timeout=20) as r:return r.status,r.read()
        except urllib.error.HTTPError as e:return e.code,e.read()
    def obj(self,base,path,token=None):
        code,raw=self.request(base,path,token=token);must(code==200,'Read failed '+path);v=json.loads(raw);must(isinstance(v,dict),'Expected JSON object');return v
    def runtimes(self):
        writable(self.obj(self.local,'/api/runtime'))
        h=self.obj(self.local,'/api/health');must(h.get('storage')=='mysql' and h.get('mode')=='v2' and h.get('status')=='ok','MySQL health failed')
        r=self.obj(self.recovery,'/api/runtime');must(r.get('mode')=='v2' and r.get('readOnly') is True,'Recovery runtime contract failed')
        h=self.obj(self.recovery,'/api/health');must(h.get('storage')=='mysql' and h.get('mode')=='v2' and h.get('status')=='ok','Recovery MySQL health failed')
    def processes(self):
        items=json.loads(subprocess.check_output(['pm2','jlist'],timeout=30));main=[i for i in items if i['name']==self.p['process']];recovery=[i for i in items if i['name']==self.p['recoveryProcess']]
        must(len(main)==len(recovery)==1,'PM2 process identity mismatch')
        must(self.prod.resolve()==self.prod,'Production must be a real directory')
        for item,starter in ((main[0],self.p['starter']),(recovery[0],'start-recovery.cjs')):
            env=item['pm2_env'];pid=item['pid'];script=self.prod/starter
            must(env['pm_cwd']==str(self.prod) and env['pm_exec_path']==str(script) and env['status']=='online' and pid>0 and script.resolve()==script and script.is_file(),'PM2 target mismatch: '+item['name'])
            must(pathlib.Path('/proc',str(pid),'cwd').resolve()==self.prod,'Live process cwd mismatch: '+item['name'])
        return {'productionPid':main[0]['pid'],'recoveryPid':recovery[0]['pid']}
    def inventory(self):
        self.runtimes();writable(self.obj(self.p['url'],'/api/runtime'));must(self.sql('SELECT @@server_uuid')==self.p['serverUuid'],'Physical database identity mismatch')
        return {'index':sha(self.prod/'dist/index.html'),'backend':sha(self.prod/'dist/server.cjs'),'starter':sha(self.prod/self.p['starter']),'nginx':sha(self.p['nginx']),'serverUuid':self.p['serverUuid'],'processes':self.processes()}
    def baseline(self):
        actual=self.inventory();must(self.b is not None,'Verified local baseline required')
        for k in ['index','backend','starter','nginx','serverUuid']:must(actual[k]==self.b[k],'Production baseline drift: '+k)
        return actual
    def login(self):
        if self.token:return self.token
        secret=json.loads((self.prod/'production-admin.local.json').read_text());code,raw=self.request(self.local,'/api/v2/access/login','POST',{'username':secret['username'],'password':secret['password']});must(code==200,'Existing production authentication failed');self.token=json.loads(raw)['token'];return self.token
    def preflight(self):
        actual=self.baseline();self.obj(self.local,'/api/v2/pattern-catalog?limit=1&offset=0',self.login());return actual
    def load(self):
        must(re.fullmatch(r'[a-f0-9]{64}',self.archive_sha or '') is not None,'Archive identity required')
        must(re.fullmatch(r'[a-f0-9]{64}',self.manifest_sha or '') is not None and sha(self.stage/'manifest.json')==self.manifest_sha,'Frozen manifest changed')
        m=json.loads((self.stage/'manifest.json').read_text());must(m.get('kind')=='fabric-release-v1' and m['id']==self.id and m['profile']==self.frozen_profile and m['baseline']==self.b,'Manifest target drift')
        must(sha(self.stage/'release.tar.gz')==self.archive_sha,'Frozen archive changed')
        for n,v in m['files'].items():
            must(re.fullmatch(r'[A-Za-z0-9_./-]+',n) is not None and '..' not in pathlib.PurePosixPath(n).parts and not n.startswith('/'),'Unsafe manifest filename')
            f=self.stage/n;must(f.is_file() and not f.is_symlink() and sha(f)==v['sha256'] and f.stat().st_size==v['size'],'Frozen file drift: '+n)
        must(m['browserFiles'] and all(n in m['files'] and allowed_browser_file(n) for n in m['browserFiles']),'Invalid browser file manifest')
        return m
    def unpack(self):
        self.stage.mkdir(mode=0o700,parents=True,exist_ok=True);safe_extract(self.stage/'release.tar.gz',self.stage,self.archive_sha);m=self.load();return {'archiveSha256':self.archive_sha,'files':len(m['files'])}
    def columns(self,tables,database=None):
        must(all(re.fullmatch(r'[A-Za-z0-9_]+',t) for t in tables),'Unsafe table inventory')
        return self.sql("SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ("+','.join("'"+t+"'" for t in tables)+") ORDER BY TABLE_NAME,ORDINAL_POSITION",database)
    def backup(self):
        self.load();self.baseline();folder=pathlib.Path(self.p['backupRoot'])/('release-'+self.id);must(not folder.exists(),'Backup directory already exists without receipt; inspect status')
        folder.mkdir(mode=0o700,parents=True);tables=self.sql('SHOW TABLES').splitlines();columns=self.columns(tables);(self.stage/'old-columns.txt').write_text(columns)
        for name,key in [('index.html','index'),('server.cjs','backend')]:shutil.copy2(self.prod/'dist'/name,folder/name);must(sha(folder/name)==self.b[key],'Program backup mismatch')
        dumpfile=folder/'database.sql.gz'
        with dumpfile.open('xb') as raw:
            with gzip.GzipFile(fileobj=raw,mode='wb') as z:
                proc=subprocess.Popen(['mysqldump','--single-transaction','--quick','--skip-lock-tables','--no-tablespaces','--set-gtid-purged=OFF',self.p['database']],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
                shutil.copyfileobj(proc.stdout,z);proc.stdout.close();err=proc.stderr.read();must(proc.wait(timeout=300)==0,'Consistent SQL backup failed')
        must(dumpfile.stat().st_size>1000,'Backup unexpectedly small')
        with gzip.open(dumpfile,'rb') as z:
            must(b'MySQL dump' in z.read(512),'Backup header missing')
            while z.read(1048576):pass
        key=folder/'passphrase.local';key.write_text(os.urandom(48).hex());encrypted=folder/'database.sql.gz.enc'
        subprocess.run(['openssl','enc','-aes-256-cbc','-pbkdf2','-salt','-in',str(dumpfile),'-out',str(encrypted),'-pass','file:'+str(key)],check=True,capture_output=True,timeout=60)
        return {'folder':str(folder),'sqlSha256':sha(dumpfile),'bytes':dumpfile.stat().st_size,'encrypted':str(encrypted),'encryptedSha256':sha(encrypted),'key':str(key),'tables':tables,'createdAt':time.time()}
    def verified_backup(self):
        receipt=self.state['phases'].get('backup',{})
        must(receipt.get('status')=='passed','Completed backup required')
        backup=receipt['result'];name='release-'+self.id
        original=pathlib.Path(self.frozen_profile['backupRoot'])/name
        folder=pathlib.Path(self.p['backupRoot'])/name
        must(pathlib.Path(backup['folder'])==original and folder.resolve()==folder and folder.is_dir(),'Backup path drift')
        must(sha(folder/'database.sql.gz')==backup['sqlSha256'],'SQL backup changed')
        must(sha(folder/'server.cjs')==self.b['backend'] and sha(folder/'index.html')==self.b['index'],'Program backup changed')
        return {**backup,'folder':str(folder)}
    def offsite(self):
        b=self.verified_backup();proof=self.r.get('offsite',{});must(proof.get('verified') is True and proof.get('encryptedSha256')==b['encryptedSha256'] and proof.get('decryptedSha256')==b['sqlSha256'],'Offsite readback proof missing');return proof
    def operator(self,mode,database,b,m):
        must(m['migrations'],'No registered migrations requested')
        plans=subprocess.run(['node',str(self.stage/'operator.cjs'),'plans',database,self.p['serverUuid'],b['sqlSha256'],','.join(m['migrations'])],text=True,capture_output=True,timeout=30)
        must(plans.returncode==0 and json.loads(plans.stdout)==m['migrationPlans'],'Registered migration plan drift')
        r=subprocess.run(['node',str(self.stage/'operator.cjs'),mode,database,self.p['serverUuid'],b['sqlSha256'],','.join(m['migrations'])],text=True,capture_output=True,timeout=180)
        suffix='-product-cards-after-restart' if m.get('productCardsAfterRestart') is True else ''
        (self.stage/('migration-'+mode+suffix+'.log')).write_text(r.stdout+r.stderr);must(r.returncode==0,'Registered migration/rehearsal failed; inspect server migration log');return json.loads(r.stdout.strip().splitlines()[-1])
    def rehearse(self):
        m=self.load();b=self.verified_backup();db='fabric_release_check_'+self.archive_sha[:16];must(self.sql("SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME='"+db+"'")=='','Rehearsal database exists')
        self.sql('CREATE DATABASE `'+db+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci')
        try:
            with gzip.open(pathlib.Path(b['folder'])/'database.sql.gz','rb') as z:
                proc=subprocess.Popen(['mysql',db],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE);shutil.copyfileobj(z,proc.stdin);proc.stdin.close();out=proc.stdout.read();err=proc.stderr.read();must(proc.wait(timeout=300)==0,'Actual SQL restore failed')
            tables=self.sql('SHOW TABLES',db).splitlines();must(tables==b['tables'],'Restored table set mismatch')
            checked=self.sql('CHECK TABLE '+','.join('`'+t+'`' for t in tables),db);must(all(x.endswith('\tstatus\tOK') for x in checked.splitlines()),'Restored table check failed')
            migration=self.operator('rehearse',db,b,m) if m['migrations'] else None
            if 'active-sample-product-reference' in m['migrations']:
                must(preserved_columns((self.stage/'old-columns.txt').read_text(),self.columns(tables,db),
                    m['migrations']),'Rehearsed migration changed existing columns')
            return {'database':db,'restoredTables':len(tables),'migration':migration,'backupSha256':b['sqlSha256'],'isolated':True}
        finally:
            must(db.startswith('fabric_release_check_') and re.fullmatch(r'fabric_release_check_[a-f0-9]{16}',db) is not None and db!=self.p['database'],'Unsafe rehearsal cleanup')
            self.sql('DROP DATABASE `'+db+'`')
    def atomic(self,source,dest):
        temp=dest.with_name(dest.name+'.release-next');must(not temp.exists(),'Unresolved atomic staging file');shutil.copy2(source,temp);os.replace(temp,dest)
    def restart(self):
        r=subprocess.run(['pm2','restart',self.p['process']],capture_output=True,timeout=40);must(r.returncode==0,'Production restart failed')
        for i in range(60):
            try:self.runtimes();return
            except Exception:time.sleep(.4)
        raise RuntimeError('Production health did not recover')
    def rollback(self):
        m=self.load();b=self.verified_backup();folder=pathlib.Path(b['folder']);backend=sha(self.prod/'dist/server.cjs');index=sha(self.prod/'dist/index.html')
        must(backend in [m['files']['dist/server.cjs']['sha256'],self.b['backend']] and index in [m['files']['dist/index.html']['sha256'],self.b['index']],'Refuse rollback over another release')
        must(sha(folder/'server.cjs')==self.b['backend'] and sha(folder/'index.html')==self.b['index'],'Rollback program backup changed')
        image_migration='product-image-category-reuse'
        if image_migration in m.get('migrations',[]):
            rehearsal=self.state['phases'].get('rehearse',{}).get('result',{}).get('migration') or {}
            before=rehearsal.get('results',{}).get(image_migration,{}).get('alreadyApplied')
            must(isinstance(before,bool),'Original product image index is unverified; cannot roll back')
            if not before:
                self.operator('restore-product-image-index',self.p['database'],b,{**m,'migrations':[image_migration],'migrationPlans':{image_migration:m['migrationPlans'][image_migration]}})
        sample_migration='active-sample-product-reference'
        if sample_migration in m.get('migrations',[]):
            rehearsal=self.state['phases'].get('rehearse',{}).get('result',{}).get('migration') or {}
            before=rehearsal.get('results',{}).get(sample_migration,{}).get('alreadyApplied')
            must(isinstance(before,bool),'Original sample product reference is unverified; cannot roll back')
            if not before:
                self.operator('restore-sample-product-reference',self.p['database'],b,{**m,'migrations':[sample_migration],'migrationPlans':{sample_migration:m['migrationPlans'][sample_migration]}})
        self.atomic(folder/'index.html',self.prod/'dist/index.html');self.atomic(folder/'server.cjs',self.prod/'dist/server.cjs');self.restart();self.baseline()
        code,body=self.request(self.p['url'],'/index.html');must(code==200 and hashlib.sha256(body).hexdigest()==self.b['index'],'Public rollback index verification failed')
        return {'state':'code-rolled-back','databaseRestored':False,'newTablesAndBusinessWritesPreserved':True}
    def verify(self):
        m=self.load();actual=self.inventory();must(actual['index']==m['files']['dist/index.html']['sha256'] and actual['backend']==m['files']['dist/server.cjs']['sha256'],'Installed version drift');must(actual['starter']==self.b['starter'] and actual['nginx']==self.b['nginx'],'Startup/nginx drift')
        if self.frozen_profile==self.p and self.state['phases'].get('preflight',{}).get('result',{}).get('processes'):must(actual['processes']['recoveryPid']==self.state['phases']['preflight']['result']['processes']['recoveryPid'],'Recovery process changed')
        writable(self.obj(self.p['url'],'/api/runtime'));h=self.obj(self.p['url'],'/api/health');must(h.get('storage')=='mysql' and h.get('mode')=='v2','Public MySQL health failed')
        for n in m['browserFiles']:
            code,raw=self.request(self.p['url'],'/'+n[5:]);must(code==200 and hashlib.sha256(raw).hexdigest()==m['files'][n]['sha256'],'Public resource byte mismatch '+n)
        token=self.login()
        company=self.obj(self.local,'/api/company',token)
        must(isinstance(company.get('company_name'),str) and company['company_name'].strip(),'Authenticated company settings unavailable')
        for route in ['/pattern-catalog','/products','/fabrics','/sample-cards','/customer-samples/sessions','/customers']:self.obj(self.local,'/api/v2'+route+'?limit=1&offset=0',token)
        contract=http_contract(json.loads((self.stage/'http-contract.json').read_text()));retired={}
        for route in contract['retiredRoutes']:
            code=self.request(self.local,'/api/v2'+route['path']+'?limit=1&offset=0',token=token)[0]
            must(code==route['status'],'Retired route contract failed '+route['path']);retired[route['path']]=code
        for route in contract['anonymousDenied']:must(self.request(self.p['url'],'/api/v2'+route)[0]==401,'Anonymous route contract failed '+route)
        must(self.obj(self.local,'/api/v2/customers/capability',token).get('enabled') is True,'Customer capability disabled');must(self.obj(self.local,'/api/v2/pattern-sharing',token).get('cardsEnabled') is True,'Card sharing disabled')
        for route,method,payload,expected in [('/api/products','GET',None,410),('/api/v2/customers','POST',{'invalid':1},401),('/api/v2/sample-cards/1/share','POST',{},401),('/server.cjs','GET',None,404),('/server.cjs.map','GET',None,404),('/.env','GET',None,404),('/api/public/cards/invalid','GET',None,404)]:must(self.request(self.p['url'],route,method,payload)[0]==expected,'Public access contract failed '+route)
        b=self.verified_backup();must(preserved_columns((self.stage/'old-columns.txt').read_text(),self.columns(b['tables']),m['migrations']),'Existing table columns changed')
        return {'state':'verified','browserFiles':len(m['browserFiles']),'authenticatedReads':7,'retiredRoutes':retired,'defaultTlsValidation':True,'browserUiAcceptance':'pending','version':{'index':actual['index'],'backend':actual['backend']}}
    def deploy(self):
        m=self.load();self.baseline();b=self.verified_backup();must(time.time()-b['createdAt']<21600,'Backup is older than six hours')
        must(self.state['phases'].get('offsite',{}).get('status')=='passed','Verified offsite backup required')
        if m['migrations'] or m['rehearse']:must(self.state['phases'].get('rehearse',{}).get('status')=='passed','Actual restore rehearsal required')
        migration=None;changed=False
        try:
            if m['migrations']:
                if 'active-sample-product-reference' in m['migrations']:changed=True
                migration=self.operator('migrate',self.p['database'],b,m)
                if migration.get('results',{}).get('product-image-category-reuse',{}).get('alreadyApplied') is False:changed=True
            must(preserved_columns((self.stage/'old-columns.txt').read_text(),self.columns(b['tables']),m['migrations']),'Migration changed existing columns')
            for n in m['browserFiles']:
                if n=='dist/index.html':continue
                dest=self.prod/n;dest.parent.mkdir(parents=True,exist_ok=True)
                if dest.exists():must(sha(dest)==m['files'][n]['sha256'],'Immutable resource collision')
                else:self.atomic(self.stage/n,dest)
            self.baseline();self.atomic(self.stage/'dist/server.cjs',self.prod/'dist/server.cjs');changed=True;self.restart()
            self.obj(self.local,'/api/v2/pattern-catalog?limit=1&offset=0',self.login())
            # The old backend could create a new group during the first migration.
            if 'product-auto-cards' in m['migrations']:
                migration['productCardsAfterRestart']=self.operator('migrate',self.p['database'],b,{**m,'migrations':['product-auto-cards'],'migrationPlans':{'product-auto-cards':m['migrationPlans']['product-auto-cards']},'productCardsAfterRestart':True})
            self.atomic(self.stage/'dist/index.html',self.prod/'dist/index.html')
            verified=self.verify();return {'state':'released','migration':migration,'verification':verified,'utc':datetime.datetime.now(datetime.timezone.utc).isoformat()}
        except Exception:
            if changed:
                try:self.state['automaticRollback']=self.rollback();self.save()
                except Exception as error:self.state['automaticRollback']={'state':'guarded-rollback-failed','error':str(error)};self.save()
            raise
    def retention(self,apply=False):
        self.baseline()
        stage_root=pathlib.Path(self.p['stageRoot']);backup_root=pathlib.Path(self.p['backupRoot'])
        must(stage_root.resolve()==stage_root and backup_root.resolve()==backup_root,'Indirect retention root')
        current=self.b.get('releaseId')
        must(isinstance(current,str) and re.fullmatch(r'\d{8}t\d{9}-[a-f0-9]{8}',current),'A verified active release ID is required for retention')
        verified={}
        for stage in sorted(stage_root.iterdir(),reverse=True):
            if not re.fullmatch(r'\d{8}t\d{9}-[a-f0-9]{8}',stage.name) or not stage.is_dir() or stage.is_symlink() or stage.is_mount():continue
            state_file=stage/'state.json'
            if not state_file.is_file() or state_file.is_symlink():continue
            state=json.loads(state_file.read_text());phases=state.get('phases',{})
            if state.get('id')!=stage.name or state.get('automaticRollback') or phases.get('rollback',{}).get('status')=='passed':continue
            if any(phases.get(phase,{}).get('status')!='passed' for phase in ('backup','offsite','deploy','verify')):continue
            backup=backup_root/('release-'+stage.name)
            if not backup.is_dir() or backup.is_symlink() or backup.is_mount():continue
            proof=phases['offsite']['result']
            backup_record=phases['backup']['result']
            if proof.get('verified') is not True or proof.get('keyStoredSeparately') is not True:continue
            if proof['encryptedSha256']!=backup_record['encryptedSha256'] or proof['decryptedSha256']!=backup_record['sqlSha256']:continue
            verified[stage.name]={'archiveSha256':state['archiveSha256'],'encryptedSha256':proof['encryptedSha256'],'sqlSha256':proof['decryptedSha256']}
        must(current in verified,'Active release is missing its verified rollback pair')
        must(not any(key>current for key in verified),'A newer verified release exists; refresh the active baseline before retention')
        keys=('index','backend')
        live=tuple(self.b[key] for key in keys)
        rollback=None
        # An unchanged redeploy can share its installed bytes with an older release.
        # Its own snapshot still supports verification, while the older snapshot can change code.
        for release_id in (current,*(key for key in verified if key<current)):
            manifest_file=stage_root/release_id/'manifest.json'
            must(manifest_file.is_file() and not manifest_file.is_symlink(),'Missing retention manifest')
            manifest=json.loads(manifest_file.read_text())
            must(manifest.get('id')==release_id,'Retention manifest identity changed')
            installed=tuple(manifest['files']['dist/'+name]['sha256'] for name in ('index.html','server.cjs'))
            if release_id==current:must(installed==live,'Active release does not match its manifest')
            if installed!=live:continue
            before=manifest['baseline']
            if any(before[key]!=self.b[key] for key in ('starter','nginx','serverUuid')):continue
            folder=backup_root/('release-'+release_id)
            for key,name in zip(keys,('index.html','server.cjs')):
                item=folder/name
                must(item.is_file() and not item.is_symlink() and sha(item)==before[key],'Retained program backup drift: '+release_id)
            if tuple(before[key] for key in keys)!=live:
                rollback=release_id
                break
        keep=[current]
        if rollback and rollback!=current:keep.append(rollback)
        candidates={key:value for key,value in verified.items() if key not in keep}
        if not apply:return {'kept':keep,'rollbackReleaseId':rollback,'candidates':candidates}
        requested=self.r.get('localProofs',{})
        must(isinstance(requested,dict) and all(key in candidates and value==candidates[key] for key,value in requested.items()),'Retention candidate or offsite proof changed')
        retired=backup_root/'retired-releases';retired.mkdir(mode=0o700,exist_ok=True)
        must(retired.resolve()==retired,'Indirect retention receipt directory')
        for key,proof in requested.items():
            stage=stage_root/key;backup=backup_root/('release-'+key)
            for item,digest in ((stage/'release.tar.gz',proof['archiveSha256']),(backup/'database.sql.gz.enc',proof['encryptedSha256']),(backup/'database.sql.gz',proof['sqlSha256'])):
                must(item.is_file() and not item.is_symlink() and sha(item)==digest,'Retention file drift: '+key)
            must(not any(not entry.is_symlink() and entry.is_mount() for folder in (stage,backup) for entry in folder.rglob('*')),'Retention tree contains a mount')
        for key,proof in requested.items():
            receipt=retired/(key+'.json')
            with receipt.open('x') as f:json.dump({'id':key,'retiredAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),**proof},f)
            shutil.rmtree(stage_root/key)
            shutil.rmtree(backup_root/('release-'+key))
        return {'kept':keep,'rollbackReleaseId':rollback,'pruned':list(requested),'retainedWithoutLocalProof':sorted(candidates.keys()-requested.keys())}
    def dispatch(self,action):
        if action=='inventory':return self.inventory()
        if action in ('retention-plan','retention-apply'):return self.retention(action=='retention-apply')
        if action=='status':
            receipt=pathlib.Path(self.p['backupRoot'])/'retired-releases'/(self.id+'.json')
            if not self.state_path.exists() and receipt.is_file():self.state={**self.state,'retired':True,'archiveSha256':json.loads(receipt.read_text())['archiveSha256']}
            return {'state':self.state,'inventory':self.inventory()}
        if action=='stage':
            must(not self.stage.exists() or self.state.get('archiveSha256')==self.archive_sha,'Stage identity conflict')
            self.state['archiveSha256']=self.archive_sha;self.save();return {'stage':str(self.stage)}
        methods={'preflight':self.preflight,'unpack':self.unpack,'backup':self.backup,'offsite':self.offsite,'rehearse':self.rehearse,'deploy':self.deploy,'verify':self.verify,'rollback':self.rollback}
        must(action in methods,'Unknown remote action');old=self.state['phases'].get(action)
        if old and old['status']=='passed':
            if action in ['unpack','backup','offsite','rehearse','deploy','verify']:self.load()
            if action=='backup':self.verified_backup()
            if action in ['deploy','verify']:self.verify()
            if action=='rollback':self.baseline()
            return old['result']
        must(not old or self.r.get('resume') is True,'Previous phase failed or uncertain; inspect status and explicitly resume')
        if old and old['status']=='running' and action in ['backup','rehearse','deploy','rollback']:raise RuntimeError('Mutation outcome uncertain; manual status/guarded rollback required')
        self.state['phases'][action]={'status':'running'};self.save()
        try:
            result=methods[action]();self.state['phases'][action]={'status':'passed','result':result};self.save();return result
        except Exception as e:self.state['phases'][action]={'status':'failed','error':str(e)};self.save();raise
    def close(self):
        if self.token:
            try:self.request(self.local,'/api/v2/access/logout','POST',{},self.token)
            except Exception:pass

def main():
    import base64,fcntl
    os.umask(0o077);request=json.loads(base64.b64decode(sys.argv[1]));release=Release(request)
    with open('/var/lock/fabric-v2-release.lock','a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        try:print(json.dumps({'ok':True,'result':release.dispatch(request['action'])}))
        except Exception as e:print(json.dumps(failure_response(e,release.state)));return 1
        finally:release.close()
if __name__=='__main__':
    try:sys.exit(main())
    except Exception as e:print(json.dumps(failure_response(e)));sys.exit(1)
