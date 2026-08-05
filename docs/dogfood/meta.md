# Dogfood: Homer-meta one wave

## Goal

Prove prepare → open → outcome → close → promote → prepare2 improves brief.

## Steps

1. `homer init` + freeze a tiny L0/L1 (or use existing board).
2. `homer-meta init --with-skills`
3. `homer-meta prepare` → note brief_id/hash
4. `homer-meta wave open --id w-dog --brief-id <id> --claims <c>`
5. Implement claim; `homer gate --json`
6. `homer-meta record-outcome --claim <c> --wave w-dog` (or --from-cli-json on fail)
7. `homer-meta wave close --id w-dog`
8. Review proposals; `homer-meta promote --proposal <p>`
9. `homer-meta prepare` again — playbook should appear in playbooks_applied
10. `homer-meta validate`

## Success

- wave-report has m1/m2/m3
- second brief lists promoted playbook
- `homer` still works if `.homer-meta` deleted

## Run notes

After a real host dogfood wave, record outcomes in [meta-run-notes.md](./meta-run-notes.md) (successes, blockers, whether skill text needs tweaks). Do not auto-promote playbooks.
