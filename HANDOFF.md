# HANDOFF

写于 2027-01-01 23:08 (+08:00)。动手前先查 `git status --short`、`dsh plugin --profile desktop list`。

## Objective

把 dsh-poteto 完整适配为 DSH 原生插件（v0.2.3），并完善仓库门面、插件介绍与仓库链接。

## Status

- 已完成并提交推送（v0.2.3）：
  - DSH 适配主体：`lib/dsh-skills-build.js` 从上游 `skills/` 镜像生成 `dist/skills/`（60 skill，9 份覆盖模板，违禁 Cursor 词 fail-closed）；60 个 skill 全部 `modelInvocable: true` + `resourceBase`；主/子预设 `poteto`、`poteto-agent` 使用原生工具，`allowedAgentPresets: [poteto-agent]`，行同步由测试守护。
  - 打包与一键脚本：`scripts/pack-all.mjs`、`pack.cmd`、`npm run pack:all`（测试 → 构建 → 打包 → `--install`）；`build-package.mjs` 支持 `--dry-run` 不写盘与失败回滚；`lib/package-entries.js` 校验包条目。
  - 门面：`.gitignore` 完善；`locale/zh.json` / `locale/en.json` 精简插件介绍并配 `meta.detail`（中文指向新增 `README.zh.md`）；`package.json` / `plugin.json` 的 `homepage`、`repository` 指向 `https://github.com/ch96531/dsh-poteto`。
- 已装：desktop profile 已升级到 `dsh-poteto 0.2.3`；DSH Desktop 需重启/重载以刷新插件页元数据。
- 未做：重启后的 Desktop UI 手工会话验证；`/setup-pstack` 实跑；Windows Git Bash 下 `.sh` 脚本实跑。

## Validation

- `npm run pack:all -- --install` → 30/30 通过，`publish/dsh-poteto-0.2.3.tgz`（637 条目），desktop profile 安装成功。
- DSH `dsh-plugin-detail` 验证：`zh` 详情取 `README.zh.md`、`en` 取 `README.md`；`dshmarket` 仓库身份为 `ch96531/dsh-poteto`（「查看仓库↗」→ `https://github.com/ch96531/dsh-poteto`）。
- 上游镜像 `skills/`、`agents/`、`docs/guide` 保持 HEAD `d5cf3bd` 原样；`dist/`、`publish/`、`.workbuddy-ai/` 已 gitignore。

## Notes

- `~/.dsh/profiles/poteto-verify` 与 `poteto-e2e` 为历史验证 profile，未自动删除。
- `make-bot-ui` 在 DSH 上仅支持“已有外部 webhook URL + key”的本地页面/中继场景。
