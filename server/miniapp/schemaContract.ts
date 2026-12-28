import type {SampleTx} from '../customer-samples/scanRepository';

export async function verifyMiniappTables(db:Pick<SampleTx,'query'>){
 for(const statement of [
  'SELECT id,title,cover_asset_id,sort_order,is_active FROM miniapp_themes LIMIT 0',
  'SELECT master_id,theme_id FROM miniapp_pattern_themes LIMIT 0',
  'SELECT product_id,featured_order FROM miniapp_featured_products LIMIT 0',
  'SELECT id,featured_limit FROM miniapp_settings LIMIT 0',
  'SELECT theme_id,background_color FROM miniapp_theme_colors LIMIT 0',
  'SELECT theme_id,description,managed_cover_id FROM miniapp_theme_text LIMIT 0',
  'SELECT id,config FROM miniapp_spotlights LIMIT 0',
  'SELECT id,spotlight_id FROM miniapp_spotlight_selection LIMIT 0',
  'SELECT id,openid_hash,profile,customer_id,contact_id,confirmed_key FROM miniapp_accounts LIMIT 0',
  'SELECT session_id,account_id,request_id,submission_hash,contact,selection,needs_match,started_at,revision FROM miniapp_orders LIMIT 0',
  'SELECT id,contact_name,mobile,wechat FROM miniapp_company_contact LIMIT 0',
  'SELECT id,introduction FROM miniapp_company_intro LIMIT 0'
 ])await db.query(statement);
}
