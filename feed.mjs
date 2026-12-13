import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
export function publish(f,dir){
const text=v=>typeof v==='string'&&v.length>0&&v.length<=1500
const date=v=>text(v)&&Number.isFinite(Date.parse(v))
const url=v=>text(v)&&new URL(v).protocol==='https:'
assert(date(f.generatedAt)&&text(f.summary))
assert(Object.values(f.coverage).some(v=>['ok','partial'].includes(v)))
assert(Array.isArray(f.updates)&&f.updates.length<=8&&f.updates.every(u=>text(u.title)&&text(u.text)&&text(u.source?.label)&&url(u.source?.url)&&['slack','jira','outlook','notion','calendar','drive'].includes(u.source.type)))
assert(Array.isArray(f.events)&&f.events.every(e=>text(e.title)&&date(e.start)&&date(e.end)&&(!e.url||url(e.url))))
const target=join(dir,'feed.json')
if(existsSync(target))assert(Date.parse(f.generatedAt)>=Date.parse(JSON.parse(readFileSync(target,'utf8')).generatedAt),'Refusing an older snapshot')
const content=JSON.stringify(f,null,2)
assert(Buffer.byteLength(content)<1000000)
writeFileSync(target+'.'+process.pid+'.tmp',content)
renameSync(target+'.'+process.pid+'.tmp',target)
}
