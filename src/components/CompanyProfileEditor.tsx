import {Button} from './ui/fabric';
import {EditForm} from './ui/fabric/Workspace';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useV2LeaveProtection} from './product-master-v2/useV2LeaveProtection';
import {useConfirm} from './ui/ConfirmDialog';
import {useToast} from './ui/Toast';
import React, { useEffect, useRef, useState } from 'react';
import { Trash2, Save, RefreshCw, Landmark, Phone, MapPin, Upload, Image as ImageIcon } from 'lucide-react';

import {emptyStatement} from '../lib/statement';
import type { CompanyImageRole, CompanyProfile } from '../types';
import {CONTACT_COMPANY_IMAGE_ROLES,PRINT_COMPANY_IMAGE_ROLES} from '../lib/companyImageRoles';
import { ImageAssetClientError, uploadImageAsset } from '../lib/imageAssets';
import {
  buildCompanyImageMutations,
  COMPANY_IMAGE_ROLES,
  createCompanyImageState,
  releaseCompanyImageObjectUrl,
  releaseCompanyImageObjectUrls,
  replaceCompanyImagePreview,
  type CompanyImageMutation,
  type CompanyImageObjectUrls,
  type CompanyImageState,
} from '../lib/companyImageState';


interface CompanyProfileEditorProps {
  manageStatement?:boolean;
  profile: CompanyProfile;
  onSave(updatedProfile: CompanyProfile, imageMutations: CompanyImageMutation[]): Promise<void>;
  apiFetch: typeof fetch;
}

const IMAGE_FIELD_DETAILS: Record<CompanyImageRole, {
  purpose: 'company_logo' | 'company_qr';
  label: string;
  uploadLabel: string;
  removeLabel: string;
  hint: string;
  accent: string;
  alt: string;
}> = {
  brand_logo: {
    purpose: 'company_logo', label: '单据右上角Logo图片', uploadLabel: '点击上传公司Logo', removeLabel: '删除Logo图片',
    hint: '支持 2MB 以内的图片', accent: 'text-sky-600', alt: 'Logo预览',
  },
  wechat_qr: {
    purpose: 'company_qr', label: '微信收款码 (右下角展示)', uploadLabel: '点击上传微信收款码', removeLabel: '删除微信收款码',
    hint: '展示于单据右下方', accent: 'text-emerald-600', alt: '微信收款码预览',
  },
  alipay_qr: {
    purpose: 'company_qr', label: '支付宝收款码 (右下角展示)', uploadLabel: '点击上传支付宝收款码', removeLabel: '删除支付宝收款码',
    hint: '展示于单据右下方', accent: 'text-blue-600', alt: '支付宝收款码预览',
  },
  miniapp_wechat_qr: {
    purpose:'company_qr',label:'微信联系二维码',uploadLabel:'上传微信二维码',removeLabel:'移除微信二维码',
    hint:'支持 2 MB 以内的图片',accent:'text-emerald-700',alt:'微信联系二维码预览',
  },
  miniapp_xiaohongshu_qr: {
    purpose:'company_qr',label:'小红书二维码',uploadLabel:'上传小红书二维码',removeLabel:'移除小红书二维码',
    hint:'支持 2 MB 以内的图片',accent:'text-rose-700',alt:'小红书二维码预览',
  },
};

export type { CompanyImageMutation } from '../lib/companyImageState';

