import test from 'node:test'
import assert from 'node:assert/strict'
import {homedir} from 'node:os'
import {launch,launchArgs} from '../mac.mjs'
test('launch only after all targets pass review',async()=>{
  const calls=[]
  await assert.rejects(launch({items:[{kind:'url',target:'https://example.com'},{kind:'app',target:'Unknown'}]},args=>calls.push(args)))
  assert.equal(calls.length,0)
  assert.throws(()=>launchArgs({kind:'url',target:'file:///etc/'},[]))
  assert.throws(()=>launchArgs({kind:'app',target:'Orca',path:'/tmp'},[]))
})
test('Mac workflows validate repository paths and pass discrete arguments to open', async () => {
  const repo = homedir() + '/Local/Projects/example'
  const app = {kind:'app', target:'Orca', path:repo}
  assert.deepEqual(launchArgs(app, ['example'], () => true), ['-a','Orca',repo])
  const calls = []
  await launch({items:[{kind:'url',target:'https://example.com/project'}]}, args => calls.push(args))
  assert.deepEqual(calls, [['https://example.com/project']])
})
