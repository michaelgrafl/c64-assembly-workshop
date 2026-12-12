---
id: ADR-0006
title: Own assembler with a 64tass-compatible syntax subset
status: accepted
date: 2026-12-12
decided-by: orchestrator
---
## Context
Assembling must be instant in the browser. The debugger needs an address-to-line map, the editor
needs a listing, and learners need error messages that explain rather than abbreviate. What the
learner writes should also assemble with a real command-line tool.

## Decision
We write a small assembler in TypeScript. Its syntax is a subset of 64tass: anything our assembler
accepts should assemble to the same bytes with 64tass. Official 6502 opcodes only.

## Consequences
- We own error messages, the source map and the listing.
- We must keep the subset honest; where 64tass is available, tests should cross-check against it.
- The user may prefer a different dialect (ACME, KickAssembler); changing later means rewriting the
  parser and every lesson's code.

## Alternatives considered
c64jasm (runs in the browser, but its own dialect). Compiling 64tass or ACME to WebAssembly: real
compatibility, but opaque error messages and no control over output.
