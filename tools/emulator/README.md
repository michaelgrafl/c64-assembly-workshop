# Emulator build recipe

Builds `src/emulator/c64.wasm`, the C64 core behind the `Machine` interface (ADR-0008).
The built `.wasm` is committed, so you only need this when changing the C side.

```sh
sh tools/emulator/build.sh
npx vitest run src/emulator   # needs the ROMs: node scripts/fetch-roms.mjs
```

Requirements: `clang` with the `wasm32` target and `wasm-ld` (LLVM lld). No Emscripten, no libc.
Override the tools with `CC=... WASM_LD=... sh tools/emulator/build.sh`.

| Path            | What                                                                                                                                                                                                                 |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vendor/chips/` | floooh/chips headers, unmodified, pinned in `VERSION` (zlib licence)                                                                                                                                                 |
| `c64wasm.c`     | The exported `c64w_*` API: tick loop, breakpoints, write tracking, peek/poke, keyboard queue, held keys, snapshots, the held-CPU picture (T-022), frame recording (T-076), the SID's registers and write log (T-077) |
| `libc/`         | Freestanding shim: `memset`/`memcpy`/`memmove`/`memcmp`/`strlen`, no-op `assert`, `M_PI`                                                                                                                             |
| `build.sh`      | clang → wasm32 object files → `wasm-ld` → `src/emulator/c64.wasm` (fixed 4 MB memory, no imports)                                                                                                                    |

To update chips: copy the same header files from a newer commit into `vendor/chips/`, update
`VERSION`, rebuild, and run the emulator tests. If `c64_t` changes layout, bump `SNAPSHOT_VERSION`
in `c64wasm.c`.
