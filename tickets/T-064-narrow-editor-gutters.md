---
id: T-064
title: In a narrow editor the gutters leave little room for the code and the paused note
status: todo
depends: [T-024]
decisions: []
---

## Goal

At the default width at 1280 px and at the narrowest editor the splitters allow, the code and the
paused note have room to be read.

## Problem

Found in T-024. The editor's gutters (breakpoint, line number, address and bytes, cycles) are about
196 px wide. At 1280 px with the default pane widths the editor is 374 px, so the code gets about
175 px and the paused note 142 px; at the narrowest editor (320 px) the code gets about 120 px and
the note 88 px, a few words per line (see `docs/progress/T-024-1440-narrow-paused.png`). The note
and the header fit since T-024, but reading is hard.

## Scope

Options: hide the bytes column or the cycles gutter below some editor width (with a way to show
them), shrink their padding, or let the note span the gutters. Check with the T-024 smoke
(`scripts/smoke-header.mjs`) and screenshots at the same widths.

## Log
