# HANDOFF

写于 2027-01-01 21:32 (+08:00)。快照可能已经移动：动手前先重查包内文件与 desktop profile（`dsh plugin --profile desktop list`）。本目录不是 git 仓库，没有 sha 可引用。

## Objective

把 dsh-poteto 做成可用的 DSH 预设：poteto-mode 的行为指令与 skills 逐字接入，并让子代理能以 poteto-agent 人设启动。

## Status

- 已落地（工作区）：`poteto` 预设（persona 逐字取自上游 poteto-mode 的 Non-negotiables / Autonomy / Subagents / Writing the reply 与 worker.md）；DSH 映射段经 `poteto-mapping.mjs` 运行时注入，`{{SKILLS_DIR}}` 解析为真实路径；60 个 pstack skill 经 `poteto-skills.mjs` 注册。
- 已落地（工作区）：第二个预设 `poteto-agent`（persona 取自 `agents/poteto-agent.md`，order 8）；`poteto` 的 `tool-subagent` 行设 `allowedAgentPresets: [poteto-agent]`，子代理可传 `agent_preset: poteto-agent`。
- 已打包：`publish/dsh-poteto-0.1.0.tgz`（683 条目）。用户已在桌面端装上旧版并确认新会话可见。
- 明确未做：新 `poteto-agent` 版本未在桌面端重装验证；`comment-sicko` 未挂载为可调用预设；没有 git 历史，无法做 release 或 tag。

## Next action

在桌面端重新装 `publish/dsh-poteto-0.1.0.tgz`，新开会话让模型派一个子代理，确认它带 `agent_preset: poteto-agent`，且子代理先读 `poteto-mode/SKILL.md`。

## Files changed

- 预设：`presets/poteto/`（agent.cordis.yml、persona.md、dsh-mapping.md、poteto-mapping.mjs、poteto-skills.mjs、preset.yml）
- 预设：`presets/poteto-agent/`（agent.cordis.yml、persona.md、preset.yml）
- 宿主：`lib/index.js`（同时声明两份预设）
- 测试：`tests/apply.test.mjs`、`tests/poteto.test.mjs`、`tests/index.js`
- 打包：`scripts/build-package.mjs`、`scripts/pack.mjs`、`package.json`、`publish/`

## Validation

- `node --test tests/` → 9/9 通过（最近一次在 poteto-agent 改动之后）。
- `scripts/build-package.mjs` → 写出 `publish/dsh-poteto-0.1.0.tgz`（683 条目），tar 列表确认含 `presets/poteto-agent/` 三个文件，无 `.staging-*` 残留。
- 两份预设经 `readPresetDefinition` 解析：poteto 19 行，poteto-agent 18 行，persona 内容正确。
- 未运行：宿主内端到端（派子代理、persona 是否进入 system prompt）。桌面端会话存储里未找到注入痕迹，原因未查清。

## Risks, blockers, open questions

- `agent_preset` 是否真的在桌面端生效，未实测。
- 子代理能否读到 `SKILL.md`，依赖它自己的 read 能力，未实测。
- 本目录无 git，改动无法用 sha 追溯；上游同步靠 `SYNC-LOG.md` 与 `MIRROR.md`。
- 打包脚本在 Windows 上 staging 目录偶尔删不掉，已加 try/catch 并手工清理过一次。

## Suggested skills

- `pstack`（任务路由）与 `setup-pstack`（模型设置）
- `octavia-handoff`（维护本文件）
- `writing-files-safely`（改 persona、映射等会被注入模型的文件时）
