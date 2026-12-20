import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const md = readFileSync('README.md', 'utf8')
const block = md.match(/^```console\n\$ docscan extract (docs\/pages\/files\/ferry.md)\n([\s\S]*?)^```$/m)
assert.ok(block, 'README opening needs a reproducible ferry extraction')
assert.equal(execFileSync(process.argv[2], ['extract', block[1]], {encoding:'utf8'}), block[2])

const { passages, search } = await import('../../docs/pages/search.mjs')
const wasm = readFileSync(process.argv[3])
const { instance } = await WebAssembly.instantiate(wasm, {})
const files = Object.fromEntries(['ferry.md','station.md','survey.md'].map(name =>
  [name, readFileSync('docs/pages/files/' + name, 'utf8')]))
const rows = passages(files, instance.exports)
assert.deepEqual(search(rows, '  LoW TiDe ').map(r => [r.name, r.line]), [
  ['ferry.md', 5], ['survey.md', 5]
])
assert.deepEqual(search(rows, 'pier 4').map(r => r.text), ['The ferry leaves Pier 4 at low tide.'])
for (const term of ['', '   ', 'moondust', '.*', '<svg>', 'a'.repeat(65)]) {
  assert.deepEqual(search(rows, term), [])
}
assert.throws(() => passages(files, {...instance.exports, docscan_extract_text: () => 0}), /extract/)
for (const [name, source] of Object.entries(files)) {
  const actual = rows.filter(r => r.name === name).map(r => r.text)
  assert.deepEqual(actual, source.trim().split('\n').filter(Boolean).map(line => line.replace(/^#+ /,'')))
}
for (const n of [1,2,4,8,16]) {
  let visits = 0
  const sample = Array.from({length:n}, () => ({get text() { visits++; return 'ferry' }}))
  assert.equal(search(sample, 'ferry').length, n)
  assert.equal(visits, n)
}
console.log('README example, WASM passages, locators, literal search and row visits passed')

// Check every browser extraction against the native CLI, including the
// optional explicit format. Keep diagnostic and exit status in sync too.
const {spawnSync} = await import('node:child_process')
const {extract} = await import('../../docs/pages/search.mjs')
for (const [name, source] of Object.entries(files)) {
  for (const flags of [[],['--format','md']]) {
    const result = spawnSync(process.argv[2], ['extract', ...flags, 'docs/pages/files/' + name], {encoding:'utf8'})
    assert.equal(result.status, 0)
    assert.equal(result.stderr, '')
    assert.equal(result.stdout.trimEnd(), extract(source, instance.exports).trimEnd())
  }
}
const invalid = spawnSync(process.argv[2], ['extract'], {encoding:'utf8'})
assert.equal(invalid.status, 1)
assert.equal(invalid.stdout, '')
assert.equal(invalid.stderr.trimEnd(), 'error: extract requires a file argument\nUsage: docscan extract [--markdown|--json] [--format <fmt>] <file>')

// Drive the renderer's real cursor pass against a deterministic clock.
// Chromium checks actual pixels, keyboard events and scrolled selection.
const {runInNewContext} = await import('node:vm')
const window = new EventTarget()
const document = new EventTarget()
const motion = new EventTarget()
let focused = true, clock = 0
document.hasFocus = () => focused
const host = new EventTarget()
const input = {}
host.contains = node => node === host || node === input
// Run the pinned adapter's cursor pass with a recording canvas. No
// interval, extra renderer, or browser is needed in the Nix sandbox.
const layer = {setTransform() {}}
document.createElement = () => ({getContext:()=>layer})
const install = runInNewContext(readFileSync('ghostty.mjs','utf8').replaceAll('export ','') + '\ncursorPass', {
  window, document, matchMedia:()=>motion
})
const controller = new AbortController()
document.activeElement = host
let opacity
const renderer = {
  setCursorBlink(enabled){assert.equal(enabled,false)},
  renderCursor(){}, render(){}, renderCellText(){}, getMetrics(){},
  isInSelection:()=>false, currentBuffer:{getLine:()=>[]},
  metrics:{width:10,height:16},devicePixelRatio:1,
  ctx:{save(){},restore(){},drawImage(){opacity=this.globalAlpha}}
}
const restore = install({renderer,options:{}},host,true,()=>clock,controller.signal)
const sample = (ms,x=7) => {
  clock=ms
  opacity=0
  renderer.renderCursor(x,0)
  return opacity
}
assert.deepEqual([0,125,250,500,750,1000].map(ms=>sample(ms)),[1,0.84375,0.5,0,0.5,1])
assert.equal(sample(1500),0)
assert.equal(sample(1500,8),1)
document.activeElement = input
host.dispatchEvent(new Event('focusin'))
assert.equal(sample(2000,8),0)
focused = false
window.dispatchEvent(new Event('blur'))
assert.equal(sample(2000,8),1)
focused = true
window.dispatchEvent(new Event('focus'))
assert.equal(sample(2000,8),1)
assert.equal(sample(2500,8),0)
document.activeElement = null
host.dispatchEvent(new Event('focusout'))
assert.equal(sample(2500,8),1)
window.dispatchEvent(new Event('focus'))
assert.equal(sample(3000,8),1)
document.activeElement = host
host.dispatchEvent(new Event('focusin'))
document.hidden = true
document.dispatchEvent(new Event('visibilitychange'))
assert.equal(sample(3500,8),1)
document.hidden = false
document.dispatchEvent(new Event('visibilitychange'))
assert.equal(sample(4000,8),0)
motion.matches = true
motion.dispatchEvent(new Event('change'))
assert.equal(sample(4000,8),1)
controller.abort()
restore()
