import {test} from 'node:test';import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import {api} from '../worker/api.mjs';import {seed,generate} from '../src/engine.mjs';
const makeEnv=()=>{const db=new DatabaseSync(':memory:');db.exec(readFileSync('drizzle/0000_roster_workspaces.sql','utf8'));return {DB:{prepare(sql){let args=[];return {bind(...xs){args=xs;return this},async first(){return db.prepare(sql).get(...args)},async run(){const result=db.prepare(sql).run(...args);return{meta:{changes:result.changes}}}}}}}};
const key='a'.repeat(64),other='b'.repeat(64);
const req=(method,token=key,body)=>new Request('https://roster.test/api/workspace',{method,headers:{Authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
test('D1 REST contract: save, restore, isolation and optimistic revision',async()=>{
 const env=makeEnv(),state=seed();state.rosters['2027-01']=generate(state,'2027-01');
 let r=await api(req('GET'),env);assert.equal((await r.json()).revision,0);
 r=await api(req('PUT',key,{state,revision:0}),env);assert.equal(r.status,200);assert.equal((await r.json()).revision,1);
 r=await api(req('GET'),env);const restored=await r.json();assert.deepEqual(restored.state,state);
 r=await api(req('GET',other),env);assert.equal((await r.json()).state,null);
 r=await api(req('PUT',key,{state,revision:0}),env);assert.equal(r.status,409);
 state.employees[0].name='Updated';r=await api(req('PUT',key,{state,revision:1}),env);assert.equal((await r.json()).revision,2);
 assert.equal((await (await api(req('GET'),env)).json()).state.employees[0].name,'Updated');
});
test('API denies unauthenticated requests and rejects malformed state',async()=>{
 const env=makeEnv();assert.equal((await api(req('GET','short'),env)).status,401);
 assert.equal((await api(req('PUT',key,{state:{},revision:0}),env)).status,400);
});
