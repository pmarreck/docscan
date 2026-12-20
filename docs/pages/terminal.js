// One bounded line of plain input. All commands belong to the caller.
// @big_o {"function":"terminal::mountPrompt","id":"prompt","n":"input characters capped at 64","work":"terminal character writes","model":"O(n)"}
async function mountPrompt(host, label, submit) {
  await GhosttyWeb.init()
  const term = new GhosttyWeb.Terminal({
    cols:32, rows:4, fontSize:15, fontFamily:'"Berkeley Mono",monospace',
    theme:{background:'#193549',foreground:'#fff',yellow:'#ffc600',cursor:'#ffc600'}
  })
  host.hidden = false
  const previous = document.activeElement
  const autofocus = innerWidth >= 820 && !matchMedia('(pointer: coarse)').matches &&
    previous === document.body && !location.hash
  // ghostty-web 0.4 calls focus() on open, which also queues a second
  // focus. Suppress only this implicit call. User taps still focus normally.
  const focus = term.focus
  term.focus = () => {}
  try { term.open(host) } finally { term.focus = focus }
  const fit = () => term.resize(Math.max(20, Math.floor(host.clientWidth / 10)), 4)
  fit()
  new ResizeObserver(fit).observe(host)
  let line = ''
  const draw = () => term.write('\x1b[2J\x1b[H\x1b[33m' + label + ' > \x1b[0m' + line)
  term.onData(data => {
    if (data.startsWith('\x1b')) return
    for (const c of data.slice(0, 65)) {
      if (c === '\r' || c === '\n') {
        submit(line)
        return
      }
      if (c === '\x7f' || c === '\b') line = line.slice(0,-1)
      else if (c >= ' ' && c <= '~' && line.length < 64) line += c
    }
    draw()
  })
  draw()
  const input = host.querySelector('textarea')
  input?.setAttribute('aria-label', label + ' prompt. Type a phrase and press Enter.')
  if (autofocus) host.focus({preventScroll:true})

  return () => { line = ''; draw() }
}
