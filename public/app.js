(function(){
var $=function(i){return document.getElementById(i)};
var cur=null,poll=null,tick=null;
// loader
window.addEventListener('load',function(){setTimeout(function(){$('loader').classList.add('off')},1500)});
$('yr').textContent=new Date().getFullYear();
// menu
var menu=$('menu'),burger=$('burger');
burger.onclick=function(){var o=menu.classList.toggle('open');burger.setAttribute('aria-expanded',o)};
menu.addEventListener('click',function(e){if(e.target.tagName==='A'){menu.classList.remove('open');burger.setAttribute('aria-expanded',false)}});
var links=[].slice.call(menu.querySelectorAll('a'));
window.addEventListener('scroll',function(){var y=scrollY+120,on=links[0];links.forEach(function(a){var s=document.querySelector(a.hash);if(s&&s.offsetTop<=y)on=a});links.forEach(function(a){a.classList.toggle('on',a===on)})},{passive:true});
// typing
var lines=['Real WhatsApp pairing codes.','Private session per user.','Fast. Secure. Always online.'],li=0,ci=0,del=false,t=$('typed');
(function type(){var s=lines[li];t.textContent=s.slice(0,ci);if(!del&&ci===s.length){del=true;return setTimeout(type,1600)}if(del&&ci===0){del=false;li=(li+1)%lines.length}ci+=del?-1:1;setTimeout(type,del?30:70)})();
// matrix rain
var cv=$('rain'),cx=cv.getContext('2d'),cols,drops;
function rs(){cv.width=innerWidth;cv.height=innerHeight;cols=Math.floor(cv.width/16);drops=[];for(var i=0;i<cols;i++)drops[i]=Math.random()*-50}
rs();addEventListener('resize',rs);
setInterval(function(){cx.fillStyle='rgba(5,8,5,.12)';cx.fillRect(0,0,cv.width,cv.height);cx.fillStyle='#39ff14';cx.font='14px monospace';
for(var i=0;i<cols;i++){cx.fillText(Math.random()<.5?'0':'1',i*16,drops[i]*16);if(drops[i]*16>cv.height&&Math.random()>.975)drops[i]=0;drops[i]++}},60);
// server stats
function stats(){fetch('/api/health').then(function(r){return r.json()}).then(function(d){$('sTotal').textContent=d.total;$('sConn').textContent=d.connected;$('sSrv').textContent='ONLINE'}).catch(function(){$('sSrv').textContent='OFFLINE'})}
stats();setInterval(stats,30000);
// status ui
function pill(cls,txt,desc){$('pill').className='pill '+cls;$('pillT').textContent=txt;$('pillD').textContent=desc}
function stop(){clearInterval(poll);clearInterval(tick)}
function show(msg,cls){var m=$('msg');m.textContent=msg;m.className='msg '+(cls||'')}
function reset(){stop();cur=null;$('result').hidden=true;$('form').hidden=false;$('codeWrap').hidden=true;$('disc').hidden=true;$('go').disabled=false;pill('','IDLE','Generate a pairing code to start. Status updates automatically.')}
$('again').onclick=reset;
$('copy').onclick=function(){var c=$('code').textContent.replace(/\s/g,'');var b=$('copy');var done=function(){b.textContent='Copied!';setTimeout(function(){b.textContent='Copy Code'},1500)};
 if(navigator.clipboard)navigator.clipboard.writeText(c).then(done,fb);else fb();function fb(){var i=document.createElement('input');i.value=c;document.body.appendChild(i);i.select();document.execCommand('copy');i.remove();done()}};
$('form').onsubmit=function(e){
 e.preventDefault();var phone=$('phone').value.replace(/[\s\-()+]/g,'');
 if(!/^[1-9]\d{7,14}$/.test(phone)){$('result').hidden=false;$('spin').hidden=true;return show('Enter a valid number with country code, digits only.','err')}
 $('go').disabled=true;$('result').hidden=false;$('spin').hidden=false;$('codeWrap').hidden=true;show('Contacting WhatsApp...');pill('wait','STARTING','Creating your private session...');
 var ctl=new AbortController(),to=setTimeout(function(){ctl.abort()},40000);
 fetch('/api/pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:phone}),signal:ctl.signal})
 .then(function(r){return r.json().then(function(d){return{ok:r.ok,d:d}})})
 .then(function(x){clearTimeout(to);$('spin').hidden=true;$('go').disabled=false;
  if(!x.ok||!x.d.ok){show(x.d.error||'Request failed.','err');return pill('bad','ERROR',x.d.error||'Request failed.')}
  cur={id:x.d.sessionId,token:x.d.token};show('');
  var c=x.d.code;$('code').textContent=c.length===8?c.slice(0,4)+'-'+c.slice(4):c;$('codeWrap').hidden=false;
  var left=x.d.expiresIn;$('ttl').textContent=left;tick=setInterval(function(){left=Math.max(0,left-1);$('ttl').textContent=left},1000);
  pill('ready','CODE READY','Enter the code in WhatsApp > Linked Devices > Link with phone number.');$('disc').hidden=false;
  poll=setInterval(check,2500);
 }).catch(function(){clearTimeout(to);$('spin').hidden=true;$('go').disabled=false;show('Network error or timeout. Please try again.','err');pill('bad','ERROR','Network error or timeout.')})};
function check(){if(!cur)return;
 fetch('/api/session/'+cur.id,{headers:{'X-Session-Token':cur.token}}).then(function(r){return r.json()}).then(function(d){
  if(!d.ok){stop();return pill('bad','EXPIRED','Session no longer exists. Generate a new code.')}
  if(d.status==='connected'){stop();$('codeWrap').hidden=true;show('CONNECTED successfully','ok');$('result').hidden=false;pill('ok','CONNECTED','Your WhatsApp ('+d.phone+') is linked to SHAHZAD MD.')}
  else if(d.status==='expired'||d.status==='failed'||d.status==='disconnected'){stop();$('codeWrap').hidden=true;show('Code expired or link failed. Generate a new one.','err');pill('bad',d.status.toUpperCase(),'Generate a new pairing code.')}
 }).catch(function(){})}
$('disc').onclick=function(){if(!cur||!confirm('Disconnect your WhatsApp session?'))return;
 fetch('/api/session/'+cur.id,{method:'DELETE',headers:{'X-Session-Token':cur.token}}).then(function(){reset();pill('','DISCONNECTED','Your session was removed.')})};
})();
