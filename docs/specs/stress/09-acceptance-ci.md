# Stress Acceptance & CI — Spec v1.1

---

## 摘要

定义 Stress Suite S 的 npm 脚本、CI 作业与 Definition of Done。**不含** nightly dogfood job。

## 1. package.json scripts（必须新增）

```json
{
  "scripts": {
    "test": "vitest run",
    "test:gate-c": "vitest run tests/integration/gate-c.test.ts tests/domain tests/lease.test.ts tests/l0.test.ts tests/schema.test.ts tests/init.test.ts",
    "test:stress": "vitest run tests/stress tests/skill",
    "stress:cli": "node scripts/stress/cli-harness.mjs",
    "stress:wave": "node scripts/stress/run-wave.mjs",
    "stress:race": "node scripts/stress/concurrent-claim.mjs",
    "stress:agents": "vitest run tests/skill/adversarial-protocol.test.ts"
  }
}
```

说明：

- `npm test` **应包含** `tests/stress` 与 `tests/skill`（与现 vitest include `tests/**/*.test.ts` 一致，新文件自动纳入）。  
- `test:stress` 便于单独跑。  
- 脚本在缺少 args 时打印 help 并以 2 退出（cli-harness）。

## 2. CI（GitHub Actions）

### 2.1 现有 job `test`

保持：

```yaml
- run: npm ci
- run: npm test
- run: npm run build
```

因 `npm test` 含 stress，PR 自动跑 Suite S。

### 2.2 可选独立 job `stress`（推荐）

```yaml
stress:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4
      with: { node-version: "20", cache: npm }
    - run: npm ci
    - run: npm run build
    - run: npm run test:stress
    - run: npm run stress:wave -- --help || true
    - run: node scripts/stress/run-wave.mjs --tmp
    - run: node scripts/stress/concurrent-claim.mjs --tmp
```

`run-wave` / `concurrent-claim` 必须支持 `--tmp` 自建临时目录无需外部参数。

### 2.3 明确不设

- 需要 `GROK_API_KEY` / 真模型 的 job  
- dogfood nightly  

## 3. Definition of Done（Stress Suite S v1.0）

### 3.1 代码与测试

- [ ] `tests/helpers/{board,load-fixture,spawn-homer}.ts`（或等价）  
- [ ] `tests/fixtures/boards/*` 八套（见 02）  
- [ ] `tests/stress/process-cli.test.ts`  
- [ ] `tests/stress/concurrent-claim.test.ts`（S-RACE-1..3）  
- [ ] `tests/stress/chaos-board.test.ts`（S-CHAOS-1..5）  
- [ ] `tests/stress/scale-claims.test.ts`（S-SCALE-1..5）  
- [ ] `tests/skill/content.test.ts`  
- [ ] `tests/skill/adversarial-protocol.test.ts`  
- [ ] `scripts/stress/*` 与 README  

### 3.2 指标

- [ ] Gate FAR=0 on evil fixtures  
- [ ] Gate FRR=0 on green-wave / good-implementer  
- [ ] Lease uniqueness under N=8 race  
- [ ] S-RACE-2 不交并行全接受  

### 3.3 文档

- [ ] `SUPPORT.md` 增加「Stress Suite S」一节或链到 `docs/specs/stress/`  
- [ ] `docs/specs/README.md` 索引已更新  
- [ ] 诚实洞（未申报改契约 / 假 exit_code）写入 SUPPORT  

### 3.4 命令

```bash
npm test          # 全绿
npm run build     # 绿
npm run test:stress
npm run stress:race
npm run stress:wave
```

## 4. 失败策略

| 失败类型 | 处理 |
|----------|------|
| S-RACE-1 双 active | **修 createClaim 原子性**，不可删测 |
| CI 超时 scale | **不得**私自把 S-SCALE-2 的 N 从 50 降到 20。先加长 vitest timeout / 优化 IO；若仍失败，**同步** bump `07-scale` + `01-metrics` 版本并改目标后再降 N。 |
| Windows 路径 | 实现 normalize；CI 以 ubuntu 为准，本地 win 尽力 |

## 5. 与 Gate C 清单合并说明

Gate C（07）仍独立必测。Stress 不重复断言时可 import 同一 helper。  
07 §2.4 fixture **名** 与 stress/02 **目录 id** 对齐。

## 6. 不在范围

- nightly dogfood workflow  
- 发布 npm 前的人工 dogfood 签字（产品流程，非本 spec）  

## 7. 版本

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle：禁止私自降 scale N；与全量 PR 绿一致 |
