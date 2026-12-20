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

// Exercise the same prompt adapter used by the generated page. Ghostty moves
// focus between its editable host and a hidden textarea on clicks and taps.
const {runInNewContext} = await import('node:vm')
const window = new EventTarget()
const host = new EventTarget()
const input = {setAttribute() {}}
const document = {body:{}, hasFocus: () => focused}
let focused = true
document.activeElement = document.body
host.querySelector = () => input
host.contains = element => element === host || element === input
host.focus = () => {
  document.activeElement = host
  host.dispatchEvent(new Event('focusin'))
}
let options
class Terminal {
  constructor(settings) { this.options = options = settings }
  open() {}
  resize() {}
  onData() {}
  write() {}
}
const mountPrompt = runInNewContext(readFileSync('docs/pages/terminal.js', 'utf8') + '\nmountPrompt', {
  window, document, location:{hash:""}, innerWidth:1200, matchMedia:() => ({matches:false}),
  GhosttyWeb:{init() {}, Terminal}, ResizeObserver:class { observe() {} }
})
await mountPrompt(host, 'find', () => {})
assert.equal(options.cursorBlink, true, 'desktop autofocus starts blinking')
assert.equal(options.cursorStyle, 'block')
document.activeElement = input
host.dispatchEvent(new Event('focusin'))
assert.equal(options.cursorBlink, true)
focused = false
window.dispatchEvent(new Event('blur'))
assert.equal(options.cursorBlink, false)
focused = true
window.dispatchEvent(new Event('focus'))
assert.equal(options.cursorBlink, true)
document.activeElement = document.body
host.dispatchEvent(new Event('focusout'))
assert.equal(options.cursorBlink, false)
window.dispatchEvent(new Event('focus'))
assert.equal(options.cursorBlink, false, 'focus outside the terminal stays quiet')
