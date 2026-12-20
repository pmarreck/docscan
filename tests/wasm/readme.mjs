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
