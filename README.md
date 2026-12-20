# docscan

Find the passage you remember and jump back to its source. docscan searches PDFs, Word documents, ebooks and notes by wording or meaning from the CLI, C API or MCP. You can also extract text without an index or model. Try this on the sample ferry schedule.

```console
$ docscan extract docs/pages/files/ferry.md
Lantern Reef
Departures
The ferry leaves Pier 4 at low tide.
```

[Search the Lantern Reef archive in your browser](https://pmarreck.github.io/docscan/README.html) · Three fictional documents, no uploads or account.

[![CI](https://github.com/pmarreck/docscan/actions/workflows/ci.yml/badge.svg?branch=yolo)](https://github.com/pmarreck/docscan/actions/workflows/ci.yml)
[![Garnix](https://img.shields.io/endpoint.svg?url=https%3A%2F%2Fgarnix.io%2Fapi%2Fbadges%2Fpmarreck%2Fdocscan%3Fbranch%3Dyolo)](https://garnix.io/repo/pmarreck/docscan)

## Try it locally

From the repository root, build with [Nix](https://nixos.org/download) and flakes enabled. Extraction works without an embedding server.

```sh
nix build
export PATH="$PWD/result/bin:$PATH"
docscan extract docs/pages/files/ferry.md
```

To index the three fictional documents, start Ollama locally with the `nomic-embed-text` model installed. Indexing sends text to the configured embedding server. Use a server you trust for your own files.

```sh
cd docs/pages/files
docscan index . --model nomic-embed-text
docscan search --exact "tide"
docscan search "when does the boat depart"
docscan status
```

| Search | How it ranks passages | Needs a model at query time |
| --- | --- | --- |
| Default | Combines vector similarity with BM25 using reciprocal rank fusion | Yes |
| `--exact` | SQLite FTS5 full-text search | No |
| `--similar` | Vector distance | Yes |

## Extract and locate text

Markdown and plain text use line numbers. PDFs use pages, DOCX relies on rendered page breaks, and RTF uses explicit breaks. Docscan also reads legacy DOC and EPUB. Image-only PDFs may need OCR.

```sh
docscan extract --from 5 --to 10 book.pdf
docscan extract --markdown report.docx
docscan extract --json contract.md
printf '# Wharf\n\nBoard at noon.\n' | docscan extract --format md -
```

## Choose what to index

Put a single `.docscanignore` in the indexed root. Patterns are relative to that root. Use `#` for comments, `!` to re-include a file, a leading slash to anchor a path and a trailing slash for directories.

```gitignore
*.txt
!keep.txt
drafts/
/build/
```

The walker skips hidden entries, common build and dependency directories, and ignored subtrees. Nested ignore files have no effect. Run `docscan update` after changing the collection.

## Configure embeddings

Ollama is the default. To use a local OpenAI-compatible endpoint such as oMLX, supply the base URL and the name of an installed model.

```sh
docscan index . --embedding-api openai \
  --embedding-url http://127.0.0.1:8000 --model bge-m3-mlx-fp16
docscan config debug --json
```

Flags take precedence over environment variables, project `.docscan/config.ini`, global `~/.config/docscan/config.ini` and defaults, in that order. Use `DOCSCAN_DB`, `DOCSCAN_MODEL`, `DOCSCAN_EMBEDDING_API`, `DOCSCAN_EMBEDDING_URL` and `DOCSCAN_EMBEDDING_API_KEY` for overrides.

Keep the index and INI files private. Indexing saves model and endpoint settings. Supply keys through the environment or an INI reference such as `api_key = ${DOCSCAN_EMBEDDING_API_KEY}`. Plain `docscan config` can print secrets. Use `config debug` to inspect sources with a masked key.

## Connect an application

Run `docscan mcp-serve --db path/to/index.db` for JSON-RPC over stdio. The tools are `docscan_search`, `docscan_status`, `docscan_read_chunk`, `docscan_list_docs`, `docscan_config`, `docscan_index` and `docscan_update`.

The [C API](ffi/docscan_core.h) exposes the Zig core. The [WebAssembly interface](docs/wasm_abi.md) extracts text in a browser.

## Development

Run `./test` for the complete suite. Integration tests require a local oMLX or Ollama embedding model. Set `OMLX_API_KEY` if needed or set `DOCSCAN_INTEG_API`, `DOCSCAN_INTEG_URL` and `DOCSCAN_INTEG_MODEL` together. Without a usable server the suite reports INCOMPLETE and fails.

Build the interactive guide with `nix build .#pages -o result-pages` and open `result-pages/README.html` offline.

[MIT license](LICENSE)
