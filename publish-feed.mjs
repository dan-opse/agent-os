import {publish} from './feed.mjs'
import {readFileSync,unlinkSync} from 'node:fs'
import assert from 'node:assert/strict'
process.umask(0o077)
const file='data/feed.next.json'
assert.equal(process.argv[2],file)
const f=JSON.parse(readFileSync(file,'utf8'))
publish(f,'data')
unlinkSync(file)
console.log('Published',f.generatedAt,f.events.length,'events and',f.updates.length,'updates')
