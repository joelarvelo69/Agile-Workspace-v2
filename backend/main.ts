import 'reflect-metadata';
import {startTunnel} from './tunnel.js';
import {Module} from '@nestjs/common';
import {NestFactory} from '@nestjs/core';
import type {NestExpressApplication} from '@nestjs/platform-express';
import type {Request,Response,NextFunction} from 'express';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {Store} from './store.js';
import {WorkspaceService} from './workspace.service.js';
import {RoomGateway} from './room.gateway.js';
import {ApiController} from './api.controller.js';
@Module({controllers:[ApiController],providers:[Store,WorkspaceService,RoomGateway]})
class AppModule{}
async function main(){
 const app=await NestFactory.create<NestExpressApplication>(AppModule,{logger:['error','warn']});
 app.enableShutdownHooks();
 app.use((req:Request,res:Response,next:NextFunction)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");if(req.path.startsWith('/api'))res.setHeader('Cache-Control','no-store');const origin=req.headers.origin,host=req.headers.host;if(origin&&req.method!=='GET'&&origin!==`http://${host}`&&origin!==`https://${host}`){res.status(403).json({error:'Origen no autorizado.'});return;}next();});
 const publicDir=join(process.cwd(),'dist','frontend');if(existsSync(publicDir))app.useStaticAssets(publicDir);
 const port=Number(process.env.PORT||3030),host=process.env.HOST||'127.0.0.1';
 await app.listen(port,host);const store=app.get(Store),url=await app.getUrl();
 if(process.env.AW_TUNNEL==='ngrok'){ console.log('Acceso local:',url,'Clave del facilitador en data/admin-key.txt'); await startTunnel(url,()=>app.close()); return; }
 console.log(`\n  Agile Workspace v0.2.0  |  ${url}\n  Clave del facilitador: ${store.key}\n  Datos: ${store.dir}\n  NestJS · React · Socket.IO · SQLite\n  No compartas la clave administrativa. Ctrl+C para detener.\n`);
}
void main().catch(e=>{console.error(e);process.exit(1)});
