import {Body,Patch,Delete,Controller,Get,Post,Param,Headers,Req,Res,HttpCode,HttpException} from '@nestjs/common';
import type {Request,Response} from 'express';
import {WorkspaceService} from './workspace.service.js';
import {publicUrl,tunnelStatus,dnsFailed} from './tunnel.js';
import type {Payload} from './types.js';
const token=(value?:string)=>value?.startsWith('Bearer ')?value.slice(7):'';
const payload=(b:unknown):Payload=>{if(!b||typeof b!=='object'||Array.isArray(b))throw new HttpException({error:'Solicitud inválida.'},400);return b as Payload;};
@Controller('api')
export class ApiController {
 constructor(private readonly workspace:WorkspaceService){}
 @Get('invitation-origin') invitationOrigin(){return {publicUrl,tunnelStatus,dnsFailed};}
 @Get('health') health(){return{ok:true,version:'0.2.0',storage:'SQLite',realtime:'Socket.IO'};}
 @Post('admin/login') @HttpCode(200) login(@Body() b:unknown,@Req() req:Request){return this.workspace.login(payload(b).key,req.socket.remoteAddress||'local');}
 @Post('admin/logout') @HttpCode(200) logout(@Headers('authorization') a?:string){return this.workspace.logout(token(a));}
 @Get('squads') squads(@Headers('authorization') a?:string){return this.workspace.squads(token(a));}
 @Post('squads') createSquad(@Body() b:unknown,@Headers('authorization') a?:string){return this.workspace.saveSquad(token(a),payload(b));}
 @Patch('squads/:id') editSquad(@Param('id') id:string,@Body() b:unknown,@Headers('authorization') a?:string){return this.workspace.saveSquad(token(a),payload(b),id);}
 @Delete('squads/:id') deleteSquad(@Param('id') id:string,@Headers('authorization') a?:string){return this.workspace.deleteSquad(token(a),id);}
 @Get('rooms') list(@Headers('authorization') a?:string){return this.workspace.list(token(a));}
 @Post('rooms') create(@Body() b:unknown,@Headers('authorization') a?:string){return this.workspace.create(token(a),payload(b));}
 @Post('rooms/:id/join') @HttpCode(200) join(@Param('id') id:string,@Body() b:unknown,@Req() req:Request){return this.workspace.join(id,payload(b),req.socket.remoteAddress||'local');}
 @Get('rooms/:id/state') state(@Param('id') id:string,@Headers('authorization') a?:string){return this.workspace.get(id,token(a));}
 @Post('rooms/:id/action') @HttpCode(200) action(@Param('id') id:string,@Body() b:unknown,@Headers('authorization') a?:string){return this.workspace.action(id,token(a),payload(b));}
 @Post('rooms/:id/reopen') @HttpCode(200) reopen(@Param('id') id:string,@Headers('authorization') a?:string){return this.workspace.reopen(id,token(a));}
 @Post('rooms/:id/delete') @HttpCode(200) remove(@Param('id') id:string,@Headers('authorization') a?:string){return this.workspace.remove(id,token(a));}
 @Get('rooms/:id/export') export(@Param('id') id:string,@Res() res:Response,@Headers('authorization') a?:string){const file=this.workspace.export(id,token(a));res.type('text/csv').attachment(file.filename).send(file.content);}
}
