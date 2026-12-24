export const PROCESS_TYPES=['Customer Support','Abandoned Cart','Retention','NDR'];
export const RULES={daily:'Every day (365)',nohol:'Daily except holidays',weekday:'Mon–Sat, holidays off'};
export const STATUS={W:'Working',O:'Weekly off',L:'Planned leave',C:'Comp-off',H:'Holiday',U:'Unavailable'};
export const dateKey=(y,m,d)=>`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
export function daysOf(month){const [y,m]=month.split('-').map(Number);return Array.from({length:new Date(y,m,0).getDate()},(_,i)=>{const key=dateKey(y,m,i+1);return {key,day:i+1,dow:new Date(y,m-1,i+1).getDay()}})}
export function id(){return Math.random().toString(36).slice(2,11)}
export const clone=x=>JSON.parse(JSON.stringify(x));
export function seed(month='2027-01'){
 const names=['Aarav Mehta','Diya Sharma','Kabir Patel','Ananya Rao','Ishaan Gupta','Meera Joshi','Vivaan Shah','Riya Nair','Arjun Desai','Sana Khan','Aditya Iyer','Kiara Singh','Rohan Das','Isha Verma','Neel Kulkarni','Myra Kapoor','Dev Menon','Aditi Bose','Reyansh Jain','Tara Malhotra','Nikhil Bhat','Avni Sethi','Kunal Reddy','Priya Sen','Yash Chawla','Naina Roy','Rahul Sinha','Neha Dubey','Aman Gill','Anika Thomas','Dhruv Sood','Sara Fernandes'];
 const brandNames=['Bloom & Birch','Urban Loom','GreenRoot','Luna Skin','The Daily Dose','WildTrail','House of Clay','Bean Theory','Nectar Lab','Cotton Lane','Olive & Oak','Mellow Foods','Velvet Theory','EarthKind','Sole Studio','Mint & Muse','Purely Pets','Glow Garden','Crafted Home','Noir Watches','Elevate Active','FreshCart','Aura Beauty','Pixel Pods','Everwell'];
 const pods=['Atlas','Nova','Orbit','Pulse','Summit'].map((name,i)=>({id:'p'+i,name,lead:'e'+(i*5)}));
 let employees=names.map((name,i)=>({id:'e'+i,name,podId:'p'+Math.min(4,Math.floor(i/5)),off:i%7,capacity:8,shift:'Any'}));
 let brands=[],processes=[],assignments=[];
 let cursor=0;
 for(let i=0;i<25;i++){
  const b={id:'b'+i,name:brandNames[i],podId:'p'+Math.floor(i/5)};brands.push(b);
  const num=i<20?1:i<23?2:3;
  const emp=employees.slice(cursor,cursor+num);cursor+=num;emp.forEach(e=>e.podId=b.podId);
  const count=num===1?2:3;
  for(let j=0;j<count;j++){
    const p={id:`b${i}r${j}`,brandId:b.id,type:PROCESS_TYPES[(i+j)%4],rule:['daily','nohol','weekday'][(i+j)%3],min:i===24&&j===0?2:1,hours:2,shift:'Day',peakDay:-1,peakMin:1};processes.push(p);
    const assigned=emp[j%num];assignments.push({id:id(),employeeId:assigned.id,processId:p.id,role:'primary'});
    if(i===24&&j===0)assignments.push({id:id(),employeeId:emp[1].id,processId:p.id,role:'primary'});
  }
 }
 // Cross-trained employees may cover nearby accounts; not counted as dedicated primary resources.
 for(const b of brands){
   const pool=employees.filter(e=>e.podId===b.podId&&!assignments.some(a=>a.employeeId===e.id&&processes.some(p=>p.id===a.processId&&p.brandId===b.id)));
   for(const p of processes.filter(p=>p.brandId===b.id)){
     for(const e of pool.slice((brands.indexOf(b)+1)%Math.max(1,pool.length)).concat(pool).filter((x,i,a)=>a.indexOf(x)===i).slice(0,2))assignments.push({id:id(),employeeId:e.id,processId:p.id,role:'backup'});
   }
 }
 pods.forEach(p=>p.lead=employees.find(e=>e.podId===p.id)?.id||'');
 const holidays=[{id:id(),date:month+'-01',name:'Sample public holiday'}];
 const leaves=[{id:id(),employeeId:'e2',date:month+'-07',type:'L',reason:'Planned leave'},{id:id(),employeeId:'e16',date:month+'-12',type:'C',reason:'Approved comp-off'},{id:id(),employeeId:'e23',date:month+'-19',type:'U',reason:'Unavailable'}];
 return {employees,brands,pods,processes,assignments,holidays,leaves,rosters:{},published:{}};
}
export function operating(p,day,data){const holiday=data.holidays.some(h=>h.date===day.key);return p.rule==='daily'||(!holiday&&(p.rule==='nohol'||day.dow!==0))}
export function required(p,day,data){return operating(p,day,data)?Math.max(0,day.dow===Number(p.peakDay)?Math.max(Number(p.min),Number(p.peakMin)):Number(p.min)):0}
export function baseline(data,day,e){const leave=data.leaves.find(l=>l.employeeId===e.id&&l.date===day.key);if(leave)return leave.type;if(day.dow===Number(e.off))return 'O';if(data.holidays.some(h=>h.date===day.key)&&!data.assignments.some(a=>a.employeeId===e.id&&data.processes.some(p=>p.id===a.processId&&operating(p,day,data))))return 'H';return 'W'}
function greedyDay(data,day,previous={},strategy="primary"){
 const statuses=Object.fromEntries(data.employees.map(e=>[e.id,baseline(data,day,e)]));
 // Keep manually selected statuses unless they conflict with newly approved leave.
 for(const [eid,s] of Object.entries(previous.overrides||{})){if(eid in statuses&&!data.leaves.some(l=>l.employeeId===eid&&l.date===day.key))statuses[eid]=s}
 const roster={statuses,overrides:previous.overrides||{},allocations:[]};
 const eligible=p=>data.assignments.filter(a=>a.processId===p.id&&statuses[a.employeeId]==='W'&&data.employees.some(e=>e.id===a.employeeId&&(e.shift==='Any'||e.shift===p.shift)));
 const items=data.processes.filter(p=>required(p,day,data)>0).sort((a,b)=>strategy==='complexity'?(b.hours-a.hours||(eligible(a).length-required(a,day,data))-(eligible(b).length-required(b,day,data))):(eligible(a).length-required(a,day,data))-(eligible(b).length-required(b,day,data))||b.hours-a.hours);
 for(const p of items){for(let j=0;j<Math.min(required(p,day,data),data.employees.length);j++){
  const choices=eligible(p).filter(a=>canAssign(data,roster,p,a.employeeId)).sort((a,b)=>(strategy==='balanced'?load(data,roster,a.employeeId)-load(data,roster,b.employeeId):0)||(a.role==='primary'?0:100)-(b.role==='primary'?0:100)||load(data,roster,a.employeeId)-load(data,roster,b.employeeId)||a.employeeId.localeCompare(b.employeeId));
  if(choices.length)roster.allocations.push({employeeId:choices[0].employeeId,processId:p.id,role:choices[0].role});else break;
 }}
 return roster;
}
export function shortfalls(data,day,row){
 return Object.fromEntries(data.processes.map(p=>[p.id,Math.max(0,required(p,day,data)-new Set(row.allocations.filter(a=>a.processId===p.id).map(a=>a.employeeId)).size)]));
}
const sum=x=>Object.values(x).reduce((a,b)=>a+b,0);
export function generateDay(data,day,previous={}){
 const first=greedyDay(data,day,previous,'primary');
 if(!sum(shortfalls(data,day,first)))return first;
 // Compare alternative deterministic orderings; maximize covered required slots, then primary coverage.
 const candidates=[first,greedyDay(data,day,previous,'balanced'),greedyDay(data,day,previous,'complexity')];
 candidates.sort((a,b)=>sum(shortfalls(data,day,a))-sum(shortfalls(data,day,b))||a.allocations.filter(x=>x.role==='backup').length-b.allocations.filter(x=>x.role==='backup').length);
 return candidates[0];
}
export function safeRepairs(data,month,roster,c){
 if(c.type!=='coverage'||!roster[c.date])return [];
 const day=daysOf(month).find(x=>x.key===c.date),r=roster[c.date],p=data.processes.find(x=>x.id===c.processId);
 if(!day||!p)return [];
 const before=shortfalls(data,day,r),result=[];
 const quals=data.assignments.filter(a=>a.processId===p.id);
 const candidates=quals.filter(a=>!r.allocations.some(x=>x.employeeId===a.employeeId&&x.processId===p.id));
 // A plan must reduce the targeted gap without making another process worse or overriding approved leave.
 const accept=(rows,meta)=>{
  for(const [date,row] of Object.entries(rows)){const d=daysOf(month).find(x=>x.key===date),old=shortfalls(data,d,roster[date]),now=shortfalls(data,d,row);
   if(Object.keys(now).some(k=>now[k]>old[k]))return false;
   if(date===c.date&&now[c.processId]>=old[c.processId])return false;
  }
  const affected=Object.keys(rows),change=affected.reduce((n,date)=>{const d=daysOf(month).find(x=>x.key===date);return n+sum(shortfalls(data,d,roster[date]))-sum(shortfalls(data,d,rows[date]))},0);
  const next={...roster,...rows};
  const oldBad=new Set(analyze(data,month,roster).conflicts.map(x=>[x.date,x.type,x.employeeId,x.processId].join('|')));
  const newBad=analyze(data,month,next).conflicts.some(x=>!oldBad.has([x.date,x.type,x.employeeId,x.processId].join('|')));
  if(newBad)return false;
  result.push({...meta,rows,improvement:change,dates:affected});return true;
 };
 for(const a of candidates){
  if(canAssign(data,r,p,a.employeeId)){const row=clone(r);row.allocations.push({employeeId:a.employeeId,processId:p.id,role:a.role});accept({[c.date]:row},{type:'direct',employeeId:a.employeeId,title:'Allocate qualified backup'});continue}
  if(r.statuses[a.employeeId]==='W'){
   // One-step augmenting exchange: move one existing responsibility to another qualified employee.
   for(const existing of r.allocations.filter(x=>x.employeeId===a.employeeId)){
    const other=data.processes.find(x=>x.id===existing.processId);if(!other)continue;
    const trial=clone(r);trial.allocations=trial.allocations.filter(x=>!(x.employeeId===a.employeeId&&x.processId===existing.processId));
    if(!canAssign(data,trial,p,a.employeeId))continue;
    trial.allocations.push({employeeId:a.employeeId,processId:p.id,role:a.role});
    for(const alt of data.assignments.filter(x=>x.processId===other.id&&x.employeeId!==a.employeeId)){
     if(!canAssign(data,trial,other,alt.employeeId))continue;
     const row=clone(trial);row.allocations.push({employeeId:alt.employeeId,processId:other.id,role:alt.role});
     if(accept({[c.date]:row},{type:'exchange',employeeId:a.employeeId, replacementId:alt.employeeId,movedProcessId:other.id,title:'Rebalance qualified assignments'}))break;
    }
    if(result.length>=3)break;
   }
  }
  if(r.statuses[a.employeeId]==='O'&&!data.leaves.some(l=>l.employeeId===a.employeeId&&l.date===c.date)){
   const all=daysOf(month),idx=all.findIndex(x=>x.key===c.date),start=idx-((day.dow+6)%7);
   if(start<0||start+6>=all.length)continue;
   const row=generateDay(data,day,{...r,overrides:{...(r.overrides||{}),[a.employeeId]:'W'}});
   if(shortfalls(data,day,row)[p.id]>=before[p.id])continue;
   for(const alt of all.slice(start,start+7).filter(x=>x.key!==c.date&&roster[x.key]?.statuses[a.employeeId]==='W'&&!data.leaves.some(l=>l.employeeId===a.employeeId&&l.date===x.key))){
    const altRow=generateDay(data,alt,{...roster[alt.key],overrides:{...(roster[alt.key].overrides||{}),[a.employeeId]:'O'}});
    if(accept({[c.date]:row,[alt.key]:altRow},{type:'offswap',employeeId:a.employeeId,alternate:alt.key,title:'Move weekly off safely'}))break;
   }
  }
  if(result.length>=4)break;
 }
 return result.sort((a,b)=>b.improvement-a.improvement||a.dates.length-b.dates.length).slice(0,3);
}
export function impact(before,after,data,month,oldData=data){
 const a=analyze(oldData,month,before),b=analyze(data,month,after),dates=daysOf(month).filter(d=>JSON.stringify(before[d.key])!==JSON.stringify(after[d.key])).map(d=>d.key);
 const changed=new Set();for(const date of dates){const x=before[date],y=after[date];for(const e of data.employees){if(x?.statuses[e.id]!==y?.statuses[e.id]||JSON.stringify(x?.allocations.filter(z=>z.employeeId===e.id))!==JSON.stringify(y?.allocations.filter(z=>z.employeeId===e.id)))changed.add(e.id)}}
 return {before:a.rate,after:b.rate,gapsBefore:a.conflicts.length,gapsAfter:b.conflicts.length,dates,employees:changed.size};
}
export function load(data,r,eid){return r.allocations.filter(a=>a.employeeId===eid).reduce((n,a)=>n+(Number(data.processes.find(p=>p.id===a.processId)?.hours)||0),0)}
export function canAssign(data,r,p,eid){const e=data.employees.find(e=>e.id===eid);if(!e||r.statuses[eid]!=='W'||!data.assignments.some(a=>a.employeeId===eid&&a.processId===p.id)||e.shift!=='Any'&&e.shift!==p.shift)return false;return !r.allocations.some(a=>a.employeeId===eid&&a.processId===p.id)&&load(data,r,eid)+Number(p.hours)<=Number(e.capacity)&&r.allocations.filter(a=>a.employeeId===eid).every(a=>data.processes.find(x=>x.id===a.processId)?.shift===p.shift)}
export function generate(data,month,old={},only=null){const out={...old};for(const day of daysOf(month)){if(!only||only.includes(day.key)||!out[day.key])out[day.key]=generateDay(data,day,out[day.key])}return out}
export function analyze(data,month,r={}){
 let conflicts=[],coverage=[],preferences=[],demand=0,filled=0;
 for(const day of daysOf(month)){
  const row=r[day.key]||{statuses:{},allocations:[]};
  const invalid=new Set(); const seen=new Set();
  for(const a of row.allocations){const e=data.employees.find(e=>e.id===a.employeeId),p=data.processes.find(p=>p.id===a.processId),key=a.employeeId+'|'+a.processId; if(!e||!p||!data.assignments.some(x=>x.employeeId===a.employeeId&&x.processId===a.processId)||!required(p,day,data)||(e.shift!=='Any'&&e.shift!==p.shift)||seen.has(key)){invalid.add(key);conflicts.push({type:'qualification',date:day.key,employeeId:a.employeeId,processId:a.processId,message:'Invalid, duplicate, closed-day or incompatible allocation'})}seen.add(key)}
  for(const e of data.employees){const alloc=row.allocations.filter(a=>a.employeeId===e.id);if(load(data,row,e.id)>Number(e.capacity)||new Set(alloc.map(a=>data.processes.find(p=>p.id===a.processId)?.shift)).size>1||(data.leaves.some(l=>l.employeeId===e.id&&l.date===day.key)))for(const a of alloc)invalid.add(a.employeeId+'|'+a.processId)}
  for(const p of data.processes){
   const need=required(p,day,data);if(!need)continue;demand+=need;
   const valid=[...new Set(row.allocations.filter(a=>a.processId===p.id&&!invalid.has(a.employeeId+'|'+a.processId)&&row.statuses[a.employeeId]==='W'&&data.assignments.some(x=>x.employeeId===a.employeeId&&x.processId===p.id)&&data.employees.some(e=>e.id===a.employeeId)).map(a=>a.employeeId))];
   const actual=valid.length;filled+=Math.min(actual,need);
   const item={date:day.key,processId:p.id,brandId:p.brandId,need,actual,employees:valid};coverage.push(item);
   if(actual<need){
    const possible=data.assignments.filter(a=>a.processId===p.id&&canAssign(data,row,p,a.employeeId)).map(a=>a.employeeId);
    const blockers=data.assignments.filter(a=>a.processId===p.id&&!valid.includes(a.employeeId)).map(a=>({employeeId:a.employeeId,reason:row.statuses[a.employeeId]!=='W'?STATUS[row.statuses[a.employeeId]]||'Not scheduled':load(data,row,a.employeeId)+Number(p.hours)>Number(data.employees.find(e=>e.id===a.employeeId)?.capacity)?'Capacity exceeded':'Incompatible shift or assignment'}));
    conflicts.push({...item,type:'coverage',possible:[...new Set(possible)],blockers});
   }
  }
  for(const e of data.employees){
   const s=row.statuses[e.id], lv=data.leaves.find(l=>l.employeeId===e.id&&l.date===day.key),alloc=row.allocations.filter(a=>a.employeeId===e.id);
   if(lv&&s!==lv.type)conflicts.push({type:'leave',date:day.key,employeeId:e.id,message:'Approved absence overridden'});
   if(alloc.length&&s!=='W')conflicts.push({type:'availability',date:day.key,employeeId:e.id,message:'Assigned while unavailable'});
   if(load(data,row,e.id)>e.capacity)conflicts.push({type:'capacity',date:day.key,employeeId:e.id,message:'Daily capacity exceeded'});
   if(new Set(alloc.map(a=>data.processes.find(p=>p.id===a.processId)?.shift)).size>1)conflicts.push({type:'shift',date:day.key,employeeId:e.id,message:'Incompatible shifts'});
   if(day.dow===Number(e.off)&&s==='W')preferences.push({date:day.key,employeeId:e.id,message:'Preferred weekly off changed'});
  }
 }
 // Check complete calendar weeks within selected month; boundary weeks intentionally excluded.
 const days=daysOf(month);
 for(let i=0;i<=days.length-7;i++)if(days[i].dow===1){const week=days.slice(i,i+7);for(const e of data.employees)if(week.every(d=>r[d.key]?.statuses[e.id]==='W'))conflicts.push({type:'rest',date:week[6].key,employeeId:e.id,message:'No weekly rest in full Mon–Sun week'})}
 return {conflicts,coverage,preferences,demand,filled,rate:demand?filled/demand*100:100};
}
