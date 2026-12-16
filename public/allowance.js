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
