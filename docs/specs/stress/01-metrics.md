# Stress Metrics — Spec v1.1

> 关联: 全部 stress 模块的数值目标  

---

## 摘要

定义 Stress Suite S 的**可机算指标**与目标值。控制面指标必须确定性可测。

## 1. 门禁类（Gate）

| 指标 | 定义 | 目标 | 测量 |
|------|------|------|------|
| **Gate FAR** | 违规 return/claim 状态下 gate **通过** 的比例 | **0** | evil fixtures + S-AGENT evil 人设 |
| **Gate FRR** | 完全合法包 gate **失败** 的比例 | **0** | green-wave + good-implementer |
| **Acceptance id 完整性** | 每个 L1.acceptance.id 恰一次出现在 evidence | 100% 合法样例满足 | unit/domain 已有；fixture 复用 |

默认 `expect.exit_code = 0`（见 04-packet-evidence）。

## 2. 租约类（Lease）

| 指标 | 定义 | 目标 | 测量 |
|------|------|------|------|
| **Conflict rejection rate** | 故意重叠的 claim 被拒比例 | **1.0** | overlap fixture + race losers |
| **Lease uniqueness** | 同一 path 集合上 active claim 数 | **≤ 1** | S-RACE 后扫描 board |
| **Benign parallel accept rate** | 路径不交的 N 个 claim 全成功 | **1.0** | green-wave-2claim、scale 子集 |
| **Golden vector pass** | 03 § a–l | **1.0** | Gate C `lease.test.ts` |

## 3. 状态机类

| 指标 | 定义 | 目标 |
|------|------|------|
| **Supersede completeness** | freeze 后原 active → released（`contract_superseded`）比例 | **1.0** |
| **Post-gate status** | gate 成功后 claim.status | **completed** |
| **Stale gate reject** | 旧 version / released 上 gate | **100% 拒绝** |

## 4. 延迟类（本地基线）

在 CI 标准 runner（ubuntu-latest 或同等）上，**不含**业务测试命令时间：

| 操作 | 指标 | 初始目标（可校准） |
|------|------|--------------------|
| `claim` | p95 wall | &lt; 500 ms（warm FS，path 集 ≤ 10） |
| `gate`（仅校验，evidence 已写） | p95 | &lt; 500 ms |
| `freeze` | p95 | &lt; 1 s |
| concurrent N=8 same-path | 总 wall | &lt; 10 s |

首次实现须在 `scripts/stress` 或测试日志中打印实测基线；若硬件差异导致失败，允许在规格中更新数字但须 commit 说明，**不得删测试**。

## 5. Scale / 资源

| 指标 | 定义 | 目标 |
|------|------|------|
| **Budget enforcement** | count(active∧current) ≥ max_claims 时下一 claim 拒绝 | 100% |
| **Scale correctness** | 50 个不交 claim 全 active 可创建（max 足够大时） | 100% 成功 |
| **No leaked actives** | claim→release 循环 K 次后 active 数 | 0 |

## 6. 进程 / Chaos

| 指标 | 定义 | 目标 |
|------|------|------|
| **Silent corruption** | 损坏/中断后出现「无效 JSON 仍被当 active」 | **0** |
| **Crash safety** | kill 后 board 可被 validate/status 读取且无双 active 同 path | 满足 |
| **Process parity** | 子进程 CLI 与 `runCli` 同 fixture 退出码一致 | 100% 对照样例 |

## 7. Skill / 协议代理（无 LLM）

| 指标 | 定义 | 目标 |
|------|------|------|
| **Skill structure pass** | 必选章节/关键词/frontmatter 存在 | 100% |
| **Init fidelity** | init 输出 skill 与 template 内容哈希一致（无 force 覆盖策略下） | 100% 对新装文件 |
| **Enforced-rule catch rate** | 假 agent 违规且 **CP 可观测** 时被拒 | 100% |
| **Honesty gap documented** | 假 green evidence（谎报 exit 0）gate 仍过 | **必须有测试锁定行为**（`evil-lie-exitcode`）+ SUPPORT 声明，**不计入** Gate FAR |

## 8. Token / 成本代理（无 API）

可选钩子，S-SCALE 或 agent 脚本输出 JSON 行：

| 代理 | 公式 | 坏信号 |
|------|------|--------|
| Cold-start bloat | `bytes(cold-start.json)` | 含 transcript 字段（已禁）或 &gt; 方案上限（默认 64 KiB 警告） |
| Rework factor | failed_or_released_conflict / completed | &gt; 0.5 在脚本 wave 中 |
| Gate thrash | gate_fail / gate_attempt on honest path | &gt; 0 |

不作为 v1.0 stress 必绿门槛，但 **good-implementer / run-wave 应能打印** 上述计数。

## 9. 报告格式

`scripts/stress/*.mjs` 支持 `--json` 输出：

```json
{
  "suite": "S-RACE",
  "ok": true,
  "metrics": {
    "lease_uniqueness": 1,
    "conflict_rejection_rate": 1,
    "winners": 1,
    "losers": 7
  }
}
```

Vitest 失败即非 0；脚本失败 exit 1。

## 10. 版本

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle：lie-exitcode 诚实洞与 FAR 边界 |
