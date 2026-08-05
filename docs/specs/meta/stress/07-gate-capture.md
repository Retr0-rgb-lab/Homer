# Suite MS — Gate Fail Capture — Spec v1.0

---

## 摘要

Homer **gate 失败不落盘**；meta 学习依赖 `--from-cli-json` / 显式 error-code。本模块压这条捕获链。

## 1. 事实锚点

- `src/gate.ts`：成功 → claim completed；失败 throw，claim 常仍 `active`  
- `return.json` **无** error_code 字段  
- 映射以 `src/meta/map-error.ts` 为准  
- Meta-C 已有 in-process from-cli-json；本模块 **must** 用 **真子进程** `homer gate --json` → 落盘 → `homer-meta record-outcome --from-cli-json`  

## 2. 场景

| ID | 步骤 | 期望 |
|----|------|------|
| MS-GATE-1 | 构造 acceptance 必败 return → `homer gate --json` 失败 → 落盘 JSON → `record-outcome --gate-result failed --from-cli-json` | outcome.error_code 匹配 Homer code；failure_class 启发式正确（ACCEPTANCE_* → acceptance） |
| MS-GATE-2 | from-cli-json 非法 JSON | HOMER_CLI_JSON_INVALID exit 2 |
| MS-GATE-3 | from-cli-json 缺 `code` | HOMER_CLI_JSON_INVALID exit 2 |
| MS-GATE-4 | active claim 无 gate-result 无 json | USAGE exit 2 |
| MS-GATE-5 | failed 无 error-code 无 json | USAGE exit 2 |
| MS-GATE-6 | PATH_NOT_ALLOWED 类 code → failure_class=path | 映射表见 meta `02` |
| MS-GATE-7 | completed claim from-homer → passed + recovery none | 默认映射 |
| MS-GATE-8 | open_questions 非空 outcome | 可供 R_OPEN_Q 规则触发（close 后） |

## 3. 禁止

- 测试中 **不要** 假设 gate 失败会改 claim.status=failed（除非产品将来改语义并升版本）  

## 4. 验收

- [ ] MS-GATE-1..5 must  
- [ ] 映射表单测或集成覆盖 path/acceptance/open_questions  
