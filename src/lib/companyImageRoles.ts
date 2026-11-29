export const PRINT_COMPANY_IMAGE_ROLES=['brand_logo','wechat_qr','alipay_qr'] as const;
export const CONTACT_COMPANY_IMAGE_ROLES=['miniapp_wechat_qr','miniapp_xiaohongshu_qr'] as const;
export const COMPANY_IMAGE_ROLES=[...PRINT_COMPANY_IMAGE_ROLES,...CONTACT_COMPANY_IMAGE_ROLES] as const;
export type CompanyImageRole=typeof COMPANY_IMAGE_ROLES[number];
export const isContactCompanyImageRole=(role:CompanyImageRole)=>CONTACT_COMPANY_IMAGE_ROLES.some(value=>value===role);
