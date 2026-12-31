---
name: ui-acceptance-report
description: 可视化验收页面操作，支持 Playwright 实时高亮、暂停、单步、继续，按业务状态和角色交接检查前后截图，生成带红框的离线 HTML。支持资产管理 MCP 业务回归用例和手册联动，也适用于 Web、H5 或小程序界面。
---

# 界面验收 HTML

## 实时界面验收

用户要看实际操作或验收业务流程时，默认用有窗口的 Playwright，启动前告诉用户可以在页面控制条点「暂停」「单步」「继续」。按项目依赖启动 Chromium，调用 [runFlow](scripts/live.cjs) 控制并截图。已有无头脚本要把动作接入 runFlow，单独打开浏览器或放慢速度无法暂停。用户指定其他工具时尊重选择，缺少实时控制要先说明。只整理已有图片、只跑接口或用户要求后台时无需开窗口。

先对照需求、业务手册和实际页面写操作计划，明确起点、终点、对象以及各角色。每个关键动作单独记录，包含入口和操作后的实际状态。尤其保留选中对象、二次确认、保存回显、下一角色待办、审批后的回查与最终落点。跨页或换角色写明从哪个入口凭哪个编号找到下一条记录。拆单时列出父单、子单、SN 和新编号的对应关系。直接跳转、注入身份、接口准备、仅后台核验都要在发生处说明，缺失的用户路径单列未覆盖。异常与对照路径另起流程。

从项目的 frontend 目录运行以下本地演示只适用于用户要体验控制条或验证技能。正式验收按 [示例](scripts/demo.cjs) 的 plan 和 [合同取证脚本](scripts/contract-card.spec.ts) 接入真实页面与断言，不得拿演示图充当业务证据。

```sh
node ~/.agents/skills/ui-acceptance-report/scripts/demo.cjs "../../reports/验收演示-$(date +%Y%m%d-%H%M%S)" --paused
```

- 在可信的隔离环境中用 `chromium.launch({headless:false})`。用项目依赖加载 Playwright，给操作和断言合理超时，Playwright Test 的交互取证单独关闭整场超时。每个独立流程使用新页面和新目录。
- `await runFlow({dir,title,key,plan,notes,paused:false})`。key 为可展示的关联标识。plan 中逐项填写 role、title、from、to、target 和 check 两个 Locator、verify 异步断言。verify 通过后返回实测文字。ready 只做操作前只读核对，可能多次执行。切角色时提供 handoff 和 ready 验证同一单号或 SN，优先独立浏览器上下文。需要时补 action、mask(page) 返回敏感区域 Locator 数组。默认仅遮挡密码框，其他敏感字段须主动指定。
- 默认点 target。输入、选项、按键等用 `perform: loc => loc.fill(...)` 等替代一次动作。每项只做一个动作。对话框的打开、确认和下一次操作分开。预先绑定下载或弹窗事件，另验文件内容和原生窗口，无法用本脚本截图的部分按下文补证。等待可见结果和业务断言，勿靠固定延迟判断通过。
- 暂停拦住下一次派发，已发出的动作仍会完成。单步执行一次并核对结果。用户暂停后保留进程并等其继续，勿自点继续或因等待而重跑。操作失败时保留 manifest 和已拍图片，核清实际落库状态，避免重复提交。
- 用 `python3 ~/.agents/skills/ui-acceptance-report/scripts/build_report.py "$OUT/manifest.json" "$OUT/report.html" --require-flow` 检查计划、顺序、状态衔接、换角色说明、成对截图、实测结果及标框。生成后逐项比对原始需求与图片，程序只能核对已声明计划，不能识别计划本身的遗漏。缺证据时指出断在哪一步。

### 调速、内置浏览器和 Excel

