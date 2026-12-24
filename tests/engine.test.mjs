import test from 'node:test';import assert from 'node:assert/strict';
import {seed,generate,analyze,daysOf,required,load,canAssign} from '../src/engine.mjs';
const month='2027-01';
test('dataset matches the requested staffing distribution',()=>{const d=seed(month);assert.equal(d.employees.length,32);assert.equal(d.brands.length,25);assert.equal(d.brands.filter(b=>new Set(d.assignments.filter(a=>a.role==='primary'&&d.processes.find(p=>p.id===a.processId)?.brandId===b.id).map(a=>a.employeeId)).size===1).length,20)});
test('sample schedules satisfy mandatory constraints and capacity',()=>{const d=seed(month),r=generate(d,month),a=analyze(d,month,r);assert.equal(a.conflicts.length,0);assert.equal(a.rate,100);for(const day of Object.values(r))for(const e of d.employees)assert.ok(load(d,day,e.id)<=e.capacity)});
test('availability change recalculates just the affected date',()=>{const d=seed(month),r=generate(d,month),date=month+'-10';d.leaves.push({employeeId:'e0',date,type:'L'});const next=generate(d,month,r,[date]);assert.equal(next[date].statuses.e0,'L');assert.ok(!next[date].allocations.some(a=>a.employeeId==='e0'));assert.deepEqual(next[month+'-11'],r[month+'-11'])});
test('impossible staffing is explicitly flagged',()=>{const d=seed(month);d.processes[0].min=30;const r=generate(d,month),a=analyze(d,month,r);assert.ok(a.conflicts.some(c=>c.processId===d.processes[0].id&&c.need===30));assert.ok(a.rate<100)});
test('holiday and Sunday operating calendar rules',()=>{const d=seed(month),day=daysOf(month)[0];assert.equal(required({rule:'daily',min:1},day,d),1);assert.equal(required({rule:'nohol',min:1},day,d),0);assert.equal(required({rule:'weekday',min:1},daysOf(month).find(d=>d.dow===0),d),0)});
test('approved absence blocks manual working override',()=>{const d=seed(month);const date=d.leaves[0].date,e=d.leaves[0].employeeId;const r=generate(d,month,{[date]:{overrides:{[e]:'W'}}});assert.equal(r[date].statuses[e],'L')});
test('weekly rest violations block publication',()=>{const d=seed(month);const r=generate(d,month);const e=d.employees[0].id;for(const day of Object.values(r))day.statuses[e]='W';assert.ok(analyze(d,month,r).conflicts.some(c=>c.type==='rest'&&c.employeeId===e))});

import {safeRepairs,generateDay,impact,shortfalls,clone} from '../src/engine.mjs';
test('simulated leave exposes a real gap and a safe weekly-off move',()=>{
 const d=seed(month),r=generate(d,month),date=month+'-07';
 d.leaves.push({id:'simulation',employeeId:'e0',date,type:'L',reason:'test'});
 const next=generate(d,month,r,[date]),a=analyze(d,month,next);
 assert.ok(a.conflicts.length>0);
 const c=a.conflicts.find(x=>x.type==='coverage'&&x.date===date);
 const plans=safeRepairs(d,month,next,c);assert.ok(plans.some(p=>p.type==='offswap'));
 const plan=plans.find(p=>p.type==='offswap'),applied={...next,...plan.rows},after=analyze(d,month,applied);
 assert.ok(after.conflicts.length<a.conflicts.length);
 assert.equal(applied[date].statuses.e0,'L');assert.equal(applied[date].statuses.e4,'W');assert.equal(applied[plan.alternate].statuses.e4,'O');
 for(const day of daysOf(month).filter(d=>!plan.dates.includes(d.key)))assert.deepEqual(applied[day.key],next[day.key]);
});
test('validator does not count illegal or incompatible allocations as valid coverage',()=>{
 const d=seed(month),r=generate(d,month),date=month+'-02',p=d.processes[0],a=r[date].allocations.find(x=>x.processId===p.id);
 d.assignments=d.assignments.filter(x=>!(x.employeeId===a.employeeId&&x.processId===a.processId));
 const result=analyze(d,month,r);
 assert.ok(result.conflicts.some(c=>c.type==='qualification'&&c.date===date));
 assert.ok(result.coverage.find(c=>c.date===date&&c.processId===p.id).actual<1)
});
test('duplicate process allocation is flagged and cannot inflate staffing',()=>{
 const d=seed(month),r=generate(d,month),date=month+'-02',allocation=r[date].allocations[0];
 r[date].allocations.push({...allocation});
 const result=analyze(d,month,r);assert.ok(result.conflicts.some(c=>c.type==='qualification'&&c.date===date));
});
test('before/after impact correctly counts configuration demand changes',()=>{
 const d=seed(month),r=generate(d,month);const next=clone(d);next.processes[0].min=50;const nr=generate(next,month,r);const x=impact(r,nr,next,month,d);
 assert.equal(x.before,100);assert.ok(x.after<100);assert.ok(x.gapsAfter>x.gapsBefore);
});
