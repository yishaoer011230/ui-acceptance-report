// Run from an ignored directory under frontend/e2e/.output with the project's fixture.
import { test, expect } from "../../regression/fixture";
const { runFlow } = require("./live.cjs");

test("合同缩略图点击前后取证", async ({ page, open }) => {
  const card = page.getByTestId("ledger-card");
  const result = page.locator("output");
  await open("cards");
  await expect(card).toHaveCount(1);
  await expect(card.getByRole("img", {name: "样件.png"})).toHaveJSProperty("naturalWidth", 1);
  await expect(result).toHaveText("");
  await expect(card.locator(".nm")).toHaveText("5090 租用");
  await runFlow({
    dir: process.env.CAP_EVIDENCE_DIR, title: "合同卡片缩略图验收", key: "5090 租用",
    live: process.env.CAP_VIEW !== "headless", paused: process.env.CAP_VIEW === "paused",
    plan: [{
      title: "点击合同缩略图", role: "台账查看人（模拟）", from: "卡片图片已加载", to: "详情事件返回合同名",
      action: "点击「5090 租用」卡片左上角的模拟附件缩略图。", target: card.locator(".k-ico"), check: result,
      verify: async () => {
        await expect(result).toHaveText("5090 租用");
        return "卡片下方显示「5090 租用」，与点击的合同一致。这里只验证组件事件。";
      },
    }],
  });
});
