// Only combine two fresh readings. Unknown and zero are different states.
export function allowance({claude,codex}={}){
  const valid=n=>Number.isFinite(n)&&n>=0&&n<=100
  const mean=valid(claude)&&valid(codex)?(claude+codex)/2:null
  const stops=[[249,65,64],[246,109,120],[192,112,214],[117,135,250],[57,156,255]]
  const x=mean/25,i=Math.min(3,Math.floor(x))
  const rgb=mean===null?[145,153,167]:stops[i].map((n,j)=>Math.round(n+(stops[i+1][j]-n)*(x-i)))
  const pct=n=>valid(n)?Number(n.toFixed(1))+'%':'—'
  return {mean,rgb:rgb.join(','),label:mean===null?'Combined usage unavailable':pct(mean)+' left',detail:'Claude '+pct(claude)+'  ·  Codex '+pct(codex)}
}
// One line per provider, shown even when the orb is gray. Never fills in a
// value the reading does not have.
export function describe(r,now=Date.now()){
  if(!r||r.state==='missing'||!Number.isFinite(r.at))return {text:'no reading found',state:'missing'}
  const age=Math.max(0,Math.round((now-r.at)/60000))
  const ago=age<1?'just now':age<60?age+' min ago':age<1440?Math.round(age/60)+' h ago':Math.round(age/1440)+' d ago'
  const pct=n=>Number(n.toFixed(1))+'%'
  if(r.state==='reset')return {text:'window reset since last reading ('+ago+'), use it once to refresh',state:'reset'}
  if(r.state==='stale')return {text:pct(r.value)+' left, stale ('+ago+')',state:'stale'}
  return {text:pct(r.value)+' left ('+ago+')',state:'fresh'}
}
