// Binds every reply to the question that asked for it. Starting a new
// question cancels the previous one, and a reply is accepted only while its
// own question is still the active, visible one.
export function turns(){
  let seq=0,current=null
  return {
    start(text,source){
      current?.ctl?.abort()
      current={id:Date.now().toString(36)+'-'+(++seq),text,source,state:'review',at:Date.now(),ctl:null}
      return current
    },
    get current(){return current},
    owns(t){return !!t&&current===t},
    accept(t,reply){return !!t&&current===t&&t.state==='sending'&&reply?.id===t.id},
    clear(){current?.ctl?.abort();current=null}
  }
}
