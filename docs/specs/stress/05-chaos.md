# Chaos Board / FS — Spec v1.1

---

## 摘要

向黑板注入损坏与中断，验证控制面 **fail-loud、无静默双租约、无未定义崩溃**。

## 1. 原则

- 不引入真实电源故障硬件  
- 用文件系统操作模拟：截断、删除、非法 JSON、权限（若 OS 允许）  
- 期望：命令以非 0 退出 + 稳定 error code 或可解析错误；**进程不 uncaughtException 退出无码**

## 2. 场景清单

### S-CHAOS-1：截断 claim JSON

1. 合法 freeze + claim → active  
2. 将 claim 文件截断为 `{ "id":`  
3. `homer status` / `homer claim`（另 path）/ `homer validate`  

期望：

- 不抛未捕获异常到顶层（测试 spawn 可完成）  
- validate 或 status 报告问题；新 claim 不因损坏条目误判冲突逻辑崩溃  
- 损坏 claim **不得**计为有效 active 参与 lease（跳过或报错；锁定：**跳过无效文件并在 validate 失败**）

### S-CHAOS-2：删除 current.json

1. freeze 后删除 `contracts/current.json`  
2. `claim`  

期望：exit **4**，JSON `code` **`UNFROZEN`**（与 `createClaim` 在 missing `contracts/current.json` 时一致）。
**不**新增 `CURRENT_MISSING`，除非同步修订 `05-cli` 错误码表与实现 enum。

### S-CHAOS-3：claim 文件消失于 gate 前

1. claim + 写 return  
2. 删除 claim 文件  
3. gate --claim id  

期望：`CLAIM_NOT_FOUND`，exit 1。

### S-CHAOS-4：kill 模拟（尽力）

在 `atomicWrite` 路径上：

- 写 temp 后、rename 前无法轻易注入；  
- 规范要求：claim 枚举 **仅**处理 `claims/*.json` 且非隐藏临时名；
  忽略 `.homer-tmp-*`、`*.tmp`、无扩展名垃圾；正式 claim 文件在 rename 语义下要么旧完整 JSON 要么新完整 JSON。

测试：写入 `claims/foo.json.tmp` 与/或 `claims/.homer-tmp-junk` 含垃圾 → `status` 不崩溃；
active 列表不含 `foo`；`validate` 可不报 tmp（因非 `*.json`）。

### S-CHAOS-5：evidence 目录缺失

claim active，无 `evidence/<id>/` → gate → `EVIDENCE_MISSING`。

## 3. 实现位置

- `tests/stress/chaos-board.test.ts`  
- 可复用 domain API 或 spawn CLI（至少一种；推荐 spawn 测 status 稳定性）

## 4. 指标

silent_corruption = 0；见 01-metrics。

## 5. 验收

- [ ] S-CHAOS-1..5 均有自动化用例  
- [ ] 无 flaky sleep 依赖（禁止 `setTimeout` 作为同步手段超过 0ms 除非文档化）  

## 6. 不在范围

- 磁盘满  
- 杀毒软件锁文件  
- Windows 特有 Mandatory Locking 全矩阵  

## 7. 版本

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle：UNFROZEN only；tmp 命名对齐实现 |
