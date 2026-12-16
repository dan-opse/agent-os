import test from 'node:test'
import assert from 'node:assert/strict'
import {allowance} from '../public/allowance.js'
test('equal provider weighting, no NVIDIA or missing-value substitution',()=>{
 assert.equal(allowance({claude:42,codex:97,nvidia:0}).mean,69.5)
 for(const claude of [null,undefined,NaN,-1,101])assert.equal(allowance({claude,codex:1}).mean,null)
})
test('blue at full and progressively redder as remaining allowance falls',()=>{
 let last=-Infinity
 for(let n=100;n>=0;n--){
  const [r,,b]=allowance({claude:n,codex:n}).rgb.split(',').map(Number)
  assert.ok(r-b>=last);last=r-b
  if(n===100)assert.ok(b>r)
  if(!n)assert.ok(r>b)
 }
})
test('per-provider labels keep stale, reset and missing distinct',async()=>{
 const {describe}=await import('../public/allowance.js')
 const now=10_000_000
 assert.equal(describe({state:'fresh',value:56,at:now-120000},now).text,'56% left (2 min ago)')
 assert.match(describe({state:'stale',value:5,at:now-3*3600000},now).text,/^5% left, stale \(3 h ago\)/)
 assert.match(describe({state:'reset',value:null,last:40,at:now-6*3600000},now).text,/reset/)
 assert.equal(describe({state:'missing'},now).state,'missing')
 assert.equal(describe(undefined,now).state,'missing')
})
