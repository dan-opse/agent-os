import {digestRunner} from './digest-runner.mjs'
import {setTimeout as wait} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'

process.umask(0o077)
const runner=digestRunner(fileURLToPath(new URL('./data/',import.meta.url)))
runner.start()
while(runner.status().running)await wait(1000)
const {message}=runner.status()
console.log(message)
if(message!=='Digest updated.')process.exitCode=1
