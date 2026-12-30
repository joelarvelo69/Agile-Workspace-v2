export let publicUrl = '';
export let dnsFailed = false;
export let tunnelStatus: 'local'|'checking'|'offline'|'ready' = 'local';

export async function checkPublicServer(url:string) {
  try {
    const response = await fetch(url+'/api/health', {
      headers:{'ngrok-skip-browser-warning':'1'}, signal:AbortSignal.timeout(6000), redirect:'error', cache:'no-store'
    });
    dnsFailed = false;
    if (!response.ok) return false;
    const health = await response.json();
    return health.ok === true && health.realtime === 'Socket.IO' && health.storage === 'SQLite';
  } catch (error) {
    dnsFailed = error instanceof Error && (error.cause as NodeJS.ErrnoException | undefined)?.code === "ENOTFOUND";
    return false;
  }
}

export async function startTunnel(origin:string, closeServer:()=>Promise<void>) {
  let listener:import('@ngrok/ngrok').Listener | undefined;
  let timer:NodeJS.Timeout | undefined;
  let stopping=false;
  tunnelStatus='checking';

  async function stop(code=0) {
    if(stopping)return;
    stopping=true;
    clearTimeout(timer);
    publicUrl='';
    process.stdin.pause();
    setTimeout(()=>process.exit(1),6000).unref();
    try { await listener?.close(); } catch { code=1; }
    await closeServer();
    console.log('Servidor apagado.');
    process.exit(code);
  }
  process.stdin.once('data',()=>void stop());
  console.log('Conectando con ngrok. Pulsa ENTER para apagar el servidor.');
  try {
    const ngrok=await import('@ngrok/ngrok');
    listener=await ngrok.forward({addr:origin,authtoken_from_env:true});
    const url=listener.url();
    if(!url?.startsWith('https://')) throw Error('HTTPS');
    const verify=async()=>{
      const ready=await checkPublicServer(url);
      if(stopping)return;
      publicUrl=ready?url:'';
      const next=ready?'ready':'offline';
      if(next!==tunnelStatus){
        if(ready) console.log('URL verificada:',url,'Abre',origin,'y usa Invitar.');
        else console.warn('ngrok no responde. Reintentando en 10 segundos.');
      }
      tunnelStatus=next;
      timer=setTimeout(verify,ready?30000:10000);
    };
    await verify();
  } catch(error){
    const code=String(error).match(/ERR_NGROK_\d+/)?.[0]??'';
    console.error('No se pudo iniciar ngrok.',code,'Comprueba la red y el Authtoken. Consulta README.md.');
    await stop(code==='ERR_NGROK_105' ? 105 : 1);
  }
}