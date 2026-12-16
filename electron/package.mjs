import { packager } from '@electron/packager';
import { createRequire } from 'node:module';
import * as fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import path from 'node:path';
import os from 'node:os';
import { repoRoot } from './service.mjs';

const require=createRequire(import.meta.url);
const { values }=parseArgs({options:{platform:{type:'string'},arch:{type:'string'},help:{type:'boolean',short:'h'}}});
if(values.help){console.log('After building Astro: node electron/package.mjs [--platform win32|linux|darwin] [--arch x64|arm64]');process.exit(0);}
let staging;
try {
  await fs.access(path.join(repoRoot,'astro-app','dist','index.html')).catch(()=>{throw Error('Build Astro first: npx astro build --root astro-app');});
  const platform=values.platform||process.platform, arch=values.arch||process.arch;
  if(!['win32','linux','darwin'].includes(platform)||!['x64','arm64'].includes(arch))throw Error('Choose a supported platform and architecture.');
  staging=await fs.mkdtemp(path.join(os.tmpdir(),'ember-package-'));
  await fs.mkdir(path.join(staging,'astro-app'),{recursive:true});
  for(const item of ['electron','astro-app/dist','packages/core-schema-and-agent-bridge','sample-workspace/projects']){
    await fs.mkdir(path.dirname(path.join(staging,item)),{recursive:true});
    await fs.cp(path.join(repoRoot,item),path.join(staging,item),{recursive:true,filter:src=>!src.endsWith('.test.mjs')&&!src.endsWith('package.mjs')});
  }
  const {dependencies}=JSON.parse(await fs.readFile(path.join(repoRoot,'package.json'),'utf8'));
  const runtime=Object.fromEntries(['zod','yaml','diff','fflate','saxes','pdf-parse'].map(dep=>[dep,dependencies[dep]]));
  await fs.writeFile(path.join(staging,'package.json'),JSON.stringify({name:'ember-workspace',version:'1.0.0',productName:'Ember Workspace',private:true,main:'electron/main.cjs',dependencies:runtime},null,2));
  const npm=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['install','--omit=dev','--no-audit','--ignore-scripts'],{cwd:staging,stdio:'inherit',shell:process.platform==='win32',env:{...process.env,npm_config_os:platform,npm_config_cpu:arch}});
  if(npm.status!==0)throw Error('Could not prepare desktop runtime dependencies.');
  const electronVersion=require('electron/package.json').version;
  const result=await packager({dir:staging,name:'Ember Workspace',platform,arch,electronVersion,out:path.join(repoRoot,'release'),overwrite:true,prune:false,asar:false,appBundleId:'dev.ember.workspace',appCategoryType:'public.app-category.developer-tools'});
  console.log(`Desktop bundle:\n${result.join('\n')}`);
}catch(error){console.error(`[Ember package] ${error.message}`);process.exitCode=1;}
finally{if(staging)await fs.rm(staging,{recursive:true,force:true});}
