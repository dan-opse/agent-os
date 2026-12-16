// Rates are snapshots, not token counts. Never infer a reset or bill for a probe.
import {open, readFile, readdir, stat, mkdir, rename, writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
const home=homedir()
const cache=join(home,'Library','Caches','AgentOS','claude-quota.json')
const json=path=>readFile(path,'utf8').then(JSON.parse).catch(()=>null)
export function remaining(windows,now=Date.now()/1000){
  if(!Array.isArray(windows)||windows.length!==2)return null
  for(const point of windows){
    if(!Array.isArray(point))return null
    const [at,used,reset]=point
    if(![at,used,reset].every(Number.isFinite)||at>now+5||now-at>900||reset<=now||used<0||used>100)return null
  }
  return 100-Math.max(windows[0][1],windows[1][1])
}
export function latest(...samples){
  const valid=samples.filter(s=>remaining(s)!==null)
  const stamp=s=>Math.min(s[0][0],s[1][0])
  const best=valid.sort((a,b)=>stamp(b)-stamp(a))[0]
  return {value:remaining(best),at:best?stamp(best)*1000:null}
}
// Newest well-formed sample regardless of age. Fresh means under 15 minutes
// old with both windows still open. A window that has reset since the sample
// makes the current value unknown; never assume it is back to 100%.
export function reading(sources,now=Date.now()/1000){
  const ok=[]
  for(const [source,s] of sources){
    if(!Array.isArray(s)||s.length!==2||!s.every(p=>Array.isArray(p)&&p.slice(0,3).every(Number.isFinite)&&p[0]<=now+5&&p[1]>=0&&p[1]<=100))continue
    ok.push({source,s,at:Math.min(s[0][0],s[1][0])})
  }
  const best=ok.sort((a,b)=>b.at-a.at)[0]
  if(!best)return {value:null,last:null,at:null,state:'missing',source:null}
  const last=100-Math.max(best.s[0][1],best.s[1][1])
  const base={last,at:best.at*1000,source:best.source,resets:best.s.map(p=>p[2]*1000)}
  if(best.s.some(p=>p[2]<=now))return {...base,value:null,state:'reset'}
  return {...base,value:last,state:now-best.at>900?'stale':'fresh'}
}
export function orcaSample(data,provider){
  if(data?.version!==1)return null
  return ['session','weekly'].map(key=>{
    const s=data.series?.['local|'+provider+'|default|'+key]
    return s?.windowMinutes===(key==='session'?300:10080)&&Array.isArray(s.points)?s.points.at(-1):null
  })
}
export function codexSample(line){
  if(!line.includes('"rate_limits":'))return null
  try{
    const {timestamp,payload,type}=JSON.parse(line)
    const r=payload?.rate_limits
    if(type!=='event_msg'||payload.type!=='token_count'||r?.limit_id!=='codex')return null
    return [r.primary,r.secondary].map(w=>[Date.parse(timestamp)/1000,w?.used_percent,w?.resets_at])
  }catch{return null}
}
// Sessions live in YYYY/MM/DD folders named for their start date, so a long
// session started days ago can still hold the newest reading. Look back over
// the weekly window and pick files by modification time.
async function codex(now=Date.now()){
  const root=join(process.env.CODEX_HOME||join(home,'.codex'),'sessions')
  const dirs=new Set()
  for(let day=0;day<=8;day++){
    const d=new Date(now-day*86400000)
    dirs.add(join(root,String(d.getFullYear()),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')))
    dirs.add(join(root,...d.toISOString().slice(0,10).split('-')))
  }
  const paths=[]
  for(const dir of dirs){
    for(const name of await readdir(dir).catch(()=>[])){
      if(!/^rollout-.*\.jsonl$/.test(name))continue
      const path=join(dir,name),info=await stat(path).catch(()=>null)
      if(info?.isFile()&&info.mtimeMs>now-8*86400000)paths.push({path,size:info.size,mtimeMs:info.mtimeMs})
    }
  }
  const samples=[]
  for(const {path,size} of paths.sort((a,b)=>b.mtimeMs-a.mtimeMs).slice(0,6)){
    // Only examine rate metadata near the end. Never return, persist or log
    // transcript content. Large tool output can push the last reading back,
    // so widen the tail up to 8 MiB before giving up on a file.
    const fd=await open(path,'r').catch(()=>null)
    if(!fd)continue
    try{
      let found=null
      for(let len=262144;!found;len*=4){
        len=Math.min(size,len)
        const {buffer}=await fd.read(Buffer.alloc(len),0,len,size-len)
        const lines=buffer.toString().split('\n')
        if(len<size)lines.shift()
        for(const line of lines.reverse()){
          if((found=codexSample(line)))break
        }
        if(len>=size||len>=8388608)break
      }
      if(found)samples.push(found)
    }finally{await fd.close()}
  }
  return samples
}
export async function quotas(){
  const [history,claude,logs]=await Promise.all([
    json(join(home,'Library','Application Support','orca','orca-usage-readings.json')),
    json(cache),codex().catch(()=>[])
  ])
  const a=reading([['Orca',orcaSample(history,'claude')],['Claude Code status line',claude]])
  const b=reading([['Orca',orcaSample(history,'codex')],...logs.map(s=>['Codex session log',s])])
  // Top-level values are fresh only: the orb stays gray unless both are fresh.
  const fresh=r=>r.state==='fresh'?r.value:null
  return {claude:fresh(a),claudeAt:a.at,codex:fresh(b),codexAt:b.at,providers:{claude:a,codex:b},checkedAt:Date.now()}
}
// Optional Claude Code statusLine filter. Pipe into the existing command.
// Pass through the original input even if the local cache is unavailable.
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)&&process.argv[2]==='--claude'){
  let raw=''
  for await(const part of process.stdin.setEncoding('utf8'))raw+=part
  try{
    const rates=JSON.parse(raw).rate_limits
    const now=Math.floor(Date.now()/1000)
    const pair=[rates?.five_hour,rates?.seven_day].map(w=>[now,w?.used_percentage,w?.resets_at])
    if(remaining(pair)!==null){
      await mkdir(join(cache,'..'),{recursive:true,mode:0o700})
      const tmp=cache+'.'+process.pid
      await writeFile(tmp,JSON.stringify(pair),{mode:0o600,flag:'wx'})
      await rename(tmp,cache)
    }
  }catch{}
  process.stdout.write(raw)
}

export async function configureStatusLine(directory,install){
  const {lstat,unlink}=await import('node:fs/promises')
  const file=join(directory,'settings.json')
  const info=await lstat(file)
  if(!info.isFile())throw Error('Expected a regular Claude settings file.')
  const original=await readFile(file,'utf8')
  const settings=JSON.parse(original)
  const line=settings.statusLine
  if(line?.type!=='command'||typeof line.command!=='string'||!line.command.trim())throw Error('Expected an existing Claude command status line.')
  const quote=s=>"'"+s.replaceAll("'","'\\''")+"'"
  // Prefer Homebrew's version-independent link so a Node upgrade does not
  // silently break the status line and stop Claude readings.
  const node=['/opt/homebrew/opt/node@24/bin/node','/opt/homebrew/bin/node'].find(p=>existsSync(p))||process.execPath
  const prefix=quote(node)+' '+quote(fileURLToPath(import.meta.url))+' --claude | (\n'
  const suffix='\n)'
  // Recognize any earlier install of this filter, including one that points
  // at an older Node path, so it can be migrated or removed cleanly.
  const ours=line.command.match(/^'[^']*' '([^']*)' --claude \| \(\n/)
  const existing=ours&&ours[1]===fileURLToPath(import.meta.url)&&line.command.endsWith(suffix)?ours[0]:null
  if(install?existing===prefix:!existing)return false
  if(!existing&&line.command.includes('quota.mjs'))throw Error('Existing quota integration detected. Refusing to stack filters.')
  const inner=existing?line.command.slice(existing.length,-suffix.length):line.command
  line.command=install?prefix+inner+suffix:inner
  const backup=file+'.before-agentos-'+Date.now()+'-'+Math.random().toString(36).slice(2,8)
  await writeFile(backup,original,{flag:'wx',mode:0o600})
  const tmp=file+'.agentos-'+process.pid
  await writeFile(tmp,JSON.stringify(settings,null,2)+'\n',{flag:'wx',mode:0o600})
  try{
    if(await readFile(file,'utf8')!==original)throw Error('Claude settings changed. Please retry.')
    await rename(tmp,file)
  }finally{await unlink(tmp).catch(()=>{})}
  return true
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)&&['--install-claude','--remove-claude'].includes(process.argv[2])){
  const changed=await configureStatusLine(process.env.CLAUDE_CONFIG_DIR||join(home,'.claude'),process.argv[2]==='--install-claude')
  console.log(changed?'Updated. Restart Claude Code to apply.':'No changes made.')
}
