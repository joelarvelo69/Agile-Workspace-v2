export class ApiError extends Error {constructor(message:string,readonly status:number){super(message)}}
export async function api<T>(path:string,method='GET',body?:Record<string,unknown>,token=''):Promise<T>{
 const res=await fetch('/api'+path,{method,headers:{'ngrok-skip-browser-warning':'1',...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 let data;try{data=await res.json();}catch{throw new ApiError('El servidor no respondió correctamente.',res.status)}
 if(!res.ok)throw new ApiError(data.error||data.message||'No se pudo realizar la solicitud.',res.status);return data as T;
}
export async function exportCsv(id:string,token:string,type:string){const r=await fetch(`/api/rooms/${id}/export`,{headers:{'ngrok-skip-browser-warning':'1',Authorization:'Bearer '+token}});if(!r.ok)throw Error('No se pudo exportar la sesión.');const url=URL.createObjectURL(await r.blob()),a=document.createElement('a');a.href=url;a.download=`agile-${type}-${id}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
