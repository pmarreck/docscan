# PLAN

Open work in priority order. Completed items: `docs/PLAN_LOG.md`. Background: `docs/plan_context/`.
Original task breakdown: `docs/superpowers/plans/2026-04-08-docscan-implementation.md`.

## Next (authorized, unblocked)

- [ ] Conform the build/output layout to the cross-platform-project-build-arch convention (context: docs/plan_context/build_layout.md)
- [ ] Commit the AGENTS.md/CLAUDE.md relative symlinks (currently gitignored, contrary to the fleet rule for relative brief links)
- [ ] Logical pages: DOCX `<w:pgNumType w:start>` support (context: docs/plan_context/logical_page_numbers.md)
- [ ] Logical pages: DOC `pgn_start` (SEPX via plcfSed) support (context: docs/plan_context/logical_page_numbers.md)
- [ ] Logical pages: RTF `\pgnstart` support (context: docs/plan_context/logical_page_numbers.md)
- [ ] `docscan_list_documents` FFI function
- [ ] Benchmark suite behind `./bm` (Task 16; use the performance-profiling skill)
- [x] Keep transient embedding credentials out of project settings and mask short keys in config debug. Preserve legacy INI and explicit key lookup. (impact: 10, exposure: 5, upfront: 2, carrying: 1, id: 01a293cb5eac77ba8087b6e1579e47e1, done: 2026-12-20T09:12:54.273860908-05:00, commit: 9de2696)
- [x] Publish and verify a searchable README built from synthetic documents and the WebAssembly parser. (impact: 5, exposure: 10, upfront: 4, carrying: 2, id: 01a293cb5fbf7f2a91c21f92f2bf9a0e, done: 2026-12-20T09:38:28.825895560-05:00, commit: 083a2a3)
- [x] Convert the interactive README to Elm, verify Ghostty editing and selection, and publish both Pages entry points. (impact: 5, exposure: 10, upfront: 5, carrying: 2, id: 01a294f184627cb6a74a26d50d8fd08e, done: 2026-12-20T16:57:22.273982650-05:00, commit: 5c456f2)

## Deferred

- [ ] Citation pipeline Phase 2: offset map + `docscan_extract_structured`, md/txt first; waits for a consumer to ask (context: docs/plan_context/citation_pipeline.md)
- [ ] Grammar/POS averaged-perceptron tagger for residual ambiguous joins and party attribution (context: docs/plan_context/pdf_quality.md)
- [ ] Figure/diagram region detection for dense 2-column STEM layouts (context: docs/plan_context/pdf_quality.md)
- [ ] Integrate ocrz (the separate Zig OCR project) as the fallback for image-only PDF pages once it is usable (context: docs/plan_context/ocr.md)
- [ ] Windows directory walking (currently POSIX-only)
- [ ] i18n translations (groundwork laid: --lang, DOCSCAN_LANG)
- [ ] Legal embedding model research/fine-tuning
- [ ] `docscan translate` local translation feature (context: docs/plan_context/translate.md)
- The docscan guide maintainer will pin xattr_stream’s shared Elm editor and Ghostty renderer after upstream publishes tested v1 source revisions and licenses. Verify both with the scrolled selection, insertion point and cursor pixel regressions before replacing the local adapters. (impact: 5, exposure: 10, upfront: 2, carrying: 1, id: 01a2952e34857db29c1a69126af6db40)

## Tabled by owner (do not resume without direction)

- [ ] Fileserver index recovery: confirm local DB home, resume-from-pull vs fresh-local (context: docs/plan_context/fileserver_index_recovery.md)
- [ ] Auto-default the index DB to local app-data when the corpus is on a network mount (context: docs/plan_context/fileserver_index_recovery.md)

## Recently completed

- [x] Integration suite must run against a real embedding server (oMLX or Ollama) and report INCOMPLETE, not pass, when none is available (done 2026-10-28 10:30 EDT)
- [x] Search ranking: --similar is pure vector-distance order; hybrid heading boost cut to 0.0025/level and equal scores share a rank, so headings only break ties (done 2026-10-28 10:30 EDT)
- [x] Remaining tests/cli/test-cli index calls that do not target the mock (13 call sites) may contact the host embedding server; route them to the mock (done 2026-10-23 11:50 EDT, 7b0b6ca)
- [x] Make tests/integration/test-embed-failures use tests/lib/mock-embed.bash instead of its own copy of the start/stop logic (done 2026-10-23 11:50 EDT, 7b0b6ca)
- [x] Bump the chardetz pin from c7d1779 to ffefc74: `detect()` now returns `error{OutOfMemory}![:0]const u8`, so `detectEncoding` in src/core/encoding.zig needs `catch return null`; refresh the package hash with `zig fetch --save` (done 2026-10-23 11:50 EDT, 7b0b6ca)
