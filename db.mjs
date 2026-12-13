import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const fields = new Set('theme filter catOrder catCollapsed tlCollapsed schedOpen taskKinds tasks order debrief debriefDone schedules workflows sources projects imported'.split(' ').map(x=>'aos2.'+x))
const cats = new Set(['business','career','languages','university','trading'])
const validId = id => typeof id==='string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id)
const obj = v => v && typeof v==='object' && !Array.isArray(v)
function check(ok) { if(!ok) throw Object.assign(Error('Invalid Agent OS data. Check the file format.'),{status:400}) }
export function validate(s) {
  check(obj(s) && Object.keys(s).every(k=>fields.has(k)))
  const kinds=s['aos2.taskKinds']
  if(kinds!==undefined)check(Array.isArray(kinds)&&kinds.every(k=>typeof k==='string'&&k.trim()&&k.length<=36))
  const tasks=s['aos2.tasks'], projects=s['aos2.projects']||{}
  check(Array.isArray(tasks)&&Array.isArray(s['aos2.order'])&&s['aos2.order'].every(validId))
  check(new Set(tasks.map(t=>t?.id)).size===tasks.length)
  for(const t of tasks)check(obj(t)&&validId(t.id)&&typeof t.title==='string'&&Array.isArray(t.tags)&&t.tags.every(c=>cats.has(c))&&(!t.sub||typeof t.sub==='string')&&(!t.due||typeof t.due==='string')&&(!t.start||typeof t.start==='string'))
  check(obj(projects))
  for(const [key,p] of Object.entries(projects))check(obj(p)&&typeof p.name==='string'&&key===p.name.trim().toLowerCase()&&Array.isArray(p.tags)&&p.tags.every(c=>cats.has(c))&&(!p.folder||typeof p.folder==='string'))
  for(const k of ['sources','workflows','debriefDone','catCollapsed','tlCollapsed'])check(obj(s['aos2.'+k]||{}))
  for(const [id,w] of Object.entries(s['aos2.workflows']||{}))check(validId(id)&&Array.isArray(w?.items)&&w.items.every(i=>typeof i?.target==='string'))
  if(s['aos2.catOrder'])check(Array.isArray(s['aos2.catOrder'])&&s['aos2.catOrder'].every(c=>cats.has(c)))
  if(s['aos2.filter'])check(s['aos2.filter']==='all'||cats.has(s['aos2.filter']))
  const d=s['aos2.debrief']
  if(d)check(obj(d)&&['todos','updates'].every(k=>!d[k]||Array.isArray(d[k])&&d[k].every(obj)))
  if(s['aos2.schedules'])check(Array.isArray(s['aos2.schedules'])&&s['aos2.schedules'].every(obj))
  JSON.stringify(s,(k,v)=>{check(!['__proto__','constructor','prototype'].includes(k));return v})
}
export function database(dir){
  mkdirSync(dir,{recursive:true,mode:0o700})
  const db=new DatabaseSync(join(dir,'agentos.sqlite'))
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS version(rev INTEGER NOT NULL);
    INSERT INTO version SELECT 0 WHERE NOT EXISTS(SELECT 1 FROM version);
    CREATE TABLE IF NOT EXISTS history(rev INTEGER PRIMARY KEY, saved TEXT DEFAULT CURRENT_TIMESTAMP, body TEXT NOT NULL);`)
  const version=()=>db.prepare('SELECT rev FROM version').get().rev
  function read(){
    const rows=table=>db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all().map(({id,body})=>[id,JSON.parse(body)])
    const state=Object.fromEntries(rows('settings'))
    if(version()){
      state['aos2.tasks']=rows('tasks').map(([,t])=>t)
      state['aos2.projects']=Object.fromEntries(rows('projects'))
    }
    return {rev:version(),state}
  }
  function write({rev,state}){
    validate(state)
    db.exec('BEGIN IMMEDIATE')
    try{
      const prev=read()
      if(rev!==prev.rev)throw Object.assign(Error('Another tab saved changes. Download your edits before reloading.'),{status:409})
      if(rev)db.prepare('INSERT INTO history(rev,body) VALUES(?,?)').run(rev,JSON.stringify(prev.state))
      db.prepare('DELETE FROM history WHERE rev<=?').run(rev-50)
      function replace(table,rows){
        db.exec('DELETE FROM '+table)
        const insert=db.prepare('INSERT INTO '+table+' VALUES(?,?)')
        for(const [id,item] of rows) insert.run(id,JSON.stringify(item))
      }
      const {'aos2.tasks':tasks,'aos2.projects':projects={},...settings}=state
      replace('tasks',tasks.map(t=>[t.id,t]))
      replace('projects',Object.entries(projects))
      replace('settings',Object.entries(settings))
      db.exec('UPDATE version SET rev=rev+1; COMMIT')
      return {rev:rev+1}
    }catch(err){db.exec('ROLLBACK');throw err}
  }
  return {read,write,version,close:()=>db.close()}
}
