import {allowance,describe} from './allowance.js'
export function mount({$, $$, ic, getTheme, task, queue, snapshot, canWrite, visible, move, saved, request, toast}){
const native=window.webkit?.messageHandlers?.ultron
let balance=allowance(), busy=null, listening=false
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
function show(q,a,buttons){
 $('.uquery').textContent=q;$('.ureply').textContent=a;$('#ubar .expand').textContent=a
 const list=$('.ubtns');list.replaceChildren()
 if(native && buttons.length && a) buttons=[...buttons,['Read aloud',()=>native.postMessage({speech:a.slice(0,2000)})]]
 for(const [name,action] of buttons){let el=document.createElement('button');el.textContent=name;el.onclick=action;if(name==='Confirm move')el.className='primary';list.append(el)}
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
const back=['View queue',home]
function home(){
 if(busy)return
 const t=current()
 show('Focus queue',t&&visible(t)?'“'+t.title+'” is in Now. Want to get started?':'Nothing in Now for this view.',
 [...(t&&visible(t)?[['Start task',()=>propose(t)]]:[]),['What’s next?',next],['Voice',voice]])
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
 if(!listening)mode('voice')
 if(!native){input.focus();return show('Dictation','Use Wispr Flow in the input below, or open the updated Mac app for on-device voice control.',[back])}
 if(busy)return
 native.postMessage(listening?'stop':'listen')
 listening=!listening
 $('.ustatus').textContent=listening?'Listening · tap mic to finish':'Processing…'
}
$$('.umic,#askMic').forEach(b=>{b.onclick=voice;b.title='Voice input'})
window.addEventListener('ultron-native',e=>{
 const {type,text}=e.detail
 if(type==='keySaved'){refresh();return}
 if(type==='vision'){listening=false;$('.ustatus').textContent='Ready';show('ChatGPT · One still',text,[back]);return}
 if(type==='voiceStatus'){$('#voiceInfo').textContent=text;return}
 if(type==='status'){listening=text.startsWith('Listening');$('.ustatus').textContent=text;return}
 listening=false;$('.ustatus').textContent='Ready'
 if(type==='transcript')ask(text)
 else show(type==='error'?'Request unavailable':'Ultron',text,[back])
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
input.maxLength=4000
settings.onchange=e=>{plans[e.target.name]=e.target.checked;updatePlans();if($('.uquery').textContent==='Review question')ask($('.ureply').textContent)}
$('#prefs').onclick=()=>{if(settings.open)settings.open=false;else openSettings()}
form.insertAdjacentHTML('beforeend','<button type="submit" aria-label="Send question" class="usend">↑</button>')
async function send(text,publicText){
 if(busy)return
 const ctl=new AbortController()
 busy=ctl
 show(publicText?'Public question':'Private question','Working…',[['Cancel',()=>ctl.abort()]])
 try{
  const r=await fetch('/api/ultron',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({input:text,publicText,planOnly:plans}),signal:ctl.signal})
  const v=await r.json()
  if(!r.ok)throw Error(v.error)
  show(v.provider,v.answer,[back])
 }catch(e){show('Request stopped',ctl.signal.aborted?'Cancelled.':e.message,[back,['Providers',openSettings]])}
 finally{busy=null;refresh()}
}
function ask(raw){
 const text=raw.trim()
 if(!text||busy)return
 const q=text.toLowerCase().replace(/^([hH]ey )?ultron[, ]+/,'').replace(/[.?!]+$/,'')
 if(/^(what.s next|what is next|next)$/.test(q))return next()
 if(/^(what.s in now|what is in now|now|show (my )?queue|what am i working on)$/.test(q))return home()
 if(/^(start( my| the| this)?( current)? task|move (my |the )?current task to in progress)$/.test(q))return propose(current())
 if(/^move (the )?second task to in progress$/.test(q))return propose(['sNow','sProgress','sNext'].flatMap(k=>queue()[k]).map(task).filter(visible)[1])
 if(/\b(screen|camera|screenshot|record this|look at this window)\b/i.test(q))return show('No capture','Use an explicit spoken request in the Mac app. Typed text cannot authorize screen access.',[back])
 show('Review question',text,[[plans.codex||plans.claude?'Use subscription':'Enable a plan',()=>plans.codex||plans.claude?send(text,false):openSettings()],...(hasNvidia?[['Public · NVIDIA first',()=>send(text,true)]]:[]),['Cancel',home]])
}
document.addEventListener('ultron-question',e=>{if(document.body.dataset.mode==='bar')mode('split');ask(e.detail)})
form.onsubmit=e=>{e.preventDefault();if(!busy){ask(input.value);input.value=''}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.dataset.mode==='voice'){if(listening)native?.postMessage('cancel');listening=false;mode('split')}})
document.addEventListener('click',e=>{if(e.target.closest('#scroll1 .cb,[data-act],.tabs button'))setTimeout(home,60)},true)
mode(innerWidth<850?'bar':'split');draw();home();refresh()
}
