const get = id => document.getElementById(id)
const form = get('search')
const input = get('phrase')
const files = @@FILES@@
const initial = get('initial').textContent
let resetPrompt
let rows
// @big_o {"function":"demo::inspect","id":"show_source","n":"source characters","work":"characters displayed","model":"O(n)"}
function inspect(hit, term, button) {
  for (const item of get('matches').children) item.setAttribute('aria-pressed', item === button)
  get('locator').textContent = hit.name + ' · line ' + hit.line
  get('source').href = '@@REPO@@/blob/@@REF@@/docs/pages/files/' + hit.name + '?plain=1#L' + hit.line
  get('source').hidden = false
  const doc = get('document')
  doc.replaceChildren()
  for (const [index, raw] of files[hit.name].trimEnd().split('\n').entries()) {
    const line = document.createElement('div')
    line.dataset.line = index + 1
    if (index + 1 === hit.line) {
      const start = raw.toLowerCase().indexOf(term.toLowerCase())
      const mark = document.createElement('mark')
      mark.textContent = raw.slice(start, start + term.length)
      line.append(raw.slice(0,start), mark, raw.slice(start + term.length))
      line.className = 'selected'
    } else line.textContent = raw
    doc.append(line)
  }
}

// @big_o {"function":"demo::run","id":"display_hits","n":"fixture characters","work":"characters scanned and displayed","model":"O(n)"}
function run(query) {
  const term = query.trim()
  input.value = term
  resetPrompt?.()
  const hits = search(rows, term)
  get('count').textContent = !term ? 'Enter a word or phrase.' :
    hits.length + (hits.length === 1 ? ' match' : ' matches') + ' for “' + term + '”'
  get('matches').replaceChildren()
  get('locator').textContent = 'No passage selected'
  get('source').hidden = true
  get('document').textContent = 'Try a shorter phrase or choose a sample search.'
  for (const hit of hits) {
    const button = document.createElement('button')
    const part = document.createElement('span')
    part.textContent = hit.section
    button.append(hit.name + ':' + hit.line, part)
    button.onclick = () => inspect(hit, term, button)
    get('matches').append(button)
  }
  get('matches').firstChild?.click()
}

// @big_o {"function":"demo::load","id":"initialize","n":"bundle bytes","work":"bytes decoded","model":"O(n)"}
async function load() {
  try {
    const bytes = Uint8Array.from(atob('@@WASM@@'), c => c.charCodeAt(0))
    const {instance} = await WebAssembly.instantiate(bytes, {})
    const api = instance.exports
    rows = passages(files, api)
    const version = new Uint8Array(api.memory.buffer, api.docscan_version_ptr())
    get('state').textContent = 'docscan ' + new TextDecoder().decode(version.subarray(0, version.indexOf(0))) + ' · WASM'
  } catch {
    get('state').textContent = 'Static example · WASM unavailable'
    return
  }
  form.onsubmit = event => { event.preventDefault(); run(input.value) }
  for (const button of document.querySelectorAll('[data-query]')) button.onclick = () => run(button.dataset.query)
  get('reset').onclick = () => run(initial)
  get('controls').hidden = false
  get('static').hidden = true
  run(initial)
  try {
    resetPrompt = await mountPrompt(get('tty'), 'find', run)
    get('hint').hidden = false
  } catch {
    get('tty').hidden = true
    get('hint').textContent = 'Terminal unavailable. Use the search field above.'
    get('hint').hidden = false
  }
}
window.runtime = load()
