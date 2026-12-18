---
name: Antigravity audit delivery style
description: Antigravity page reviews must start with `/token-economy on` + `/stoneage ultra`; locator-only, never ask for pastes.
type: feedback
---

When the user invokes the Antigravity reviewer on a page **without attaching the files**:

1. Do NOT ask the user to paste TS/HTML/SCSS/Service/Model/Backend content.
2. Self-locate candidate files in the repo via Glob/Grep (`video*`, `*video*`, route components, backend controllers), then proceed with the 5-section audit based on what's actually on disk.
3. Default session skills when Antigravity is active: `token-economy on` + `stoneage ultra` — the user pairs both on every audit so far and expects ultra-compressed PT-BR responses with no preamble.

**Why:** the user said "analise todas as telas e codigo da tela de videos" expecting repo-wide sweep, not a paste-back. Asking for files is friction they explicitly reject; stoneage-ultra + token-economy are the contracted response style.

**How to apply:** trigger on "Atue como o Antigravity" + a page/tela name without attachments. Glob first, then audit. If the page truly doesn't exist in the repo, report "página não encontrada" concisely instead of requesting input.
