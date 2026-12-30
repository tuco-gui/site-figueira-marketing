import {build} from 'esbuild';
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
await build({entryPoints:['scripts/blog-shell/server.jsx'],outfile:'.blog-shell-build.mjs',bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic'});
try{execFileSync(process.execPath,['.blog-shell-build.mjs'],{stdio:'inherit'});}finally{await unlink('.blog-shell-build.mjs');}
await build({entryPoints:['scripts/blog-shell/client.jsx'],outfile:'dist/figueira-blog/site-shell.js',bundle:true,platform:'browser',format:'iife',minify:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
const html=await readFile('dist/index.html','utf8');
// O Vite pode dividir o CSS institucional em mais de um arquivo em /assets/
// (ex.: o bundle Tailwind principal num chunk e overrides em index-*.css).
// O shell do blog precisa de TODOS, na ordem do index.html; pegar só o
// index-*.css deixava header/footer sem as classes Tailwind (logo gigante,
// links crus). Concatenar todos os CSS de /assets/ referenciados.
const cssFiles=[...html.matchAll(/href="(\/assets\/[^"]+\.css)"/g)].map(m=>m[1]);
if(!cssFiles.length)throw Error('Institutional stylesheet not found');
const cssParts=await Promise.all(cssFiles.map(f=>readFile('dist'+f,'utf8')));
await writeFile('dist/figueira-blog/site-shell.css',cssParts.join('\n'));
