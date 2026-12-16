import {test} from 'node:test'
import assert from 'node:assert/strict'
import {remaining,orcaSample,codexSample} from '../quota.mjs'
test('use tighter allowance and reject unknown or expired windows',()=>{
 const a=[500,20,900],b=[500,87,2000]
 assert.equal(remaining([a,b],600),13)
 assert.equal(remaining([a,b],900),null)
 assert.equal(remaining([b,b],1500),null)
 for(const t of [null,[a], [a,undefined],[a,[500,-1,900]],[a,[500,110,900]]])assert.equal(remaining(t,600),null)
})
test('read both default Orca series',()=>{
 const series={'local|claude|default|session':{windowMinutes:300,points:[[500,10,900]]},'local|claude|default|weekly':{windowMinutes:10080,points:[[500,60,1500]]}}
 assert.equal(remaining(orcaSample({version:1,series},'claude'),600),40)
})
test('parse only Codex rate metadata',()=>{
 const r={timestamp:new Date(500000).toISOString(),type:'event_msg',payload:{type:'token_count',rate_limits:{limit_id:'codex',primary:{used_percent:90,resets_at:1200},secondary:{used_percent:20,resets_at:1400}}}}
 assert.equal(remaining(codexSample(JSON.stringify(r)),600),10)
 r.type='message'
 assert.equal(codexSample(JSON.stringify(r)),null)
})
test('Claude status line pass-through, idempotent install and removal',async()=>{
 const {configureStatusLine}=await import('../quota.mjs')
 const {mkdtemp,writeFile,readFile,rm}=await import('node:fs/promises')
 const {execFileSync}=await import('node:child_process')
 const {tmpdir}=await import('node:os')
 const dir=await mkdtemp(tmpdir()+'/quota-')
 const file=dir+'/settings.json'
 try{
   const settings={theme:'dark',statusLine:{type:'command',command:'cat'}}
   await writeFile(file,JSON.stringify(settings))
   assert.equal(await configureStatusLine(dir,true),true)
   assert.equal(await configureStatusLine(dir,true),false)
   const line=JSON.parse(await readFile(file)).statusLine
   const w={used_percentage:20,resets_at:Math.ceil(Date.now()/1000)+200}
   const input=JSON.stringify({rate_limits:{five_hour:w,seven_day:w},unrelated:'private'})
   assert.equal(execFileSync('/bin/sh',['-c',line.command],{input,env:{HOME:dir},encoding:'utf8'}),input)
   assert.equal(remaining(JSON.parse(await readFile(dir+'/Library/Caches/AgentOS/claude-quota.json'))),80)
   await configureStatusLine(dir,false)
   assert.deepEqual(JSON.parse(await readFile(file)),settings)
 }finally{await rm(dir,{recursive:true,force:true})}
})
test('latest reports the older component timestamp of the newest fresh pair',async()=>{
 const {latest}=await import('../quota.mjs')
 const now=Math.floor(Date.now()/1000),w=s=>[now-s,22,now+500]
 assert.deepEqual(latest([w(80),w(80)],[w(5),w(10)]),{value:78,at:(now-10)*1000})
 assert.deepEqual(latest([w(901),w(10)]),{value:null,at:null})
})
