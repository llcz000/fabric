import type {ReactNode} from 'react';
import {PatternTile} from './PatternTile';

type RankingProps={
 code:string;
 fabricName:string;
 selectionCount:number;
 image:ReactNode;
 variant?:'standard'|'dashboard';
};

/** Ordering and thumbnail resolution belong to the caller. */
export function RankingTile({code,fabricName,selectionCount,image,variant='standard'}:RankingProps){
 const dashboard=variant==='dashboard';
 return <PatternTile code={code} image={image} controls={
  <span className={dashboard?'flex items-start justify-between gap-0.5 leading-5':'media-bar flex flex-wrap items-center justify-between gap-1 text-xs'}>
   <span className={dashboard?'min-w-0 text-slate-600 @max-[416px]:tracking-tight':undefined}>{fabricName}</span>
   <span className={dashboard?'max-w-[60%] shrink-0 text-right text-blue-700 tabular-nums':undefined}>
    {dashboard&&<span className="sr-only">选样次数</span>}
    <strong className={dashboard?'text-sm leading-5 font-semibold @min-[1160px]:text-base':undefined}>
     {selectionCount}{!dashboard&&' 次'}
    </strong>{dashboard&&' 次'}
   </span>
  </span>
 }/>;
}
