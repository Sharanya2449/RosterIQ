import {useEffect,useRef,useState} from 'react';
const KEY='rosteriq-workspace-key',REV='rosteriq-workspace-revision';
const makeKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const initialKey=()=>{try{let s=localStorage.getItem(KEY);if(!/^[0-9a-f]{64}$/.test(s||'')){s=makeKey();localStorage.setItem(KEY,s)}return s}catch{return makeKey()}};
async function call(key,method='GET',body){const response=await fetch('/api/workspace',{method,headers:{Authorization:'Bearer '+key,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Hosted database unavailable in local preview');const r=await response.json();if(!response.ok){let e=Error(r.error||'Cloud sync failed');e.status=response.status;throw e}return r}
export function useHostedWorkspace(data,setData){
 const [key,setKey]=useState(initialKey),[status,setStatus]=useState('Connecting…'),[revision,setRevision]=useState(0),[ready,setReady]=useState(false),[restoring,setRestoring]=useState(false);
 const rev=useRef(0),last=useRef(''),latest=useRef(data),busy=useRef(false),blocked=useRef(false),readyRef=useRef(false),timer=useRef(null);
 latest.current=data;
 useEffect(()=>{let live=true;readyRef.current=false;setReady(false);setStatus('Connecting…');blocked.current=false;
 call(key).then(r=>{if(!live)return;rev.current=r.revision;setRevision(r.revision);
  if(r.state){last.current=JSON.stringify(r.state);let savedRev=Number(localStorage.getItem(REV)||0);if(savedRev!==r.revision||JSON.stringify(latest.current)===last.current){setData(r.state)}else if(savedRev===r.revision){/* Keep any same-revision local edits for autosave. */}}
  localStorage.setItem(REV,String(r.revision));readyRef.current=true;setReady(true);setStatus(r.state?'Database saved':'Ready to save');
 }).catch(()=>{if(live)setStatus('Local backup only')});return()=>{live=false;clearTimeout(timer.current)}},[key]);
 async function saveNow(state=latest.current){if(!readyRef.current||busy.current||blocked.current)return false;const serialized=JSON.stringify(state);if(serialized===last.current){setStatus('Database saved');return true}busy.current=true;setStatus('Saving…');try{const r=await call(key,'PUT',{state,revision:rev.current});rev.current=r.revision;setRevision(r.revision);localStorage.setItem(REV,String(r.revision));last.current=serialized;setStatus('Database saved');return true}catch(e){if(e.status===409){blocked.current=true;setStatus('Sync conflict · restore first')}else setStatus('Local backup only');return false}finally{busy.current=false;if(JSON.stringify(latest.current)!==serialized&&!blocked.current){clearTimeout(timer.current);timer.current=setTimeout(()=>saveNow(),1000)}}}
 useEffect(()=>{if(!ready||restoring)return;clearTimeout(timer.current);timer.current=setTimeout(()=>saveNow(data),650);return()=>clearTimeout(timer.current)},[data,ready,restoring]);
 async function restore(newKey=key){if(!/^[0-9a-f]{64}$/.test(newKey))throw Error('Enter a valid 64-character workspace key');if(busy.current)throw Error('Wait for the current save to complete');setRestoring(true);try{const r=await call(newKey);if(!r.state)throw Error('No saved workspace exists for this key');clearTimeout(timer.current);rev.current=r.revision;last.current=JSON.stringify(r.state);blocked.current=false;localStorage.setItem(KEY,newKey);localStorage.setItem(REV,String(r.revision));setData(r.state);setKey(newKey);setRevision(r.revision);setStatus('Database saved');return true}finally{setRestoring(false)}}
 return{key,status,revision,ready,restoring,saveNow,restore};
}
