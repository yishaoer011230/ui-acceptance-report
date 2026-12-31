"""Run a catalog case via the local MCP server and build a portable acceptance report."""
import argparse
import datetime
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent


def save(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def replay(ui, out, view):
    # Use a separate, ignored test directory. No change to the tracked suite or its pass count.
    with TemporaryDirectory(dir=ui / "e2e/.output") as folder:
        tmp = Path(folder)
        shutil.copyfile(HERE / "contract-card.spec.ts", tmp / "contract-card.spec.ts")
        shutil.copyfile(HERE / "live.cjs", tmp / "live.cjs")
        (tmp / "config.ts").write_text(
            'import config from "../../regression/playwright.config";\n'
            'export default {...config, testDir: ".", testMatch: "*.spec.ts", '
            'timeout: 0, use: {...config.use, actionTimeout: 10000, navigationTimeout: 30000, '
            'headless: process.env.CAP_VIEW === "headless", screenshot: "off"}, '
            'outputDir: "./results", reporter: "line"};\n', encoding="utf-8")
        subprocess.run(["node", "node_modules/@playwright/test/cli.js", "test", "-c", str(tmp / "config.ts")],
                       check=True, cwd=ui, env={**os.environ, "VITE_USE_MOCK": "false", "CAP_EVIDENCE_DIR": str(out), "CAP_VIEW": view})
    return json.loads((out / "manifest.json").read_text(encoding="utf-8"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case_id")
    parser.add_argument("--repo", type=Path, default=Path.cwd())
    parser.add_argument("--out", type=Path, required=True, help="new directory for this run")
    parser.add_argument("--mcp-python", type=Path, help="Python interpreter with MCP dependencies")
    parser.add_argument("--view", choices=("live", "paused", "headless"), default="live",
                        help="逐步补拍时的窗口模式，原 MCP 回归独立运行")
    args = parser.parse_args()
    root, out = args.repo.resolve(), args.out.resolve()
    case_id = args.case_id
    runner = root / "deploy/test/mcp/run_mcp.py"
    if not runner.is_file() or not re.fullmatch(r"[A-Z0-9_-]+", case_id):
        raise SystemExit("请指定资管仓库和正式用例编号。")
    # Preserve the venv interpreter path, even when it is a symlink.
    rel = ".mcp-venv/Scripts/python.exe" if os.name == "nt" else ".mcp-venv/bin/python"
    python = args.mcp_python or next((p / rel for p in (root, root.parent) if (p / rel).exists()), Path(sys.executable))
    cmd = [str(python.absolute()), str(runner)]
    item = json.loads(subprocess.check_output(cmd + ["--case", case_id], cwd=root, encoding="utf-8"))["cases"][0]
    doc, anchor = item["document"].split("#")
    manual = (root / doc).resolve()
    if not manual.is_relative_to(root) or item["id"] != case_id or anchor != case_id.lower():
        raise SystemExit("业务手册映射不一致。")
    body = manual.read_text(encoding="utf-8")
    section = re.search(r"^## +" + re.escape(case_id) + r"[ \t]*\n(.*?)(?=^## |\Z)", body, re.M | re.S)
    if not section:
        raise SystemExit("未找到业务手册正文。")
    index = manual.with_name("README.md").read_text(encoding="utf-8")
    summary = next((line.split("|")[2].strip() for line in index.splitlines()
                    if line.startswith("| [" + case_id + "]") and line.count("|") >= 3), case_id)
    out.mkdir(parents=True, exist_ok=False)
    save(out / "case.json", item)
    (out / "业务用例.md").write_text(section.group().strip() + "\n", encoding="utf-8")
    run = subprocess.run(cmd + ["--run", case_id], cwd=root, stdout=subprocess.PIPE, encoding="utf-8")
    if not run.stdout.strip():
        raise SystemExit("MCP 未返回结果，检查上方错误。")
    result = json.loads(run.stdout)
    if result["id"] != case_id or result["environment"] != "local":
        raise SystemExit("返回的用例或环境不匹配。")
    passed, skipped = result["passed"], result["skipped"]
    ok = run.returncode == result["exit_code"] == skipped == 0 and passed > 0
    status = "通过" if ok else "未通过"
    revision = result["revision"]
    print(f"{case_id} · {revision[:8]} · {status}（通过 {passed} 项，跳过 {skipped} 项）", flush=True)
    pictures = []
    for n, path in enumerate(result["screenshots"], 1):
        src = Path(path).resolve()
        if not src.is_relative_to(root / "frontend/e2e/.output") or src.suffix != ".png":
            raise SystemExit("截图不在隔离回归目录。")
        name = f"mcp-{n:02d}.png"
        shutil.copyfile(src, out / name)
        pictures.append(name)
    log = re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", result["output"])
    log = re.sub(r"JUNIT report written to .*", "JUNIT report written", log)
    save(out / "result.json", {**result, "screenshots": pictures, "output": log.replace(str(root), ".").replace(str(Path.home()), "~")})
    expects_ui = any(t.endswith(".regression.ts") for t in item["tests"])
    if not pictures:
        print("没有可用的界面截图。仅保留业务手册和 MCP 结果。")
        return int(not ok or expects_ui)
    captured = None
    title = "回归结束截图（未逐步验收）"
    lead = "业务预期为「" + summary + "」。"
    notes = ["业务手册 · " + item["document"], "本地模拟接口与合成数据，未访问线上系统。"]
    steps = [dict(title=f"浏览器结果 {i}", action="核对用例结束时的页面。", image=name)
             for i, name in enumerate(pictures, 1)]
    if ok and case_id == "PRJ-THUMB-001" and set(item["tests"]) == {
        "frontend/e2e/regression/cards.regression.ts",
        "frontend/src/views/projects/contracts/ContractLedgerCards.test.ts",
    }:
        print("正在复用本地合同夹具逐步取证 · " + args.view, flush=True)
        captured = replay(root / "frontend", out, args.view)
        title = "合同卡片缩略图验收"
        lead = "点击缩略图后，卡片发出的详情事件指向同一份合同「5090 租用」。"
        notes = [
            "业务预期 · " + summary + "。",
            "浏览器 · 复用同一隔离场景补拍点击前后画面，补拍不计入 MCP 通过数。卡片下方为测试输出，未进入真实详情页。",
            "组件 · 同次执行 ContractLedgerCards.test.ts。浏览器只点击模拟图片，未逐项复现组件测试中的文件类型。",
            "未覆盖 · 真实附件服务、PDF 实际渲染及线上数据。", notes[0]]
    if not captured:
        lead = ["当前仅有回归结束画面，操作过程和业务交接未核实。", lead]
        print(lead[0], flush=True)
    manifest = dict(captured or {"steps": steps}, title=title, tag="资产管理  /  " + case_id, lead=lead, notes=notes, facts=[
        dict(label="回归结果", value=(f"{passed} 项通过 · 0 项跳过" if ok else f"未通过 · 通过 {passed} 项，跳过 {skipped} 项")),
        dict(label="环境", value="本地模拟"), dict(label="版本", value=revision[:8]),
        dict(label="时间", value=datetime.datetime.now().astimezone().strftime("%Y-%m-%d %H:%M %z"))])
    save(out / "manifest.json", manifest)
    subprocess.run([sys.executable, str(HERE / "build_report.py"), str(out / "manifest.json"),
                    str(out / "report.html"), "--quality", "94"], check=True)
    return int(not ok)


if __name__ == "__main__":
    sys.exit(main())
