# Module 03 — Planner Brief & Prepare — Spec v1.1

> 日期: 2026-08-05  
> 关联: schemas/brief.schema.json  

---

## 摘要

**Prepare** 把 stats、active playbooks、最近 wave-report 编译成 **planner brief**，供主 agent 在起草 L0 / 拆 claim **之前**消费。Wave open **必须**绑定 brief 内容哈希（注入路径 H）。

## 1. 命令

```text
homer-meta prepare [--wave-hint <text>] [--id <brief-id>] [--json]
```

> CLI 锁死 flag 名：`--id`（不要使用 `--out`）。

副作用：

1. 读取 `stats/*`、`playbooks/*`（active）、最近 N 个 `*.report.json`  
2. 生成 `.homer-meta/briefs/<brief-id>.json`（+ 可选同 stem `.md` 人读）  
3. stdout 打印 `brief_id` 与 `brief_hash`  

## 2. Brief 对象

| 字段 | 必填 | 说明 |
|------|------|------|
| `schema_version` | yes | 1 |
| `brief_id` | yes | |
| `created_at` | yes | |
| `brief_hash` | yes | 见 §3 |
| `wave_hint` | no | 用户/主 agent 本波意图一句话 |
| `d1_decomposition_hints` | yes | string[]（可空） |
| `d2_path_split_hints` | yes | string[] |
| `d5_recovery_hints` | yes | string[] |
| `playbooks_applied` | yes | `{ id, title, score }[]` |
| `stats_snapshot` | yes | 压缩统计（错误码 topK、路径前缀 topK） |
| `recent_waves` | yes | `{ wave_id, m1, m2, m3_summary }[]` |
| `raw_refs` | no | 源文件路径列表（审计） |

### 2.1 填充规则

| 来源 | 写入 |
|------|------|
| active playbook `kind=decomposition` | → `d1_*` |
| `kind=path_split` | → `d2_*` |
| `kind=recovery` | → `d5_*` |
| stats top failure_class / error_code | → 三条 hints 中对应前缀 `[stat]` |
| recent report 中重复失败 | → `[repeat]` 提示 |

排序：playbook `priority` 降序，截断至 `config.brief_max_playbooks`。

## 3. Hash

- 算法：**SHA-256** hex（小写）  
- 输入：brief 对象 **删除** `brief_hash` 后做 **canonical JSON** UTF-8 字节：  
  1. 对象键 **递归**按 UTF-16 code unit 升序排序  
  2. 数组 **保持**顺序  
  3. 无多余空白（`JSON.stringify` 紧凑形式）  
  4. 同一 serializer；单测锁黄金向量  
- `wave.open.brief_hash` 必须等于该值  
- prepare：先算 hash，再写入含 `brief_hash` 的对象（原子写）  
- 同一 brief 可被多个 wave 引用（允许）  

## 4. 人读 Markdown（should）

`briefs/<id>.md` 由 JSON 渲染，结构：

```markdown
# Planner Brief <id>
## D1 Decomposition
## D2 Path split
## D5 Recovery
## Stats snapshot
## Recent waves
```

主 agent 可只读 md；**机检以 JSON + hash 为准**。

## 5. 与规划流程的契约（skill）

主 agent **必须**：

1. `prepare`  
2. 读 brief  
3. 起草 L0/L1 → 人批 → `homer freeze`  
4. `wave open --brief-id …`（CLI 重算或校验 hash）  
5. 再 `homer claim`  

`validate` 检查 open 记录的 hash。

## 6. 空仓行为

- 无 playbooks / 无 history：brief 仍生成，hints 为空数组 + 默认安全提示一条：  
  `"[default] Prefer path-disjoint claims; on gate fail prefer retry_same_claim before escalate_contract."`  
- 无 `.homer`：prepare **允许**（仅 stats/playbooks）；wave open 仍要求 freeze  

## 7. 验收

- [ ] prepare 生成可校验 schema 的 brief  
- [ ] hash 稳定（同内容同 hash）  
- [ ] playbook promote 后再次 prepare 出现在 `playbooks_applied`  
- [ ] 空仓有 default hint  
