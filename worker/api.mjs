// Bearer capabilities isolate public demo sessions. A capability is random 256-bit,
// never stored in the database in plaintext; there is no list or cross-workspace API.
const json=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
async function keyHash(token){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
export function validState(s){
 if(!s||typeof s!=='object'||Array.isArray(s))return false;
 for(const k of ['employees','brands','pods','processes','assignments','holidays','leaves'])if(!Array.isArray(s[k])||s[k].length>3000||s[k].some(x=>!x||typeof x!=='object'||typeof x.id!=='string'||x.id.length>128))return false;
 if(!s.rosters||typeof s.rosters!=='object'||Array.isArray(s.rosters)||Object.keys(s.rosters).length>24||!s.published||typeof s.published!=='object')return false;
 for(const [m,rows] of Object.entries(s.rosters)){if(!/^\d{4}-\d{2}$/.test(m)||!rows||typeof rows!=='object'||Object.keys(rows).length>31)return false;for(const [date,r] of Object.entries(rows)){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!r||typeof r.statuses!=='object'||!Array.isArray(r.allocations)||r.allocations.length>10000)return false}}
 return true;
}
export async function api(request,env){
 const path=new URL(request.url).pathname;
 if(path==='/api/health')return json({service:'RosterIQ',database:env.DB?'D1':'unavailable'});
 if(path!=='/api/workspace')return json({error:'Not found'},404);
 if(!env.DB)return json({error:'Database unavailable'},503);
 if(!['GET','PUT'].includes(request.method))return json({error:'Method not allowed'},405);
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return json({error:'Origin not allowed'},403);
 const token=request.headers.get('authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
 if(!token)return json({error:'Workspace key required'},401);
 const key=await keyHash(token);
 try{
 if(request.method==='GET'){const row=await env.DB.prepare('SELECT state_json,revision,updated_at FROM roster_workspaces WHERE workspace_hash=?').bind(key).first();return row?json({state:JSON.parse(row.state_json),revision:row.revision,updatedAt:row.updated_at}):json({state:null,revision:0})}
 if(Number(request.headers.get('content-length')||0)>900000)return json({error:'Workspace exceeds size limit'},413);
 // Stream bound avoids buffering arbitrary payloads.
 const reader=request.body?.getReader();if(!reader)return json({error:'Body required'},400);
 let total=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>900000){await reader.cancel();return json({error:'Workspace exceeds size limit'},413)}chunks.push(value)}
 const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
 let body;try{body=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'Invalid JSON'},400)}
 if(!validState(body.state)||!Number.isInteger(body.revision)||body.revision<0)return json({error:'Invalid workspace state or revision'},400);
 const payload=JSON.stringify(body.state),rev=body.revision, timestamp=new Date().toISOString();
 const result=rev===0?await env.DB.prepare('INSERT INTO roster_workspaces(workspace_hash,revision,state_json,updated_at) VALUES (?,1,?,?) ON CONFLICT(workspace_hash) DO NOTHING').bind(key,payload,timestamp).run():await env.DB.prepare('UPDATE roster_workspaces SET revision=revision+1,state_json=?,updated_at=? WHERE workspace_hash=? AND revision=?').bind(payload,timestamp,key,rev).run();
 if(!result.meta?.changes)return json({error:'Workspace updated elsewhere. Load the latest version before saving.'},409);
 return json({revision:rev+1,updatedAt:timestamp});
 }catch(e){console.error('Workspace storage failed',e?.message);return json({error:'Database request failed'},503)}
}
