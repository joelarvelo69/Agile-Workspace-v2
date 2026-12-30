import {Injectable, OnModuleDestroy} from '@nestjs/common';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import type {Room} from './types.js';

@Injectable()
export class Store implements OnModuleDestroy {
  readonly dir=resolve(process.env.DATA_DIR||join(process.cwd(),'data'));
  readonly key:string;
  private db:DatabaseSync;
  constructor(){
    mkdirSync(this.dir,{recursive:true,mode:0o700});
    const keyPath=join(this.dir,'admin-key.txt');
    if(!existsSync(keyPath))writeFileSync(keyPath,randomBytes(24).toString('base64url')+'\n',{mode:0o600});
    this.key=readFileSync(keyPath,'utf8').trim();
    if(this.key.length<20)throw Error('La clave administrativa debe tener al menos 20 caracteres.');
    this.db=new DatabaseSync(join(this.dir,'workspace.sqlite'));
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, type TEXT NOT NULL, squad TEXT NOT NULL, created_at TEXT NOT NULL, closed INTEGER NOT NULL, payload TEXT NOT NULL); CREATE INDEX IF NOT EXISTS rooms_squad ON rooms(squad); CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    this.importLegacy();
    this.db.exec('CREATE TABLE IF NOT EXISTS squads (id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL)');
    if(!this.db.prepare('PRAGMA table_info(squads)').all().some(row=>row.name==='active')){
      this.db.exec('ALTER TABLE squads ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
    }
  }
  squads(){
    return this.db.prepare('SELECT id,name,active FROM squads ORDER BY name COLLATE NOCASE').all()
      .map(row=>({id:String(row.id),name:String(row.name),active:Boolean(row.active)}));
  }
  saveSquad(id:string,name:string,rooms:Room[]=[],active=true){
    this.db.exec('BEGIN IMMEDIATE');
    try{
      this.db.prepare('INSERT INTO squads(id,name,active) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,active=excluded.active').run(id,name,Number(active));
      for(const room of rooms)this.save(room);
      this.db.exec('COMMIT');
    }catch(error){this.db.exec('ROLLBACK');throw error;}
  }
  deleteSquad(id:string){
    this.db.prepare('DELETE FROM squads WHERE id=?').run(id);
  }
  private importLegacy(){
    if(this.db.prepare('SELECT value FROM meta WHERE key=?').get('legacy-import'))return;
    const previous=join(this.dir,'workspace.json');
    const roomsCount=Number(this.db.prepare('SELECT COUNT(*) AS n FROM rooms').get()?.n||0);
    this.db.exec('BEGIN IMMEDIATE');
    try{
      if(roomsCount===0&&existsSync(previous)){
        const legacy=JSON.parse(readFileSync(previous,'utf8')) as {version?:number;rooms?:Room[]};
        if(!Array.isArray(legacy.rooms)||legacy.version!==1)throw Error('workspace.json no corresponde al formato v0.1.0. No se alteró el archivo original.');
        for(const r of legacy.rooms){if(!r.id||!['retro','poker'].includes(r.type)||!Array.isArray(r.people))throw Error('Registro de sala inválido en JSON anterior.');this.save(r);}
        console.log(`Migración: ${legacy.rooms.length} salas importadas desde workspace.json (original conservado).`);
      }
      this.db.prepare('INSERT INTO meta (key,value) VALUES (?,?)').run('legacy-import',new Date().toISOString());
      this.db.exec('COMMIT');
    }catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  load():Room[]{return this.db.prepare('SELECT payload FROM rooms ORDER BY created_at,id').all().map(row=>JSON.parse(String(row.payload)) as Room)}
  save(r:Room){this.db.prepare('INSERT INTO rooms(id,type,squad,created_at,closed,payload) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET type=excluded.type,squad=excluded.squad,created_at=excluded.created_at,closed=excluded.closed,payload=excluded.payload').run(r.id,r.type,r.squad,r.createdAt,Number(r.closed),JSON.stringify(r));}
  delete(id:string){this.db.prepare('DELETE FROM rooms WHERE id=?').run(id)}
  onModuleDestroy(){this.db.close()}
}
