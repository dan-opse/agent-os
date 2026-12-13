import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {existsSync} from 'node:fs'
import {join,basename} from 'node:path'
import {homedir} from 'node:os'
import {folders} from './repo.mjs'
const run=promisify(execFile)
const allowed=new Set(['Orca','Figma','Anki','Slack','Notion','Obsidian','Cursor','TradingView','Xcode','Visual Studio Code'])
export function installedApps(){
  return [...allowed].filter(name=>existsSync('/Applications/'+name+'.app')).sort()
}
export function launchArgs(item,repos,appExists=existsSync){
  if(item.kind==='url'){
    const url=new URL(item.target)
    if(url.protocol!=='https:'||url.username||url.password)throw Error('Expected an HTTPS link')
    return [url.href]
  }
  if(item.kind!=='app'||!allowed.has(item.target)||!appExists('/Applications/'+item.target+'.app'))throw Error('Use a Shortcut for this app')
  const args=['-a',item.target]
  if(item.path){
    const file=basename(item.path)
    const repo=join(homedir(),'Local','Projects',file)
    if(!['Orca','Cursor','Visual Studio Code'].includes(item.target)||!repos.includes(file)||item.path.replace(/^~\//,homedir()+'/')!==repo)throw Error('Choose a local repository folder')
    args.push(repo)
  }
  return args
}
export async function launch(workflow,runOpen=args=>run('/usr/bin/open',args,{timeout:10000})){
  if(!Array.isArray(workflow?.items)||!workflow.items.length||workflow.items.length>12)throw Object.assign(Error('Choose a workflow with 1–12 targets.'),{status:400})
  const direct=workflow.items.filter(item=>item.kind!=='scheme')
  if(!direct.length)throw Object.assign(Error('Open app links individually.'),{status:400})
  const repos=await folders()
  let commands
  try{commands=direct.map(it=>launchArgs(it,repos))}
  catch(err){throw Object.assign(Error('Check the workflow targets. '+err.message),{status:400})}
  const failed=[]
  for(const [i,args] of commands.entries()){
    try{await runOpen(args)}catch{failed.push(direct[i].label)}
  }
  return {failed}
}
