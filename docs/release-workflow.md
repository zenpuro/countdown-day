# 发布流程与上架指引

本文档记录 Countdown Day 的版本发布、GitHub Release 撰写与 Obsidian 社区目录上架流程。

## 发布流程

### 首次发布（仓库当前无 git remote）

1. `gh repo create countdown-day --public --source=. --push`（用户执行，需 GitHub 账号）。
2. 仓库 Settings → Actions → General → Workflow permissions 选 **Read and write permissions**。
3. 质量门禁：`npm run lint && npm run build && npm test` 全绿后打 tag。
4. **tag 必须与 manifest version 完全一致，不带 v 前缀**：`git tag -a <x.y.z> -m "<x.y.z>"`，然后 `git push origin main --tags`。
5. push tag 后 release workflow 自动构建并创建 **draft release**（含 `main.js` / `manifest.json` / `styles.css` 与构建溯源 attestation）；draft notes 撰写与 publish 由 agent 按下文「后续版本」的同款规则执行。

### 后续版本

改代码 → 升三处版本（manifest.json / package.json / versions.json）→ 提交 → 打同名 tag → push → agent 撰写 draft notes 并 publish（见下）。

#### Release notes 撰写与 publish（agent 执行）

**执行前必须先向用户确认全部执行计划（包括 draft 内容），确认后方可写入 draft 并 publish。**

1. push tag 后 release workflow 自动构建 **draft release**：`gh run watch <run-id> --exit-status` 等待构建成功，`gh release view <x.y.z> --json assets` 校验三件套（`main.js` / `manifest.json` / `styles.css`）齐全。
2. 基于 `git log <上一tag>..<x.y.z>` 撰写**英文** release notes：简短导语 + `**Changed**` / `**Fixed**`（必要时 `**Added**`）分节，逐条对应实际提交内容，结尾附 `Full test suite (N tests) passes.`。
3. 写入 draft：`gh release edit <x.y.z> --notes-file <file>`（draft 在 publish 前显示 `untagged-*` 占位 URL 属正常）。
4. Publish：`gh release edit <x.y.z> --draft=false`，随后向用户展示发布链接。

- `npm run lint` 用官方同款 `eslint-plugin-obsidianmd`，必须保持 src **0 errors**；已知保留警告：`prefer-setting-definitions`（声明式设置 API 需 Obsidian 1.13+，待单独迁移）。
- 自动审核产生的错误**只能通过发布递增版本的新 release 清零**，覆盖重发同一版本无效。

## 提交上架

2025 年起提交入口为 [community.obsidian.md](https://community.obsidian.md)，不再向 obsidian-releases 仓库提 PR：

1. 用 Obsidian 账号登录 community.obsidian.md，并在个人资料**关联 GitHub 账号**（验证仓库归属）。
2. 首次上架：按 "Add a plugin or theme" 提交；目录读取**默认分支 HEAD 的 manifest.json**，提交前确保其准确且已推送。
3. 更新已上架插件：发布新 release 后，到 [account/plugins/countdown-day](https://community.obsidian.md/account/plugins/countdown-day) 选择 **Check for new releases**，目录随即拉取新版本并重新审核；页面提示已是最新时说明目录已同步，无需操作。
4. 自动审核有反馈时：修正仓库并**发布递增版本的新 release**，再执行第 3 步的 **Check for new releases**；错误未清零前插件无法在 Obsidian 内安装。
5. 宣传：发布后在论坛 Share & showcase 或 Discord `#updates`（需 developer 角色）。

> 安装原理：Obsidian 从 tag 与 manifest `version` 一致的 GitHub release 下载三件套，因此发布 release 是上架的必要条件。