export default function CompanyProfileEditor({ profile, onSave, apiFetch,manageStatement }: CompanyProfileEditorProps) {
  const confirm = useConfirm();
  const toast = useToast();
  const [name, setName] = useState(profile.name);
  const [logoText, setLogoText] = useState(profile.logoText);
  const [address, setAddress] = useState(profile.address);
  const [phone, setPhone] = useState(profile.phone);
  const [statement,setStatement]=useState(profile.statement??emptyStatement);
  useEffect(()=>setStatement(profile.statement??emptyStatement),[profile.statement]);
  const [miniappContact,setMiniappContact]=useState(profile.miniappContact);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [imageState, setImageState] = useState<CompanyImageState>(() => createCompanyImageState(profile));
  const objectUrls = useRef<CompanyImageObjectUrls>({});
  const uploadRevisions = useRef(Object.fromEntries(COMPANY_IMAGE_ROLES.map(role=>[role,0])) as Record<CompanyImageRole,number>);
  const mounted = useRef(true);
  const imageAssetsEnabled = profile.companyImages !== undefined;

  const releaseObjectUrls = () => releaseCompanyImageObjectUrls(objectUrls.current, URL.revokeObjectURL);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const role of COMPANY_IMAGE_ROLES) uploadRevisions.current[role] += 1;
      releaseObjectUrls();
    };
  }, []);

  useEffect(() => {
    setName(profile.name);
    setLogoText(profile.logoText);
    setAddress(profile.address);
    setPhone(profile.phone);
    setMiniappContact(profile.miniappContact);
  }, [profile.name, profile.logoText, profile.address, profile.phone, profile.miniappContact]);

  useEffect(() => {
    const remote=createCompanyImageState(profile);
    setImageState(current=>Object.fromEntries(COMPANY_IMAGE_ROLES.map(role=>[
      role,current[role].dirty||current[role].uploading||current[role].error||objectUrls.current[role]
        ?current[role]:remote[role],
    ])) as CompanyImageState);
  }, [profile]);

  const replaceImageState = (role: CompanyImageRole, next: CompanyImageState[CompanyImageRole]) => {
    releaseCompanyImageObjectUrl(objectUrls.current, role, URL.revokeObjectURL);
    setImageState((current) => replaceCompanyImagePreview(current, role, next));
  };

  const handleImageUpload = (role: CompanyImageRole, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !imageAssetsEnabled) return;

    const revision = uploadRevisions.current[role] + 1;
    uploadRevisions.current[role] = revision;
    const previewUrl = URL.createObjectURL(file);
    replaceImageState(role, { previewUrl, dirty: false, uploading: true });
    objectUrls.current[role] = previewUrl;

    void uploadImageAsset(file, IMAGE_FIELD_DETAILS[role].purpose, { apiFetch })
      .then((asset) => {
        if (!mounted.current || uploadRevisions.current[role] !== revision) return;
        setImageState((current) => ({
          ...current,
          [role]: { assetId: asset.id, previewUrl, dirty: true, uploading: false },
        }));
      })
      .catch((error: unknown) => {
        if (!mounted.current || uploadRevisions.current[role] !== revision) return;
        setImageState((current) => ({
          ...current,
          [role]: { previewUrl, dirty: false, uploading: false, error: formatImageError(error) },
        }));
      });
  };

  const handleImageRemove = (role: CompanyImageRole) => {
    uploadRevisions.current[role] += 1;
    const stored=createCompanyImageState(profile)[role];
    const hadStoredImage=Boolean(stored.assetId||stored.previewUrl);
    replaceImageState(role, { dirty: hadStoredImage, uploading: false });
  };

  const currentFields=JSON.stringify([name,logoText,address,phone,miniappContact,statement]);
  const baselineFields=JSON.stringify([profile.name,profile.logoText,profile.address,profile.phone,profile.miniappContact,profile.statement??emptyStatement]);
  const [savedFields,setSavedFields]=useState<string|null>(null);
  useEffect(()=>setSavedFields(null),[baselineFields]);
  useV2LeaveProtection(currentFields!==(savedFields??baselineFields)||COMPANY_IMAGE_ROLES.some(role=>imageState[role].dirty),isSaving||COMPANY_IMAGE_ROLES.some(role=>imageState[role].uploading));
  const hasUnreadyImage = COMPANY_IMAGE_ROLES.some((role) => imageState[role].uploading || Boolean(imageState[role].error));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving || hasUnreadyImage) return;
    setIsSaving(true);
    try {
      await onSave({
        name,
        logoText,
        logoType: profile.logoUrl ? 'image' : 'text',
        logoUrl: profile.logoUrl,
        address,
        phone,
        ...(manageStatement?{statement}:{}),
        miniappContact,
        defaultTerms: profile.defaultTerms,
        depositTerms: profile.depositTerms,
        issuerLabel: '开单人签字',
        receiverLabel: '收货人签字',
        weChatPayUrl: profile.weChatPayUrl,
        aliPayUrl: profile.aliPayUrl,
        ...(profile.companyImages !== undefined ? { companyImages: profile.companyImages } : {}),
      }, buildCompanyImageMutations(imageState, imageAssetsEnabled));
      setSavedFields(currentFields);setImageState(current=>Object.fromEntries(Object.entries(current).map(([role,image])=>[role,image===imageState[role as CompanyImageRole]?{...image,dirty:false}:image])) as CompanyImageState);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2000);
    } catch (error) {
      toast.error(formatImageError(error) || '保存失败，请重试');
    } finally {
      if (mounted.current) setIsSaving(false);
    }
  };

  const resetToDefault = async () => {
    const ok = await confirm({title:'恢复系统默认设置？',message:'已修改的信息将会被覆盖。',confirmText:'恢复默认',danger:true});
    if (!ok) return;
    setName('织梦盛世面料品贸易有限公司');
    setLogoText('织梦面料 · DREAM WEAVE');
    setAddress('浙江省绍兴市柯桥区中国轻纺城创意路88号3层');
    setPhone('0575-81234567');
  };

  const renderImageField=(role:CompanyImageRole)=>{
    const detail = IMAGE_FIELD_DETAILS[role];
    const image = imageState[role];
    const unavailable=profile.unavailableImageRoles?.includes(role);
    return <div className="space-y-1.5" key={role}>
      <label className="text-xs font-semibold text-slate-600 flex items-center gap-1">{detail.label}</label>
      <div className="flex flex-col items-center justify-center border border-dashed border-slate-200 hover:border-sky-500 rounded-xl p-4 bg-slate-50/50 transition-colors relative min-h-[140px]">
        {image.previewUrl ? <div className="flex flex-col items-center gap-2">
          <img src={image.previewUrl} className="max-h-20 max-w-full object-contain rounded border border-slate-200 p-0.5 bg-white shadow-xs" alt={detail.alt} />
          {imageAssetsEnabled && <label className="text-xs text-sky-600 hover:text-sky-800 font-semibold cursor-pointer">替换图片<input type="file" accept="image/*" onChange={(event) => handleImageUpload(role, event)} className="hidden" disabled={image.uploading} /></label>}
          {imageAssetsEnabled && <button type="button" onClick={() => handleImageRemove(role)} className="text-xs text-rose-500 hover:text-rose-700 font-semibold" disabled={image.uploading}><Trash2 aria-hidden="true" className="inline-block mr-1 h-3.5 w-3.5"/>{detail.removeLabel}</button>}
        </div> : <label className={`cursor-pointer flex flex-col items-center gap-1.5 text-center w-full ${imageAssetsEnabled ? '' : 'cursor-not-allowed opacity-60'}`}>
          <span className={`p-2 bg-white rounded-full shadow-xs ${detail.accent}`}><Upload className="w-5 h-5" /></span>
          <span className="text-xs text-slate-500 font-medium">{detail.uploadLabel}</span>
          <span className="text-[10px] text-slate-400">{unavailable?'图片暂时无法读取，可稍后重试或重新上传。':detail.hint}</span>
          <input type="file" accept="image/*" onChange={(event) => handleImageUpload(role, event)} className="hidden" disabled={!imageAssetsEnabled || image.uploading} />
        </label>}
        {image.uploading && <p className="mt-2 text-xs text-sky-700">图片上传处理中，完成后可保存。</p>}
        {image.error && <p className="mt-2 text-xs text-rose-600">{image.error}</p>}
      </div>
    </div>;
  };

  return (
    <div id="company-profile-editor" className="v2-catalog v2-settings bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="v2-settings-header p-6 border-b border-slate-100 bg-linear-to-r from-sky-50 to-white">
        <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2"><Landmark className="w-5 h-5 text-sky-600" />公司及单据排版信息配置</h3>
        <p className="text-sm text-slate-500 mt-1">设置打印单据顶部及底部的基本展示信息，新建单据时将默认加载此配置。</p>
        <p className="v2-settings-hint mt-3">公司资料用于三类单据，收款码用于样布码单与定金单。打开预览或重新打印时使用最新设置。</p>
      </div>
      <EditForm onSubmit={handleSubmit} className="p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="公司名称" id="company-name-input" value={name} onChange={setName} required wide />
          <Field label="公司地址" id="company-address-input" value={address} onChange={setAddress} required icon={<MapPin className="w-3.5 h-3.5 text-slate-400" />} />
          <Field label="公司电话" id="company-phone-input" value={phone} onChange={setPhone} required icon={<Phone className="w-3.5 h-3.5 text-slate-400" />} />
        </div>
        {manageStatement&&<section className="space-y-3 border-t border-slate-100 pt-4">
          <h4 className="text-sm font-semibold">对账单设置</h4>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {([['title','对账单标题',60],['accountName','收款户名',100],['bank','开户银行',100],['account','对公账号',48],['contact','对账联系人',32],['mobile','联系电话',24],['note','对账单备注',120]] as const).map(([key,label,max])=>
              <Field key={key} id={'statement-'+key} label={label} maxLength={max} value={statement[key]} wide={key==='note'} onChange={v=>setStatement({...statement,[key]:v})}/>)}
          </div>
        </section>}
        {miniappContact&&<section className="space-y-3 border-t border-slate-100 pt-4" aria-labelledby="miniapp-contact-settings">
          <h4 id="miniapp-contact-settings" className="text-sm font-semibold text-slate-800">小程序对外联系信息</h4>
          <p className="text-sm text-slate-500">填写后会显示在小程序「联系我们」。未填手机号时沿用公司电话。</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="联系人" id="company-miniapp-contact" value={miniappContact.contactName} maxLength={50} onChange={contactName=>setMiniappContact({...miniappContact,contactName})}/>
            <Field label="手机号" id="company-miniapp-mobile" value={miniappContact.mobile} type="tel" maxLength={22} onChange={mobile=>setMiniappContact({...miniappContact,mobile})}/>
          </div>
          <label className="block space-y-1 text-sm text-slate-700">
            <span>公司介绍</span>
            <textarea className="block w-full rounded-lg border border-slate-200 px-3 py-2" rows={4} maxLength={600}
              value={miniappContact.introduction??''} onChange={event=>setMiniappContact({...miniappContact,introduction:event.target.value})}/>
          </label>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{CONTACT_COMPANY_IMAGE_ROLES.map(renderImageField)}</div>
        </section>}
        <div className="space-y-3 pt-4 border-t border-slate-100">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1"><ImageIcon className="w-4 h-4 text-sky-600" />Logo图片与支付收款码</h4>
          {!imageAssetsEnabled && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">图片资产功能未启用；现有历史图片保持不变，启用后可替换或删除。</p>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PRINT_COMPANY_IMAGE_ROLES.map(renderImageField)}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100 v2-settings-actions">
          <p className="v2-settings-status" role="status">{isSaved ? '配置已保存' : '修改后需点击右侧按钮才会生效'}</p>
          <div className="flex items-center gap-3">
           <Button variant="secondary" type="button" id="btn-reset-profile" onClick={resetToDefault}><RefreshCw className="w-3.5 h-3.5" />恢复系统预设</Button>
           <Button type="submit" id="btn-save-profile" disabled={isSaving || hasUnreadyImage}><Save className="w-4 h-4" />{isSaving ? '保存中…' : isSaved ? '已成功保存配置！' : hasUnreadyImage ? '等待图片准备完成' : '保存配置信息'}</Button>
          </div>
        </div>
      </EditForm>
    </div>
  );
}

function Field({ label, id, value, onChange, required, wide, icon, type='text', maxLength }: { label: string; id: string; value: string; onChange(value: string): void; required?: boolean; wide?: boolean; icon?: React.ReactNode;type?:'text'|'tel';maxLength?:number }) {
  return <div className={`space-y-1 ${wide ? 'md:col-span-2' : ''}`}><label htmlFor={id} className="text-xs font-medium text-slate-600 flex items-center gap-1">{icon}{label}</label><input type={type} id={id} value={value} onChange={(event) => onChange(event.target.value)} required={required} maxLength={maxLength} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm text-slate-600" /></div>;
}


function formatImageError(error: unknown): string {
  if (error instanceof ImageAssetClientError) return error.requestId ? `${error.message}（请求 ID：${error.requestId}）` : error.message;
  return error instanceof Error ? error.message : '图片处理失败，请重试。';
}
