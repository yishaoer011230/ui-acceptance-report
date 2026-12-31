// One planned business action per gate. No server or browser extension required.
const fs = require('node:fs');
const path = require('node:path');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function draw({line, box, mode, busy, speed}) {
  let host = document.querySelector('ui-acceptance-controls');
  if (!host) {
    host = document.createElement('ui-acceptance-controls');
    const root = host.attachShadow({mode:'open'});
    root.innerHTML = `<style>
      :host{all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:14px/1.45 system-ui,sans-serif}
      aside{display:flex;align-items:center;gap:10px;position:absolute;left:50%;transform:translateX(-50%);
        width:max-content;max-width:94vw;box-sizing:border-box;background:#132638;color:#fff;
        padding:11px 14px;border-radius:13px;box-shadow:0 5px 22px #10233640;pointer-events:auto}
      strong{white-space:nowrap;color:#95ead3}span{overflow-wrap:anywhere}
      select{border:1px solid #749198;color:white;background:#203c50;font:600 14px system-ui;border-radius:7px;padding:7px;cursor:pointer}
      button{background:#dcfff4;color:#163b38;font:600 14px system-ui;white-space:nowrap;
        border:none;border-radius:7px;padding:8px 14px;cursor:pointer}
      button+button{background:#eaf0fa;color:#21354b}button:disabled{opacity:.5;cursor:default}
      i{position:absolute;border:3px solid #ed432f;border-radius:7px;box-shadow:0 0 0 3px #fff9}
      i:after{content:'';position:absolute;left:100%;top:100%;width:13px;height:13px;
        margin:-7px;border-radius:50%;background:#ed432f;box-shadow:0 0 0 2px white;animation:pulse 1s infinite}
      @keyframes pulse{50%{box-shadow:0 0 0 12px #ef3b2538}}
      @media(max-width:600px){aside{flex-wrap:wrap;gap:6px}span{width:100%;order:3}}
    </style><aside><strong></strong><span></span><select aria-label="操作速度"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option><option value="4">4×</option></select><button></button><button>单步</button></aside><i hidden></i>`;
    document.documentElement.append(host);
    // The ring identifies the actual input point independently of the target preview.
    document.addEventListener('pointerdown', event=>{
      if (event.composedPath().includes(host) || !host.isConnected) return;
      const ring = document.createElement('div');
      ring.style.cssText='position:absolute;width:30px;height:30px;border:3px solid #ef432f;border-radius:50%;left:'+(event.clientX-18)+'px;top:'+(event.clientY-18)+'px';
      root.append(ring);
      ring.animate([{transform:'scale(.35)'},{transform:'scale(1.6)',opacity:0}],550).onfinish=()=>ring.remove();
    },true);
    const bar = root.querySelector('aside');
    for (const e of ['pointerdown','mousedown','mouseup','pointerup','click']) {
      bar.addEventListener(e, event => { event.stopPropagation(); if (e==='mousedown' && event.target.tagName!=='SELECT') event.preventDefault(); });
    }
    const [toggle, step] = root.querySelectorAll('button');
    root.querySelector('select').onchange = e => window.__uiAcceptance('speed:'+e.target.value);
    toggle.onclick = () => window.__uiAcceptance(toggle.textContent === '暂停' ? 'pause' : 'resume');
    step.onclick = () => window.__uiAcceptance('step');
  }
  const root = host.shadowRoot;
  root.querySelector('select').value = String(speed);
  root.querySelector('span').textContent = line;
  root.querySelector('strong').textContent = busy ? (mode==='pause' ? '完成本步后暂停' : '核对中')
    : mode==='pause' ? '已暂停' : mode==='step' ? '单步执行' : '即将操作';
  const [toggle, step] = root.querySelectorAll('button');
  toggle.textContent = mode==='pause' ? '继续' : '暂停';
  step.disabled = busy || mode!=='pause';
  const marker = root.querySelector('i');
  marker.hidden = !box;
  if (box) Object.assign(marker.style, {left:box.x-6+'px',top:box.y-6+'px',
    width:box.width+6+'px',height:box.height+6+'px'});
  const top = box && box.y > innerHeight/2;
  Object.assign(root.querySelector('aside').style,{top:top?'16px':'auto',bottom:top?'auto':'16px'});
}

async function measure(locator) {
  await locator.scrollIntoViewIfNeeded({timeout:10000});
  const rect = await locator.boundingBox({timeout:5000});
  if (!rect || !rect.width || !rect.height) throw Error('目标不可见');
  return rect;
}

