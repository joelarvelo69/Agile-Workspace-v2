import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {io} from 'socket.io-client';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
const root=dirname(dirname(fileURLToPath(import.meta.url))),data=mkdtempSync(join(tmpdir(),'agile-nest-'));
const oldToken='legacy-participant-token-for-test';
const legacy=(id,closed)=>({id,type:'retro',title:'Retro anterior',squad:'Squad ficticio',sprint:'Sprint 1',facilitator:'Joel',code:'old-code',createdAt:'2026-01-01T12:00:00.000Z',closed,people:[{id:'guest',name:'Ana',tokenHash:createHash('sha256').update(oldToken).digest('hex')}],timer:null,columns:[{id:'c0',name:'¿Qué salió bien?',color:'mint'},{id:'c1',name:'¿Qué podemos mejorar?',color:'peach'},{id:'c2',name:'Acciones propuestas',color:'sky'}],phase:'write',anonymous:true,hideNotes:true,voteLimit:5,notes:[{id:'note-old',column:'c0',text:'Una tarjeta anterior',author:'guest',votes:[]}],actions:[]});
const old={version:1,rooms:[legacy('legacy-open',false),legacy('legacy-closed',true)]};writeFileSync(join(data,'workspace.json'),JSON.stringify(old));
let child,base,admin;
async function start(){child=spawn(process.execPath,[join(root,'dist/backend/main.js')],{cwd:root,env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_DIR:data},stdio:['ignore','pipe','pipe']});let output='';await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('startup timeout: '+output)),10000);child.stdout.on('data',d=>{output+=d;if(output.includes('Clave del facilitador:')){clearTimeout(timeout);base=output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(!base)reject(Error(output));else resolve()}});child.stderr.on('data',d=>{output+=d});child.on('error',reject);child.on('exit',code=>{if(code)reject(Error('server exit '+code+' '+output))})});}
async function stop(){if(child?.exitCode===null){child.kill('SIGTERM');await new Promise(resolve=>child.once('exit',resolve))}}
async function req(path,{method='GET',token='',body,status=200}={}){const res=await fetch(base+'/api'+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});assert.equal(res.status,status,await res.clone().text());return (res.headers.get('content-type')||'').startsWith('application/json')?res.json():res.text()}
const action=(id,token,op,extra={},status=200)=>req(`/rooms/${id}/action`,{method:'POST',token,body:{op,...extra},status});
const state=(id,token)=>req(`/rooms/${id}/state`,{token});
async function login(){return (await req('/admin/login',{method:'POST',body:{key:readFileSync(join(data,'admin-key.txt'),'utf8').trim()}})).token}
async function create(type,extra={}){const {id}=await req('/rooms',{method:'POST',token:admin,status:201,body:{type,title:'Test Sprint',squad:'Squad ficticio',sprint:'Sprint 20',...extra}});return state(id,admin)}
async function joinRoom(room,name){return (await req(`/rooms/${room.id}/join`,{method:'POST',body:{name,code:room.code}})).token}
function waitState(socket,predicate){return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{socket.off('state',handler);reject(new Error('Socket.IO state timeout'))},5000);const handler=s=>{if(predicate(s)){clearTimeout(timeout);socket.off('state',handler);resolve(s)}};socket.on('state',handler);});}
async function connect(id,token){const s=io(base,{auth:{roomId:id,token},transports:['websocket'],forceNew:true,autoConnect:false,reconnection:false});const initial=waitState(s,r=>r.id===id);s.connect();await initial;return s;}
before(async()=>{await start();admin=await login()});after(async()=>{await stop();rmSync(data,{recursive:true,force:true})});
test('SQLite migration preserves previous data, identities and closed room history',async()=>{assert.ok(existsSync(join(data,'workspace.sqlite')));assert.deepEqual(JSON.parse(readFileSync(join(data,'workspace.json'),'utf8')),old);let r=await state('legacy-open',oldToken);assert.equal(r.notes[0].text,'Una tarjeta anterior');assert.equal(r.columns.at(-1).name,'Reconoce un Compañero');assert.equal((await state('legacy-closed',admin)).columns.length,3);r=await req('/rooms/legacy-closed/reopen',{method:'POST',token:admin});assert.equal(r.columns.length,4);const db=new DatabaseSync(join(data,'workspace.sqlite'),{readOnly:true});assert.equal(db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n,2);db.close();});
test('retro permissions, recognition column, realtime notes/votes, action tracking and CSV',async()=>{const r=await create('retro',{voteLimit:1});const a=await joinRoom(r,'Ana'),b=await joinRoom(r,'Luis');await req(`/rooms/${r.id}/state`,{status:401});await req(`/rooms/${r.id}/join`,{method:'POST',body:{code:'bad',name:'Intruder'},status:403});const bad=io(base,{auth:{roomId:r.id,token:'invalid'},transports:['websocket'],forceNew:true,autoConnect:false,reconnection:false});await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('invalid socket was not denied')),4000);bad.once('room:error',()=>{clearTimeout(t);resolve()});bad.connect()});bad.disconnect();const sa=await connect(r.id,a),sb=await connect(r.id,b);try{const event=waitState(sb,x=>x.noteCount===1);const own=await action(r.id,a,'addNote',{column:'recognition',text:'Gracias por el apoyo, Luis'});const id=own.notes[0].id;assert.equal((await event).notes.length,0);await action(r.id,b,'phase',{phase:'discuss'},403);await action(r.id,b,'editNote',{id,text:'mal'},403);await action(r.id,b,'addNote',{column:'c1',text:'Mejorar pruebas'});const reveal=waitState(sb,x=>x.phase==='vote');await action(r.id,admin,'phase',{phase:'vote'});const revealed=await reveal;assert.equal(revealed.notes.length,2);const second=revealed.notes.find(n=>n.id!==id).id;const vote=waitState(sa,x=>x.notes.some(n=>n.id===id&&n.votes===1));await action(r.id,b,'voteNote',{id});await vote;await action(r.id,b,'voteNote',{id:second},409);await action(r.id,b,'voteNote',{id});await action(r.id,b,'voteNote',{id:second});await action(r.id,b,'addAction',{text:'x'},403);await action(r.id,admin,'addAction',{text:'Acordar pruebas',owner:'Ana',date:'2027-01-03'});let s=await state(r.id,admin);s=await action(r.id,admin,'updateAction',{id:s.actions[0].id,done:true});assert.ok(s.actions[0].done);await req(`/rooms/${r.id}/export`,{token:b,status:403});assert.match(await req(`/rooms/${r.id}/export`,{token:admin}),/Reconoce un Compañero/);const newCode=(await action(r.id,admin,'rotateCode')).code;assert.notEqual(newCode,r.code);await req(`/rooms/${r.id}/join`,{method:'POST',body:{code:r.code,name:'viejo'},status:403});await action(r.id,admin,'close');await action(r.id,b,'addNote',{column:'c1',text:'x'},409);}finally{sa.disconnect();sb.disconnect()}});
test('poker authenticated Socket.IO vote secrecy, reveal, consensus and persistence',async()=>{const r=await create('poker');const a=await joinRoom(r,'Ana'),b=await joinRoom(r,'Luis');let s=await action(r.id,admin,'addIssue',{key:'TELLER-1',title:'Reporte',description:'Datos ficticios'});const issue=s.activeId;const sa=await connect(r.id,a),sb=await connect(r.id,b),sh=await connect(r.id,admin);try{const e=waitState(sb,x=>Object.keys(x.votes).length===1);const eh=waitState(sh,x=>Object.keys(x.votes).length===1);s=await action(r.id,a,'castVote',{value:'5'});const aid=s.viewer.id;assert.equal((await e).votes[aid],true);assert.equal((await eh).votes[aid],true);assert.equal(s.votes[aid],'5');await action(r.id,b,'castVote',{value:'3'});await action(r.id,b,'reveal',{},403);await action(r.id,admin,'finalize',{value:'5'},409);const reveal=waitState(sb,x=>x.revealed);s=await action(r.id,admin,'reveal');assert.equal((await reveal).votes[aid],'5');assert.equal(s.votes[aid],'5');await action(r.id,b,'castVote',{value:'8'},409);s=await action(r.id,admin,'finalize',{value:'5'});assert.equal(s.issues.find(i=>i.id===issue).estimate,'5');await action(r.id,admin,'timer',{minutes:3});assert.ok((await state(r.id,b)).timer>Date.now());}finally{sa.disconnect();sb.disconnect();sh.disconnect();}await stop();await start();admin=await login();s=await state(r.id,b);assert.equal(s.issues[0].estimate,'5');assert.equal(s.revealed,true);assert.equal((await state('legacy-open',oldToken)).columns.filter(c=>c.id==='recognition').length,1);await action(r.id,admin,'reset');assert.deepEqual((await state(r.id,b)).votes,{})});
test('every retro template contains one recognition column and frontend builds',async()=>{for(const template of ['classic','start','mood','four']){const r=await create('retro',{template});assert.equal(r.columns.filter(c=>c.id==='recognition').length,1);assert.equal(r.columns.length,template==='four'?5:4);}const res=await req('/health');assert.equal(res.storage,'SQLite');assert.equal(res.realtime,'Socket.IO');const index=join(root,'dist/frontend/index.html');if(existsSync(index)){const page=await fetch(base);assert.equal(page.status,200);assert.match(await page.text(),/Agile Workspace/);}});

