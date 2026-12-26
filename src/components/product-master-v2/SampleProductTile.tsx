import {PatternTile} from './PatternTile';
import React,{type ReactNode} from 'react';
import {SamplePatternThumbnail} from './SamplePatternThumbnail';

export interface SampleProductTileProps{
 productNo:string;fabricName:string|null;patternNo:string;assetId:string|null;url?:string;
 pending?:boolean;failed?:boolean;reload?:(signal:AbortSignal)=>Promise<string|undefined>;
 cornerLabel?:string;showSelectionMark?:boolean;onPreview?:()=>void;onImageClick?:()=>void;onOpen?:()=>void;selected?:boolean;status?:string;onTileClick?:()=>void;children?:ReactNode;
}

/** One shared thumbnail + product identity tile for sample picking and sample details. */
export function SampleProductTile({productNo,fabricName,patternNo,assetId,url,pending=false,failed=false,reload,cornerLabel,showSelectionMark=false,onPreview,onImageClick,onOpen,selected=false,status,onTileClick,children}:SampleProductTileProps){
 return <div className={'sample-product-tile'+(selected?' is-selected':'')+(onTileClick?' is-tile-selectable':'')}
  onClick={onTileClick}>
  <PatternTile code={productNo} fabricName={fabricName} status={status} cornerLabel={cornerLabel} selected={showSelectionMark&&selected} onPreview={onPreview}
   image={<div className="sample-product-tile-image" onClick={onImageClick} data-selectable={!!onImageClick}>
    <SamplePatternThumbnail label={patternNo} assetId={assetId} url={url} pending={pending} failed={failed} reload={reload} onOpen={onOpen}/>
   </div>}
   controls={children&&<div className="sample-product-tile-controls">{children}</div>}/>
 </div>;
}
