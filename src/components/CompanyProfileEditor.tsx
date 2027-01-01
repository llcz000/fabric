import {ImageUploadField} from './product-master-v2/ImageUploadField';
import {Button,Input,Textarea,FormField} from './ui/fabric';
import {EditForm} from './ui/fabric/Workspace';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useV2LeaveProtection} from './product-master-v2/useV2LeaveProtection';
import {useConfirm} from './ui/ConfirmDialog';
import {useToast} from './ui/Toast';
import React, { useEffect, useRef, useState } from 'react';
import { Save, RefreshCw } from 'lucide-react';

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
  alt: string;
}> = {
  brand_logo: {
    purpose: 'company_logo', label: '公司 Logo', uploadLabel: '点击上传公司Logo', removeLabel: '删除Logo图片',
    alt: 'Logo预览',
  },
  wechat_qr: {
    purpose: 'company_qr', label: '微信收款码', uploadLabel: '点击上传微信收款码', removeLabel: '删除微信收款码',
    alt: '微信收款码预览',
  },
  alipay_qr: {
    purpose: 'company_qr', label: '支付宝收款码', uploadLabel: '点击上传支付宝收款码', removeLabel: '删除支付宝收款码',
    alt: '支付宝收款码预览',
  },
  miniapp_wechat_qr: {
    purpose:'company_qr',label:'微信联系二维码',uploadLabel:'上传微信二维码',removeLabel:'移除微信二维码',
    alt:'微信联系二维码预览',
  },
  miniapp_xiaohongshu_qr: {
    purpose:'company_qr',label:'小红书二维码',uploadLabel:'上传小红书二维码',removeLabel:'移除小红书二维码',
    alt:'小红书二维码预览',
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

  const handleImageUpload = (role: CompanyImageRole, file: File) => {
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
  const hasImageError = COMPANY_IMAGE_ROLES.some((role) => Boolean(imageState[role].error));
  const hasUnreadyImage = hasImageError || COMPANY_IMAGE_ROLES.some((role) => imageState[role].uploading);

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
    return <div key={role} className="grid min-w-0 content-start gap-2">
      <div className="text-[13px] font-medium">{detail.label}</div>
      <ImageUploadField label={detail.uploadLabel} prompt={detail.uploadLabel} maxMB={2} layout="single"
        disabled={!imageAssetsEnabled || image.uploading || isSaving}
        onSelect={([file])=>handleImageUpload(role,file)}
        removeLabel={detail.removeLabel}
        onRemove={imageAssetsEnabled ? ()=>handleImageRemove(role) : undefined}
        preview={image.previewUrl && <img src={image.previewUrl} alt={detail.alt}
          className="h-28 w-full rounded-lg border border-[var(--fu-line)] object-contain p-2" />}
        status={<>
          {unavailable && !image.previewUrl && <span className="text-xs text-[var(--fu-muted)]">图片暂时无法读取，可稍后重试或重新上传。</span>}
          {image.uploading && <p role="status">图片上传处理中，完成后可保存。</p>}
          {image.error && <p role="alert">{image.error}</p>}
        </>}
      />
    </div>;
  };

  return (
    <div id="company-profile-editor" className="bg-white text-[var(--fu-ink)]">
      <EditForm onSubmit={handleSubmit} className="space-y-5">
        <section className="space-y-3">
          <h4 className="text-base font-semibold">公司信息</h4>
          <p className="text-sm text-[var(--fu-muted)]">三类单据的预览和重打均使用最新公司资料。标 * 的为必填项。</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="公司名称" id="company-name-input" value={name} onChange={setName} required wide />
          <Field label="公司地址" id="company-address-input" value={address} onChange={setAddress} required />
          <Field label="公司电话" id="company-phone-input" value={phone} onChange={setPhone} required />
        </div>
        </section>
        {manageStatement&&<section className="space-y-3 border-t border-[var(--fu-line)] pt-4">
          <h4 className="text-base font-semibold">对账单设置</h4>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {([['title','对账单标题',60],['accountName','收款户名',100],['bank','开户银行',100],['account','对公账号',48],['contact','对账联系人',32],['mobile','联系电话',24],['note','对账单备注',120]] as const).map(([key,label,max])=>
              <Field key={key} id={'statement-'+key} label={label} maxLength={max} value={statement[key]} wide={key==='note'} onChange={v=>setStatement({...statement,[key]:v})}/>)}
          </div>
        </section>}
        {miniappContact&&<section className="space-y-3 border-t border-[var(--fu-line)] pt-4" aria-labelledby="miniapp-contact-settings">
          <h4 id="miniapp-contact-settings" className="text-base font-semibold">小程序对外联系信息</h4>
          <p className="text-sm text-[var(--fu-muted)]">填写后会显示在小程序「联系我们」。未填手机号时沿用公司电话。</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="联系人" id="company-miniapp-contact" value={miniappContact.contactName} maxLength={50} onChange={contactName=>setMiniappContact({...miniappContact,contactName})}/>
            <Field label="手机号" id="company-miniapp-mobile" value={miniappContact.mobile} type="tel" maxLength={22} onChange={mobile=>setMiniappContact({...miniappContact,mobile})}/>
          </div>
          <FormField label="公司介绍">{control=>
            <Textarea {...control} rows={4} maxLength={600} value={miniappContact.introduction??''}
              onChange={event=>setMiniappContact({...miniappContact,introduction:event.target.value})}/>
          }</FormField>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-[repeat(2,minmax(0,var(--fu-upload-single-width)))]">{CONTACT_COMPANY_IMAGE_ROLES.map(renderImageField)}</div>
        </section>}
        <div className="space-y-3 pt-4 border-t border-[var(--fu-line)]">
          <h4 className="text-base font-semibold">单据 Logo 与收款码</h4>
          <p className="text-sm text-[var(--fu-muted)]">Logo 显示在单据右上角，收款码仅显示在样布码单和定金单右下角。每张图片不超过 2 MB。</p>
          {!imageAssetsEnabled && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">图片资产功能未启用；现有历史图片保持不变，启用后可替换或删除。</p>}
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-[repeat(3,minmax(0,var(--fu-upload-single-width)))] gap-4">
            {PRINT_COMPANY_IMAGE_ROLES.map(renderImageField)}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--fu-line)] v2-settings-actions z-10">
          <p className="text-sm text-[var(--fu-muted)]" role="status">{isSaved ? '配置已保存' : '修改后请保存配置'}</p>
          <div className="flex items-center gap-3">
           <Button variant="secondary" type="button" id="btn-reset-profile" onClick={resetToDefault}><RefreshCw className="w-3.5 h-3.5" />恢复系统预设</Button>
           <Button type="submit" id="btn-save-profile" loading={isSaving} disabled={hasUnreadyImage}>{!isSaving && <Save className="w-4 h-4" />}{isSaving ? '保存中…' : hasImageError ? '请处理图片错误' : hasUnreadyImage ? '等待图片准备完成' : '保存配置信息'}</Button>
          </div>
        </div>
      </EditForm>
    </div>
  );
}

function Field({ label, id, value, onChange, required, wide, type='text', maxLength }: { label: string; id: string; value: string; onChange(value: string): void; required?: boolean; wide?: boolean;type?:'text'|'tel';maxLength?:number }) {
  return <div className={wide ? 'fu-field md:col-span-2' : 'fu-field'}>
    <label htmlFor={id}>{label}{required && <span aria-hidden> *</span>}</label>
    <Input type={type} id={id} value={value} onChange={event=>onChange(event.target.value)}
      required={required} maxLength={maxLength}/>
  </div>;
}


function formatImageError(error: unknown): string {
  if (error instanceof ImageAssetClientError) return error.requestId ? `${error.message}（请求 ID：${error.requestId}）` : error.message;
  return error instanceof Error ? error.message : '图片处理失败，请重试。';
}
