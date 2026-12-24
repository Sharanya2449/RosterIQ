import {readFileSync,readdirSync,mkdirSync,writeFileSync,cpSync} from 'node:fs';
import {join,extname} from 'node:path';
const map={};
function walk(dir,rel=''){for(const file of readdirSync(dir,{withFileTypes:true})){const path=join(dir,file.name),name=rel+'/'+file.name;if(file.isDirectory())walk(path,name);else {const ext=extname(name);const type=({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'})[ext];if(!type)throw new Error('Unhandled asset '+name);map[name]={body:readFileSync(path,'utf8'),type}}}}
walk('dist/client');
const api=readFileSync('worker/api.mjs','utf8');
mkdirSync('dist/server',{recursive:true});mkdirSync('dist/.openai',{recursive:true});
const code=api+'\nconst ASSETS='+JSON.stringify(map)+';\n'+`export default {async fetch(request,env){const url=new URL(request.url);if(url.pathname.startsWith('/api/'))return api(request,env);if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});const item=ASSETS[url.pathname==='/'?'/index.html':url.pathname];if(!item)return new Response('Not found',{status:404});return new Response(request.method==='HEAD'?null:item.body,{headers:{'content-type':item.type,'cache-control':url.pathname.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}})}};`;
writeFileSync('dist/server/index.js',code);cpSync('.openai/hosting.json','dist/.openai/hosting.json');
