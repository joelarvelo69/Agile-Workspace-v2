import {useState,useRef,useEffect,type ReactNode} from 'react';
import {Columns3,Layers,Heart,Copy,RotateCcw,Info,X} from 'lucide-react';
import {api} from './api';
import type {Room,Squad} from './types';
import {Btn,IconButton,Field,TextArea,stored,initialScale,isNum,type ModalState} from './ui';
export function Dialog({modal,room,admin,onClose,onSubmit,onRotate,busy,notify,defaultType}:{modal:ModalState;room:Room|null;admin:string;onClose:()=>void;onSubmit:(data:Record<string,FormDataEntryValue>,kind:string)=>Promise<void>;onRotate:()=>void;busy:boolean;notify:(s:string)=>void;defaultType:'retro'|'poker'}){
 const [teams,setTeams]=useState<Squad[]|null>(null);
 const [loadError,setLoadError]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
   if(modal.type!=='create')return;
   let alive=true;
   setTeams(null);
   setLoadError('');
   api<Squad[]>('/squads','GET',undefined,admin)
     .then(items=>{if(alive)setTeams(items.filter(team=>team.active))})
     .catch(error=>{if(alive)setLoadError(error.message)});
   return ()=>{alive=false};
 },[modal.type,admin,retry]);
 const teamPicker=<>
   <label>Equipo / Squad
     <select name="squadId" required defaultValue="" disabled={!teams?.length}>
       <option value="" disabled>{loadError?'Error al cargar equipos':!teams?'Cargando equipos…':teams.length?'Selecciona un equipo':'No hay equipos activos'}</option>
       {teams?.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}
     </select>
   </label>
   {loadError&&<div role="alert">{loadError} <Btn onClick={()=>setRetry(n=>n+1)}>Reintentar</Btn></div>}
   {teams?.length===0&&<p>Crea o reactiva un equipo en <a href="#squads" onClick={onClose}>Equipos / Squads</a>.</p>}
 </>;
 const [createType,setCreateType]=useState(defaultType);const textRef=useRef<HTMLInputElement>(null);let title='',submit='Guardar',body:ReactNode,form=true;
 const retro=room?.type==='retro'?room:null,poker=room?.type==='poker'?room:null;
 useEffect(()=>{const handler=(ev:KeyboardEvent)=>{if(ev.key==='Escape'&&!busy)onClose()};document.addEventListener('keydown',handler);return()=>document.removeEventListener('keydown',handler)},[busy,onClose]);
 const [access,setAccess]=useState<{publicUrl:string;tunnelStatus:string;dnsFailed?:boolean}|null>(null);
 useEffect(()=>{
   if(modal.type!=='invite')return;
   const controller=new AbortController();
   let timer:number|undefined;
   async function refresh(){
     try{
       const res=await fetch('/api/invitation-origin',{headers:{'ngrok-skip-browser-warning':'1'},cache:'no-store',signal:controller.signal});
       if(!res.ok)throw Error();
       const data=await res.json();
       if(controller.signal.aborted)return;
       setAccess(data);
       if(data.tunnelStatus==='local')return;
     }catch{
       if(controller.signal.aborted)return;
       setAccess({publicUrl:'',tunnelStatus:'offline'});
     }
     timer=window.setTimeout(refresh,4000);
   }
   setAccess(null);
   void refresh();
   return ()=>{controller.abort();window.clearTimeout(timer)};
 },[modal.type]);
 switch(modal.type){
  case 'create':title='Nueva sesión';submit='Crear sesión';body=<><label>Tipo de sesión</label><div className="session-type"><button type="button" className={`type-choice ${createType==='retro'?'selected':''}`} onClick={()=>setCreateType('retro')}><Columns3/> Retrospectiva</button><button type="button" className={`type-choice ${createType==='poker'?'selected':''}`} onClick={()=>setCreateType('poker')}><Layers/> Planning Poker</button></div><input type="hidden" name="type" value={createType}/><Field label="Nombre de la sesión" name="title" placeholder={createType==='retro'?'Ej. Retrospectiva · Sprint 20':'Ej. Refinamiento · Sprint 20'} required max={100}/>{teamPicker}<div className="form-row"><Field label="Sprint" name="sprint" placeholder="Ej. Sprint 20" max={50}/><Field label="Facilitador" name="facilitator" value={stored('aw-facilitator','Joel Arvelo')} required max={60}/></div>{createType==='retro'?<><div className="form-row"><label>Plantilla<select name="template"><option value="classic">Tradicional</option><option value="start">Start / Stop / Continue</option><option value="mood">Mad / Sad / Glad</option><option value="four">4Ls</option></select></label><Field label="Votos por participante" name="voteLimit" value={5} type="number" min={1} max={20} required/></div><label className="check-line"><input type="checkbox" name="anonymous" defaultChecked/> Tarjetas anónimas</label><label className="check-line"><input type="checkbox" name="hideNotes" defaultChecked/> Ocultar tarjetas durante la escritura</label><div className="callout !mb-0"><Heart size={16}/> Incluye «Reconoce un Compañero».</div></>:<Field label="Escala de cartas" name="scale" value={initialScale} required/>}</>;break;
  case 'invite':{if(!room)return null;title='Invitar al equipo';form=false;
  if(access?.tunnelStatus!=='local' && !(access?.tunnelStatus==='ready' && access.publicUrl)){
    body=<div className="callout" role="status"><Info/>{!access||access.tunnelStatus==='checking'?'Verificando el acceso a la sala...':access.dnsFailed?'El DNS no encuentra el dominio de ngrok. El servidor local sigue activo. Volveremos a comprobar el dominio cada 10 segundos.':'El enlace público no responde. La aplicación volverá a comprobarlo automáticamente.'}</div>;
    break;
  }
  const base=access.publicUrl||stored('aw-public-url',location.origin).replace(/\/$/,'');const invite=`${base}/#join=${encodeURIComponent(room.id)}&code=${encodeURIComponent(room.code||'')}`;body=<><p className="sub">Comparte este enlace. Los participantes no necesitan cuenta.</p><label>Enlace de invitación</label><div className="invite-field"><input ref={textRef} readOnly value={invite}/><Btn variant="primary" icon={Copy} onClick={async()=>{try{await navigator.clipboard.writeText(invite);notify('Enlace copiado.')}catch{textRef.current?.select();notify('Selecciona y copia el enlace.')}}}>Copiar</Btn></div><div className="form-row"><label>ID de sala<input readOnly value={room.id}/></label><label>Código privado<input readOnly value={room.code||''}/></label></div>{!room.closed&&<Btn variant="secondary small" icon={RotateCcw} onClick={onRotate}>Renovar código de invitación</Btn>}{/127\.0\.0\.1|localhost/.test(base)&&<div className="callout"><Info/> Este enlace solo funciona en tu PC. Configura una URL de red local o HTTPS para invitados remotos.</div>}</>;break;}
  case 'settings':title='Configuración';body=<><Field label="Nombre del facilitador" name="facilitator" value={stored('aw-facilitator','Joel Arvelo')} required max={60}/><Field label="URL pública o de red local" name="publicUrl" type="url" value={stored('aw-public-url')} placeholder="https://agile.ejemplo.com"/><p className="sub">Deja vacío para utilizar la dirección actual. Para acceso remoto utiliza una URL HTTPS autorizada.</p></>;break;
  case 'add-note':case 'edit-note':title=modal.type==='add-note'?'Agregar tarjeta':'Editar tarjeta';submit=modal.type==='add-note'?'Agregar':'Guardar';body=<TextArea label="Tu comentario" name="text" required max={500} placeholder="Comparte tu reflexión…" value={retro?.notes.find(n=>n.id===modal.id)?.text}/>;break;
  case 'move-note':title='Mover tarjeta';body=<label>Columna de destino<select defaultValue={retro?.notes.find(n=>n.id===modal.id)?.column} name="column">{retro?.columns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>;break;
  case 'rename-column':title='Renombrar columna';body=<Field label="Nombre" name="name" required max={50} value={retro?.columns.find(c=>c.id===modal.id)?.name}/>;break;
  case 'add-action':case 'edit-action':{const a=retro?.actions.find(x=>x.id===modal.id);title=modal.type==='add-action'?'Nuevo compromiso':'Editar compromiso';body=<><TextArea label="Acción de mejora" name="text" value={a?.text} required max={500}/><div className="form-row"><Field label="Responsable" name="owner" value={a?.owner} max={100}/><Field label="Fecha objetivo" name="date" value={a?.date} type="date"/></div></>;break;}
  case 'add-issue':title='Agregar historia';submit='Agregar';body=<><Field label="ID / clave (opcional)" name="key" placeholder="Ej. TELLER-123" max={40}/><Field label="Título de la historia" name="title" required max={200}/><TextArea label="Descripción (opcional)" name="description" placeholder="Contexto y criterios de aceptación"/></>;break;
  case 'finalize':title='Registrar estimación';body=<><label>Estimación acordada<select name="value">{poker?.scale.filter(isNum).map(v=><option key={v} value={v}>{v} SP</option>)}</select></label><p className="sub">Registra el valor consensuado por el equipo, no necesariamente el promedio.</p></>;break;
  case 'timer':title='Temporizador';submit='Aplicar';body=<><Field label="Minutos" name="minutes" type="number" min={0} max={120} value={5} required/><p className="sub">El tiempo se sincroniza para todos. Introduce 0 para detenerlo.</p></>;break;
  case 'confirm':title=modal.title||'Confirmar';submit=modal.acceptLabel||'Confirmar';body=<p className="sub">{modal.message}</p>;break;
  default:return null;
 }
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onClose()}}><section className="modal" role="dialog" aria-modal="true" aria-label={title}><div className="modal-title"><h2>{title}</h2><IconButton icon={X} label="Cerrar ventana" onClick={onClose} disabled={busy}/></div>{form?<form className="form" onSubmit={e=>{e.preventDefault();void onSubmit(Object.fromEntries(new FormData(e.currentTarget)),modal.type)}}>{body}<div className="modal-actions"><Btn onClick={onClose} disabled={busy}>Cancelar</Btn><Btn variant="primary" type="submit" disabled={busy||(modal.type==='create'&&!teams?.length)}>{busy?'Procesando…':submit}</Btn></div></form>:<div className="form">{body}<div className="modal-actions"><Btn onClick={onClose}>Cerrar</Btn></div></div>}</section></div>
}
