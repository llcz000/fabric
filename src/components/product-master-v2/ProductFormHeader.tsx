export function ProductFormHeader({mode,busy,onSwitch}:{
 mode:'batch'|'create'|'edit';busy:boolean;onSwitch?:()=>void;
}){
 return <header className="prd-heading">
  <h1>{mode==='edit'?'编辑产品':'新增产品'}</h1>
  {mode!=='edit'&&onSwitch&&<div role="group" aria-label="新增方式" className="prd-modes">
   {(['batch','create'] as const).map(key=><button key={key} type="button" aria-pressed={mode===key}
    disabled={busy} onClick={mode===key?undefined:onSwitch}>{key==='batch'?'批量新增':'单个新增'}</button>)}
  </div>}
 </header>;
}
