import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {database,validate} from '../db.mjs'
import {search} from '../repo.mjs'
const state={'aos2.tasks':[{id:'t1',tags:[],title:'save me',sub:'Example'}],'aos2.order':['t1'],'aos2.projects':{example:{name:'Example',tags:['business']}}}
test('SQLite survives restart and rejects stale writes',()=>{
  const dir=mkdtempSync(join(tmpdir(),'agentos-test-'))
  let db=database(dir)
  try{
    db.write({rev:0,state})
    db.close();db=database(dir)
    assert.deepEqual(db.read(),{rev:1,state})
    assert.throws(()=>db.write({rev:0,state}),{status:409})
    assert.throws(()=>db.write({rev:1,state:{...state,'aos2.tasks':[{},{}]}}))
    assert.deepEqual(db.read(),{rev:1,state})
  }finally{db.close();rmSync(dir,{recursive:true})}
})
test('rejects unexpected state including old API config',()=>{
  assert.throws(()=>validate({...state,'aos2.apiCfg':{key:'should not be stored'}}))
})
test('rejects folder escapes',async()=>assert.deepEqual(await search('../','example'),[]))
