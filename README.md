# UI 验收报告

在 Chromium 中展示即将操作的目标，支持暂停、单步、继续和六档调速。按业务动作保存操作前后截图、角色交接和实际结果，生成可离线查看的单文件 HTML。

## 安装

从 [Releases](https://github.com/yishaoer011230/ui-acceptance-report/releases/latest) 下载验收包，解压后将其中的 `ui-acceptance-report` 文件夹放到 `~/.agents/skills/`。也可以直接克隆到该目录。

```sh
gh repo clone yishaoer011230/ui-acceptance-report ~/.agents/skills/ui-acceptance-report
```

已有同名技能时先核对本机改动。若技能列表未更新，重启 Codex。

## 试用

在装有 Node.js、`@playwright/test` 和 Playwright Chromium 的项目前端目录执行。生成报告需要 Python 3、Pillow 和 WebP 支持。

```sh
node ~/.agents/skills/ui-acceptance-report/scripts/demo.cjs "../验收演示-$(date +%Y%m%d-%H%M%S)" --paused
```

点「单步」执行一次操作，点「继续」自动运行。暂停拦住下一次操作，已经发出的请求仍会完成。演示采用本地合成数据，不需要业务系统账号。

## 实际验收

在 Codex 中可以说「用 $ui-acceptance-report 验收签收和审批，先暂停，用同一单号跟到资产详情。检查 Excel 异常和正确导入，保存每步的前后截图。」

- 业务流程需按实际界面编写操作计划和断言，详见 [SKILL.md](SKILL.md)。Excel 验收需要对应业务页面和测试表。
- 需要在内置浏览器观看自动取证时，使用 [本机控制页](scripts/live-panel.cjs)。仅用于可展示的测试数据。顶部控制条操作实际 Chromium，直播画面仅供查看。
- 资管 MCP 回归需另备项目源码和测试环境。只有结束截图的用例需补拍业务操作。
- ZIP 中的 `实时演示报告.html` 可直接打开。说明中提到的历史合同验收报告未随包分发。
