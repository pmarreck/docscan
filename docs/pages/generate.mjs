import {readFileSync, writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {passages, search} from './search.mjs'

const [wasmPath, output, revision, count, cli] = process.argv.slice(2)
const repo = 'https://github.com/pmarreck/docscan'
const site = 'https://pmarreck.github.io/docscan/'
const ref = revision || 'yolo'
// @big_o {"function":"generate::read","id":"read_asset","n":"file bytes","work":"bytes decoded","model":"O(n)"}
const read = path => readFileSync(path, 'utf8')
// @big_o {"function":"generate::escape","id":"html","n":"text characters","work":"characters escaped","model":"O(n)"}
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
// @big_o {"function":"generate::json","id":"serialize","n":"serialized characters","work":"characters encoded","model":"O(n)"}
const json = value => JSON.stringify(value).replaceAll('<','\\u003c')
// @big_o {"function":"generate::replace","id":"fill","n":"template plus substitutions","work":"characters emitted","model":"O(n)"}
const replace = (template, parts) => template.replace(/@@([A-Z]+)@@/g, (_, key) => {
  assert.ok(Object.hasOwn(parts, key), 'Unknown slot ' + key)
  return parts[key]
})
const md = read('README.md')
const [opening] = md.split('\n\n').slice(1)
const lead = opening.split(' Try this on ')
assert.equal(lead.length, 2)
const example = md.split('```console\n')[1].split('\n```')[0]
const guide = md.slice(md.indexOf('## Try it locally')).replace(/\]\((?!https:)/g, '](' + repo + '/blob/' + ref + '/')
const html = execFileSync('pandoc',['-f','gfm','-t','html5','--wrap=none'],{input:guide, encoding:'utf8'})
assert.match(html, /id="try-it-locally"/)
const files = Object.fromEntries(['ferry.md','station.md','survey.md'].map(name =>
  [name, read('docs/pages/files/' + name)]))
const wasm = readFileSync(wasmPath)
const {instance} = await WebAssembly.instantiate(wasm, {})
const template = read('docs/pages/page.html')
const term = template.match(/id="initial">([^<]+)</)[1]
const hits = search(passages(files, instance.exports), term)
const hit = hits[0]
const source = files[hit.name].trimEnd().split('\n').map((text,i) => {
  const line = i + 1
  const selected = line === hit.line
  const value = selected ? escape(text).replace(term,'<mark>' + escape(term) + '</mark>') : escape(text)
  return '<div data-line="' + line + '"' + (selected ? ' class="selected"' : '') + '>' + value + '</div>'
}).join('\n')
const parts = {
  REPO:repo, REF:ref, URL:site + 'README.html', CARD:site + 'preview.png',
  REVISION:revision && count ? 'r' + count + '-' + revision.slice(0,6) : 'Local build',
  META:json({schema:1,kind:'guide',title:'docscan',language:'en',revision:revision || null,
    sources:['README.md',...Object.keys(files).map(f => 'docs/pages/files/' + f)]}),
  DESCRIPTION:escape(lead[0]), LEAD:'<p>' + escape(lead[0]) + '</p>',
  EXPLAIN:'Try this on ' + escape(lead[1]), CONSOLE:escape(example), GUIDE:html,
  COUNT:hits.length + ' matches for “' + escape(term) + '”', DOCUMENT:source,
  LOCATOR:hit.name + ' · line ' + hit.line,
  SOURCE:repo + '/blob/' + ref + '/docs/pages/files/' + hit.name + '?plain=1#L' + hit.line,
  STYLE:read('docs/pages/style.css'), ICON:read('docs/pages/icon.svg'), COAST:readFileSync('docs/pages/coast.svg').toString('base64'),
  LICENSE:escape(['LICENSE','elm-LICENSE','package/LICENSE','docs/pages/ghostty-LICENSE','THIRD_PARTY_LICENSES','COPYING'].map(read).join('\n')),
  ELM:read('elm.min.js'),
  GHOSTTY:read('package/dist/ghostty-web.umd.cjs'), TERMINAL:read('ghostty.mjs') + '\n' + read('docs/pages/terminal.js'),
  SEARCH:read('docs/pages/search.mjs').split('// Static example')[0],
  DEMO:replace(read('docs/pages/demo.js'),{HELP:json(execFileSync(cli,['--help'],{encoding:'utf8'})),FILES:json(files),WASM:wasm.toString('base64'),REPO:repo,REF:ref})
}
const page = replace(template, parts)
assert.doesNotMatch(page, /@@[A-Z]+@@|\/nix\/store\/|\/home\//)
for (const name of ['README.html','index.html']) writeFileSync(output + '/' + name, page)
