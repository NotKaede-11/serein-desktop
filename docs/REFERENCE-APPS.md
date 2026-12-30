# Reference apps for Serein 0.2

This short source review informed the design. No upstream code, assets, or dependencies were imported. Only local measurements can establish Serein's indexing speed and memory use.

## Indexing and retrieval

[Lontar's Rust indexer](https://github.com/ajianaz/lontar/blob/8e2db5bfa471a7db818ae2915b4dd7be50ad90d9/src-tauri/src/indexer/mod.rs#L143-L229) parses files in parallel, then combines metadata into graph and backlink indexes. It also has a single-file update path. For Serein, share the per-note parser between bulk indexing and watcher updates. If profiling warrants parallel reads, bound the number of pending documents so the indexer can discard file bodies as it goes.

[Lokus 2](https://github.com/lokus-ai/lokus/blob/319b74b8db47d91091bb2d81383960bdb1c158b2/crates/lokus-core/src/index.rs#L194-L330) combines SQLite WAL and FTS5 with structured link and tag data. It compares stored modification times and sizes, then batches changes in a transaction. Its [parser](https://github.com/lokus-ai/lokus/blob/319b74b8db47d91091bb2d81383960bdb1c158b2/crates/lokus-core/src/index.rs#L86-L158) reuses compiled patterns. Keep Serein's existing SQLite engine, reuse prepared statements, and send only the requested results to the webview. Keep revision checks independent of these cache hints. This review did not verify a 10,000-note latency or RAM claim.

## Editor and capture

The requested [cristip/jot](https://github.com/cristip/jot) returned HTTP 404. [cristiparaschiv/jot](https://github.com/cristiparaschiv/jot/tree/a804a845d71b63580008394b14105c660c0e445d) is a possible match under a different owner. Its [CodeMirror editor](https://github.com/cristiparaschiv/jot/blob/a804a845d71b63580008394b14105c660c0e445d/src/components/Editor/MarkdownEditor.tsx#L154-L342) removes listeners and clears a pending save timer during teardown. Check the same lifecycle in Serein while preserving pending edits. I could not verify a Rust search engine in its [Tauri entry point](https://github.com/cristiparaschiv/jot/blob/a804a845d71b63580008394b14105c660c0e445d/src-tauri/src/lib.rs).

[Lilo](https://github.com/HellterEnjoy/Lilo/tree/eddbbfafe4c64eec7f08d9c0e7f366c8f5c0022b) uses Rust and egui. Its [capture tests](https://github.com/HellterEnjoy/Lilo/blob/eddbbfafe4c64eec7f08d9c0e7f366c8f5c0022b/src/quick_capture.rs#L217-L283) distinguish multiline Enter from explicit Ctrl+Enter submission. Apply the same keyboard principle to Serein by focusing the note immediately after a daily-note jump and preserving ordinary multiline editing.