const sessionControls = new WeakMap();
const rates = [0.25,0.5,1,1.5,2,4];
async function runFlow({dir, title, key, plan, notes=[], live=true, paused=false, delay=2200, controls={}}) {
  if (!rates.includes(controls.speed)) controls.speed=1;
  if (paused || !controls.mode) controls.mode=paused?'pause':'resume';
  if (!title || !key || !plan?.length) throw Error('需要验收标题、关联标识和操作计划');
  const flow = plan.map(({role,title,from,to,handoff}) => ({role,title,from,to,handoff}));
  flow.forEach((s,i) => {
    if (![s.role,s.title,s.from,s.to].every(v=>typeof v==='string' && v.trim()) ||
        !plan[i].target || !plan[i].check || typeof plan[i].verify!=='function')
      throw Error('第 '+(i+1)+' 步缺少角色、状态、目标或断言');
    if (i && s.role!==flow[i-1].role && typeof plan[i].ready!=='function')
      throw Error('换角色时需在 ready 中核对同一业务对象');
    if (i && (s.from!==flow[i-1].to || (s.role!==flow[i-1].role && !s.handoff?.trim())))
      throw Error('第 '+(i+1)+' 步状态不连续或缺少交接说明');
  });
  fs.mkdirSync(dir,{recursive:true});
  const file = path.join(dir,'manifest.json');
  if (fs.readdirSync(dir).some(name=>/^\d+-(click|check)\.png$/.test(name)))
    throw Error('请换用全新的截图目录');
  const manifest = {title, key, flow, sections:[], notes};
  const save = () => fs.writeFileSync(file, JSON.stringify(manifest,null,2)+'\n');
  fs.writeFileSync(file, JSON.stringify(manifest,null,2), {flag:'wx'});
  const pages = new Set();
  let active, line, box, busy=false;
  const refresh = () => live && active.evaluate(draw,{line,box,busy,mode:controls.mode,speed:controls.speed});
  async function pace(ms) {
    let left=ms;
    while (left>0 && controls.mode==='resume') {
      const start=Date.now();
      await wait(Math.min(70,left/controls.speed));
      left-=(Date.now()-start)*controls.speed;
    }
  }
  async function command(cmd) {
    if (typeof cmd!=='string') return;
    if (cmd.startsWith('speed:')) {
      const value=Number(cmd.slice(6));
      if (rates.includes(value)) controls.speed=value;
    } else if (['pause','step','resume'].includes(cmd)) {
      if (cmd==='step' && (busy || controls.mode!=='pause')) return;
      controls.mode=cmd;
    } else return;
    await refresh();
  }
  async function show(page) {
    if (!live) return;
    if (active && active!==page && !active.isClosed())
      await active.evaluate(()=>document.querySelector('ui-acceptance-controls')?.remove());
    active=page;
    if (!pages.has(page)) {
      pages.add(page);
      if (!sessionControls.has(page)) {
        await page.exposeBinding('__uiAcceptance',({frame},cmd)=>{
          if (frame===page.mainFrame()) return sessionControls.get(page)?.(cmd);
        });
      }
      sessionControls.set(page,cmd=>active===page && command(cmd));
    }
    if (controls.onPage) controls.onPage(page,command);
    if (!controls.background) await page.bringToFront();
    await refresh();
  }
  async function gate(page) {
    while (live && controls.mode==='pause') {
      if (page.isClosed()) throw Error('用户关闭了验收窗口');
      await wait(80);
    }
  }
  try {
    for (const [i,s] of plan.entries()) {
      const page = s.target.page();
      const prefix = String(i+1).padStart(2,'0');
      line = (i+1)+' / '+plan.length+'　'+s.role+' · '+s.title;
      busy=false; box=null;
      await show(page);
      if (s.ready) await s.ready();
      box=await measure(s.target);
      await refresh();
      if (live) await pace(delay);
      const capture = async (loc,kind,label) => {
        const rect = await measure(loc);
        const image = prefix+'-'+kind+'.png';
        const p = loc.page();
        const viewport = p.viewportSize();
        if (viewport && (rect.x<0 || rect.y<0 || rect.x+rect.width>viewport.width || rect.y+rect.height>viewport.height))
          throw Error('目标超出视口，请调整窗口或缩小定位范围');
        await p.screenshot({path:path.join(dir,image),scale:'css',animations:'disabled',
          style:'ui-acceptance-controls { display:none !important }',
          mask:[p.locator('input[type=password]'),...(s.mask?.(p) || [])]});
        return {image,boxes:[{...rect,kind,label}]};
      };
      let before;
      do {
        await gate(page);
        if (s.ready) await s.ready();
        box=await measure(s.target);
        await refresh();
        before=await capture(s.target,'click',s.title);
      } while (live && controls.mode==='pause');
      const section={title:s.title,steps:[{...before,title:'操作前',action:s.action || s.title}]};
      manifest.sections.push(section);
      save();
      if (controls.mode==='step') controls.mode='pause';
      busy=true;
      // No awaited work between the last gate and dispatch. Never replay a write on resume.
      if (s.perform) await s.perform(s.target);
      else await s.target.click({timeout:10000});
      box=null;
      await show(s.check.page());
      const result=await s.verify();
      if (typeof result!=='string' || !result.trim()) throw Error('缺少实测结果');
      const after=await capture(s.check,'check',s.to);
      section.steps.push({...after,title:'操作后',action:'核对「'+s.to+'」',result});
      save();
      if (live) await pace(Math.min(delay,1300));
    }
  } catch (error) {
    manifest.interrupted=line;
    save();
    throw error;
  } finally {
    for (const pg of pages) sessionControls.set(pg,null);
    if (controls.onPage) controls.onPage(null,null);
    if (active && !active.isClosed())
      await active.evaluate(()=>document.querySelector('ui-acceptance-controls')?.remove()).catch(()=>{});
  }
  return manifest;
}
module.exports={runFlow};
