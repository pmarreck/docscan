// Elm owns each edit and its insertion point. Ghostty owns the terminal
// canvas, its hidden input and the cursor pass for the life of this node.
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
      this.term = new GhosttyWeb.Terminal({
        cols:32, rows:4, fontSize:15, fontFamily:ghosttyFont,
        theme:{background:'#193549',foreground:'#fff',yellow:'#ffc600',cursor:'#ffc600',cursorAccent:'#193549'}
      })
      this.prompt = openGhostty(this.term,this,{
        rows:4, minCols:20, autoFocus:true,
        label:'Find prompt. Type a phrase and press Enter.',
        onData:data=>this.send({tag:'keys',data:data.slice(0,4096)}),
        onPaste:data=>this.send({tag:'paste',data:data.slice(0,4096)}),
        onFit:columns=>this.send({tag:'resize',columns})
      })
      this.paint()
      if (innerWidth>=820 && innerWidth<=900 && !location.hash &&
          !matchMedia("(pointer: coarse)").matches && document.activeElement===document.body) {
        this.focus({preventScroll:true})
      }
    } catch {
      if (!signal.aborted) this.send({tag:'failed'})
    }
  }

  attributeChangedCallback() {
    if (this.prompt) this.paint()
  }

  paint() {
    try {
      const {line,row,column,columns} = JSON.parse(this.dataset.frame)
      const prefix = 'find > '
      // A resize may arrive between Elm's view and this paint. Recover the
      // insertion index using the width that produced the frame.
      if (typeof line !== 'string' || line.length>64 ||
          ![row,column,columns].every(Number.isInteger) ||
          row<0 || row>3 || columns<20 || columns>256 || column<0 || column>=columns) {
        throw Error('Invalid find prompt')
      }
      this.prompt.paint({prefix,text:line,cursor:row*columns+column-prefix.length})
    } catch {
      this.send({tag:'failed'})
    }
  }

  disconnectedCallback() {
    this.controller.abort()
    this.prompt?.dispose()
  }
}
customElements.define('docscan-prompt',DocscanPrompt)
