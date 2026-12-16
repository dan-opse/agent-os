import test from 'node:test'
import assert from 'node:assert/strict'
import {turns} from '../public/turns.js'

test('a late reply never replaces a newer question, in either order',async()=>{
  for(const firstIsSlow of [true,false]){
    const T=turns(),shown=[]
    const ask=(text,delay)=>{
      const t=T.start(text,'ultron');t.state='sending';t.ctl=new AbortController()
      return new Promise(r=>setTimeout(r,delay)).then(()=>{if(T.accept(t,{id:t.id}))shown.push(text)})
    }
    const a=ask('Why is the sky blue?',firstIsSlow?40:5)
    const b=ask('What is a prime number?',firstIsSlow?5:40)
    await Promise.all([a,b])
    assert.deepEqual(shown,['What is a prime number?'])
  }
})
test('starting a question cancels the previous request; mismatched ids are rejected',()=>{
  const T=turns()
  const a=T.start('first','ultron');a.state='sending';a.ctl=new AbortController()
  const b=T.start('second','voice');b.state='sending'
  assert.equal(a.ctl.signal.aborted,true)
  assert.equal(T.accept(a,{id:a.id}),false)
  assert.equal(T.accept(b,{id:a.id}),false)
  assert.equal(T.accept(b,{id:b.id}),true)
  T.clear()
  assert.equal(T.accept(b,{id:b.id}),false)
})
test('a question still under review is never accepted as an answer',()=>{
  const T=turns(),t=T.start('Why is the sky blue?','search')
  assert.equal(T.accept(t,{id:t.id}),false)
})
