# Poteto（pstack for DSH）

poteto 风格的 agent 预设，完整适配 DeepSeek Harness（DSH）。核心习惯：简洁回复、按需并行派子代理、文字去 AI 腔、代码从简、验证优先。

## 包含什么

- **两套预设**：`poteto`（主会话）与 `poteto-agent`（子代理），使用 DSH 原生工具，不挂 PTC 工具注册表。
- **60 个技能**：从上游 [pstack](https://github.com/backnotprop/pstack) 镜像生成到 `dist/skills/`，全部对模型可见，覆盖工作流、验证、架构、写作与代码审查。
- **DSH 原生映射**：子代理 `description` / `prompt` / `agent_preset`；模型路由 `<provider>/<model> <effort>` 写入 `~/.agents/pstack-models.md`；多帧 zstd 会话日志读取。
- **构建校验**：生成时拒绝 Cursor 专属工具、字段、模型名与路径残留。

## 快速开始

1. 主会话选择 `poteto` 预设。
2. `/setup-pstack` 选择各角色模型与推理预算。
3. `/poteto-mode <任务>` 进入工作流，或直接用 `/how`、`/unslop`、`/swarm` 等技能。

## 安装与升级

```bash
npm run pack:all -- --install   # 测试 + 构建 + 打包 + 安装到 desktop profile
```

升级时先提升 `package.json` 版本号，再重新打包安装；DSH 对本地 `file:` 包没有界面内更新按钮。

## 来源与许可

基于 [backnotprop/pstack](https://github.com/backnotprop/pstack)（MIT，Copyright (c) 2026 Lauren Tan）；本适配仓库：<https://github.com/ch96531/dsh-poteto>。
