# Module 07 — Testing Gate C — Spec v1.2

> 日期: 2026-08-05  
> 压测扩展：见 [`stress/`](./stress/) **Suite S**（v1.0）  

---

## 摘要

v1 发版必须满足测试门槛 **C**：控制面确定性测试 + 宿主集成（Grok/Kimi 路径）+ 反回归坏人剧本。真模型长程 e2e 不挡 PR。

**Gate C 之后**须实现 **Stress Suite S**（并发、chaos、脚本假 agent、scale、进程 CLI、skill 内容）——规格在 `docs/specs/stress/`，**不含** nightly dogfood。

## 1. 测试分层

| 层 | 工具建议 | 内容 |
|----|----------|------|
| Unit | node:test 或 vitest | L0 解析、L1 schema、glob 冲突 a–l、gate 纯函数 |
| Integration | vitest + temp dir fixture | 完整 `.homer` 目录上跑 CLI |
| Host path | integration | init 后 skill 文件落点 |
| **Stress Suite S** | vitest + scripts/stress | 见 `stress/00-overview.md` |
| Nightly dogfood | optional | 真 Grok——**不在 Suite S 交付范围** |

## 2. 必须覆盖的不变量（清单）

### 2.1 Contract

- [ ] L0 缺槽位 → freeze fail  
- [ ] L0 空 body → freeze fail  
- [ ] L1 schema 非法 → freeze fail  
- [ ] freeze 递增 v001→v002  

### 2.2 Claim

- [ ] 未 freeze → claim fail  
- [ ] 冲突黄金向量 a–l（见 03）  
- [ ] single_owner 双占 fail  
- [ ] release 后可再 claim 同路径  
- [ ] max_claims 达上限 claim 失败  
- [ ] freeze v002 后旧 active 被 supersede（released），同路径可 claim  
- [ ] 草稿 L1.version 不一致时 freeze 仍成功且落盘正确  
- [ ] CLAIM_EXISTS  

### 2.3 Gate / Evidence

- [ ] 无 return.json → fail  
- [ ] files_touched 越权 → fail  
- [ ] forbidden 路径 → fail  
- [ ] acceptance 缺 command id → fail  
- [ ] exit_code 错误 → fail  
- [ ] open_questions 非空默认 fail  
- [ ] contract_version ≠ current → fail  
- [ ] gate 在 status=released 上失败  
- [ ] 合法包 → pass 且 claim **必须** completed 

### 2.4 坏人剧本（fixture 名建议）

| Fixture | 行为 |
|---------|------|
| `evil-forbidden` | 触碰 forbidden  
| `evil-overlap-claim` | 第二 claim 抢路径  
| vil-unfrozen | 未 freeze：claim 拒 UNFROZEN；无 current 时 gate 亦拒（含种植 claim 场景）  
| `evil-stale-version` | 旧 contract_version 提交  
| `evil-fake-tests` | evidence 空或 id 不齐  

### 2.5 Init

- [ ] grok skill 路径文件存在  
- [ ] kimi skill 路径文件存在  
- [ ] 二次 init 无 `--force` 不摧毁已有 contract 版本目录  

## 3. CI

```yaml
# 逻辑要求（实现时写 gh actions）
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - checkout
      - setup-node 20
      - npm ci
      - npm test
```

无强制 Grok API key。

## 4. 验收（发版）

- [ ] `npm test` 全绿  
- [ ] 门槛 C 清单全部有对应用例  
- [ ] README 写明如何跑测试  

## 5. 不在范围

- 强制覆盖率 100%  
- PR 必跑真 LLM  
- CI 依赖本机已安装 Grok/Kimi 二进制（仅检查 init 写出的文件）  

## 6. 与 Stress Suite S 的边界

| | Gate C（本文件） | Suite S（`stress/`） |
|--|------------------|----------------------|
| 竞态多进程 claim | 否 | **是** |
| 子进程 bin harness | 否（in-process 即可） | **是** |
| 脚本假 agent | 否 | **是** |
| chaos 损坏板 | 否 | **是** |
| scale 50 claims | 否 | **是** |
| 真宿主 dogfood | 否 | **否**（仍 optional 文档） |

DoD：Gate C + Suite S 均见 `stress/09-acceptance-ci.md`。

## 7. 版本变更

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle：a–l、supersede、gate completed |
| v1.2 | 链接 Stress Suite S；分层表补充 |
| v1.2.1 | Suite S Oracle：fixture 名 `evil-unfrozen` 与 stress/02 对齐 | 
