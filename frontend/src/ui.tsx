import {useEffect,useState,type ReactNode} from 'react';
import {Clock,type LucideIcon} from 'lucide-react';
import type {Phase} from './types';
export const stages:[Phase,string][]=[['write','Escritura'],['discuss','Discusión'],['vote','Votación'],['actions','Compromisos']];
export const initialScale='0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, ?, ☕';
export const initials=(s:string)=>s.split(/\s+/).filter(Boolean).slice(0,2).map(p=>p[0].toUpperCase()).join('');
export const dateLabel=(s:string)=>new Date(s).toLocaleDateString('es-DO',{day:'numeric',month:'short',year:'numeric'});
export const stored=(key:string,fallback='')=>localStorage.getItem(key)||fallback;
export function Btn({children,onClick,icon:Icon,variant='secondary',disabled=false,type='button'}:{children?:ReactNode;onClick?:()=>void;icon?:LucideIcon;variant?:string;disabled?:boolean;type?:'button'|'submit'}){return <button type={type} className={`btn ${variant}`} onClick={onClick} disabled={disabled}>{Icon&&<Icon/>}{children}</button>}
export function IconButton({icon:Icon,label,onClick,disabled=false}:{icon:LucideIcon;label:string;onClick:()=>void;disabled?:boolean}){return <button type="button" title={label} aria-label={label} className="icon-btn" disabled={disabled} onClick={onClick}><Icon/></button>}
export function Brand(){return <div className="brand"><div className="logo">A<span className="text-[12px]">·</span></div><div><strong>Agile Workspace</strong><small>SOFTGEEK TECHNOLOGY</small></div></div>}
export function CardsArt(){return <div className="hero-graphic"><div className="hero-card">3</div><div className="hero-card">5</div><div className="hero-card">8</div></div>}
export function Field({label,name,placeholder,value,required=false,type='text',max,min,list}:{label:string;name:string;placeholder?:string;value?:string|number;required?:boolean;type?:string;max?:number;min?:number;list?:string}){return <label>{label}<input name={name} type={type} placeholder={placeholder} defaultValue={value} required={required} maxLength={type==='text'?max:undefined} max={type==='number'?max:undefined} min={min} list={list}/></label>}
export function TextArea({label,name,value='',placeholder,max=1500,required=false}:{label:string;name:string;value?:string;placeholder?:string;max?:number;required?:boolean}){return <label>{label}<textarea name={name} defaultValue={value} placeholder={placeholder} maxLength={max} required={required}/></label>}
export function Badge({children,closed=false}:{children:ReactNode;closed?:boolean}){return <span className={`badge ${closed?'closed':''}`}>{children}</span>}
export function Timer({end,onSet}:{end:number|null;onSet?:()=>void}){const [now,setNow]=useState(Date.now());useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),500);return()=>clearInterval(t)},[]);const seconds=end===null?null:Math.max(0,Math.ceil((end-now)/1000));return <div className="actions-inline"><span className={`timer ${seconds===0?'text-red-500':''}`}><Clock/>{seconds===null?'--:--':`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`}</span>{onSet&&<IconButton icon={Clock} label="Configurar temporizador" onClick={onSet}/>}</div>}
export type ModalState={type:string;id?:string;title?:string;message?:string;acceptLabel?:string;job?:()=>Promise<void>};
export type Mutate=(op:string,extra?:Record<string,unknown>)=>Promise<void>;
export const isNum=(v:string)=>/^\d+(\.\d+)?$/.test(v);
