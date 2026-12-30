import {Injectable,HttpException,OnModuleDestroy} from '@nestjs/common';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {Store} from './store.js';
import type {Room,Retro,Poker,Viewer,Payload,Phase} from './types.js';
const random=(n=24)=>randomBytes(n).toString('base64url');
const digest=(s:unknown)=>createHash('sha256').update(String(s)).digest('hex');
const equal=(a:unknown,b:unknown)=>timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)));
const fail=(status:number,message:string):never=>{throw new HttpException({error:message},status)};
function str(v:unknown,max=200,required=true):string{if(typeof v!=='string')return fail(400,'Texto inválido.');const value=v.trim();if(value.length>max||(required&&!value))return fail(400,`Introduce un texto de ${required?'1 a ': 'hasta '}${max} caracteres.`);return value;}
const templates:Record<string,string[]>={classic:['¿Qué salió bien?','¿Qué podemos mejorar?','Acciones propuestas'],start:['Comenzar','Detener','Continuar'],mood:['Mad · Molesto','Sad · Triste','Glad · Feliz'],four:['Liked · Me gustó','Learned · Aprendí','Lacked · Me faltó','Longed · Deseé']};
const defaultScale=['0','1','2','3','5','8','13','21','34','55','89','?','☕'];
const phases:Phase[]=['write','discuss','vote','actions'];
const recognition={id:'recognition',name:'Reconoce un Compañero',color:'rose'};
function ensureRecognition(r:Room){if(r.type!=='retro'||r.columns.some(c=>c.id===recognition.id||c.name===recognition.name))return false;r.columns.push({...recognition});return true;}
function onlyHost(v:Viewer){if(!v.host)fail(403,'Solo el facilitador puede realizar esta acción.');}
const isNumeric=(v:string)=>/^\d+(\.\d+)?$/.test(v);
function csvCell(v:unknown){let s=String(v??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}

@Injectable()
export class WorkspaceService implements OnModuleDestroy {
  private rooms:Room[];
  private admins=new Map<string,number>();
  private attempts=new Map<string,{count:number;since:number}>();
  private presence=new Map<string,Map<string,number>>();
  private listeners=new Set<(id:string,deleted:boolean)=>void>();
  private cleanup:NodeJS.Timeout;
  constructor(readonly store:Store){
    this.rooms=store.load();
    const known=new Set(store.squads().map(s=>s.name));
    for(const name of new Set(this.rooms.map(r=>r.squad))){
      if(!known.has(name))store.saveSquad(random(9),name);
    }
    for(const r of this.rooms)if(!r.closed&&ensureRecognition(r))store.save(r);
    this.cleanup=setInterval(()=>{const now=Date.now();for(const [k,a] of this.attempts)if(now-a.since>60000)this.attempts.delete(k);for(const [k,exp] of this.admins)if(exp<now)this.admins.delete(k)},60000).unref();
  }
  onModuleDestroy(){clearInterval(this.cleanup);}
  subscribe(fn:(id:string,deleted:boolean)=>void){this.listeners.add(fn);return ()=>this.listeners.delete(fn)}
  private changed(id:string,deleted=false){for(const fn of this.listeners)fn(id,deleted);}
  private persist(r:Room){this.store.save(r);this.rooms=this.rooms.map(x=>x.id===r.id?r:x);this.changed(r.id);}
  find(id:string){return this.rooms.find(r=>r.id===id)??fail(404,'Sala no encontrada.');}
  private rate(key:string,max:number){const now=Date.now();let a=this.attempts.get(key);if(!a||now-a.since>60000)a={count:0,since:now};a.count++;this.attempts.set(key,a);if(a.count>max)fail(429,'Demasiados intentos. Inténtalo más tarde.');}
  login(key:unknown,ip:string){this.rate('login:'+ip,8);if(typeof key!=='string'||!equal(key,this.store.key))fail(401,'Clave incorrecta.');const token=random();this.admins.set(token,Date.now()+24*3600000);return{token};}
  admin(token:string){const exp=this.admins.get(token);if(!exp||exp<Date.now())fail(401,'Inicia sesión como facilitador.');return token;}
  logout(token:string){this.admin(token);this.admins.delete(token);for(const r of this.rooms)this.changed(r.id);return{ok:true};}
  auth(r:Room,token:string):Viewer{if((this.admins.get(token)??0)>Date.now())return{host:true,id:'host',name:r.facilitator};const p=token?r.people.find(p=>p.tokenHash===digest(token)):undefined;if(!p)return fail(401,'Vuelve a entrar con tu enlace de invitación.');return{host:false,id:p.id,name:p.name};}
  presenceChange(id:string,viewerId:string,delta:number){let map=this.presence.get(id);if(!map){map=new Map();this.presence.set(id,map)}const n=(map.get(viewerId)??0)+delta;if(n<=0)map.delete(viewerId);else map.set(viewerId,n);if(!map.size)this.presence.delete(id);this.changed(id);}
  private online(r:Room,id:string){return Boolean(this.presence.get(r.id)?.get(id))}
  private memberName(r:Room,id:string){return id==='host'?r.facilitator:r.people.find(p=>p.id===id)?.name||'Participante';}
  state(r:Room,v:Viewer){
    const base={id:r.id,type:r.type,title:r.title,squad:r.squad,sprint:r.sprint,facilitator:r.facilitator,createdAt:r.createdAt,closed:r.closed,viewer:v,people:[{id:'host',name:r.facilitator,host:true,online:this.online(r,'host')},...r.people.map(({id,name})=>({id,name,host:false,online:this.online(r,id)}))],timer:r.timer,...(v.host?{code:r.code}:{})};
    if(r.type==='retro'){const hidden=r.hideNotes&&r.phase==='write';return{...base,type:'retro' as const,phase:r.phase,columns:r.columns,anonymous:r.anonymous,hideNotes:r.hideNotes,voteLimit:r.voteLimit,notes:r.notes.filter(n=>!hidden||v.host||n.author===v.id).map(n=>({id:n.id,column:n.column,text:n.text,mine:n.author===v.id,author:r.anonymous?'Anónimo':this.memberName(r,n.author),votes:n.votes.length,voted:n.votes.includes(v.id)})),noteCount:r.notes.length,votesUsed:r.notes.filter(n=>n.votes.includes(v.id)).length,actions:r.actions};}
    return{...base,type:'poker' as const,scale:r.scale,issues:r.poker.issues,activeId:r.poker.activeId,revealed:r.poker.revealed,votes:Object.fromEntries(Object.entries(r.poker.votes).map(([id,value])=>[id,r.poker.revealed||id===v.id?value:true])),round:r.poker.round};
  }
  squads(token:string){this.admin(token);return this.store.squads();}
  saveSquad(token:string,b:Payload,id?:string){
    const squads=this.squads(token);
    const current=squads.find(s=>s.id===id);
    if(id&&!current)return fail(404,'Equipo no encontrado.');
    if(b.active!==undefined&&typeof b.active!=='boolean')return fail(400,'Estado inválido.');
    const active=typeof b.active==='boolean'?b.active:current?.active??true;
    const name=current&&b.name===undefined?current.name:str(b.name,80);
    if(squads.some(s=>s.id!==id&&s.name.toLowerCase()===name.toLowerCase()))
      return fail(409,'Ya existe un equipo con ese nombre.');
    const updated=current?.name===name?[]:this.rooms.filter(r=>r.squad===current?.name).map(r=>({...r,squad:name}));
    this.store.saveSquad(id??random(9),name,updated,active);
    if(updated.length){
      this.rooms=this.rooms.map(r=>r.squad===current?.name?{...r,squad:name}:r);
      for(const room of updated)this.changed(room.id);
    }
    return this.list(token);
  }
  deleteSquad(token:string,id:string){
    const team=this.squads(token).find(s=>s.id===id);
    if(!team)return fail(404,'Equipo no encontrado.');
    if(this.rooms.some(r=>r.squad===team.name))return fail(409,'El equipo tiene sesiones vinculadas.');
    this.store.deleteSquad(id);
    return this.list(token);
  }
  list(token:string){this.admin(token);return{squads:this.store.squads(),rooms:this.rooms.map(r=>({id:r.id,title:r.title,squad:r.squad,sprint:r.sprint,type:r.type,closed:r.closed,createdAt:r.createdAt,people:r.people.length+(this.online(r,'host')?1:0),actions:r.type==='retro'?r.actions.filter(a=>!a.done).length:0,progress:r.type==='poker'?{done:r.poker.issues.filter(i=>i.estimate!==null).length,total:r.poker.issues.length}:null})).reverse()};}
  create(token:string,b:Payload){
    this.admin(token);if(b.type!=='retro'&&b.type!=='poker')return fail(400,'Tipo de sesión inválido.');if(this.rooms.length>=1000)fail(409,'Límite de salas.');
    const squads=this.store.squads();
    const selected=squads.find(s=>s.id===b.squadId);
    if(b.squadId!==undefined&&!selected)return fail(409,'El equipo ya no existe. Vuelve a abrir Nueva sesión.');
    const base={id:random(9),code:random(12),title:str(b.title,100),squad:selected?.name??str(b.squad,80),sprint:str(b.sprint||'',50,false),facilitator:str(b.facilitator||'Facilitador',60),createdAt:new Date().toISOString(),closed:false,people:[],timer:null};let r:Room;
    if(b.type==='retro'){const votes=Number(b.voteLimit??5);if(!Number.isInteger(votes)||votes<1||votes>20)fail(400,'Votos: 1 a 20.');const template=typeof b.template==='string'&&Object.hasOwn(templates,b.template)?templates[b.template]:templates.classic;r={...base,type:'retro',columns:template.map((name,i)=>({id:'c'+i,name,color:['mint','peach','sky','lavender'][i]})),phase:'write',anonymous:b.anonymous!==false,hideNotes:b.hideNotes!==false,voteLimit:votes,notes:[],actions:[]};ensureRecognition(r);}else{const scale=Array.isArray(b.scale)?[...new Set(b.scale.map(x=>str(x,8)))]:[...defaultScale];if(scale.length<2||scale.length>20||!scale.some(isNumeric))fail(400,'Escala: 2-20 cartas y al menos un valor numérico.');r={...base,type:'poker',scale,poker:{issues:[],activeId:null,revealed:false,votes:{},round:0}};}
    const team=selected??squads.find(s=>s.name===r.squad)??squads.find(s=>s.name.toLowerCase()===r.squad.toLowerCase());
    if(team&&!team.active)return fail(409,'Equipo inhabilitado. Reactívalo en Equipos / Squads para crear sesiones.');
    if(team){r.squad=team.name;this.store.save(r);}
    else this.store.saveSquad(random(9),r.squad,[r]);
    this.rooms.push(r);return{id:r.id};
  }
  join(id:string,b:Payload,ip:string){this.rate('join:'+ip,100);const r=structuredClone(this.find(id));if(!equal(b.code||'',r.code))fail(403,'Enlace o código de acceso incorrecto.');if(r.closed)fail(409,'La sala está cerrada.');if(r.people.length>=80)fail(409,'Se alcanzó el límite de participantes.');const name=str(b.name,60),token=random();r.people.push({id:random(8),name,tokenHash:digest(token)});this.persist(r);return{token,id};}
  get(id:string,token:string){const r=this.find(id);return this.state(r,this.auth(r,token));}
  reopen(id:string,token:string){const r=structuredClone(this.find(id)),v=this.auth(r,token);onlyHost(v);r.closed=false;ensureRecognition(r);this.persist(r);return this.state(r,v);}
  remove(id:string,token:string){const r=this.find(id),v=this.auth(r,token);onlyHost(v);if(!r.closed)fail(409,'Cierra la sala antes de eliminarla.');this.store.delete(id);this.rooms=this.rooms.filter(x=>x.id!==id);this.changed(id,true);return{ok:true};}
  action(id:string,token:string,b:Payload){const r=structuredClone(this.find(id)),v=this.auth(r,token);if(r.closed)fail(409,'La sala está cerrada.');
    if(b.op==='close'){onlyHost(v);r.closed=true;r.timer=null;}
    else if(b.op==='rotateCode'){onlyHost(v);r.code=random(12);}
    else if(b.op==='timer'){onlyHost(v);const n=Number(b.minutes);if(!Number.isInteger(n)||n<0||n>120)fail(400,'Duración de 0 a 120 minutos.');r.timer=n?Date.now()+n*60000:null;}
    else if(r.type==='retro')this.retro(r,v,b);else this.poker(r,v,b);
    this.persist(r);return this.state(r,v);
  }
  private retro(r:Retro,v:Viewer,b:Payload){const note=()=>r.notes.find(x=>x.id===b.id)??fail(404,'Tarjeta no encontrada.');const commitment=()=>r.actions.find(x=>x.id===b.id)??fail(404,'Compromiso no encontrado.');
    switch(b.op){
      case 'phase':onlyHost(v);if(!phases.includes(b.phase as Phase))fail(400,'Fase inválida.');r.phase=b.phase as Phase;r.timer=null;break;
      case 'addNote':{if(r.phase!=='write'&&!v.host)fail(409,'La escritura ha finalizado.');const column=r.columns.find(c=>c.id===b.column)??fail(400,'Columna inválida.');if(r.notes.length>=300)fail(409,'Límite de 300 tarjetas.');r.notes.push({id:random(8),column:column.id,text:str(b.text,500),author:v.id,votes:[]});break;}
      case 'editNote':{const n=note();if(!(v.host||n.author===v.id&&r.phase==='write'))fail(403,'No puedes editar esta tarjeta.');n.text=str(b.text,500);break;}
      case 'deleteNote':{const n=note();if(!(v.host||n.author===v.id&&r.phase==='write'))fail(403,'No puedes eliminar esta tarjeta.');r.notes=r.notes.filter(x=>x.id!==n.id);break;}
      case 'moveNote':{onlyHost(v);const n=note(),column=r.columns.find(c=>c.id===b.column)??fail(400,'Columna inválida.');n.column=column.id;break;}
      case 'voteNote':{if(r.phase!=='vote')fail(409,'La votación aún no está abierta.');const n=note();if(n.votes.includes(v.id))n.votes=n.votes.filter(x=>x!==v.id);else{if(r.notes.filter(n=>n.votes.includes(v.id)).length>=r.voteLimit)fail(409,'Has utilizado todos tus votos.');n.votes.push(v.id);}break;}
      case 'addAction':onlyHost(v);if(r.actions.length>=150)fail(409,'Límite de compromisos.');r.actions.push({id:random(8),text:str(b.text,500),owner:str(b.owner||'',100,false),date:str(b.date||'',30,false),done:false});break;
      case 'updateAction':{onlyHost(v);const a=commitment();const changes={...a};if(typeof b.done==='boolean')changes.done=b.done;if(b.text!==undefined)changes.text=str(b.text,500);if(b.owner!==undefined)changes.owner=str(b.owner,100,false);if(b.date!==undefined)changes.date=str(b.date,30,false);Object.assign(a,changes);break;}
      case 'deleteAction':onlyHost(v);r.actions=r.actions.filter(a=>a.id!==commitment().id);break;
      case 'clearColumn': {
        onlyHost(v);
        if(!r.columns.some(c=>c.id===b.id)) fail(404,'Columna no encontrada.');
        r.notes=r.notes.filter(n=>n.column!==b.id);
        break;
      }
      case 'renameColumn':{onlyHost(v);const c=r.columns.find(c=>c.id===b.id)??fail(404,'Columna no encontrada.');c.name=str(b.name,50);break;}
      default:fail(400,'Acción inválida.');
    }
  }
  private poker(r:Poker,v:Viewer,b:Payload){const p=r.poker,current=()=>p.issues.find(i=>i.id===p.activeId)??fail(409,'Selecciona una historia antes de votar.');const reset=()=>{p.votes={};p.revealed=false;p.round++;};
    switch(b.op){
      case 'addIssue':{onlyHost(v);if(p.issues.length>=200)fail(409,'Límite de 200 historias.');const issue={id:random(8),key:str(b.key||'',40,false),title:str(b.title,200),description:str(b.description||'',1500,false),estimate:null};p.issues.push(issue);if(!p.activeId){p.activeId=issue.id;reset();}break;}
      case 'selectIssue':{onlyHost(v);const i=p.issues.find(i=>i.id===b.id)??fail(404,'Historia no encontrada.');if(p.activeId!==i.id){p.activeId=i.id;reset();}break;}
      case 'deleteIssue':onlyHost(v);p.issues=p.issues.filter(i=>i.id!==b.id);if(p.activeId===b.id){p.activeId=p.issues[0]?.id||null;reset();}break;
      case 'castVote':current();if(p.revealed)fail(409,'La ronda ya fue revelada.');if(b.value===null)delete p.votes[v.id];else{const vote=str(b.value,8);if(!r.scale.includes(vote))fail(400,'Estimación inválida.');p.votes[v.id]=vote;}break;
      case 'reveal':onlyHost(v);current();if(!Object.keys(p.votes).length)fail(409,'No hay votos.');p.revealed=true;r.timer=null;break;
      case 'reset':onlyHost(v);current();reset();break;
      case 'finalize':{onlyHost(v);const i=current(),value=str(b.value,8);if(!p.revealed)fail(409,'Revela los votos antes de registrar el consenso.');if(!r.scale.includes(value)||!isNumeric(value))fail(400,'Selecciona un valor numérico de la escala.');i.estimate=value;i.result={round:p.round,time:new Date().toISOString(),votes:Object.entries(p.votes).map(([id,value])=>({name:this.memberName(r,id),value}))};break;}
      default:fail(400,'Acción inválida.');
    }
  }
  export(id:string,token:string){const r=this.find(id);onlyHost(this.auth(r,token));let rows:unknown[][]=[['Squad',r.squad],['Sprint',r.sprint],['Sesión',r.title],[]];if(r.type==='retro'){rows.push(['Columna','Tarjeta','Autor','Votos']);for(const n of r.notes)rows.push([r.columns.find(c=>c.id===n.column)?.name,n.text,r.anonymous?'Anónimo':this.memberName(r,n.author),n.votes.length]);rows.push([],['Compromiso','Responsable','Fecha','Estado']);for(const a of r.actions)rows.push([a.text,a.owner,a.date,a.done?'Completado':'Pendiente']);}else{rows.push(['ID','Historia','Descripción','Estimación final','Votos de ronda final']);for(const i of r.poker.issues)rows.push([i.key,i.title,i.description,i.estimate,i.result?.votes.map(v=>`${v.name}: ${v.value}`).join(' | ')||'']);}return{filename:`agile-${r.type}-${r.id}.csv`,content:'\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')};}
}
