import test from 'node:test'
import assert from 'node:assert/strict'
import {createReply} from '../providers.mjs'
const env={NVIDIA_API_KEY:'test',ULTRON_CODEX_PLAN_ONLY:'1',ULTRON_CLAUDE_PLAN_ONLY:'1'}
function stub(code=200){
  const calls=[]
  const send=async()=>{calls.push('nvidia');return Response.json({choices:[{message:{content:'hello'}}]},{status:code})}
  const run=async(k,args,cwd,signal,text)=>{
    calls.push(k)
    if(args[0]==='login')return {stderr:'Logged in using ChatGPT'}
    if(args[0]==='auth')return {stdout:JSON.stringify({loggedIn:true,authMethod:'claude.ai',subscriptionType:'pro'})}
    assert(!args.includes(text));assert(args.includes(k==='codex'?'--ignore-user-config':'--tools'))
    return {stdout:k==='codex'?'':'hello'}
  }
  return {reply:createReply({env,run,send}),calls}
}
test('subscription only for private and uncertain questions',async()=>{
  for(const q of [{input:'Why is it blue?'},{input:'What is my calendar?',publicText:true},{input:'Something else',publicText:true}]){
    const {reply,calls}=stub()
    assert.equal((await reply(q)).provider,'Claude')
    assert.deepEqual(calls,['codex','codex','claude','claude'])
  }
})
test('NVIDIA requires deliberate opt in, retries only on temporary failure',async()=>{
  const q={input:'Why is the sky blue?',publicText:true}
  assert.equal((await stub().reply(q)).provider,'NVIDIA')
  const limited=stub(429)
  assert.equal((await limited.reply(q)).provider,'Claude')
  assert.deepEqual(limited.calls,['nvidia','codex','codex','claude','claude'])
  const rejected=stub(403)
  await assert.rejects(rejected.reply(q))
  assert.deepEqual(rejected.calls,['nvidia'])
})
test('cancel, secrets, missing attestation and API-key login stop',async()=>{
  const {reply,calls}=stub()
  await assert.rejects(reply({input:'Hi',signal:AbortSignal.abort()}))
  await assert.rejects(reply({input:'My password is abc'}))
  assert.deepEqual(calls,[])
  await assert.rejects(createReply({env:{OPENAI_API_KEY:'x'}})({input:'Hello'}))
  await assert.rejects(createReply({env,run:async()=>({stdout:'API key'})})({input:'Hello'}),/Sign in/)
})
test('only selected subscription used with per-request checkboxes',async()=>{
 const {reply,calls}=stub()
 await reply({input:'Hello',planOnly:{claude:true,codex:false}})
 assert.deepEqual(calls,['claude','claude'])
 await assert.rejects(reply({input:'Hello',planOnly:{}}))
})

import {analyzePNG} from '../providers.mjs'
import {existsSync,readFileSync,statSync} from 'node:fs'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aYTkAAAAASUVORK5CYII=','base64')
test('image analysis uses one ephemeral ChatGPT request and cleans up even after failure',async()=>{
 for(const succeed of [true,false]){
  let folder
  const run=async(kind,args,cwd)=>{
    assert.equal(kind,'codex')
    if(args[0]==='login')return {stderr:'Logged in using ChatGPT'}
    folder=cwd
    assert(args.includes('--ephemeral'))
    const path=args[args.indexOf('--image')+1]
    assert.deepEqual(readFileSync(path),png)
    assert.equal(statSync(path).mode&0o777,0o600)
    if(!succeed)throw Error('offline')
    return {stdout:'A dot'}
  }
  const result=analyzePNG(png,undefined,run)
  if(succeed)assert.equal(await result,'A dot')
  else await assert.rejects(result,/offline/)
  assert(folder&&!existsSync(folder))
 }
})
test('vision rejects bad image, cancellation and non-subscription login',async()=>{
 const noCall=()=>assert.fail()
 await assert.rejects(analyzePNG(Buffer.from('bad'),undefined,noCall),/PNG/)
 await assert.rejects(analyzePNG(png,AbortSignal.abort(),noCall),/abort/i)
 await assert.rejects(analyzePNG(png,undefined,async()=>({stdout:'API key'})),/Sign in/)
})
test('NVIDIA errors are explicit: busy falls through with a note, personal questions skip NVIDIA',async()=>{

 const none=createReply({env:{NVIDIA_API_KEY:'test'},send:async()=>new Response('',{status:429})})
 await assert.rejects(none({input:'Why is the sky blue?',publicText:true,planOnly:{}}),/NVIDIA was busy \(HTTP 429\).*Enable ChatGPT or Claude/)
 const personal=stub()
 await assert.rejects(createReply({env:{NVIDIA_API_KEY:'test'},send:async()=>assert.fail('sent')})({input:'What is my calendar?',publicText:true,planOnly:{}}),/Not sent to NVIDIA/)
 assert.deepEqual(personal.calls,[])
 await assert.rejects(createReply({env:{}})({input:'Why is the sky blue?',planOnly:{}}),/Private questions need ChatGPT or Claude/)
 const bad=createReply({env:{NVIDIA_API_KEY:'test'},send:async()=>new Response('',{status:401})})
 await assert.rejects(bad({input:'Why is the sky blue?',publicText:true,planOnly:{}}),/rejected the key/)
 const ok=await createReply({env:{NVIDIA_API_KEY:'test'},send:async()=>Response.json({choices:[{message:{content:'Rayleigh scattering'}}]})})({input:'Why is the sky blue?',publicText:true,planOnly:{}})
 assert.deepEqual([ok.provider,ok.answer],['NVIDIA','Rayleigh scattering'])
})