- 控制条可直接调为 0.25×、0.5×、1×、1.5×、2× 或 4×。只改变动作前后观看时间，断言和请求超时保持不变。多段验收传入同一个 `controls` 对象保留用户的暂停和速度设置。换段时先确认上一段末态。
- 用户要在 Codex 内置浏览器操作，可直接打开隔离页面，用内置浏览器工具实点并用 filechooser 选择测试表。内置浏览器和独立 Chromium 的会话不同，避免在两边重复提交。需要在内置浏览器控制连续自动取证时，只对不含隐私的合成环境，用 [本机控制页](scripts/live-panel.cjs)。`const panel=await openPanel({title,paused:false,speed:1})`，打印 panel.url 后在可见内置标签打开。Chromium 可后台运行。每段调用 `panel.setTitle(title)` 并把 `controls:panel.controls` 传给 runFlow。顶部控制可操作，图内是实际页面直播。不得把直播地址写入报告。结束后 `panel.close()` 并关闭测试会话。控制页实时预览仅默认遮挡密码框。
- 先清点页面上的文件操作。业务范围内有 Excel 导入时，要实际选 .xlsx。覆盖正常表和有代表性的错误表，核对导入前后数量、重复与未知行提示。若支持模板下载，使用实导的模板填表，保存导出、选文件、预览、确认导入、返回回查各步证据。若直接勾选则验证实际勾选明细。异常表先看失败原因和是否允许提交，禁止把预览当成写入成功。区分页面操作和脚本填测试数据，不将未测的菜单项计作通过。

## 资产管理项目的业务回归

用户要求按资管用例验收时，在可信的目标工作树检查版本、工作区状态、AGENTS.md 以及 deploy/test/mcp/README.md。优先使用仓库的 cap-regression 技能确认测试范围。无需另行注册服务，下面脚本通过项目入口启动本地 stdio MCP。仅在用户要求执行测试时运行。

```sh
python3 ~/.agents/skills/ui-acceptance-report/scripts/cap_report.py PRJ-THUMB-001 --repo "$PWD" --out "../reports/PRJ-THUMB-001-$(date +%Y%m%d-%H%M%S)"
```

将示例编号换成用户要求的用例。若 MCP 虚拟环境不在仓库或其上一级的 .mcp-venv，传入 --mcp-python 指向对应 Python。安装在其他位置时按本文件实际目录定位 scripts。后端用例依赖 backend/venv 或 CAP_MCP_BACKEND_PYTHON。仅在隔离数据环境运行。输出目录必须为新目录。

脚本按 --case 查映射并读取业务手册正文，再用 --run 执行完整用例。检查 result.json、业务用例.md 与实际断言。无浏览器截图时仅提供结果，不能据此宣称界面通过。MCP 本身独立运行，无实时控制。PRJ-THUMB-001 通过后自动按上面的实时方式复用项目夹具补拍，--view paused 从暂停开始，--view headless 用于后台。其他用例的结束截图只标为回归快照。用户要验收流程时另按上文编写并运行该用例的可视化计划，不能只交结束图。失败时保留证据并明确指出未覆盖范围。报告仅本地交付，外发需另获授权。

## 截图与核对

1. 用用户指定或当前可用的浏览器工具，在授权环境和角色下走实际页面。核对测试数据和环境。使用夹具或只能验到某一步时，在报告里写清实际覆盖范围。
2. 按用户复验的顺序截图。点击前截到按钮，点击后截到打开的页面、弹窗或结果，尤其是预览、下载、打印这类容易漏掉的界面。对原生系统窗口使用能捕获该窗口的工具。只有实际看见内容时才记录显示通过。
3. 获取点击目标在**该截图像素坐标系**下的矩形。Playwright 可在目标滚入视口后用 `boundingBox()`，随后以 `scale: 'css'` 截同一视口。裁剪时减去裁剪原点。使用高 DPI 截图时按截图实际比例换算。结果页可以只有截图，点击步骤要为目标填红框。
4. 截图限定在验收所需范围，账号密码、令牌和无关个人信息在嵌入报告前遮挡或裁掉。报告产物和原始截图放在临时目录或用户指定的验收目录。

