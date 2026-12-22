/** Both catalogs bind the current master as m and fabric as f. The unique
 * product number keeps this join at most one row per card before paging. */
export function cardProductMatch(scope:'gallery'|'sampling'){
 return ` LEFT JOIN (SELECT p.id,p.product_no,p.fabric_id,cw.master_id
  FROM v2_products p JOIN pattern_colorways cw ON cw.id=p.pattern_colorway_id
  WHERE p.product_no=? AND p.is_active=1 AND cw.is_active=1${scope==='sampling'?' AND p.is_available_for_sampling=1':''}
 ) hit ON hit.master_id=m.id AND hit.fabric_id=f.id`;
}
