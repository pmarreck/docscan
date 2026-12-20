// The only files accessible to the WASM parser are embedded at build time.
const files = @@FILES@@

// @big_o {"function":"demo::initialize","id":"initialize","n":"bundle bytes","work":"bytes decoded","model":"O(n)"}
async function initialize() {
  const node = document.getElementById('app')
  let api, flags
  try {
    const bytes = Uint8Array.from(atob('@@WASM@@'), c => c.charCodeAt(0))
    const {instance} = await WebAssembly.instantiate(bytes, {})
    api = instance.exports
    const rows = passages(files, api)
    const version = new Uint8Array(api.memory.buffer, api.docscan_version_ptr())
    flags = {
      version:new TextDecoder().decode(version.subarray(0, version.indexOf(0))),
      files, rows, base:'@@REPO@@/blob/@@REF@@/docs/pages/files/',
      initial:document.getElementById('initial').textContent, help:@@HELP@@
    }
  } catch {
    flags = null
  }
  const app = Elm.Main.init({node,flags})
  app.ports.extract.subscribe(({request,name}) => {
    let output
    try {
      if (!Number.isSafeInteger(request) || !Object.hasOwn(files,name)) throw Error('Invalid request')
      output = extract(files[name],api)
    } catch {
      output = null
    }
    app.ports.extracted.send({request,output})
  })
}
initialize()