## 兼容已有截图与手工清单

用 [HTML 生成器](scripts/build_report.py)。依赖 Python 3 和 Pillow。清单是按操作顺序排列的 JSON，图片路径相对于清单，框坐标以图片左上角为原点。

**报告模板固定使用 [assets/report.html](assets/report.html) 的纸感版**（米色纸底、衬线大标题、步骤卡片、带编号的红色标记框、点击放大弹窗、打印样式）。不要另建模板或退回旧版；要调整样式就直接改这个模板，并同步验证生成器输出。

清单字段：

- `title` 必填；`tag` + `tag_url` 可选，渲染为页头小标签（如 `"tag": "GitLab Issue #93"` 配对应链接）。
- `lead`：开头说明，字符串或数组。
- `facts`：键值对数组（`label` / `value`），如环境、账号、单号。
- `sections`：按阶段分组 `{ "id", "title", "steps": [...] }`，每个 section 渲染成带目录锚点的分组；不写 `sections`、直接用顶层 `steps` 的旧格式仍然兼容。
- 每个 step：`title`、`action`、`image` 必填；`result` 记录实际看到的结果（渲染为灰色 outcome）；`alt`、`id` 可选。
- `boxes`：红框数组，`{x, y, width, height}`；可选 `kind`（`click` 实线，默认 / `check` 虚线）和 `label`（写进图注，如「账号」「登录」）。编号按顺序自动生成。
- `notes`：环境、夹具或未覆盖范围，渲染为页尾「验证范围」。

```json
{
  "title": "客户报价单 PDF 验收",
  "tag": "GitLab Issue #92",
  "tag_url": "https://gitlab.do.top/dosh-group/do-new/-/work_items/92",
  "lead": "客户角色在本地演示环境，从订单详情进入报价单。",
  "facts": [
    {"label": "操作账号", "value": "demo_customer_1"},
    {"label": "验收单号", "value": "QA92-001"}
  ],
  "sections": [
    {
      "id": "quote",
      "title": "打开报价单",
      "steps": [
        {
          "title": "打开报价单",
          "action": "点红框中的「查看报价单 PDF」。",
          "result": "PDF 预览打开，显示 V2 和 ¥8,400.00。",
          "image": "01-报价入口.png",
          "boxes": [
            {"x": 265, "y": 345, "width": 113, "height": 36, "label": "查看报价单 PDF"}
          ]
        }
      ]
    },
    {
      "id": "check",
      "title": "核对 PDF",
      "steps": [
        {
          "title": "检查版本与总价",
          "action": "核对打开后的 PDF。",
          "result": "版本 V2，总价 ¥8,400.00。",
          "image": "02-PDF预览.png",
          "boxes": [
            {"x": 120, "y": 88, "width": 180, "height": 28, "kind": "check", "label": "版本号"},
            {"x": 600, "y": 700, "width": 220, "height": 34, "kind": "check", "label": "总价"}
          ]
        }
      ]
    }
  ],
  "notes": ["本地演示环境，客户角色；未覆盖真实打印机。"]
}
```

```bash
python3 ~/.agents/skills/ui-acceptance-report/scripts/build_report.py \
  /tmp/acceptance/manifest.json /tmp/acceptance/report.html
```

脚本把 WebP 截图、样式和放大交互嵌入 HTML，并校验红框在图内。要遵守附件大小上限时传 `--max-kib` 预检，可用 `--quality` 调整压缩率。压缩后仍需看清目标按钮和关键字段。

## 交付检查

用浏览器实际打开生成的 HTML，核对截图数量、操作文字、红框和点击后的界面。试一次放大和还原，页面应保持模板的纸色底且红框随截图缩放。向用户给出 HTML 链接和验收范围。

已获授权上传时，把 HTML 作为对应 GitLab MR 描述中的验收附件。先核对 MR 与测试功能对应，再验证附件能下载。项目业务提交与生成的验收产物分别交付。
