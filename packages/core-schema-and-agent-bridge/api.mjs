import { Problem, isProblem, decodeFrontmatter } from './schema.mjs';
import { harnessBrief } from './hub.mjs';
import { fileLimit } from './office.mjs';
export const apiPrefix='/api/workspace';
export const jsonResponse=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}});

async function input(req) {
  if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw new Problem(415,'Send an application/json payload.');
  const max=17*1024*1024;
  if(Number(req.headers.get('content-length')||0)>max)throw new Problem(413,'Request is too large.');
  let size=0;const chunks=[];
  try {
    if(req.body)for await(const chunk of req.body) { if((size+=chunk.length)>max)throw new Problem(413,'Request is too large.'); chunks.push(chunk); }
    const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('object required');
    return value;
  } catch(error) { if(isProblem(error))throw error; throw new Problem(400,'Invalid JSON object.'); }
}
function allowedBrowser(req,url,preview) {
  const site=req.headers.get('sec-fetch-site');
  const origin=req.headers.get('origin');
  if(site && site!=='same-origin' && site!=='none')return false;
  if(origin) {
    const hosts=[url.host,req.headers.get('host')];
    if(preview)hosts.push(req.headers.get('x-forwarded-host')?.split(',')[0]?.trim());
    try { if(!hosts.includes(new URL(origin).host))return false; } catch { return false; }
  }
  return true;
}
export async function handleWorkspaceRequest(req,ws,{authorized=false,preview=false}={}) {
  const url=new URL(req.url);
  if(!authorized && (!preview || !allowedBrowser(req,url,preview))) return jsonResponse({error:'Use the same-origin workspace UI or an authorized loopback agent token.'},403);
  try {
    if(!url.pathname.startsWith(apiPrefix))throw new Problem(404,'Endpoint not found.');
    const rest=url.pathname.slice(apiPrefix.length).replace(/^\/|\/$/g,'');
    const parts=rest?rest.split('/').map(decodeURIComponent):[];
    const method=req.method;
    const query=url.searchParams;
    if(!parts.length && method==='GET')return jsonResponse(await ws.snapshot(query.get('project'),query.get('artifact')));
    if(parts[0]==='validate' && parts.length===1 && method==='POST')return jsonResponse({valid:true,meta:decodeFrontmatter((await input(req)).frontmatter)});
    if(parts[0]==='settings' && parts.length===1) {
      if(method==='GET')return jsonResponse(await ws.getSettings());
      if(method==='PATCH') {
        const data=await input(req);
        const patch={};
        for(const k of ['layout','endpoint','forgejoUrl','forgejoToken','hubUrl','hindsightUrl','hindsightControlUrl','hindsightToken','llmBaseUrl','llmModel','llmApiKey','llmProviders','llmRoutes','activeRouteId','chatDock','pinnedProjects']) if(k in data) patch[k]=data[k];
        return jsonResponse(await ws.changeSettings(patch));
      }
    }
    if(parts[0]==='examples' && parts.length===1 && method==='POST') {
      return jsonResponse(await ws.loadExamples(),201);
    }
    if(parts[0]==='templates') {
      if(parts.length===1 && method==='GET')return jsonResponse(await ws.listTemplates());
      if(parts.length===1 && method==='POST')return jsonResponse(await ws.saveTemplate(await input(req)),201);
      if(parts.length===2 && method==='DELETE')return jsonResponse(await ws.deleteTemplate(parts[1]));
    }
    if(parts[0]==='widgets') {
      if(parts.length===1 && method==='GET')return jsonResponse(await ws.listWidgets());
      if(parts.length===1 && method==='POST')return jsonResponse(await ws.saveWidget(await input(req)),201);
      if(parts.length===2 && method==='DELETE')return jsonResponse(await ws.deleteWidget(parts[1]));
    }
    if(parts[0]==='forgejo') {
      if(parts.length===2 && parts[1]==='repos' && method==='GET')return jsonResponse(await ws.forgejoRepos(query.get('q')||''));
      if(parts.length===2 && parts[1]==='repos' && method==='POST')return jsonResponse(await ws.createForgejoRepo(await input(req)),201);
      if(parts.length===2 && parts[1]==='import' && method==='POST')return jsonResponse(await ws.importForgejoRepo(await input(req)),201);
    }
    if(parts[0]==='llm' && parts.length===2 && parts[1]==='models' && method==='POST') return jsonResponse(await ws.listLlmModels(await input(req)));
    if(parts[0]==='mcp' && parts.length===1) {
      if(method==='GET') return jsonResponse(await ws.mcpServers());
      if(method==='PUT') return jsonResponse(await ws.saveMcpServers(await input(req)));
    }
    if(parts[0]==='hindsight') {
      if(parts.length===2 && parts[1]==='banks' && method==='GET')return jsonResponse(await ws.hindsightBanks());
      if(parts.length===2 && parts[1]==='banks' && method==='POST')return jsonResponse(await ws.createHindsightBank(await input(req)),201);
    }
    if(parts[0]!=='projects')throw new Problem(404,'Endpoint not found.');
    if(parts.length===1) {
      if(method==='GET')return jsonResponse(await ws.projects());
      if(method==='POST')return jsonResponse(await ws.createProject(await input(req)),201);
    }
    const [,project,resource,id,last]=parts;
    if(parts.length===2 && method==='GET')return jsonResponse(await ws.snapshot(project,query.get('artifact')));
    if(resource==='artifacts') {
      if(parts.length===3 && method==='GET')return jsonResponse(await ws.list(project,query));
      if(parts.length===3 && method==='POST') { const data=await input(req);return jsonResponse(await ws.saveArtifact(project,null,data),data.dryRun?200:201); }
      if(parts.length===4 && method==='GET')return jsonResponse(await ws.read(project,id));
      if(parts.length===4 && ['PUT','PATCH'].includes(method))return jsonResponse(await ws.saveArtifact(project,id,await input(req)));
      if(parts.length===5 && last==='attachments' && method==='POST') {
        const data=await input(req);
        if(typeof data.base64!=='string'||data.base64.length>Math.ceil(fileLimit/3)*4||!/^[a-z0-9+/]+={0,2}$/i.test(data.base64))throw new Problem(422,'Attach a valid base64 file up to 12 MiB.');
        return jsonResponse(await ws.attachment(project,id,data.name,Buffer.from(data.base64,'base64'),data),201);
      }
    }
    if(parts.length===3 && resource==='graph') {
      if(method==='GET')return jsonResponse(await ws.getGraph(project));
      if(method==='PUT')return jsonResponse(await ws.saveGraph(project,await input(req)));
    }
    if(parts.length===3 && resource==='context' && method==='GET') {
      const bundle=await ws.context(project,query);
      if(query.get('format')==='markdown')return new Response(bundle.markdown,{headers:{'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}});
      return jsonResponse(bundle);
    }
    if(resource==='events') {
      if(parts.length===3 && method==='GET')return jsonResponse(await ws.events(project,query.get('artifactId')));
      if(parts.length===4 && method==='GET')return jsonResponse(await ws.getEvent(project,id));
      if(parts.length===5 && last==='restore' && method==='POST')return jsonResponse(await ws.restore(project,id,await input(req)));
    }
    if(parts.length===4 && resource==='assets' && method==='GET') {
      const mode=query.get('mode') || 'preview';
      const asset=await ws.asset(project,id,mode);
      if(mode==='preview')return jsonResponse(asset);
      const inline=(mode==='inline'||mode==='render') && asset.type.startsWith('image/');
      const safeName=asset.name.replace(/[^A-Za-z0-9._ -]/g,'_');
      return new Response(asset.bytes,{headers:{
        'Content-Type':asset.type,'Content-Disposition':`${inline?'inline':'attachment'}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(asset.name).replace(/[!'()*]/g,c=>`%${c.charCodeAt(0).toString(16)}`)}`,
        'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox",'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=60',
      }});
    }
    if(parts.length===3 && resource==='brief' && method==='GET') {
      const brief=await ws.brief(project);
      const harness=query.get('harness');
      if(query.get('format')==='markdown') return new Response(brief.markdown,{headers:{'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}});
      if(harness==='cursor'||harness==='claude') return jsonResponse(harnessBrief(brief,harness));
      return jsonResponse(brief);
    }
    if(parts.length===3 && resource==='charter' && method==='PUT') return jsonResponse(await ws.updateCharter(project,await input(req)));
    if(resource==='scratch') {
      if(parts.length===3 && method==='GET') return jsonResponse(await ws.scratch(project));
      if(parts.length===3 && method==='POST') return jsonResponse(await ws.saveScratch(project,await input(req)),201);
      if(parts.length===4 && method==='DELETE') return jsonResponse(await ws.removeScratch(project,id));
      if(parts.length===5 && last==='promote' && method==='POST') return jsonResponse(await ws.promoteScratch(project,id,await input(req)),201);
      if(parts.length===5 && last==='remove' && method==='POST') return jsonResponse(await ws.removeScratch(project,id));
    }
    if(parts.length===3 && resource==='records' && method==='POST') return jsonResponse(await ws.saveRecord(project,await input(req)),201);
    if(resource==='handoffs') {
      if(parts.length===3 && method==='POST') return jsonResponse(await ws.saveHandoff(project,await input(req)),201);
      if(parts.length===4 && id==='latest' && method==='GET') return jsonResponse(await ws.latestHandoff(project));
    }
    if(resource==='plans' && parts.length===4) {
      if(method==='GET') {
        const doc=await ws.read(project,id);
        if(doc.meta.kind!=='plan') throw new Problem(422,'That artifact is not a plan.');
        return jsonResponse(doc);
      }
      if(method==='PATCH') return jsonResponse(await ws.updatePlan(project,id,await input(req)));
    }
    if(parts.length===3 && resource==='git') {
      if(method==='GET')return jsonResponse(await ws.git(project));
      if(method==='POST')return jsonResponse(await ws.git(project,await input(req)));
    }
    if(parts.length===3 && resource==='scan' && method==='POST')return jsonResponse(await ws.scanSource(project,await input(req)));
    if(parts.length===3 && resource==='ignore' && method==='POST')return jsonResponse(await ws.writeIgnore(project,await input(req)));
    if(parts.length===3 && resource==='context-graph' && method==='POST')return jsonResponse(await ws.buildContextGraph(project,await input(req)));
    if(parts.length===3 && resource==='chat' && method==='POST') {
      const body=await input(req);
      await ws.assertChatSession(project, body);
      const encoder=new TextEncoder();
      const stream=new ReadableStream({
        async start(controller) {
          const send=event=>controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          try {
            const result=await ws.agentChat(project,{...body,onEvent:send,signal:req.signal});
            send({type:'done',...result});
          } catch(error) {
            send({type:'error',message:error?.message||'Chat failed',status:error?.status||500});
          } finally { controller.close(); }
        },
      });
      return new Response(stream,{status:200,headers:{'content-type':'application/x-ndjson; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
    }
    if(resource==='memory' && parts.length===3) {
      if(method==='GET') return jsonResponse(await ws.memory(project));
      if(method==='POST') {
        const body=await input(req);
        if(body.forget) return jsonResponse(await ws.forget(project,body.forget));
        if(body.id) return jsonResponse(await ws.reviseMemory(project,body.id,body.text,body.category));
        return jsonResponse(await ws.remember(project,body.text,body.category));
      }
    }
    if(resource==='skills') {
      if(parts.length===3 && method==='GET') return jsonResponse(await ws.skills(project));
      if(parts.length===4 && method==='GET') return jsonResponse(await ws.skill(project,id));
      if(parts.length===4 && method==='PUT') return jsonResponse(await ws.saveSkill(project,{...await input(req),id}));
    }
    if(resource==='threads') {
      if(parts.length===3 && method==='GET') return jsonResponse(await ws.threads(project));
      if(parts.length===3 && method==='POST') return jsonResponse(await ws.makeThread(project,await input(req)),201);
      if(parts.length===4 && method==='GET') return jsonResponse(await ws.openThread(project,id));
      if(parts.length===4 && method==='PUT') return jsonResponse(await ws.keepThread(project,id,await input(req)));
      if(parts.length===4 && method==='DELETE') return jsonResponse(await ws.dropThread(project,id));
    }
    throw new Problem(404,'Workspace endpoint or method not found.');
  } catch(error) {
    if(isProblem(error))return jsonResponse({error:error.message,...error.details},error.status);
    if(error instanceof URIError)return jsonResponse({error:'Invalid URL encoding.'},400);
    console.error('[workspace]',error);
    return jsonResponse({error:'The workspace service could not complete this operation. Check the local logs and project files.'},500);
  }
}
