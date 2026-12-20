// @big_o {"function":"search::extract","id":"markdown","n":"fixture bytes","work":"bytes copied","model":"O(n)"}
export function extract(source, api) {
  const bytes = new TextEncoder().encode(source)
  const input = api.docscan_alloc(bytes.length)
  if (!input) throw Error('allocation failed')
  let output = 0
  try {
    new Uint8Array(api.memory.buffer).set(bytes, input)
    output = api.docscan_extract_text(input, bytes.length, 1)
    if (!output) throw Error('extraction failed')
    const {buffer} = api.memory
    const size = new DataView(buffer).getUint32(output, true)
    return new TextDecoder('utf-8', {fatal:true}).decode(new Uint8Array(buffer, output + 4, size))
  } finally {
    api.docscan_free(output)
    api.docscan_free(input)
  }
}

// These fixtures have one line per heading or paragraph. Refuse to guess
// locations if flattening ever combines, reorders or drops their lines.
// @big_o {"function":"search::passages","id":"map_lines","n":"fixture bytes","work":"bytes compared","model":"O(n)"}
export function passages(files, api) {
  const rows = []
  for (const [name, source] of Object.entries(files)) {
    const plain = extract(source, api).split('\n').filter(Boolean)
    let i = 0, section = ''
    for (const [offset, raw] of source.split('\n').entries()) {
      if (!raw) continue
      const text = plain[i++]
      if (text !== raw.replace(/^#+ /, '')) throw Error('unmapped line')
      if (raw.startsWith('#')) section = text
      rows.push({name, line: offset + 1, text, section})
    }
    if (i !== plain.length) throw Error('extra output')
  }
  return rows
}

// Static example only. The running UI searches in Elm.
// @big_o {"function":"search::search","id":"literal","n":"passage characters","work":"characters scanned with query capped at 64","model":"O(n)"}
export function search(rows, query) {
  if (query.length > 64) return []
  const term = query.trim().toLowerCase()
  return term ? rows.filter(row => row.text.toLowerCase().includes(term)) : []
}
