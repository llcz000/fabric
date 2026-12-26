import type {ReactNode} from 'react';
import {ZoomIn} from 'lucide-react';
import './patternTile.css';

type TileProps={
 code:string;
 fabricName?:string|null;
 image:ReactNode;
 status?:ReactNode;
 controls?:ReactNode;
 onPreview?:()=>void;
};

export function PatternTile({code,fabricName,image,status,controls,onPreview}:TileProps){
 return <div className="fabric-tile">
  {image}
  <div className="fabric-caption sample-product-tile-label">
   <b translate="no" className="pattern-image-code">{code}</b>
   {fabricName!==undefined&&<span>{fabricName?.trim()||'—'}</span>}
   {onPreview&&<button type="button" className="dw-zoom" aria-label={'查看原图 '+code} onClick={onPreview}><ZoomIn size={15} aria-hidden="true"/></button>}
   {status&&<span className="sample-product-tile-status">{status}</span>}
  </div>
  {controls}
 </div>;
}
