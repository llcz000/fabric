export function ProductFormHeader({mode}:{mode:'create'|'edit'}){
 return <header className="prd-heading"><h1>{mode==='edit'?'编辑产品':'新增产品'}</h1></header>;
}
