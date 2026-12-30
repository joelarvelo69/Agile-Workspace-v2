import {useState} from 'react';
import type {Squad,Summary} from './types';
import {Badge,Btn,Field} from './ui';

export type Catalog={rooms:Summary[];squads:Squad[]};
export type SquadProps=Catalog & {onSave:(path:string,method:string,body?:{name:string}|{active:boolean})=>Promise<void>};

export function Squads({rooms,squads,onSave}:SquadProps){
 const [editing,setEditing]=useState<Squad|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [filter,setFilter]=useState('all');
 const visible=squads.filter(s=>filter==='all'||s.active===(filter==='active'));
 async function save(team:Squad|null,body?:{name:string}|{active:boolean}){
   setBusy(true);
   setError('');
   try{
     await onSave(team?'/squads/'+team.id:'/squads',!body?'DELETE':team?'PATCH':'POST',body);
     if(body&&'name' in body)setFilter('all');
     setEditing(null);
   }catch(e){setError((e as Error).message)}
   finally{setBusy(false)}
 }
 return <div className="content"><div className="headline"><div><h1>Equipos / Squads</h1><p className="sub">Los equipos inhabilitados conservan sus sesiones y no admiten nuevas.</p></div></div><section className="room-card squad-panel">
   <h2>{editing?'Editar equipo':'Nuevo equipo'}</h2>
   <form className="squad-tools" key={editing?.id??squads.length} onSubmit={e=>{
     e.preventDefault();
     void save(editing,{name:String(new FormData(e.currentTarget).get('name'))});
   }}>
     <Field label="Nombre del equipo" name="name" value={editing?.name} required max={80} placeholder="Ej. Plataforma"/>
     <Btn variant="primary" type="submit" disabled={busy}>{editing?'Guardar cambios':'Agregar equipo'}</Btn>
     {editing&&<Btn disabled={busy} onClick={()=>{setEditing(null);setError('')}}>Cancelar</Btn>}
   </form>
   {error&&<p role="alert">{error}</p>}
   <p className="sub">{editing?'El cambio de nombre se aplicará a todas sus sesiones.':squads.length?'Solo puedes eliminar equipos sin sesiones.':'Aún no hay equipos.'}</p>
 </section>
 <div className="section-header"><h2>Listado de equipos ({visible.length})</h2>
   <div className="tabs">{[['all','Todos'],['active','Activos'],['inactive','Inhabilitados']].map(([id,label])=>
     <button key={id} className={filter===id?'tab active':'tab'} onClick={()=>setFilter(id)}>{label}</button>)}</div>
 </div>
 <section className="room-card squad-panel">
   {!visible.length&&<p className="sub">No hay equipos en esta lista.</p>}
   {visible.map(team=>{
     const count=rooms.filter(r=>r.squad===team.name).length;
     return <div className="squad-tools" key={team.id}>
       <strong>{team.name}</strong><Badge closed={!team.active}>{team.active?"Activo":"Inhabilitado"}</Badge><span className="sub">{count} {count===1?'sesión':'sesiones'}</span>
       <Btn variant="secondary small" disabled={busy} onClick={()=>{setEditing(team);setError('');document.querySelector('.squad-panel')?.scrollIntoView({block:'center'})}}>Editar</Btn>
       <Btn variant="secondary small" disabled={busy||!!editing} onClick={()=>{
         if(!team.active||window.confirm('¿Inhabilitar «'+team.name+'» para nuevas sesiones?'))void save(team,{active:!team.active});
       }}>{team.active?'Inhabilitar':'Reactivar'}</Btn>
       <Btn variant="secondary small" disabled={busy||!!count||!!editing} onClick={()=>{if(window.confirm('¿Eliminar el equipo «'+team.name+'»?'))void save(team)}}>Eliminar</Btn>
     </div>
   })}
 </section></div>
}
