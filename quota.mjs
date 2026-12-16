// Rates are snapshots, not token counts. Never infer a reset or bill for a probe.
import {open, readFile, readdir, stat, mkdir, rename, writeFile} from 'node:fs/promises'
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
async function codex(){
  const root=join(process.env.CODEX_HOME||join(home,'.codex'),'sessions')
  const dirs=new Set()
  for(const time of [Date.now(),Date.now()-900000]){
    const d=new Date(time)
    for(const stamp of [d,new Date(time-d.getTimezoneOffset()*60000)]){
      dirs.add(join(root,...stamp.toISOString().slice(0,10).split('-')))
    }
  }
  const paths=[]
  for(const dir of dirs){
    for(const name of await readdir(dir).catch(()=>[])){
      if(!/^rollout-.*\.jsonl$/.test(name))continue
      const path=join(dir,name),info=await stat(path).catch(()=>null)
      if(info?.mtimeMs>Date.now()-900000)paths.push({path,...info})
    }
  }
  const samples=[]
  for(const {path,size} of paths.sort((a,b)=>b.mtimeMs-a.mtimeMs).slice(0,6)){
    // Only examine the tail. Do not return, persist or log transcript content.
    const fd=await open(path,'r').catch(()=>null)
    if(!fd)continue
    try{
      const len=Math.min(size,262144)
      const {buffer}=await fd.read(Buffer.alloc(len),0,len,size-len)
      for(const line of buffer.toString().split('\n').reverse()){
        const s=codexSample(line)
        if(s){samples.push(s);break}
      }
    }finally{await fd.close()}
  }
  return samples
}
export async function quotas(){
  const [history,claude,logs]=await Promise.all([
    json(join(home,'Library','Application Support','orca','orca-usage-readings.json')),
    json(cache),codex().catch(()=>[])
  ])
  const a=latest(orcaSample(history,'claude'),claude),b=latest(orcaSample(history,'codex'),...logs)
  return {claude:a.value,claudeAt:a.at,codex:b.value,codexAt:b.at}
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
  const prefix=quote(process.execPath)+' '+quote(fileURLToPath(import.meta.url))+' --claude | (\n'
  const suffix='\n)'
  const installed=line.command.startsWith(prefix)&&line.command.endsWith(suffix)
  if(installed===install)return false
  if(install&&line.command.includes('quota.mjs'))throw Error('Existing quota integration detected. Refusing to stack filters.')
  line.command=install?prefix+line.command+suffix:line.command.slice(prefix.length,-suffix.length)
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
