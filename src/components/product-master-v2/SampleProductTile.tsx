import React,{type ReactNode} from 'react';
import {SamplePatternThumbnail} from './SamplePatternThumbnail';

export interface SampleProductTileProps{
 productNo:string;fabricName:string|null;patternNo:string;assetId:string|null;url?:string;
 pending?:boolean;failed?:boolean;reload?:(signal:AbortSignal)=>Promise<string|undefined>;
 onOpen?:()=>void;selected?:boolean;status?:string;onTileClick?:()=>void;children?:ReactNode;
}

/** One shared thumbnail + product identity tile for sample picking and sample details. */
export function SampleProductTile({productNo,fabricName,patternNo,assetId,url,pending=false,failed=false,reload,onOpen,selected=false,status,onTileClick,children}:SampleProductTileProps){
 return <div className={'sample-product-tile'+(selected?' is-selected':'')+(onTileClick?' is-tile-selectable':'')}
  onClick={onTileClick}>
  <div className="sample-product-tile-image">
   <SamplePatternThumbnail label={patternNo} assetId={assetId} url={url} pending={pending} failed={failed} reload={reload} onOpen={onOpen}/>
  </div>
  <div className="sample-product-tile-label">
   <b translate="no">{productNo}</b>
   <span>{fabricName?.trim()||'—'}</span>
   {status&&<span className="sample-product-tile-status">{status}</span>}
  </div>
  {children&&<div className="sample-product-tile-controls">{children}</div>}
 </div>;
}
