import {allowance,describe} from './allowance.js'
import {turns} from './turns.js'
export function mount({$, $$, ic, getTheme, task, queue, snapshot, canWrite, visible, move, saved, request, toast}){
const native=window.webkit?.messageHandlers?.ultron
let balance=allowance(), busy=null, listening=false, view='queue', micTimer=null, publicMode=false
const T=turns()
const U=document.createElement('aside')
U.id='ul'
U.innerHTML='<div class="uhead"><div>Ultron <small><button title="Toggle the floating desktop orb" id="float">Float</button></small></div><div class="umodes"><button data-m="bar">Bar</button><button data-m="split">Split</button><button data-m="voice">Voice</button></div></div><canvas id="orb" width="920" height="920"></canvas><div class="ustatus">Ready</div><div class="ubody"><div class="uquery"></div><div class="ureply" aria-live="polite"></div><div class="ubtns"></div><form class="uinput"><input placeholder="Ask Ultron…" aria-label="Ask Ultron"><button type="button" class="umic" aria-label="Voice input" title="Voice input">'+ic('mic')+'</button></form><div class="ufoot"><span>On demand only</span><span><button id="prefs">Setup</button></span></div></div>'
$('.shell').append(U)
U.insertAdjacentHTML('afterend','<div id="ubar"><button data-m="split"><b>◉　Ultron</b></button><button class="expand" data-m="split"></button><small>Usage —</small><button data-m="split">Split</button><button data-m="voice">Voice</button><button class="umic" aria-label="Voice input">'+ic('mic')+'</button></div>')
new ResizeObserver(()=>document.body.style.setProperty('--ut',$('.top').getBoundingClientRect().bottom+'px')).observe($('.top'))
function mode(m){
 document.body.dataset.mode=m;$$('[data-m]').forEach(b=>b.classList.toggle('sel',b.dataset.m===m))
}
$$('[data-m]').forEach(b=>b.onclick=()=>mode(b.dataset.m))
function draw(){
 const c=$('#orb').getContext('2d'),dark=getTheme()==='dark';c.clearRect(0,0,920,920)
 c.save();c.translate(460,460)
 const g=c.createRadialGradient(0,0,12,0,0,455);g.addColorStop(0,'rgba('+balance.rgb+',.04)');g.addColorStop(.68,'rgba('+balance.rgb+',.14)');g.addColorStop(1,'rgba('+balance.rgb+',0)');c.fillStyle=g;c.fillRect(-460,-460,920,920)
 for(let j=0;j<104;j++){c.beginPath()
 for(let i=0;i<=240;i++){let x=i*Math.PI/120,a=j/104*Math.PI*2,r=265+69*Math.sin(3*x+a)+21*Math.sin(2*x-a*2);c.lineTo(Math.cos(x)*r,Math.sin(x)*r*.92+27*Math.sin(a*2+x))}
 c.strokeStyle='rgba('+balance.rgb+','+(.21+.13*Math.sin(j*.11))+')';c.lineWidth=1.7;c.stroke()}
 c.restore()
 native?.postMessage({orb:c.canvas.toDataURL()})
}
$('#themeBtn').addEventListener('click',()=>setTimeout(draw,10))
function show(q,a,buttons,kind='other'){
 view=kind
 $('.uquery').textContent=q;$('.ureply').textContent=a;$('#ubar .expand').textContent=kind==='turn'?q+' — '+a:a
 const list=$('.ubtns');list.replaceChildren()
 if(native && buttons.length && a) buttons=[...buttons,['Read aloud',()=>native.postMessage({speech:a.slice(0,2000)})]]
 for(const [name,action,primary] of buttons){let el=document.createElement('button');el.textContent=name;el.onclick=action;if(primary||name==='Confirm move')el.className='primary';list.append(el)}
 if(kind==='turn')requestAnimationFrame(()=>list.scrollIntoView({block:'nearest'}))
}
const form=$('.uinput'),input=$('.uinput input')
$('#float').hidden=!native
$('#float').onclick=()=>{draw();native.postMessage('float')}
$('.ustatus').insertAdjacentHTML('afterend','<button class="balance" title="Open subscription usage details. Each provider uses its most restrictive active window."></button>')
$('.balance').insertAdjacentHTML('afterend','<div class="usync"><span id="uchecked" role="status"></span><button id="usync">Sync usage</button></div>')
const clock=ms=>new Date(ms).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'})
let usageBusy=false
async function refresh(){
 if(usageBusy)return
 usageBusy=true
 $('#usync').disabled=true
 $('#uchecked').textContent='Checking local usage…' 
 try{
  const v=await request('ultron/usage',{}).catch(()=>({failed:true}))
  $('#uchecked').textContent=v.failed?'Sync failed. Try again.':'Checked '+clock(v.checkedAt||Date.now())
  const p=v.providers||{},line=k=>describe(p[k])
  for(const k of ['claude','codex'])$('#'+k+'Time').textContent=v.failed?'':line(k).text
  hasNvidia=v.nvidia===true;balance=allowance(v)
  $('#nvidiaSetup').textContent=v.failed?'Could not check NVIDIA. Sync again.':hasNvidia?'NVIDIA key found. Choose “Public · NVIDIA first” only for nonprivate questions.':'Use Set NVIDIA key in the Mac app or save NVIDIA_API_KEY in the Agent OS .env file. Then click Sync usage.'
  updatePlans()
  $('.balance').textContent=v.failed?'Usage unavailable':(balance.mean===null?'Orb gray: needs two fresh readings':balance.label+' combined')+'\nClaude '+line('claude').text+'\nCodex '+line('codex').text
  $('.balance').dataset.state=['claude','codex'].map(k=>line(k).state).join(' ')
  $('#ubar small').textContent=balance.mean===null?'Usage —':balance.label
  document.body.style.setProperty('--orb',balance.rgb)
  draw()
 }finally{usageBusy=false;$('#usync').disabled=false}
}
$('#usync').onclick=refresh
$('.balance').onclick=()=>openSettings()
setInterval(refresh,60000)
window.addEventListener('focus',refresh)
function current(){return task(queue().sNow[0])}
const back=['View queue',()=>{T.clear();view='queue';home()}]
function home(){
 if(busy||view==='turn')return
 const t=current()
 view='queue'
 show('Focus queue',t&&visible(t)?'“'+t.title+'” is in Now. Want to get started?':'Nothing in Now for this view.',
 [...(t&&visible(t)?[['Start task',()=>propose(t)]]:[]),['What’s next?',next],['Voice',voice]],'queue')
}
function next(){
 const n=queue().sNext.map(task).find(visible)
 show('Next',n?n.title:'No next task in this view.',[back,...(n?[['Start task',()=>propose(n)]]:[])])
}
function propose(t){
 if(!t||!visible(t))return home()
 const version=snapshot()
 show('Review change','Move “'+t.title+'” to In Progress?',[['Confirm move',async()=>{
  if(!canWrite()||snapshot()!==version)return show('Queue changed','Review the current task again.',[back])
  move(t.id,'sProgress')
  show('Saving…',t.title,[])
  if(!await saved())return show('Could not save','Check the dashboard notice before continuing.',[])
  show('In Progress',t.title,[back,['Undo move',()=>{
   const undo=$('#toasts .queue-move button')
   if(undo)undo.click();else toast('Undo expired. Drag the task back to its previous section.')
   home()
  }]])
 }],['Cancel',home]])
}
function voice(){
 if(!native){input.focus();return show('Dictation','Use Wispr Flow in the input below, or open the updated Mac app for on-device voice control.',[back])}
 if(listening){native.postMessage('stop');return}
 T.clear();busy?.ctl?.abort()
 mode('voice')
 $('.ustatus').textContent='Starting microphone…'
 native.postMessage('listen')
 clearTimeout(micTimer)
 // The native side always answers. Silence means a stale window or old app.
 micTimer=setTimeout(()=>{if(!listening&&$('.ustatus').textContent==='Starting microphone…'){$('.ustatus').textContent='Ready';show('Voice · Microphone did not start','No reply from the Mac app. Click the Agent OS window and tap the mic again. If it keeps failing, quit older Agent OS windows and reopen the app.',[back],'turn')}},4000)
}
$$('.umic,#askMic').forEach(b=>{b.onclick=voice;b.title='Voice input'})
function voiceFail(text){
 // A failed voice request clears any pending question. Typed text is never reused.
 T.clear();busy?.ctl?.abort();input.value=''
 show('Voice · Not sent',text,[back,['Try again',voice,true],['Voice setup',openVoice]],'turn')
}
window.addEventListener('ultron-native',e=>{
 const {type,text}=e.detail
 if(type==='keySaved'){refresh();return}
 if(type==='vision'){listening=false;$('.ustatus').textContent='Ready';show('ChatGPT · One still',text,[back]);return}
 if(type==='voiceStatus'){$('#voiceInfo').textContent=text;return}
 if(type==='status'){clearTimeout(micTimer);listening=text.startsWith('Listening');$('.ustatus').textContent=text;return}
 clearTimeout(micTimer);listening=false;$('.ustatus').textContent='Ready'
 if(type==='transcript'){if(document.body.dataset.mode==='bar')mode('split');ask(text,'voice')}
 else if(type==='voiceError')voiceFail(text)
 else show(type==='error'?'Request unavailable':'Ultron',text,[back],'turn')
})
let hasNvidia=false
const plans={codex:false,claude:false}
const settings=document.createElement('details')
settings.innerHTML=`
 <summary>Provider access</summary>
 <div>Queue commands work locally. For other questions, sign in to Codex or Claude Code and turn off paid extra usage before enabling a plan. Choices reset on reload.</div>
 <label><input type="checkbox" name="codex"> ChatGPT via Codex <small id="codexTime"></small></label>
 <label><input type="checkbox" name="claude"> Claude Code <small id="claudeTime"></small></label>
 <div>Private questions skip NVIDIA. Only the reviewed question is sent. The orb averages both plans’ remaining limits. Gray means one or both readings are missing or over 15 minutes old. Sync reads local reports without sending a prompt.</div>
 <div id="nvidiaSetup"></div>`
if(native){
 const keyButton=document.createElement('button')
 keyButton.className='voiceAction'
 keyButton.textContent='Set NVIDIA key'
 keyButton.onclick=()=>native.postMessage('nvidiaKey')
 settings.append(keyButton)
}
function updatePlans(){
 const enabled=[plans.codex?'ChatGPT':'',plans.claude?'Claude':''].filter(Boolean)
 settings.querySelector('summary').textContent='Provider access · '+(enabled.join(' + ')||'Plans off')+' · '+(hasNvidia?'NVIDIA key found':'NVIDIA off')
}
const setup=document.createElement('details')
setup.innerHTML='<summary>Voice setup</summary><div id="voiceInfo" role="status"></div>'
if(native){
 setup.insertAdjacentHTML('beforeend','<div>Record three samples. For each one, press Record sample, speak a sentence, then tap the mic to finish.</div><button class="voiceAction" id="enroll">Record sample</button> <button class="voiceAction" id="forgetVoice">Forget voice</button>')
 const signal=action=>{try{native.postMessage(action)}catch{setup.querySelector('#voiceInfo').textContent='Voice setup is unavailable. Reopen the Mac app.'}}
 setup.ontoggle=()=>{if(setup.open)signal('voiceStatus')}
 setup.querySelector('#enroll').onclick=()=>{if(listening||busy)return toast('Finish the current request first.');signal('enroll')}
 setup.querySelector('#forgetVoice').onclick=()=>{if(listening||busy)return toast('Finish the current request first.');if(confirm('Delete your saved voice samples?'))signal('forget')}
}else setup.querySelector('#voiceInfo').textContent='Open the Agent OS Mac app to enroll your voice. In a browser, type or dictate with Wispr Flow.'
form.before(settings,setup)
function openSettings(){settings.open=true;settings.scrollIntoView({block:'nearest'})}
function openVoice(){setup.open=true;setup.scrollIntoView({block:'nearest'})}
input.maxLength=4000
// Changing providers never sends anything. A question still waiting for a
// choice is redrawn with the new options, or cleared once it is two minutes old.
settings.onchange=e=>{
 plans[e.target.name]=e.target.checked;updatePlans()
 const t=T.current
 if(t?.state!=='review')return
 if(Date.now()-t.at>120000){T.clear();show('Earlier question cleared','“'+t.text+'” was not sent. Ask again when ready.',[back],'turn')}
 else review(t)
}
$('#prefs').onclick=()=>{if(settings.open)settings.open=false;else openSettings()}
form.insertAdjacentHTML('beforeend','<button type="submit" aria-label="Send question" class="usend">↑</button>')
form.insertAdjacentHTML('afterbegin','<button type="button" class="uroute" aria-pressed="false" title="Private: only your enabled ChatGPT or Claude plans. Public: NVIDIA first for short general questions, then your plans.">Private</button>')
const routeBtn=$('.uroute')
routeBtn.onclick=()=>{publicMode=!publicMode;routeBtn.textContent=publicMode?'Public':'Private';routeBtn.setAttribute('aria-pressed',publicMode);input.focus()}
const providerOrder=publicText=>[publicText&&hasNvidia?'NVIDIA':'',plans.codex?'ChatGPT':'',plans.claude?'Claude':''].filter(Boolean)
const owned=(t,fn)=>()=>T.owns(t)&&t.state==='review'?fn():show('Question replaced','That question is no longer active. Ask again.',[back],'turn')
function review(t,why){
 const anyPlan=plans.codex||plans.claude
 why??=t.source==='search'?'From the Agent OS search bar. Not sent yet.':anyPlan||hasNvidia?'Not sent yet.':'Not sent. No provider is enabled.'
 show('You: '+t.text,why+' Choose how to answer it.',[
  ...(anyPlan?[['Send privately · '+providerOrder(false).join(' → '),owned(t,()=>send(t,false)),true]]:[]),
  ...(hasNvidia?[['Send publicly · NVIDIA first',owned(t,()=>send(t,true))]]:[]),
  ...(anyPlan?[]:[['Enable a plan',openSettings]]),
  ['Cancel',()=>{if(T.owns(t))T.clear();view='queue';home()}]],'turn')
}
function route(t){
 const anyPlan=plans.codex||plans.claude
 if(publicMode&&(hasNvidia||anyPlan))return send(t,true)
 if(!publicMode&&anyPlan)return send(t,false)
 review(t,publicMode?'Public is on, but no NVIDIA key or plan is available.':'Private questions need ChatGPT or Claude enabled.')
}
async function send(t,publicText){
 if(!T.owns(t))return
 busy?.ctl?.abort()
 const ctl=new AbortController(),started=Date.now(),order=providerOrder(publicText)
 t.state='sending';t.ctl=ctl;busy=t
 const label=(publicText?'Public':'Private')+' · '+order.join(' → ')
 const tick=()=>{if(T.owns(t)&&t.state==='sending')$('.ustatus').textContent='Asking '+label+' · '+Math.round((Date.now()-started)/1000)+'s'}
 const timer=setInterval(tick,1000);tick()
 show('You: '+t.text,'Working…',[['Cancel',()=>{if(T.owns(t)){ctl.abort();T.clear()}show('You: '+t.text,'Cancelled. Nothing else was sent.',[back],'turn')}]],'turn')
 try{
  const r=await fetch('/api/ultron',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:t.id,input:t.text,publicText,planOnly:{...plans}}),signal:ctl.signal})
  const v=await r.json().catch(()=>({error:'The local server returned an unreadable reply. Check that Agent OS is running.'}))
  if(!T.owns(t))return
  if(!r.ok)throw Error(v.error||'Request failed (HTTP '+r.status+').')
  if(!T.accept(t,v))return
  t.state='done'
  show('You: '+t.text+'  ·  '+v.provider+(publicText?' (public)':''),v.answer,[back],'turn')
 }catch(e){
  if(!T.owns(t)||ctl.signal.aborted)return
  t.state='error'
  show('You: '+t.text+'  ·  Not answered',e.message==='Failed to fetch'?'Could not reach the local Agent OS server. Check that it is running, then try again.':e.message,[back,['Try again',()=>{const n=T.start(t.text,t.source);send(n,publicText)},true],['Providers',openSettings]],'turn')
 }finally{
  clearInterval(timer)
  if(busy===t){busy=null;$('.ustatus').textContent='Ready'}
  refresh()
 }
}
function ask(raw,source='ultron'){
 const text=raw.trim()
 if(!text)return
 const q=text.toLowerCase().replace(/^([hH]ey )?ultron[, ]+/,'').replace(/[.?!]+$/,'')
 const local=f=>{T.clear();busy?.ctl?.abort();view='queue';return f()}
 if(/^(what.s next|what is next|next)$/.test(q))return local(next)
 if(/^(what.s in now|what is in now|now|show (my )?queue|what am i working on)$/.test(q))return local(home)
 if(/^(start( my| the| this)?( current)? task|move (my |the )?current task to in progress)$/.test(q))return local(()=>propose(current()))
 if(/^move (the )?second task to in progress$/.test(q))return local(()=>propose(['sNow','sProgress','sNext'].flatMap(k=>queue()[k]).map(task).filter(visible)[1]))
 if(/\b(screen|camera|screenshot|record this|look at this window)\b/i.test(q))return show('No capture','Use an explicit spoken request in the Mac app. Typed text cannot authorize screen access.',[back],'turn')
 const t=T.start(text,source)
 if(source==='search')return review(t)
 route(t)
}
document.addEventListener('ultron-question',e=>{if(document.body.dataset.mode==='bar')mode('split');settings.open=false;setup.open=false;ask(e.detail,'search')})
form.onsubmit=e=>{e.preventDefault();const text=input.value;input.value='';settings.open=false;setup.open=false;ask(text,'ultron')}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.dataset.mode==='voice'){if(listening)native?.postMessage('cancel');listening=false;mode('split')}})
// Dashboard clicks refresh the queue card only. They never clear a question or answer.
document.addEventListener('click',e=>{if(view==='queue'&&e.target.closest('#scroll1 .cb,[data-act],.tabs button'))setTimeout(home,60)},true)
mode(innerWidth<850?'bar':'split');draw();home();refresh()
}
