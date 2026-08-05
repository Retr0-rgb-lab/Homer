---
name: homer-meta
description: >
  Optional Homer-meta layer for dispatch self-improvement (D1/D2/D5).
  Prepare briefs, open/close waves, record outcomes/events, promote playbooks.
  Does not replace Homer freeze/claim/gate. Never auto-promote.
---

# Homer-meta (main agent)

You improve **next-wave dispatch** using `.homer-meta/`. Homer remains the control plane.

## When enabled

If `.homer-meta/config.json` exists (or user asked for meta):

1. `homer-meta prepare` before drafting L0
2. Read brief d1/d2/d5 hints
3. Human L0 approve → `homer freeze`  
   When asking the human to approve, always give paths:  
   `.homer/contracts/_draft/L0.md` and `.homer/contracts/_draft/L1.json`
4. `homer-meta wave open --id <w> --brief-id <b> --claims ...`
5. `homer claim` + implementers (do **not** give implementers write access to `.homer-meta/**`)
6. After each `homer gate --json`:
   - success → `homer-meta record-outcome --claim <id> --wave <w>`
   - fail → `homer-meta record-outcome ... --gate-result failed --from-cli-json <gate.json> --recovery-action <D5>`
7. Claim create conflict → `homer-meta record-event --wave <w> --kind lease_conflict --from-cli-json ...`
8. `homer-meta wave close --id <w>`
9. Show proposals to human; only they may `homer-meta promote`
10. `homer-meta validate`

## Forbidden

- Auto-promote playbooks
- Writing `.homer/contracts/**` from meta
- Fabricating outcomes for claims that never existed
- Letting implementers edit `.homer-meta/**`
