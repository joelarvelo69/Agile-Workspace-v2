import {WebSocketGateway,WebSocketServer,OnGatewayInit,OnGatewayConnection,OnGatewayDisconnect} from '@nestjs/websockets';
import {OnModuleDestroy} from '@nestjs/common';
import type {Server,Socket} from 'socket.io';
import {WorkspaceService} from './workspace.service.js';
@WebSocketGateway({transports:['websocket','polling'],maxHttpBufferSize:45000,allowRequest:(req,callback)=>{
 const origin=req.headers.origin,host=req.headers.host;callback(null,!origin||origin===`http://${host}`||origin===`https://${host}`);
}})
export class RoomGateway implements OnGatewayInit,OnGatewayConnection,OnGatewayDisconnect,OnModuleDestroy {
 @WebSocketServer() server!:Server;
 private unsubscribe?:()=>void;
 constructor(private readonly workspace:WorkspaceService){}
 afterInit(){this.unsubscribe=this.workspace.subscribe((id,deleted)=>this.broadcast(id,deleted));}
 handleConnection(socket:Socket){
   try{const {roomId,token}=socket.handshake.auth as {roomId?:unknown;token?:unknown};if(typeof roomId!=='string'||typeof token!=='string')throw Error('Acceso inválido.');const r=this.workspace.find(roomId),viewer=this.workspace.auth(r,token);socket.data={roomId,token,viewerId:viewer.id};this.workspace.presenceChange(roomId,viewer.id,1);}
   catch{socket.emit('room:error','No puedes acceder a esta sala.');socket.disconnect(true);}
 }
 handleDisconnect(socket:Socket){if(socket.data.roomId&&socket.data.viewerId)this.workspace.presenceChange(String(socket.data.roomId),String(socket.data.viewerId),-1);}
 private broadcast(id:string,deleted:boolean){if(!this.server)return;for(const socket of this.server.sockets.sockets.values()){
   if(socket.data.roomId!==id)continue;
   if(deleted){socket.emit('room:deleted');socket.disconnect(true);continue;}
   try{socket.emit('state',this.workspace.get(id,String(socket.data.token)));}catch{socket.emit('room:error','Tu sesión ha expirado.');socket.disconnect(true);}
 }}
 onModuleDestroy(){this.unsubscribe?.();}
}
