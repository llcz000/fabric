import contextlib,hashlib,importlib.util,io,json,pathlib,shutil,sys,tarfile,time,unittest,uuid
sys.dont_write_bytecode=True
from unittest.mock import Mock
spec=importlib.util.spec_from_file_location('release_remote',pathlib.Path(__file__).with_name('remote.py'));remote=importlib.util.module_from_spec(spec);spec.loader.exec_module(remote)
PathContract=pathlib.Path(__file__).with_name('http-contract.json')
h=lambda b:hashlib.sha256(b).hexdigest()
@contextlib.contextmanager
def fixture_directory():
    base=(pathlib.Path.cwd()/'tmp/release-tool-tests').resolve();base.mkdir(parents=True,exist_ok=True)
    target=base/('fixture-'+uuid.uuid4().hex);target.mkdir(mode=0o777)
    try:yield str(target)
    finally:
        assert target.resolve().parent==base and target.name.startswith('fixture-')
        shutil.rmtree(target)

class ReleaseTests(unittest.TestCase):
    def test_color_swatch_allows_only_the_nullable_hex_column(self):
        before='shared_tags\tname\tvarchar(32)\tNO\tNULL\t'
        column='shared_tags\tcolor_hex\tchar(7)\tYES\tNULL\t'
        after=before+'\n'+column
        self.assertTrue(remote.preserved_columns(before,after,['color-swatch']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        for bad in [after.replace('char(7)','char(8)'),after.replace('YES','NO'),after+'\n'+column,after.replace('varchar(32)','varchar(64)')]:
            self.assertFalse(remote.preserved_columns(before,bad,['color-swatch']))

    def test_statement_settings_allows_only_nullable_json(self):
        before='company_config\tid\tint\tNO\tNULL\t'
        after=before+'\ncompany_config\tstatement_settings\tjson\tYES\tNULL\t'
        self.assertTrue(remote.preserved_columns(before,after,['statement-settings']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        for bad in [after.replace('json','text'),after.replace('YES','NO'),after.replace('int','bigint')]:
            self.assertFalse(remote.preserved_columns(before,bad,['statement-settings']))

    def test_fabric_price_allows_only_exact_nullable_decimal(self):
        before='v2_fabrics\tfabric_name\tvarchar(255)\tNO\tNULL\t'
        new='v2_fabrics\tprice\tdecimal(12,2)\tYES\tNULL\t'
        after=before+'\n'+new
        self.assertTrue(remote.preserved_columns(before,after,['fabric-price']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        for bad in [after.replace('decimal(12,2)','decimal(12,3)'),after.replace('YES','NO'),after+'\n'+new,after.replace('varchar(255)','varchar(256)')]:
            self.assertFalse(remote.preserved_columns(before,bad,['fabric-price']))

    def test_sample_reference_migration_allows_only_exact_new_columns(self):
        before='customer_sample_items\tid\tbigint unsigned\tNO\tNULL\tauto_increment'
        after='customer_sample_items\tactive_product_id\tbigint unsigned\tYES\tNULL\tSTORED GENERATED\n'+before+'\ncustomer_sample_items\tsession_deleted\ttinyint(1)\tNO\t0\t'
        migrations=['active-sample-product-reference']
        self.assertTrue(remote.preserved_columns(before,after,migrations))
        self.assertTrue(remote.preserved_columns(after,after,migrations))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        self.assertFalse(remote.preserved_columns(before,after.replace('STORED GENERATED',''),migrations))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tNO\t0\t','\tNO\t1\t'),migrations))
        self.assertFalse(remote.preserved_columns(before,after.replace('auto_increment',''),migrations))

    def test_product_card_supplement_repeats_after_restart_before_new_index(self):
        with fixture_directory() as directory:
            stage=pathlib.Path(directory);(stage/'old-columns.txt').write_text('cols');(stage/'dist').mkdir();(stage/'dist/server.cjs').write_bytes(b'new');(stage/'dist/index.html').write_bytes(b'html')
            r=remote.Release.__new__(remote.Release);r.prod=stage/'prod';r.stage=stage;r.local='http://127.0.0.1';r.p={'database':'fabric_db'};r.state={'phases':{'offsite':{'status':'passed'},'rehearse':{'status':'passed'}}}
            r.load=Mock(return_value={'migrations':['product-auto-cards'],'migrationPlans':{'product-auto-cards':'sha'},'rehearse':True,'browserFiles':[]});r.baseline=Mock();r.verified_backup=Mock(return_value={'createdAt':time.time(),'tables':[]});r.columns=Mock(return_value='cols');r.login=Mock(return_value='token');r.verify=Mock(return_value={})
            events=[];r.operator=Mock(side_effect=lambda *args:events.append(('migrate',args[3]['migrations'])) or {});r.restart=Mock(side_effect=lambda:events.append(('restart',None)));r.obj=Mock(return_value={});r.atomic=Mock(side_effect=lambda src,dest:events.append(('index' if dest.name=='index.html' else 'server',None)))
            r.deploy()
            self.assertEqual(events,[('migrate',['product-auto-cards']),('server',None),('restart',None),('migrate',['product-auto-cards']),('index',None)])
            self.assertEqual(r.operator.call_args_list[1].args[3]['migrationPlans'],{'product-auto-cards':'sha'})
    def test_versioned_favicon_is_an_immutable_allowlisted_resource(self):
        for name in ['dist/favicon-6dc80a36.svg','dist/favicon.svg','dist/favicon.ico','dist/assets/hashed-index.js']:
            self.assertTrue(remote.allowed_browser_file(name),name)
        for name in ['dist/favicon-other.svg','dist/favicon-123.svg','dist/favicon-FFFFFFFF.svg','dist/../favicon-6dc80a36.svg','dist/random.svg','dist/favicon-6dc80a36.html']:
            self.assertFalse(remote.allowed_browser_file(name),name)

    def test_pattern_reuse_allows_only_exact_generated_column(self):
        before='pattern_masters\tid\tbigint unsigned\tNO\tNULL\tauto_increment'
        added='pattern_masters\tactive_master_no\tvarchar(64)\tYES\tNULL\tSTORED GENERATED'
        after=before+'\n'+added
        self.assertTrue(remote.preserved_columns(before,after,['pattern-number-reuse']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        self.assertFalse(remote.preserved_columns(before,after.replace('varchar(64)','varchar(65)'),['pattern-number-reuse']))
        self.assertFalse(remote.preserved_columns(before,after.replace('STORED GENERATED',''),['pattern-number-reuse']))
        self.assertFalse(remote.preserved_columns(before,after.replace('bigint unsigned','int'),['pattern-number-reuse']))

    def test_sample_card_review_allows_only_exact_nullable_json_addition(self):
        before='customer_sample_sessions\tid\tbigint unsigned\tNO\tNULL\tauto_increment'
        added='customer_sample_sessions\tcard_review\tjson\tYES\tNULL\t'
        after=before+'\n'+added
        self.assertTrue(remote.preserved_columns(before,after,['sample-card-review']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tjson\t','\tvarchar(64)\t'),['sample-card-review']))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tYES\t','\tNO\t'),['sample-card-review']))
        self.assertFalse(remote.preserved_columns(before,after.replace('bigint unsigned','int'),['sample-card-review']))
        self.assertFalse(remote.preserved_columns(before,after+'\ncustomer_sample_sessions\tunexpected\tjson\tYES\tNULL\t',['sample-card-review']))

    def test_sample_contact_allows_only_exact_nullable_varchar_addition(self):
        before='customer_sample_sessions\tid\tbigint unsigned\tNO\tNULL\tauto_increment'
        added='customer_sample_sessions\tcontact_name\tvarchar(110)\tYES\tNULL\t'
        after=before+'\n'+added
        self.assertTrue(remote.preserved_columns(before,after,['sample-contact']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tvarchar(110)\t','\tvarchar(64)\t'),['sample-contact']))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tYES\t','\tNO\t'),['sample-contact']))
        self.assertFalse(remote.preserved_columns(before,after.replace('bigint unsigned','int'),['sample-contact']))
        self.assertFalse(remote.preserved_columns(before,after+'\ncustomer_sample_sessions\tunexpected\tvarchar(110)\tYES\tNULL\t',['sample-contact']))

    def test_sample_contact_identity_allows_only_exact_nullable_varchar_addition(self):
        before='customer_sample_sessions\tid\tbigint unsigned\tNO\tNULL\tauto_increment'
        added='customer_sample_sessions\tcontact_id\tchar(32)\tYES\tNULL\t'
        after=before+'\n'+added
        self.assertTrue(remote.preserved_columns(before,after,['sample-contact-identity']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tchar(32)\t','\tvarchar(64)\t'),['sample-contact-identity']))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tYES\t','\tNO\t'),['sample-contact-identity']))
        self.assertFalse(remote.preserved_columns(before,after.replace('bigint unsigned','int'),['sample-contact-identity']))
        self.assertFalse(remote.preserved_columns(before,after+'\ncustomer_sample_sessions\tunexpected\tchar(32)\tYES\tNULL\t',['sample-contact-identity']))

    def test_pattern_deletion_allows_only_one_nullable_datetime_column(self):
        before='pattern_masters\tid\tbigint unsigned\tNO\tNULL\tauto_increment\nv2_products\tid\tbigint unsigned\tNO\tNULL\tauto_increment'
        added='pattern_masters\tdeleted_at\tdatetime\tYES\tNULL\t'
        after=before.replace('\nv2_products', '\n'+added+'\nv2_products')
        self.assertTrue(remote.preserved_columns(before,after,['pattern-deletion']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        self.assertFalse(remote.preserved_columns(before,after.replace('datetime','varchar(20)'),['pattern-deletion']))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tYES\t','\tNO\t'),['pattern-deletion']))
        self.assertFalse(remote.preserved_columns(before,after.replace('bigint unsigned','int'),['pattern-deletion']))

    def test_fabric_deletion_allows_only_one_nullable_datetime_column(self):
        before='v2_fabrics\tid\tbigint unsigned\tNO\tNULL\tauto_increment\nv2_products\tid\tbigint unsigned\tNO\tNULL\tauto_increment'
        added='v2_fabrics\tdeleted_at\tdatetime\tYES\tNULL\t'
        after=before.replace('\nv2_products', '\n'+added+'\nv2_products')
        self.assertTrue(remote.preserved_columns(before,after,['fabric-deletion']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        self.assertFalse(remote.preserved_columns(before,after.replace('datetime','varchar(20)'),['fabric-deletion']))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tYES\t','\tNO\t'),['fabric-deletion']))
        self.assertFalse(remote.preserved_columns(before,after.replace('bigint unsigned','int'),['fabric-deletion']))

    def test_customer_v12_allows_only_exact_name_capacity_expansion(self):
        before='orders\tid\tint\tNO\tNULL\tauto_increment\norders\treceiving_unit\tvarchar(100)\tYES\tNULL\t'
        after=before.replace('varchar(100)','varchar(160)')
        self.assertTrue(remote.preserved_columns(before,after,['customer-v12']))
        self.assertFalse(remote.preserved_columns(before,after,[]))
        self.assertFalse(remote.preserved_columns(before,after.replace('varchar(160)','varchar(159)'),['customer-v12']))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tYES\t','\tNO\t'),['customer-v12']))
        self.assertFalse(remote.preserved_columns(before,after.replace('\tint\t','\tbigint\t'),['customer-v12']))
        self.assertTrue(remote.preserved_columns(after,after,['customer-v12']))
    def test_shared_http_contract_rejects_unsafe_or_success_status(self):
        value=json.loads(PathContract.read_text())
        self.assertEqual(remote.http_contract(value),value)
        for bad in [dict(value,version=2),dict(value,retiredRoutes=[{'path':'/customer-tasks','status':200}]),dict(value,anonymousDenied=['/customers?token=x']),dict(value,anonymousDenied=['/customer-tasks'])]:
            with self.assertRaises(RuntimeError):remote.http_contract(bad)
    def test_failure_response_includes_automatic_rollback_receipt(self):
        receipt={'state':'code-rolled-back','databaseRestored':False,'newTablesAndBusinessWritesPreserved':True}
        result=remote.failure_response(RuntimeError('contract failed'),{'automaticRollback':receipt})
        self.assertEqual(result,{'ok':False,'error':'contract failed','automaticRollback':receipt})
        self.assertEqual(remote.failure_response(RuntimeError('network')),{'ok':False,'error':'network'})
    def test_writable_runtime_contract(self):
        for item in [{'mode':'v2'},{'mode':'v2','readOnly':False}]:remote.writable(item)
        for item in [None,[],{'mode':'v2','readOnly':0},{'mode':'v2','readOnly':'false'},{'mode':'v2','readOnly':None},{'mode':'v2','readOnly':True}]:
            with self.assertRaises(RuntimeError):remote.writable(item)
    def test_archive_traversal_and_links_are_rejected_before_extraction(self):
        for name,kind in [('../escape',tarfile.REGTYPE),('/absolute',tarfile.REGTYPE),('link',tarfile.SYMTYPE),('hardlink',tarfile.LNKTYPE)]:
            with fixture_directory() as directory:
                folder=pathlib.Path(directory);archive=folder/'release.tar.gz'
                with tarfile.open(archive,'w:gz') as tar:
                    info=tarfile.TarInfo(name);info.type=kind;info.linkname='/etc/passwd';info.size=0;tar.addfile(info,io.BytesIO())
                with self.assertRaises(RuntimeError):remote.safe_extract(archive,folder,remote.sha(archive))
    def test_migration_cannot_install_without_restore_rehearsal(self):
        r=remote.Release.__new__(remote.Release);r.load=Mock(return_value={'migrations':['light-customers'],'rehearse':False});r.baseline=Mock();r.verified_backup=Mock(return_value={'createdAt':time.time()});r.state={'phases':{'offsite':{'status':'passed'}}};r.operator=Mock()
        with self.assertRaisesRegex(RuntimeError,'restore rehearsal'):r.deploy()
        r.operator.assert_not_called()
    def test_missing_offsite_readback_blocks_all_installation(self):
        r=remote.Release.__new__(remote.Release);r.load=Mock(return_value={'migrations':[],'rehearse':False});r.baseline=Mock();r.verified_backup=Mock(return_value={'createdAt':time.time()});r.state={'phases':{}}
        with self.assertRaisesRegex(RuntimeError,'offsite'):r.deploy()
    def test_public_failure_automatically_rolls_back_code(self):
        with fixture_directory() as directory:
            root=pathlib.Path(directory);prod=root/'prod';stage=root/'stage';(prod/'dist').mkdir(parents=True);(stage/'dist').mkdir(parents=True);(stage/'dist/server.cjs').write_bytes(b'new');(stage/'dist/index.html').write_bytes(b'new-html');(prod/'dist/server.cjs').write_bytes(b'old');(prod/'dist/index.html').write_bytes(b'old-html');(stage/'old-columns.txt').write_text('columns')
            r=remote.Release.__new__(remote.Release);r.prod=prod;r.stage=stage;r.local='http://local';r.state={'phases':{'offsite':{'status':'passed'}}};r.b={'backend':h(b'old'),'index':h(b'old-html')};r.load=Mock(return_value={'migrations':[],'rehearse':False,'browserFiles':['dist/index.html'],'files':{'dist/server.cjs':{'sha256':h(b'new')},'dist/index.html':{'sha256':h(b'new-html')}}});r.baseline=Mock();r.verified_backup=Mock(return_value={'createdAt':time.time(),'tables':['old_table']});r.columns=Mock(return_value='columns');r.restart=Mock();r.obj=Mock();r.login=Mock();r.verify=Mock(side_effect=RuntimeError('public SHA mismatch'));r.rollback=Mock(return_value={'state':'code-rolled-back','databaseRestored':False});r.save=Mock()
            with self.assertRaisesRegex(RuntimeError,'public SHA'):r.deploy()
            r.rollback.assert_called_once();self.assertFalse(r.state['automaticRollback']['databaseRestored'])
    def test_guarded_rollback_never_overwrites_a_different_release(self):
        with fixture_directory() as directory:
            prod=pathlib.Path(directory);(prod/'dist').mkdir();(prod/'dist/server.cjs').write_bytes(b'peer-release');(prod/'dist/index.html').write_bytes(b'old-html')
            r=remote.Release.__new__(remote.Release);r.prod=prod;r.b={'backend':h(b'old'),'index':h(b'old-html')};r.load=Mock(return_value={'files':{'dist/server.cjs':{'sha256':h(b'new')},'dist/index.html':{'sha256':h(b'new-html')}}});r.verified_backup=Mock(return_value={'folder':directory});r.atomic=Mock()
            with self.assertRaisesRegex(RuntimeError,'another release'):r.rollback()
            r.atomic.assert_not_called()
    def test_successful_code_rollback_preserves_database(self):
        with fixture_directory() as directory:
            root=pathlib.Path(directory);prod=root/'prod';backup=root/'backup';(prod/'dist').mkdir(parents=True);backup.mkdir()
            for name,new,old in [('server.cjs',b'new',b'old'),('index.html',b'new-html',b'old-html')]:
                (prod/'dist'/name).write_bytes(new);(backup/name).write_bytes(old)
            r=remote.Release.__new__(remote.Release);r.prod=prod;r.b={'backend':h(b'old'),'index':h(b'old-html')};r.load=Mock(return_value={'files':{'dist/server.cjs':{'sha256':h(b'new')},'dist/index.html':{'sha256':h(b'new-html')}}});r.verified_backup=Mock(return_value={'folder':str(backup)});r.restart=Mock();r.baseline=Mock();r.sql=Mock()
            r.p={'url':'https://example.test'};r.request=Mock(return_value=(200,b'old-html'))
            result=r.rollback();self.assertEqual((prod/'dist/server.cjs').read_bytes(),b'old');self.assertFalse(result['databaseRestored']);r.sql.assert_not_called()
    def test_product_image_index_must_restore_before_installing_the_old_backend(self):
        with fixture_directory() as directory:
            root=pathlib.Path(directory);prod=root/'prod';backup=root/'backup';(prod/'dist').mkdir(parents=True);backup.mkdir()
            for name,new,old in [('server.cjs',b'new',b'old'),('index.html',b'new-html',b'old-html')]:
                (prod/'dist'/name).write_bytes(new);(backup/name).write_bytes(old)
            migration='product-image-category-reuse'
            r=remote.Release.__new__(remote.Release);r.prod=prod;r.p={'database':'fabric_db','url':'https://example.test'}
            r.b={'backend':h(b'old'),'index':h(b'old-html')}
            r.load=Mock(return_value={'migrations':[migration],'migrationPlans':{migration:'plan'},'files':{'dist/server.cjs':{'sha256':h(b'new')},'dist/index.html':{'sha256':h(b'new-html')}}})
            r.state={'phases':{'rehearse':{'result':{'migration':{'results':{migration:{'alreadyApplied':False}}}}}}}
            verified={'folder':str(backup)}
            r.verified_backup=Mock(return_value=verified);r.restart=Mock();r.baseline=Mock();r.request=Mock(return_value=(200,b'old-html'))
            r.operator=Mock(side_effect=RuntimeError('Cross-category references exist'))
            with self.assertRaisesRegex(RuntimeError,'Cross-category references'):r.rollback()
            self.assertEqual((prod/'dist/server.cjs').read_bytes(),b'new')
            r.restart.assert_not_called()
            r.operator=Mock(return_value={})
            r.rollback()
            self.assertEqual(r.operator.call_args.args[:3],('restore-product-image-index','fabric_db',verified))
            self.assertEqual((prod/'dist/server.cjs').read_bytes(),b'old')

    def test_historical_manifest_may_only_operate_on_fixed_root_for_status_verify_or_rollback(self):
        profile=json.loads(pathlib.Path(__file__).with_name('production.json').read_text())
        legacy_storage={**profile,'stageRoot':'/opt/fabric-releases','backupRoot':'/var/backups/fabric'}
        legacy_runtime={**legacy_storage,'production':'/opt/fabric-v2-production-20261019-11910f5f',
                        'process':'fabric-v2-production-20261019','recoveryProcess':'fabric-v2-production-readonly-20261019'}
        for legacy in (legacy_storage,legacy_runtime):
            for action in ('status','verify','rollback'):
                release=remote.Release({'action':action,'profile':profile,'frozenProfile':legacy})
                self.assertEqual(release.prod,pathlib.Path('/opt/fabric'))
                self.assertEqual(release.frozen_profile,legacy)
            with self.assertRaisesRegex(RuntimeError,'Historical deployment target refused'):
                remote.Release({'action':'deploy','profile':profile,'frozenProfile':legacy})
        with self.assertRaisesRegex(RuntimeError,'fixed Fabric runtime'):
            remote.Release({'action':'deploy','profile':legacy_runtime})
        with self.assertRaisesRegex(RuntimeError,'fixed Fabric backup directory'):
            remote.Release({'action':'deploy','profile':legacy_storage})

    def test_backup_receipt_keeps_its_original_path_after_relocation(self):
        with fixture_directory() as directory:
            root=pathlib.Path(directory)
            original=root/'old';current=root/'new';folder=current/'release-test'
            folder.mkdir(parents=True)
            for filename,contents in [('database.sql.gz',b'sql'),('server.cjs',b'code'),('index.html',b'html')]:
                (folder/filename).write_bytes(contents)
            release=remote.Release.__new__(remote.Release)
            release.id='test';release.p={'backupRoot':str(current)}
            release.frozen_profile={'backupRoot':str(original)}
            release.b={'backend':h(b'code'),'index':h(b'html')}
            backup={'folder':str(original/'release-test'),'sqlSha256':h(b'sql')}
            release.state={'phases':{'backup':{'status':'passed','result':backup}}}
            self.assertEqual(pathlib.Path(release.verified_backup()['folder']),folder)
            self.assertEqual(backup['folder'],str(original/'release-test'))
            backup['folder']=str(root/'unexpected')
            with self.assertRaisesRegex(RuntimeError,'Backup path drift'):
                release.verified_backup()

    @unittest.skipUnless(sys.platform.startswith('linux'),'Remote retention uses POSIX filesystem paths')
    def test_retention_keeps_one_meaningful_rollback_after_an_unchanged_redeploy(self):
        with fixture_directory() as folder:
            root=pathlib.Path(folder)
            stage=root/'stage';backup=root/'backup'
            stage.mkdir();backup.mkdir()
            older,previous,current,newer=[f'20261117t00000000{i}-deadbeef' for i in range(4)]
            environment={'starter':'starter','nginx':'nginx','serverUuid':'uuid'}
            live={'index':h(b'active'),'backend':h(b'backend'),**environment}
            proof={'archiveSha256':h(b'archive'),'encryptedSha256':h(b'encrypted'),'sqlSha256':h(b'database')}
            phases={name:{'status':'passed'} for name in ('backup','offsite','deploy','verify')}
            phases['backup']['result']=dict(proof)
            phases['offsite']['result']={'verified':True,'keyStoredSeparately':True,'encryptedSha256':proof['encryptedSha256'],'decryptedSha256':proof['sqlSha256']}
            for release_id,before in ((older,b'old'),(previous,b'previous'),(current,b'active'),(newer,b'other')):
                dest=stage/release_id;dest.mkdir()
                (dest/'manifest.json').write_text(json.dumps({'id':release_id,'baseline':{**live,'index':h(before)},
                    'files':{'dist/index.html':{'sha256':live['index']},'dist/server.cjs':{'sha256':live['backend']}}}))
                (dest/'release.tar.gz').write_bytes(b'archive')
                (dest/'state.json').write_text(json.dumps({'id':release_id,'phases':phases,'archiveSha256':proof['archiveSha256']}))
                pair=backup/('release-'+release_id);pair.mkdir()
                (pair/'database.sql.gz.enc').write_bytes(b'encrypted')
                (pair/'database.sql.gz').write_bytes(b'database')
                (pair/'index.html').write_bytes(before)
                (pair/'server.cjs').write_bytes(b'backend')
            release=remote.Release.__new__(remote.Release);release.baseline=Mock()
            release.p={'stageRoot':str(stage),'backupRoot':str(backup)}
            release.b={**live,'releaseId':current}
            with self.assertRaisesRegex(RuntimeError,'newer verified release'):
                release.retention()
            newer_state=stage/newer/'state.json'
            incomplete=json.loads(newer_state.read_text())
            incomplete['phases']['verify']={'status':'running'}
            newer_state.write_text(json.dumps(incomplete))

            plan=release.retention()
            self.assertEqual(plan['kept'],[current,previous])
            self.assertEqual(plan['rollbackReleaseId'],previous)
            self.assertEqual(plan['candidates'],{older:proof})
            release.r={'localProofs':{previous:proof}}
            with self.assertRaisesRegex(RuntimeError,'offsite proof changed'):
                release.retention(apply=True)
            release.r={'localProofs':{older:proof}}
            result=release.retention(apply=True)
            self.assertEqual(result['pruned'],[older])
            self.assertTrue(newer_state.exists())
            self.assertTrue((stage/current).is_dir())
            self.assertTrue((stage/previous).is_dir())
            self.assertTrue((backup/'retired-releases'/(older+'.json')).is_file())

            current_manifest=stage/current/'manifest.json'
            manifest=json.loads(current_manifest.read_text())
            manifest['baseline']['index']=h(b'prior')
            current_manifest.write_text(json.dumps(manifest))
            (backup/('release-'+current)/'index.html').write_bytes(b'prior')
            plan=release.retention()
            self.assertEqual(plan['kept'],[current])
            self.assertEqual(plan['rollbackReleaseId'],current)

    def test_completed_install_receipt_verifies_instead_of_reinstalling(self):
        r=remote.Release.__new__(remote.Release);r.state={'phases':{'deploy':{'status':'passed','result':{'state':'released'}}}};r.r={};r.load=Mock();r.verify=Mock();r.deploy=Mock()
        self.assertEqual(r.dispatch('deploy'),{'state':'released'});r.verify.assert_called_once();r.deploy.assert_not_called()
    def test_uncertain_mutation_cannot_be_blindly_retried(self):
        r=remote.Release.__new__(remote.Release);r.state={'phases':{'deploy':{'status':'running'}}};r.r={'resume':True};r.deploy=Mock()
        with self.assertRaisesRegex(RuntimeError,'uncertain'):r.dispatch('deploy')
        r.deploy.assert_not_called()

if __name__=='__main__':unittest.main()
