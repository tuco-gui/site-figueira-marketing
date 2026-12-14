import {build} from 'esbuild';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
export async function renderInstitutionalPages(){
 const tmp=await mkdtemp(resolve('.institutional-seo-'));
 try {
  const entry=join(tmp,'render.mjs'),json=join(tmp,'pages.json');
  await build({entryPoints:['scripts/institutional-seo/render.jsx'],outfile:entry,bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic',alias:{'@':resolve('src')},loader:{'.css':'empty','.svg':'dataurl','.png':'dataurl','.jpg':'dataurl','.webp':'dataurl'},define:{'process.env.NODE_ENV':'"production"','import.meta.env.MODE':'"production"','import.meta.env.DEV':'false','import.meta.env.PROD':'true','import.meta.env': '{}'}});
  execFileSync(process.execPath,[entry,json],{stdio:'inherit'});
  return JSON.parse(await readFile(json,'utf8'));
 } finally {await rm(tmp,{recursive:true,force:true});}
}
