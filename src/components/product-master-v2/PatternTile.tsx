import type {ReactNode} from 'react';
import {Check,ZoomIn} from 'lucide-react';
import './patternTile.css';

type TileProps={
 code:string;
 fabricName?:string|null;
 image:ReactNode;
 status?:ReactNode;
 cornerLabel?:string;
 controls?:ReactNode;
 selected?:boolean;
 selectionLabel?:string;
 onPreview?:()=>void;
};

export function PatternTile({code,fabricName,image,status,cornerLabel,controls,selected,selectionLabel='已选',onPreview}:TileProps){
 return <div className="fabric-tile" data-selected={selected||undefined}>
  {image}
  {cornerLabel?<span className="fabric-tile-mark is-existing">{cornerLabel}</span>:selected&&<span className="fabric-tile-mark" aria-hidden="true"><Check size={13} strokeWidth={2.5}/>{selectionLabel}</span>}
  <div className="fabric-caption sample-product-tile-label">
   <b translate="no" className="pattern-image-code">{code}</b>
   {fabricName!==undefined&&<span>{fabricName?.trim()||'—'}</span>}
   {onPreview&&<button type="button" className="dw-zoom" aria-label={'查看原图 '+code} onClick={onPreview}><ZoomIn size={15} aria-hidden="true"/></button>}
   {status&&<span className="sample-product-tile-status">{status}</span>}
  </div>
  {controls}
 </div>;
}
