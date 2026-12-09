import {useEffect,useRef,useState} from 'react'
import {ChevronDown,Check,Filter} from 'lucide-react'
export default function AnalyticsFilter({label,value,onChange,options}:{label:string;value:string;onChange:(v:string)=>void;options:{value:string;label:string}[]}){
 const [open,setOpen]=useState(false);const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);
 return <div ref={root} className="ri-filter-control" onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);root.current?.querySelector('button')?.focus()}}}><button type="button" className="ri-filter-trigger" aria-label={label+": "+(options.find(o=>o.value===value)?.label??label)} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Filter size={19}/><span><small>{label}</small><b>{options.find(o=>o.value===value)?.label??label}</b></span><ChevronDown size={18}/></button>{open&&<div className="ri-filter-menu" role="group" aria-label={label}>{options.map(o=><button type="button" key={o.value} aria-pressed={o.value===value} onClick={()=>{onChange(o.value);setOpen(false);root.current?.querySelector('button')?.focus()}}><span>{o.label}</span>{o.value===value&&<Check size={17}/>}</button>)}</div>}</div>
}
