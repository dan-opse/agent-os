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
test('reading keeps stale, reset and missing distinct and never invents a value',async()=>{
 const {reading}=await import('../quota.mjs')
 const now=1_000_000
 const pair=(age,used,reset=now+500)=>[[now-age,used,reset],[now-age,10,now+9000]]
 assert.deepEqual([reading([['A',pair(60,30)]],now).state,reading([['A',pair(60,30)]],now).value],['fresh',70])
 const old=reading([['A',pair(3600,30)]],now)
 assert.deepEqual([old.state,old.value],['stale',70])
 const reset=reading([['A',pair(3600,30,now-10)]],now)
 assert.deepEqual([reset.state,reset.value,reset.last],['reset',null,70])
 assert.equal(reading([['A',null],['B',[[now,120,now+5]]]],now).state,'missing')
 const best=reading([['Orca',pair(7200,50)],['Log',pair(30,80)]],now)
 assert.deepEqual([best.source,best.value],['Log',20])
})
test('Codex readings come from long sessions started on earlier dates and deep in the file',async()=>{
 const {mkdtemp,mkdir,writeFile,rm,utimes}=await import('node:fs/promises')
 const {tmpdir}=await import('node:os')
 const dir=await mkdtemp(tmpdir()+'/codex-')
 const before=process.env.CODEX_HOME
 try{
  const d=new Date(Date.now()-3*86400000)
  const day=dir+'/sessions/'+d.getFullYear()+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+String(d.getDate()).padStart(2,'0')
  await mkdir(day,{recursive:true})
  const now=Math.floor(Date.now()/1000)
  const rate={timestamp:new Date().toISOString(),type:'event_msg',payload:{type:'token_count',rate_limits:{limit_id:'codex',primary:{used_percent:40,resets_at:now+3000},secondary:{used_percent:10,resets_at:now+90000}}}}
  const filler=JSON.stringify({type:'response_item',payload:{text:'x'.repeat(1000)}})+'\n'
  await writeFile(day+'/rollout-old.jsonl',JSON.stringify(rate)+'\n'+filler.repeat(600))
  process.env.CODEX_HOME=dir
  const {quotas}=await import('../quota.mjs?codex')
  const q=await quotas()
  assert.equal(q.providers.codex.source,'Codex session log')
  assert.equal(q.providers.codex.value,60)
 }finally{if(before===undefined)delete process.env.CODEX_HOME;else process.env.CODEX_HOME=before;await rm(dir,{recursive:true,force:true})}
})
test('status line filter migrates an older Node path instead of stacking',async()=>{
 const {configureStatusLine}=await import('../quota.mjs')
 const {mkdtemp,writeFile,readFile,rm}=await import('node:fs/promises')
 const {tmpdir}=await import('node:os')
 const {fileURLToPath}=await import('node:url')
 const dir=await mkdtemp(tmpdir()+'/quota-')
 const script=fileURLToPath(new URL('../quota.mjs',import.meta.url))
 try{
  await writeFile(dir+'/settings.json',JSON.stringify({statusLine:{type:'command',command:"'/old/node' '"+script+"' --claude | (\ncat\n)"}}))
  assert.equal(await configureStatusLine(dir,true),true)
  const cmd=JSON.parse(await readFile(dir+'/settings.json')).statusLine.command
  assert(!cmd.includes('/old/node'));assert.equal(cmd.split('quota.mjs').length,2);assert(cmd.endsWith('\ncat\n)'))
  assert.equal(await configureStatusLine(dir,true),false)
  await configureStatusLine(dir,false)
  assert.equal(JSON.parse(await readFile(dir+'/settings.json')).statusLine.command,'cat')
 }finally{await rm(dir,{recursive:true,force:true})}
})
