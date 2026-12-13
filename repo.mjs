import { readdir, readFile, lstat, realpath } from 'node:fs/promises'
import { join,basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const base=fileURLToPath(new URL('../',import.meta.url))
export async function folders(){
  const entries=await readdir(base,{withFileTypes:true})
  const list=[]
  for(const e of entries){
    if(!e.isDirectory()||e.name.startsWith('.')||e.name==='AgentOS')continue
    if(await lstat(join(base,e.name,'.git')).then(s=>!s.isSymbolicLink(),()=>false))list.push(e.name)
  }
  return list.sort()
}
const excluded=/^(node_modules|coverage|vendor|target|build|dist|out|fixtures?|__pycache__|venv|env|private|secrets?|credentials?|tmp|logs?|backups?)$/i
const source=/\.(js|mjs|cjs|tsx?|jsx|py|swift|rs|go|sql|java|vue|svelte|rb|php|kt|css|md|html)$/i
const stop=new Set('about what where does when which from with have this that into show tell help code project explain file files works work how why the and for are can you'.split(' '))
export async function search(folder,question){
  if(!(await folders()).includes(folder))return []
  const root=join(base,folder)
  if(await realpath(root)!==root)return []
  const tokens=[...new Set(question.toLowerCase().match(/[a-z0-9_]{3,}/g)||[])].filter(w=>!stop.has(w)&&w!==folder.toLowerCase()).slice(0,16)
  const hits=[],queue=['']
  let scanned=0,bytes=0
  while(queue.length&&scanned<1800&&bytes<14000000){
    const dir=queue.shift()
    for(const entry of await readdir(join(root,dir),{withFileTypes:true}).catch(()=>[])){
      const name=entry.name,path=join(dir,name)
      if(name.startsWith('.')||entry.isSymbolicLink()||excluded.test(name)||/secret|credential|private.key|password|token|\.min\.|\.lock\.|\.pem|\.env|\.generated\./i.test(name))continue
      if(entry.isDirectory()){if(path.split('/').length<10)queue.push(path);continue}
      if(/\.md$/i.test(name)&&!/^readme\.md$/i.test(name))continue
      if(!entry.isFile()||!source.test(name)||++scanned>1800||bytes>=14000000)continue
      const full=join(root,path)
      const stat=await lstat(full).catch(()=>null)
      if(!stat||stat.size>220000||stat.nlink!==1||stat.isSymbolicLink()||await realpath(full).catch(()=>null)!==full)continue
      bytes+=stat.size
      const content=await readFile(full,'utf8').catch(()=>'')
      if(!content||content.includes('\0')||/BEGIN .*PRIVATE KEY|sk-[A-Za-z0-9_-]{25,}|ghp_\w{25,}/.test(content))continue
      const lines=content.split('\n')
      const score=str=>tokens.reduce((n,w)=>n+Number(str.toLowerCase().includes(w)),0)
      const weight=score(path)*2+Number(basename(path).toLowerCase()==='readme.md')
      let best=0,pos=0
      lines.forEach((line,i)=>{if(line.length>800)return;const n=score(line);if(n>best){best=n;pos=i}})
      if(!weight&&!best)continue
      const start=Math.max(0,pos-5)
      const excerpt=lines.slice(start,start+18).map((l,i)=>(i+start+1)+' '+(/(secret|password|token|api.?key|authorization|database_url)/i.test(l)?'[omitted]':l.slice(0,280))).join('\n')
      hits.push({path,score:weight+best*3+(/\.md$/i.test(name)?-4:0),excerpt:excerpt.slice(0,1800)})
    }
  }
  return hits.sort((a,b)=>b.score-a.score).slice(0,5)
}
