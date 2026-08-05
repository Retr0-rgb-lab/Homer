# Module 06 — Meta Skills — Spec v1.1

> 日期: 2026-08-05  
> 关联: templates/skills  
> Oracle: v1.1 gate JSON 管道、record-event、L1 forbidden 建议  

---

## 摘要

定义宿主 skills：元层义务链与和 `homer-orchestrate` 的可选衔接。Meta **缺席时** orchestrate 仍可独立工作（耦合 O）。

## 1. 安装

```text
homer-meta init [--hosts grok,kimi] [--with-skills]
```

| 路径 | 内容 |
|------|------|
| `.agents/skills/homer-meta/SKILL.md` | Grok / 共享 |
| `.kimi/skills/homer-meta/SKILL.md` | Kimi |
| 更新 `homer-orchestrate` | 增加 Optional: Homer-meta 节 |

## 2. `homer-meta` skill 硬步骤

当用户启用元层 dogfood 时，主 agent：

1. 确保 `homer-meta init`  
2. **每次新波规划前** `homer-meta prepare`  
3. 读 brief（d1/d2/d5 hints）  
4. 起草 L0/L1 → 人批 → `homer freeze`  
5. `wave open` 绑定 brief  
6. claims + implementers（**implementer 不读 meta playbooks 全文**，除非主 agent 把单条 hint 写入 cold-start）  
7. 每 claim：`homer gate --claim <id> --json`  
   - **成功** → `homer-meta record-outcome --claim <id> --wave <w> --from-homer`  
   - **失败** → 保存 gate JSON → `record-outcome ... --gate-result failed --from-cli-json <file> --recovery-action <D5>`  
8. claim **创建**失败（冲突/预算）：`homer-meta record-event --wave <w> --kind lease_conflict --from-cli-json <file>`（勿编造 claim outcome）  
9. 需要时 `wave set-claims` 同步最终 claim 列表  
10. 波末 `wave close`  
11. 向人展示 proposals；等人 `promote` / `reject`（**禁止**自动 promote）  
12. `validate` 保持绿  

**L1 建议（非强制 Homer 语义）：** 将 `.homer-meta/**` 列入 `forbidden_paths`，防止 implementer 误写策略库。

## 3. Orchestrate 交叉引用（最小 diff）

```markdown
## Optional: Homer-meta (dispatch self-improvement)

If `.homer-meta/config.json` exists:
- Before drafting L0: run `homer-meta prepare` and read the brief.
- After freeze: `homer-meta wave open` with brief_id/hash.
- After each gate: `record-outcome` (on gate fail pass CLI JSON via --from-cli-json).
- On claim lease conflict: `record-event --kind lease_conflict` (no fake outcome).
- After wave: `wave close`; surface proposals to human for promote/reject.
If meta is absent, continue as today — Homer alone is valid.
```

**禁止**把 meta 写成 must，以免破坏 O。

## 4. Implementer skill

**不**增加 meta 写权限。可选一句：

> Do not write `.homer-meta/**`. Open questions stay in return.json.

## 5. 验收

- [ ] 模板文件存在且 `init --with-skills` 安装  
- [ ] orchestrate 含 Optional 节  
- [ ] implementer 禁止写 meta  
