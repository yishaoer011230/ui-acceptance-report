// Local test-data only. One-way images and a small, fixed set of controls.
const http=require('http'),{randomUUID}=require('crypto')
async function openPanel({title='准备中',paused=false,speed=1}={}) {
const route='/'+randomUUID()+'/'
let page,receive,cached,active=false,running=false
const controls={background:true,speed,mode:paused?'pause':'resume',onPage(p,fn){page=p;receive=fn;active=!!p}}
const html=`<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>界面 · 现场验收</title>
<style>
*{box-sizing:border-box}body{margin:0;font:14px system-ui;background:#edf1f5;color:#152b3a}
header,nav{display:flex;align-items:center;flex-wrap:wrap;gap:10px}header{padding:16px 18px;background:#142c3c;color:white;justify-content:space-between}
b{font-size:16px}button,select{padding:8px 15px;border:none;border-radius:7px;background:#eef4fa;color:#21344a;font:600 14px system-ui;cursor:pointer}
#pause{background:#91edd4;color:#0d4035}button:disabled{opacity:.45;cursor:default}article{padding:12px 16px;display:flex;gap:14px;align-items:center}
strong{color:#0e685e}small{color:#597184}main{overflow:auto;background:white}img{display:block;width:100%}img.big{width:1420px}footer{padding:12px 16px}
</style>
<header><b>界面　现场验收</b><nav><select aria-label="操作速度"><option value=".25">0.25×</option><option value=".5">0.5×</option><option selected value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option><option value="4">4×</option></select><button id="pause">暂停</button><button id="step" disabled>单步</button><button id="size">原尺寸</button></nav></header>
<article><strong>连接中</strong><span></span></article><main><img alt="等待实际页面画面"></main>
<footer><small>本机测试 · 实时画面来自 Chromium。请用顶部控制条，图内控件仅供查看。暂停不撤销已发请求。</small></footer>
<script>
const $=s=>document.querySelector(s);let mode
async function state(cmd){
 const res=await fetch('state',cmd?{method:'POST',body:cmd}:{})
 const s=await res.json();mode=s.mode
 $('strong').textContent=mode==='pause'?'已暂停':s.active?'运行中':'等待下一段'
 $('span').textContent=s.title
 $('#pause').textContent=mode==='pause'?'继续':'暂停'
 $('#step').disabled=mode!=='pause'||!s.active
 if(document.activeElement!==$('select')) $('select').value=String(s.speed).replace(/^0[.]/,'.')
}
$('#pause').onclick=()=>state(mode==='pause'?'resume':'pause')
$('#step').onclick=()=>state('step')
$('select').onchange=e=>state('speed:'+e.target.value)
$('#size').onclick=()=>{$('#size').textContent=$('img').classList.toggle('big')?'适应宽度':'原尺寸'}
async function tick(){
 try{
 await state()
 let r=await fetch('frame')
 if(r.status===200){let old=$('img').src;$('img').src=URL.createObjectURL(await r.blob());if(old)URL.revokeObjectURL(old)}
 }catch{$('strong').textContent='连接已结束'}
 setTimeout(tick,280)
}
tick()
</script></html>`
const server=http.createServer(async(req,res)=>{
 const host='127.0.0.1:'+server.address().port
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Frame-Options','DENY')
 if(req.headers.host!==host||!req.url.startsWith(route)){res.writeHead(404);return res.end()}
 const key=req.url.slice(route.length)
 if(key==='state'){
 if(req.method==='POST'){
 if(req.headers.origin!=='http://'+host){res.writeHead(403);return res.end()}
 let cmd='';for await(const c of req){cmd+=c;if(cmd.length>25){res.writeHead(400);return res.end()}}
 if(receive)await receive(cmd).catch(()=>{})
 else if(cmd==='pause'||cmd==='resume')controls.mode=cmd
 else if(cmd.startsWith('speed:')&&[.25,.5,1,1.5,2,4].includes(Number(cmd.slice(6))))controls.speed=Number(cmd.slice(6))
 }
 res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({title,active,mode:controls.mode,speed:controls.speed}))}
 if(key==='frame'){
 if(page&&!running){running=true;try{
 const shot=await page.screenshot({type:'jpeg',quality:78,scale:'css',timeout:1800,mask:[page.locator('input[type=password]')]});cached=shot
 }catch{}finally{running=false}}
 if(!cached){res.writeHead(204);return res.end()}
 res.setHeader('Content-Type','image/jpeg');return res.end(cached)}
 if(key!==''){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)
})
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
const url='http://127.0.0.1:'+server.address().port+route
return {controls,url,setTitle(t){title=t},close(){server.close();server.closeAllConnections?.();cached=null;page=null;receive=null}}
}
module.exports={openPanel}
