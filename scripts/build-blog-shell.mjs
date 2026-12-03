import {build} from 'esbuild';
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
await build({entryPoints:['scripts/blog-shell/server.jsx'],outfile:'.blog-shell-build.mjs',bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic'});
try{execFileSync(process.execPath,['.blog-shell-build.mjs'],{stdio:'inherit'});}finally{await unlink('.blog-shell-build.mjs');}
await build({entryPoints:['scripts/blog-shell/client.jsx'],outfile:'dist/figueira-blog/site-shell.js',bundle:true,platform:'browser',format:'iife',minify:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
const html=await readFile('dist/index.html','utf8');
const css=html.match(/href="(\/assets\/index-[^"]+\.css)"/)?.[1];
if(!css)throw Error('Institutional stylesheet not found');
await writeFile('dist/figueira-blog/site-shell.css',await readFile('dist'+css));
