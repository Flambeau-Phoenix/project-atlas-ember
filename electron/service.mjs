import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import * as fs from 'node:fs/promises';
import { Readable } from 'node:stream';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Workspace } from '../packages/core-schema-and-agent-bridge/workspace.mjs';
import { apiPrefix,handleWorkspaceRequest,jsonResponse } from '../packages/core-schema-and-agent-bridge/api.mjs';

export const repoRoot=fileURLToPath(new URL('../',import.meta.url));
const dist=path.join(repoRoot,'astro-app','dist');
const sample=path.join(repoRoot,'sample-workspace');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.ico':'image/x-icon','.png':'image/png','.json':'application/json; charset=utf-8'};
const csp="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";
export async function startService({root,port=0,seed=false,assets=dist,devOrigin='',gitBinary}) {
  let ws=new Workspace({root,sample,autoSeed:seed,local:true,gitBinary}); await ws.init();
  let token=randomBytes(32).toString('hex');
  let url;
  let switching=false;
  async function descriptor(remove=false, state=ws, key=token) {
    const file=path.join(state.root,'.ember','agent.json');
    if(remove) {
      try { if(JSON.parse(await fs.readFile(file,'utf8')).token===key)await fs.unlink(file); } catch { /* Descriptor already removed */ }
    } else {
      const tmp=path.join(state.root,'.ember',`agent-${randomBytes(8).toString('hex')}.tmp`);
      try { await fs.writeFile(tmp,JSON.stringify({version:1,url:`${url}${apiPrefix}`,token:key,pid:process.pid,workspace:state.root},null,2)+'\n',{mode:0o600,flag:'wx'}); await fs.rename(tmp,file); }
      finally { await fs.unlink(tmp).catch(()=>{}); }
    }
  }
  const hostOf=()=>new URL(url).host;
  const emit=async(res,reply)=>{
    res.writeHead(reply.status,Object.fromEntries(reply.headers));
    if(reply.body) Readable.fromWeb(reply.body).on('error',()=>res.destroy()).pipe(res); else res.end();
  };
  const validToken=value=>{ const a=Buffer.from(value || ''), b=Buffer.from(`Bearer ${token}`);return a.length===b.length&&timingSafeEqual(a,b); };
  const server=createServer(async(req,res)=>{
    try{
      if(!url||req.headers.host!==hostOf())return await emit(res,jsonResponse({error:'Use the bound 127.0.0.1 address.'},403));
      const target=new URL(req.url,url);
      if(target.origin!==url)return await emit(res,jsonResponse({error:'Invalid request target.'},403));
      const origin=req.headers.origin;
      const sameOrigin=req.headers['sec-fetch-site']==='same-origin' && (!origin||origin===url||origin===devOrigin);
      const authed=validToken(req.headers.authorization)||sameOrigin;
      if(target.pathname==='/healthz')return await emit(res,jsonResponse({ok:true,service:'ember'}));
      if(target.pathname===apiPrefix||target.pathname.startsWith(`${apiPrefix}/`)){
        if(!authed)return await emit(res,jsonResponse({error:'A local agent token or a same-origin workspace request is required.'},401));
        if(switching)return await emit(res,jsonResponse({error:'Workspace is switching. Retry in a moment.'},503));
        const method=req.method || 'GET';
        const headers=new Headers(Object.entries(req.headers).filter(([,v])=>typeof v==='string'));
        const request=new Request(target,{method,headers,...(!['GET','HEAD'].includes(method)?{body:Readable.toWeb(req),duplex:'half'}:{})});
        return await emit(res,await handleWorkspaceRequest(request,ws,{authorized:true}));
      }
      if(!['GET','HEAD'].includes(req.method))return await emit(res,jsonResponse({error:'Unsupported method.'},405));
      const uri=decodeURIComponent(target.pathname);
      const name=uri==='/'?'index.html':uri.slice(1);
      if(!/^(?:index\.html|ember\.svg|_astro\/[a-zA-Z0-9_.-]+)$/.test(name)||name.includes('..'))return await emit(res,jsonResponse({error:'Page not found.'},404));
      const file=path.join(assets,name);
      const st=await fs.stat(file).catch(()=>null);
      if(!st?.isFile())return await emit(res,jsonResponse({error:'Astro build not found. Build with npx astro build --root astro-app.'},404));
      res.writeHead(200,{'Content-Type':types[path.extname(name)] || 'application/octet-stream','Content-Length':st.size,'Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Cache-Control':name.startsWith('_astro/')?'public, max-age=31536000, immutable':'no-cache'});
      if(req.method==='HEAD')res.end();else createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    }catch(error){ console.error('[ember service]',error); if(!res.headersSent)await emit(res,jsonResponse({error:'The local service could not complete this request.'},500));else res.destroy(); }
  });
  server.requestTimeout=45000;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  url=`http://127.0.0.1:${server.address().port}`;
  try { await descriptor(); } catch(error) {server.close();throw error;}
  return {
    url,
    get workspace(){ return ws; },
    setGitBinary(value){gitBinary=value;ws.gitBinary=value;},
    async open(newRoot){
      switching=true;
      try {
        const next=new Workspace({root:newRoot,sample,autoSeed:false,local:true,gitBinary}); await next.init();
        const old=ws;
        if(next.root!==old.root){ const previousToken=token; const nextToken=randomBytes(32).toString('hex'); await descriptor(false,next,nextToken); ws=next; token=nextToken; await descriptor(true,old,previousToken); }
        return {root:ws.root};
      }finally{switching=false;}
    },
    async close(){ await descriptor(true); server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); },
  };
}

export async function startDevelopment({root,port=4321,seed=false,gitBinary}) {
  process.env.ASTRO_TELEMETRY_DISABLED='1';
  const { dev }=await import('astro');
  const origin=`http://127.0.0.1:${port}`;
  const service=await startService({root,port:0,seed,devOrigin:origin,gitBinary});
  process.env.EMBER_DEV_API=service.url; process.env.EMBER_DEV_PORT=String(port);
  try {
    const vite=await dev({root:path.join(repoRoot,'astro-app'),host:'127.0.0.1',port,strictPort:true});
    if(vite.address?.port && vite.address.port!==port){ await vite.stop();throw Error(`Port ${port} is already in use.`); }
    return {url:origin,get workspace(){return service.workspace;},open:r=>service.open(r),setGitBinary:value=>service.setGitBinary(value),async close(){await vite.stop();await service.close();}};
  } catch(error){ await service.close();throw error; }
}
