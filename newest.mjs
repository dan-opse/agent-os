// Runs one job at a time. A new job cancels the running one and waits for it
// to stop, so a slow earlier answer can never finish after a newer question.
export function newest(){
  let active=null
  return async function run(signal,job){
    const previous=active
    let finish
    const mine={stop:()=>{},done:new Promise(r=>finish=r)}
    const own=new AbortController()
    mine.stop=()=>own.abort()
    const both=AbortSignal.any([signal,own.signal])
    active=mine
    try{
      previous?.stop()
      await previous?.done
      both.throwIfAborted()
      return await job(both)
    }finally{if(active===mine)active=null;finish()}
  }
}
