import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {digestRunner} from '../digest-runner.mjs'
import {setImmediate} from 'node:timers/promises'
test('manual digest coalesces requests and preserves last good data on failure',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'digest-'))
 let calls=0
 const job=digestRunner(dir,async()=>++calls===1?{summary:'Today',updates:[],events:[],coverage:{calendar:'ok'}}:{})
 assert(job.start().running)
 job.start()
 await setImmediate()
 assert.equal(calls,1)
 const file=join(dir,'feed.json')
 const saved=readFileSync(file,'utf8')
 assert.equal(JSON.parse(saved).summary,'Today')
 job.start()
 await setImmediate()
 assert.match(job.status().message,/Previous updates kept/)
 assert.equal(readFileSync(file,'utf8'),saved)
})
test('digest subprocess receives EOF even when a prompt is supplied as an argument',async()=>{
 const {run}=await import('../digest-runner.mjs')
 const {stdout}=await run(process.execPath,['-e',"process.stdin.on('end',()=>console.log('ready')).resume()", 'prompt'],{timeout:3000})
 assert.equal(stdout.trim(),'ready')
})
