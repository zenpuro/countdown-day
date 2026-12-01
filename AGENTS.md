# Countdown Day

Obsidian 倒数日 / 纪念日插件（支持公历与农历，含闰月）。代码在本仓库原地开发。

## 常用命令

- `npm run lint` — ESLint（官方同款 `eslint-plugin-obsidianmd`），src 必须 **0 errors**；已知保留警告 `prefer-setting-definitions`
- `npm run build` — `tsc --noEmit` + esbuild production 打包出 `main.js`
- `npm test` — Vitest
- `npm run gen:lunar` — 重新生成农历数据表（改日期引擎时用到）

## 目录

- `src/` — `main.ts` + 各模块：`card-view` / `date-engine` / `embed-block` / `event-store` / `reminders` / `settings-i18n`
- `tests/` — 与 `src/` 同名的模块目录 + `mocks/`、`types/`、`styles.test.ts`
- `scripts/gen-lunar-table.mjs` — 农历表生成脚本
- `docs/` — 专项文档（见下方指针）

## 文档指针

- **发布与上架**（打 tag、GitHub Release notes 撰写、publish、社区目录同步）：[docs/release-workflow.md](docs/release-workflow.md)。任何发版 / 上架动作前必须先读该文档，且按计划执行前先向用户确认。

## 约定

- 版本号需同步三处：`manifest.json` / `package.json` / `versions.json`
- git tag 与 `manifest.json` 的 `version` 完全一致，**不带 `v` 前缀**
- 临时产物写到仓库外的临时目录，任务结束后清理