test('clearColumn only removes selected notes and votes for host',async()=>{
  const r=await create('retro');
  const guest=await joinRoom(r,'Eva');
  const first=await action(r.id,guest,'addNote',{column:'c0',text:'A'});
  await action(r.id,admin,'addNote',{column:'c0',text:'B'});
  await action(r.id,admin,'addNote',{column:'c1',text:'C'});
  await action(r.id,admin,'phase',{phase:'vote'});
  await action(r.id,guest,'voteNote',{id:first.notes[0].id});
  await action(r.id,guest,'clearColumn',{id:'c0'},403);
  await action(r.id,admin,'clearColumn',{id:'missing'},404);
  assert.equal((await state(r.id,guest)).noteCount,3);
  await action(r.id,admin,'clearColumn',{id:'c0'});
  const next=await state(r.id,guest);
  assert.deepEqual(next.notes.map(n=>n.text),['C']);
  assert.equal(next.votesUsed,0);
  assert.deepEqual(next.columns,r.columns);
});

test('squads: migration, permissions, uniqueness, rename and safe deletion',async()=>{
 const token=await login();
 const list=()=>req('/squads',{token});
 await req('/squads',{status:401});
 assert.ok((await list()).some(s=>s.name==='Squad ficticio'));
 const add=(name,status)=>req('/squads',{method:'POST',token,body:{name},status});
 await add('  ',400);
 await add(' Plataforma ',201);
 await add('plataforma',409);
 const path='/squads/'+(await list()).find(s=>s.name==='Plataforma').id;
 await req(path,{method:'PATCH',token,body:{name:'Datos'}});
 assert.ok((await list()).some(s=>s.name==='Datos'));
 await req(path,{method:'DELETE',token});
 assert.ok(!(await list()).some(s=>s.name==='Datos'));
 const room=await create('retro',{squad:'Movil'});
 const linked='/squads/'+(await list()).find(s=>s.name==='Movil').id;
 await req(linked,{method:'PATCH',token,body:{name:'Móvil'}});
 assert.equal((await state(room.id,token)).squad,'Móvil');
 const toggle=active=>req(linked,{method:'PATCH',token,body:{active}});
 const squadId=linked.split('/').pop();
 const session=(id,status)=>req('/rooms',{method:'POST',token,status,body:{type:'retro',title:'Selector',squadId:id}});
 await session('missing',409);
 await toggle(false);
 await session(squadId,409);
 assert.equal((await list()).find(s=>s.name==='Móvil').active,false);
 await req('/rooms',{method:'POST',token,status:409,body:{type:'retro',title:'Test',squad:'móvil'}});
 assert.equal((await state(room.id,token)).squad,'Móvil');
 await toggle(true);
 const created=await session(squadId,201);
 assert.equal((await state(created.id,token)).squad,'Móvil');
 await create('poker',{squad:'Móvil'});
 await req(linked,{method:'DELETE',token,status:409});
});
