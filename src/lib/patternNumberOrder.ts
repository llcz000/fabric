export type PatternNumberSort='numberAsc'|'numberDesc';
export const defaultPatternNumberSort='numberDesc' satisfies PatternNumberSort;

const numericOrder=new Intl.Collator('en',{numeric:true});

export function comparePatternNumbers(a:string,b:string,sort:PatternNumberSort){
 const normalize=(value:string)=>/^[A-Za-z]*(\d+)$/.exec(value)?.[1]??value;
 return (sort==='numberDesc'?-1:1)*numericOrder.compare(normalize(a),normalize(b));
}
