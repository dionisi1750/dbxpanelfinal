import { useCallback, useState } from 'react';
export function useHistory<T>(initial:T) {
 const [history,setHistory]=useState({past:[] as T[],present:initial,future:[] as T[]});
 const set=useCallback((value:T|((old:T)=>T))=>setHistory(h=>{const next=typeof value==='function'?(value as (old:T)=>T)(h.present):value;if(JSON.stringify(next)===JSON.stringify(h.present))return h;return {past:[...h.past.slice(-49),h.present],present:next,future:[]};}),[]);
 const undo=()=>setHistory(h=>{const prev=h.past.at(-1);return prev===undefined?h:{past:h.past.slice(0,-1),present:prev,future:[h.present,...h.future]};});
 const redo=()=>setHistory(h=>{const next=h.future[0];return next===undefined?h:{past:[...h.past,h.present],present:next,future:h.future.slice(1)};});
 return {value:history.present,set,undo,redo,canUndo:history.past.length>0,canRedo:history.future.length>0};
}
