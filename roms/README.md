# ROMs

C64 ROM images go here. They are copyrighted, gitignored, and must never be committed (ADR-0007).

Fetch them once after cloning:

```sh
node scripts/fetch-roms.mjs
```

The script downloads the files from the VICE emulator's data directory (via the VICE-Team GitHub
mirror, `vice/data/C64/`) and checks each one against the SHA-1 below. You can also copy them from
any VICE installation (`C64/` data directory); the file names are VICE's.

| File | Chip | Size | SHA-1 | CRC32 |
|---|---|---|---|---|
| `kernal-901227-03.bin` | KERNAL rev. 3 (PAL and NTSC) | 8192 | `1d503e56df85a62fee696e7618dc5b4e781df1bb` | `dbe3e7c7` |
| `basic-901226-01.bin` | BASIC V2 | 8192 | `79015323128650c742a3694c9429aa91f355905e` | `f833d117` |
| `chargen-901225-01.bin` | Character generator | 4096 | `adc7c31e18c7c7413d54802ef2f4193da14711aa` | `ec4272ee` |

The checksums match the `c64` driver in MAME (`src/mame/commodore/c64.cpp`, `ROM_LOAD` entries for
901227-03, 901226-01 and 901225-01).

Tests that need the ROMs fail with a message pointing here when the files are missing.
