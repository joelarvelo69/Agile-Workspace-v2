import {useState,useEffect,useRef,useCallback} from 'react';
import {io} from 'socket.io-client';
import {ArrowLeft,Link,Download,Unlock,Trash2,Lock} from 'lucide-react';
import {api,ApiError,exportCsv} from './api';
import type {Room} from './types';
import {Badge,Btn,IconButton,stored,type ModalState,type Mutate} from './ui';
import {Lobby} from './Lobby';
import {RetroBoard} from './RetroBoard';
import {PokerBoard} from './PokerBoard';
import {Dialog} from './Dialog';
import {Squads,type Catalog} from './Squads';
import {Dashboard} from './Dashboard';
import {Shell} from './Shell';
export function App(){
 const [hash,setHash]=useState(location.hash.slice(1)),[admin,setAdmin]=useState(sessionStorage.getItem('aw-admin')||''),[{rooms,squads},setCatalog]=useState<Catalog>({rooms:[],squads:[]}),[room,setRoom]=useState<Room|null>(null),[connected,setConnected]=useState(false),[filter,setFilter]=useState('all'),[theme,setTheme]=useState(stored('aw-theme','light')),[modal,setModal]=useState<ModalState|null>(null),[busy,setBusy]=useState(false),[toast,setToast]=useState<{message:string;error:boolean}|null>(null),[preferences,setPreferences]=useState(0);
 const toastRef=useRef<ReturnType<typeof setTimeout>|null>(null),connectedRef=useRef(false),roomGeneration=useRef(0),modalBusy=useRef(false);
 const notify=useCallback((message:string,error=false)=>{setToast({message,error});if(toastRef.current)clearTimeout(toastRef.current);toastRef.current=setTimeout(()=>setToast(null),4000)},[]);
 const error=(e:unknown)=>notify(e instanceof Error?e.message:String(e),true);
 const go=(h:string)=>{setModal(null);if(location.hash!==`#${h}`)location.hash=h;setHash(h)};
 useEffect(()=>{const handler=()=>{setHash(location.hash.slice(1));setModal(null)};window.addEventListener('hashchange',handler);return()=>window.removeEventListener('hashchange',handler)},[]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('aw-theme',theme)},[theme]);
 const params=new URLSearchParams(hash),inviteId=params.get('join')||'',inviteCode=params.get('code')||'',roomId=params.get('room')||'',isJoin=params.has('join')||hash==='guest',isDashboard=!roomId&&!isJoin&&Boolean(admin),roomToken=roomId?(admin||sessionStorage.getItem('aw-room-'+roomId)||''):'';
 useEffect(()=>{if(!isDashboard)return;let alive=true;api<Catalog>('/rooms','GET',undefined,admin).then(r=>{if(alive)setCatalog(r)}).catch(e=>{if(!alive)return;if(e instanceof ApiError&&e.status===401){setAdmin('');sessionStorage.removeItem('aw-admin');}notify(e.message,true)});return()=>{alive=false}},[isDashboard,admin,notify]);
 useEffect(()=>{
  const generation=++roomGeneration.current;setRoom(null);setConnected(false);connectedRef.current=false;if(!roomId)return;
  if(!roomToken){location.hash='join='+encodeURIComponent(roomId);return;}
  let active=true;let socket:ReturnType<typeof io>|null=null;
  const failed=(e:unknown)=>{if(!active)return;notify(e instanceof Error?e.message:String(e),true);if(e instanceof ApiError&&e.status===401){if(admin){sessionStorage.removeItem('aw-admin');setAdmin('')}sessionStorage.removeItem('aw-room-'+roomId);location.hash='join='+encodeURIComponent(roomId);}else location.hash=admin?'dashboard':'guest';};
  api<Room>(`/rooms/${roomId}/state`,'GET',undefined,roomToken).then(initial=>{if(!active)return;setRoom(initial);socket=io({auth:{roomId,token:roomToken},transports:['websocket','polling'],reconnection:true});socket.on('connect',()=>{if(active){connectedRef.current=true;setConnected(true)}});socket.on('disconnect',()=>{if(active){connectedRef.current=false;setConnected(false)}});socket.on('state',(state:Room)=>{if(active&&generation===roomGeneration.current)setRoom(state)});socket.on('room:deleted',()=>{if(active){notify('La sesión fue eliminada.');location.hash=admin?'dashboard':'guest'}});socket.on('room:error',(msg:string)=>{if(active)failed(new ApiError(msg,401))});socket.on('connect_error',()=>{if(active){setConnected(false);connectedRef.current=false}})}).catch(failed);
  return()=>{active=false;socket?.disconnect();};
 },[roomId,roomToken,admin,notify]);
 const open=(m:ModalState)=>setModal(m),close=()=>setModal(null),confirm=(title:string,message:string,job:()=>Promise<void>)=>open({type:'confirm',title,message,job});
 const act:Mutate=async(op,extra={})=>{const id=roomId,generation=roomGeneration.current;const state=await api<Room>(`/rooms/${id}/action`,'POST',{op,...extra},roomToken);if(generation===roomGeneration.current&&!connectedRef.current)setRoom(state);};
 const safeAct:Mutate=async(op,extra={})=>{try{await act(op,extra)}catch(e){error(e)}};
 async function login(key:string){setBusy(true);try{const r=await api<{token:string}>('/admin/login','POST',{key});sessionStorage.setItem('aw-admin',r.token);setAdmin(r.token);go('dashboard')}catch(e){error(e)}finally{setBusy(false)}}
 async function join(id:string,code:string,name:string){setBusy(true);try{const r=await api<{id:string;token:string}>(`/rooms/${encodeURIComponent(id.trim())}/join`,'POST',{code:code.trim(),name});sessionStorage.setItem('aw-room-'+r.id,r.token);if(admin){sessionStorage.removeItem('aw-admin');setAdmin('')}go('room='+encodeURIComponent(r.id))}catch(e){error(e)}finally{setBusy(false)}}
 async function logout(){try{if(admin)await api('/admin/logout','POST',{},admin)}catch{/* locally discard expired token */}sessionStorage.removeItem('aw-admin');setAdmin('');setCatalog({rooms:[],squads:[]});go('login')}
 function leave(){sessionStorage.removeItem('aw-room-'+roomId);go('guest')}
 function onDashboard(f:string){if(f==='squads'){go('squads');return}setFilter(f);go('dashboard')}
 function toggleTheme(){setTheme(x=>x==='light'?'dark':'light')}
 const rotate=()=>confirm('Renovar invitación','El enlace anterior dejará de admitir invitados nuevos. Las sesiones actuales se conservarán.',async()=>{await act('rotateCode');notify('Invitación renovada.')});
 async function submitModal(data:Record<string,FormDataEntryValue>,kind:string){if(modalBusy.current||!modal)return;modalBusy.current=true;setBusy(true);try{
   switch(kind){
    case 'create':{const payload:Record<string,unknown>={...data,anonymous:data.anonymous==='on',hideNotes:data.hideNotes==='on'};if(data.type==='poker')payload.scale=String(data.scale).split(',').map(x=>x.trim()).filter(Boolean);const r=await api<{id:string}>('/rooms','POST',payload,admin);localStorage.setItem('aw-facilitator',String(data.facilitator));go(`room=${r.id}`);break;}
    case 'settings':{const base=String(data.publicUrl||'').trim();if(base){const url=new URL(base);if(!['http:','https:'].includes(url.protocol)||url.pathname!=='/'||url.username||url.password||url.search||url.hash)throw Error('Usa una URL base válida, sin ruta ni credenciales.');localStorage.setItem('aw-public-url',url.origin);}else localStorage.removeItem('aw-public-url');localStorage.setItem('aw-facilitator',String(data.facilitator));setPreferences(x=>x+1);notify('Configuración guardada.');break;}
    case 'add-note':await act('addNote',{column:modal.id,text:data.text});break;
    case 'edit-note':await act('editNote',{id:modal.id,text:data.text});break;
    case 'move-note':await act('moveNote',{id:modal.id,column:data.column});break;
    case 'rename-column':await act('renameColumn',{id:modal.id,name:data.name});break;
    case 'add-action':await act('addAction',data);break;
    case 'edit-action':await act('updateAction',{id:modal.id,...data});break;
    case 'add-issue':await act('addIssue',data);break;
    case 'finalize':await act('finalize',{value:data.value});break;
    case 'timer':await act('timer',{minutes:Number(data.minutes)});break;
    case 'confirm':await modal.job?.();break;
   }
   setModal(null);
  }catch(e){error(e)}finally{modalBusy.current=false;setBusy(false)}}
 const toastEl=toast?<div className={`toast ${toast.error?'error':''}`} role="status" aria-live="polite">{toast.message}</div>:null;
 if(!roomId&&!isDashboard){return <><Lobby guest={isJoin} inviteId={inviteId} inviteCode={inviteCode} onSwitch={()=>go(isJoin?'login':'guest')} onJoin={(...args)=>void join(...args)} onLogin={key=>void login(key)} theme={theme} onTheme={toggleTheme} busy={busy}/>{toastEl}</>}
 if(roomId&&!room)return <div className="splash"><p className="sub">Cargando sesión…</p>{toastEl}</div>;
 const isHost=!roomId||Boolean(room?.viewer.host),title=hash==='squads'?'Equipos / Squads':room?room.type==='retro'?'Retrospectiva':'Planning Poker':'Resumen';
 return <><Shell key={`shell-${preferences}`} isHost={isHost} title={title} filter={hash==='squads'?'squads':filter} room={room} connected={connected} theme={theme} onTheme={toggleTheme} onDashboard={onDashboard} onSettings={()=>open({type:'settings'})} onLogout={()=>void logout()} onLeave={leave} rooms={rooms}>{isDashboard?hash==='squads'?<Squads rooms={rooms} squads={squads} onSave={async(path,method,body)=>setCatalog(await api<Catalog>(path,method,body,admin))}/>:<Dashboard squadCount={squads.length} rooms={rooms} filter={filter} onFilter={setFilter} onCreate={()=>open({type:'create'})} onOpen={id=>go('room='+id)}/>:room&&<div className="content"><div className="headline room-headline"><div>{room.viewer.host&&<Btn variant="ghost small" icon={ArrowLeft} onClick={()=>onDashboard('all')}>Mis sesiones</Btn>}<h1>{room.title}</h1><p className="sub">{room.squad}{room.sprint?' · '+room.sprint:''} <Badge closed={room.closed}>{room.closed?'Cerrada':title}</Badge></p></div>{room.viewer.host&&<div className="actions-inline"><Btn variant="primary" icon={Link} onClick={()=>open({type:'invite'})}>Invitar</Btn><Btn icon={Download} onClick={()=>void exportCsv(room.id,roomToken,room.type).catch(error)}>Exportar CSV</Btn>{room.closed?<><Btn icon={Unlock} onClick={()=>void api<Room>(`/rooms/${room.id}/reopen`,'POST',{},roomToken).then(setRoom).catch(error)}>Reabrir</Btn><Btn variant="danger" icon={Trash2} onClick={()=>confirm('Eliminar sala','Se borrarán permanentemente sus datos y resultados.',async()=>{await api(`/rooms/${room.id}/delete`,'POST',{},roomToken);go('dashboard')})}>Eliminar</Btn></>:<IconButton icon={Lock} label="Cerrar sesión" onClick={()=>confirm('Cerrar sesión','Los participantes ya no podrán editar ni votar. Podrás reabrirla.',()=>act('close'))}/>}</div>}</div>{room.closed&&<div className="closed-banner"><Lock/> Esta sesión ha finalizado. Sus resultados permanecen disponibles.</div>}{room.type==='retro'?<RetroBoard room={room} act={safeAct} open={open} confirm={confirm}/>:<PokerBoard room={room} act={safeAct} open={open} confirm={confirm}/>}</div>}</Shell>{modal&&<Dialog key={`${modal.type}-${modal.id||''}`} modal={modal} room={room} squads={squads} onClose={close} onSubmit={submitModal} onRotate={rotate} busy={busy} notify={notify} defaultType={filter==='poker'?'poker':'retro'}/>} {toastEl}</>
}
