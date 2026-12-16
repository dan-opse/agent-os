import test from 'node:test'
import assert from 'node:assert/strict'
import {newest} from '../newest.mjs'
const wait=(ms,signal)=>new Promise((r,j)=>{const t=setTimeout(r,ms);signal.addEventListener('abort',()=>{clearTimeout(t);j(signal.reason)})})
test('server runs the newest question only; the earlier one is cancelled first',async()=>{
  const run=newest(),log=[]
  const slow=run(new AbortController().signal,async s=>{log.push('start sky');await wait(200,s);log.push('end sky');return 'sky'})
  await wait(10,new AbortController().signal)
  const fast=run(new AbortController().signal,async s=>{log.push('start prime');await wait(5,s);return 'prime'})
  await assert.rejects(slow)
  assert.equal(await fast,'prime')
  assert.deepEqual(log,['start sky','start prime'])
})
test('three overlapping questions leave exactly one running',async()=>{
  const run=newest();let running=0,peak=0
  const job=async s=>{running++;peak=Math.max(peak,running);try{await wait(30,s);return 'ok'}finally{running--}}
  const r=await Promise.allSettled([run(new AbortController().signal,job),run(new AbortController().signal,job),run(new AbortController().signal,job)])
  assert.deepEqual(r.map(x=>x.status),['rejected','rejected','fulfilled'])
  assert.equal(peak,1)
})
test('a closed connection cancels its own question',async()=>{
  const run=newest(),c=new AbortController()
  const p=run(c.signal,s=>wait(100,s))
  c.abort()
  await assert.rejects(p)
})
