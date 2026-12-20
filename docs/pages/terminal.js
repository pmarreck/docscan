// Ghostty 0.4 only toggles the block on a timer. Use its existing frame loop
// and cursor pass so selection, hidden cursors and wrapping stay native.
function cursorPulse(host, signal) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let active, start, lastX, lastY
  const sync = () => {
    active = !motion.matches && !document.hidden && document.hasFocus() &&
      host.contains(document.activeElement)
    start = performance.now()
  }
  host.addEventListener('focusin',sync,{signal})
  host.addEventListener('focusout',sync,{signal})
  window.addEventListener('focus',sync,{signal})
  window.addEventListener('blur',sync,{signal})
  document.addEventListener('visibilitychange',sync,{signal})
  motion.addEventListener('change',sync,{signal})
  sync()
  return (x,y) => {
    const now = performance.now()
    if (x !== lastX || y !== lastY) {
      start = now
      lastX = x
      lastY = y
    }
    if (!active) return 1
    const u = Math.abs(1 - ((now - start) % 1000) / 500)
    return u*u*(3-2*u)
  }
}

function animateBlock(renderer, strength) {
  const block = renderer.renderCursor.bind(renderer)
  const tile = document.createElement('canvas')
  const brush = tile.getContext('2d')
  renderer.renderCursor = (x,y) => {
    const {ctx,metrics,currentBuffer,devicePixelRatio:scale} = renderer
    const {width,height,baseline} = metrics
    const cell = currentBuffer.getLine(y)[x]
    const alpha = strength(x,y)
    // Restore just this cell from the buffer before mixing the next frame.
    ctx.save()
    ctx.beginPath()
    ctx.rect(x*width,y*height,width,height)
    ctx.clip()
    ctx.fillStyle = renderer.theme.background
    ctx.fillRect(x*width,y*height,width,height)
    renderer.renderCellBackground(cell,x,y)
    renderer.renderCellText(cell,x,y)
    if (alpha && cell.codepoint > 32) {
      // The native block covers its glyph. Composite both parts together
      // so the letter is still legible at the insertion point.
      const w = Math.ceil(width*scale), h = Math.ceil(height*scale)
      if (tile.width !== w || tile.height !== h) { tile.width=w; tile.height=h }
      brush.setTransform(scale,0,0,scale,0,0)
      brush.fillStyle = renderer.theme.cursor
      brush.fillRect(0,0,width,height)
      brush.fillStyle = renderer.theme.background
      brush.font = ctx.font
      brush.textBaseline = ctx.textBaseline
      brush.fillText(String.fromCodePoint(cell.codepoint),0,baseline)
      ctx.globalAlpha = alpha
      ctx.drawImage(tile,x*width,y*height,width,height)
    } else if (alpha) {
      ctx.globalAlpha = alpha
      block(x,y)
    }
    ctx.restore()
  }
}

class DocscanPrompt extends HTMLElement {
  static observedAttributes = ['data-frame']

  send(detail) {
    this.dispatchEvent(new CustomEvent('terminal',{detail}))
  }

  async connectedCallback() {
    const {signal} = this.controller = new AbortController()
    try {
      await GhosttyWeb.init()
      if (signal.aborted) return
      const term = this.term = new GhosttyWeb.Terminal({
        cursorStyle:'block', cursorBlink:false,
        cols:32, rows:4, fontSize:15, fontFamily:'"Berkeley Mono",monospace',
        theme:{background:'#193549',foreground:'#fff',yellow:'#ffc600',cursor:'#ffc600'}
      })
      this.addEventListener('paste',event=>{
        event.preventDefault()
        event.stopImmediatePropagation()
        this.send({tag:'paste',data:event.clipboardData.getData('text/plain').slice(0,4096)})
      },{capture:true,signal})
      // Suppress open()'s immediate and deferred autofocus together.
      const focus = term.focus
      term.focus = () => {}
      try { term.open(this) } finally { term.focus = focus }
      this.querySelector('textarea').setAttribute('aria-label','Find prompt. Type a phrase and press Enter.')
      animateBlock(term.renderer,cursorPulse(this,signal))
      this.input = term.onData(data => this.send({tag:'keys',data:data.slice(0,4096)}))
      const fit = () => {
        const columns = Math.max(20,Math.min(512,Math.floor(this.clientWidth/term.renderer.metrics.width)))
        if (term.cols !== columns) {
          term.resize(columns,4)
          this.send({tag:'resize',columns})
        }
        this.paint()
      }
      this.observer = new ResizeObserver(fit)
      this.observer.observe(this)
      fit()
      if (innerWidth >= 820 && !matchMedia('(pointer: coarse)').matches &&
          document.activeElement === document.body && !location.hash) {
        this.focus({preventScroll:true})
      }
    } catch {
      if (!signal.aborted) this.send({tag:'failed'})
    }
  }

  attributeChangedCallback() {
    if (this.term) this.paint()
  }

  paint() {
    const {line,row,column} = JSON.parse(this.dataset.frame)
    if (typeof line !== 'string' || !/^[ -~]{0,64}$/.test(line) ||
        !Number.isInteger(row) || row < 0 || row > 3 ||
        !Number.isInteger(column) || column < 0 || column > 71) {
      this.send({tag:'failed'})
      return
    }
    this.term.write(`\x1b[2J\x1b[H\x1b[33mfind > \x1b[0m${line}\x1b[${row+1};${column+1}H`)
  }

  disconnectedCallback() {
    this.controller.abort()
    this.observer?.disconnect()
    this.input?.dispose()
    this.term?.dispose()
  }
}
customElements.define('docscan-prompt',DocscanPrompt)
