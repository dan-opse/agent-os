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
