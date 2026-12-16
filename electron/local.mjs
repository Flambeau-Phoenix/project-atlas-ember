import { parseArgs } from 'node:util';
import path from 'node:path';
import os from 'node:os';
import { access } from 'node:fs/promises';
import { repoRoot, startDevelopment, startService } from './service.mjs';
const { values }=parseArgs({options:{dev:{type:'boolean'},workspace:{type:'string'},port:{type:'string'},sample:{type:'boolean'},help:{type:'boolean',short:'h'}}});
if(values.help) { console.log('node electron/local.mjs [--workspace DIR] [--port 4317] [--sample] [--dev]'); process.exit(0); }
const explicit=values.workspace||process.env.EMBER_WORKSPACE;
const root=path.resolve(explicit||path.join(os.homedir(),'EmberWorkspace'));
const port=Number(values.port??(values.dev?4321:4317));
try {
  if(!Number.isInteger(port)||port<0||port>65535||values.dev&&port===0)throw Error('Invalid loopback port.');
  if(!values.dev)await access(path.join(repoRoot,'astro-app','dist','index.html')).catch(()=>{throw Error('Build Astro first: npx astro build --root astro-app');});
  const service=await (values.dev?startDevelopment:startService)({root,port,seed:values.sample||!explicit});
  console.log(`Ember Workspace: ${service.url}\nWorkspace: ${service.workspace.root}\nAgent descriptor: ${path.join(service.workspace.root,'.ember','agent.json')}`);
  let stopping=false;
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{if(!stopping){stopping=true;await service.close();process.exit(0);}});
}catch(error){console.error(`[Ember] ${error.message}`);process.exitCode=1;}
