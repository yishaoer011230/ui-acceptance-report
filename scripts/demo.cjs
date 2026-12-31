// Offline demonstration. All rows and transitions exist only in these browser pages.
const {runFlow} = require('./live.cjs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {chromium,expect} = require(require.resolve('@playwright/test',{paths:[process.cwd()]}));

async function demo(dir,{headless=false,paused=false,delay,onReady}={}) {
  const browser = await chromium.launch({headless});
  try {
    const page = await browser.newPage({viewport:{width:1050,height:700},locale:'zh-CN'});
    const reviewer = await browser.newPage({viewport:{width:1050,height:700},locale:'zh-CN'});
    const key = 'RC-024';
    const html = `<!doctype html><html lang="zh"><meta charset="utf-8"><title>到货入库 · 离线演示</title>
      <style>
      *{box-sizing:border-box}body{margin:0;background:#f4f6f9;color:#152c40;font:16px/1.6 system-ui}
      header{background:#173447;color:white;padding:17px 6%;display:flex;justify-content:space-between}
      main{margin:56px auto;width:84%}h1{font-size:28px;margin:0 0 16px}
      article{background:white;padding:30px;border-radius:14px;border:1px solid #dfe5ed}
      .row{display:flex;justify-content:space-between;align-items:center}
      b{font:600 24px ui-monospace,monospace}em{background:#e0f5f0;color:#106051;font-style:normal;padding:5px 13px;border-radius:7px}
      dl{display:flex;gap:84px;margin:24px 0;padding:22px 0;border-block:1px solid #e9eef2}
      dt,small{color:#64768a;font-size:14px}dd{margin:6px 0 0;font-weight:600}
      button{background:#096b60;border:0;color:white;padding:11px 21px;border-radius:8px;font:600 16px system-ui}
      button:disabled{color:#596979;background:#eef2f6}
      </style><header>资产管理　 /　 本地流程演示<span></span></header>
      <main><h1></h1><article><div class="row"><b>RC-024</b><em></em></div>
      <dl><div><dt>设备 SN</dt><dd>DEMO-001</dd></div><div><dt>机柜位置</dt><dd>C1 · 1–8U</dd></div>
      <div><dt>实收数量</dt><dd>1 台</dd></div><div><dt>资产编号</dt><dd id="code">待分配</dd></div></dl>
      <div class="row"><small>模拟数据 · 无外部请求</small><button></button></div></article></main>
      <script>
      const el=s=>document.querySelector(s);
      const states=[
        ['签收员','到货入库','待签收','确认签收'],
        ['签收员','签收明细','已签收','提交审批'],
        ['资产专员','待我审批','待审批','通过并入库'],
        ['资产专员','审批记录','已入库','查看资产 A-024'],
        ['资产专员','资产详情','在库 · A-024','已打开']
      ];
      function render(n){
        const [role,title,status,label]=n===2 && window.role==='签收员'
          ? ['签收员','签收明细','待审批','已提交审批'] : states[n];
        el('header span').textContent=role;
        el('h1').textContent=title;
        el('em').textContent=status;
        el('#code').textContent=n>=3?'A-024':'待分配';
        const btn=el('button');btn.textContent=label;btn.disabled=n===4||role!==window.role||(n===2&&window.role==='签收员');
        btn.onclick=async()=>{btn.disabled=true;await window.advance(n)};
      }
      </script></html>`;
    let stage=0;
    for (const [p,role] of [[page,'签收员'],[reviewer,'资产专员']]) {
      await p.setContent(html);
      await p.exposeFunction('advance',async n=>{
        if (stage!==n || (n<2)!==(p===page)) throw Error('角色或顺序不符');
        stage++;
        await p.evaluate(n=>window.render(n),stage);
        if (stage===2) await reviewer.evaluate(n=>window.render(n),stage);
      });
      await p.evaluate(role=>{window.role=role;window.render(0)},role);
    }
    const steps=[
      ['确认签收','待签收','已签收'],
      ['提交审批','已签收','待审批'],
      ['通过并入库','待审批','已入库','签收员提交 RC-024，资产专员在待办中核对同一单号和设备 DEMO-001。'],
      ['查看资产 A-024','已入库','在库 · A-024','从审批记录点击新编号 A-024，在资产详情复核原设备 SN 和机柜位置。']
    ];
    const plan=steps.map(([title,from,to,handoff],i)=>{
      const p=i<2?page:reviewer;
      const check=p.locator('em');
      return {title,from,to,handoff,role:i<2?'签收员':'资产专员',target:p.getByRole('button',{name:title,exact:true}),check,
        ready:async()=>{
          await expect(p.locator('b')).toHaveText(key);
          await expect(p.locator('dd').first()).toHaveText('DEMO-001');
          await expect(check).toHaveText(from);
        },
        verify:async()=>{
          await expect(check).toHaveText(to);
          await expect(p.locator('b')).toHaveText(key);
          if(i>=2) await expect(p.locator('#code')).toHaveText('A-024');
          if(i===3) {
            await expect(p.locator('h1')).toHaveText('资产详情');
            await expect(p.locator('dd').first()).toHaveText('DEMO-001');
            await expect(p.locator('dd').nth(1)).toHaveText('C1 · 1–8U');
          }
          return key+' 显示「'+await check.innerText()+'」。'+(i===3?'设备 DEMO-001 与 C1 · 1–8U 均一致。':'');
        }};
    });
    const control=onReady?.(page,reviewer,()=>stage);
    const [manifest]=await Promise.all([runFlow({dir,title:'从到货签收到资产详情 · 离线演示',key,plan,paused,delay,
      notes:['本地交互演示，两个独立浏览器上下文共享模拟单据状态。未连接资管后台，未验证登录和权限。']}),control]);
    execFileSync(process.env.PYTHON || 'python3',[path.join(__dirname,'build_report.py'),
      path.join(dir,'manifest.json'),path.join(dir,'report.html'),'--require-flow'],{stdio:'inherit'});
    return manifest;
  } finally {await browser.close()}
}
module.exports={demo};
if(require.main===module) demo(path.resolve(process.argv[2]),{paused:process.argv.includes('--paused')})
  .catch(e=>{console.error(e);process.exitCode=1});
