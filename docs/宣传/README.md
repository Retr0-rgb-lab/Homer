# Homer 小红书宣传图

## 成品（直接发帖）

| 顺序 | 文件 | 主题 |
|------|------|------|
| 1 | `01-介绍.png` | 定位与 Jointer 内核 |
| 2 | `02-痛点.png` | 多智能体写代码的六大坑 |
| 3 | `03-架构.png` | freeze · claim · gate |
| 4 | `04-进化.png` | Homer-meta 派发进化 |
| 5 | `05-对比.png` | 与常见开源编排对照 |
| 6 | `06-总结.png` | 收束 + 安装 |

- **尺寸**：1080×1440（3:4），导出为 **2×** 清晰度（实际约 2160×2880 PNG，平台会压）
- **风格**：古希腊荷马史诗油画 + 羊皮纸信息卡

## 源文件

- `slides/*.html` + `shared.css` — 可改文案后重导出
- `assets/bg-*.jpg` — 油画背景
- `export-png.mjs` — Playwright 截图脚本

```bash
# 在仓库根目录
node docs/宣传/export-png.mjs
```

## 文案事实来源

见 `product-facts.md`（对齐 README / 知识库，未编造宿主能力与假分数）。
