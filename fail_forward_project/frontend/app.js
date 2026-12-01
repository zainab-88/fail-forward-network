const $=s=>document.querySelector(s),E=s=>String(s??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
let CATS=[],REASONS=[],me=null,room=0,timer;const can=p=>(me.permissions||[]).includes(p);
async function api(p,m="GET",d){const r=await fetch("/api/"+p,{method:m,headers:{"Content-Type":"application/json"},body:d?JSON.stringify(d):undefined});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"Something went wrong.");return j}
const inp=(n,l,v="",t="text",x="")=>{const i=`<input name=${n} type=${t} value="${E(v)}" ${x}>`;
 return `<label>${l}${t=="password"?`<span class=pw>${i}<button type=button class="eye" data-eye aria-pressed=false aria-label="Show password" title="Show password">👁️</button></span>`:i}</label>`};
document.addEventListener("click",e=>{const b=e.target.closest("[data-eye]");if(!b)return;e.preventDefault();const i=b.parentElement.querySelector("input"),show=i.type=="password";
 i.type=show?"text":"password";b.setAttribute("aria-pressed",show);b.setAttribute("aria-label",show?"Hide password":"Show password");b.title=show?"Hide password":"Show password";b.textContent=show?"🙈":"👁️"});
const sel=(n,l,o,v="")=>`<label>${l}<select name=${n}><option value="">Select…</option>${o.map(a=>`<option ${a==v?"selected":""}>${E(a)}</option>`).join("")}</select></label>`;
function fields(d,edit){const S=d.utype=="Student",P=d.utype=="Professional",L=d.level;
return (edit?inp("nickname","Nickname / username (optional, keep it appropriate)",d.nickname):"")+
inp("name","Full name",d.name)+inp("email","Email",d.email,"email")+inp("linkedin","LinkedIn URL",d.linkedin,"url")+
inp("phone","Phone number",d.phone,"tel")+inp("region","Region (optional)",d.region)+inp("github","GitHub URL (optional)",d.github,"url")+
inp("age","Age",d.age,"number","min=13 max=100")+sel("utype","I am a",["Student","Professional"],d.utype)+
(P?inp("org","Company",d.org)+inp("profession_name","Profession name",d.profession_name)+inp("experience","Years of experience / resume link",d.experience):"")+
(S?sel("level","Level of study",["School","College","University"],L)+inp("org","Institute",d.org)+inp("grade","Grade level / year",d.grade)+
 (L=="College"?sel("subject","Subject",["Engineering","Humanities","Medical","Computer Science"],d.subject):
  L=="University"?inp("subject","Major",d.subject)+sel("working","Are you working?",["No","Yes"],d.working)+(d.working=="Yes"?inp("work_field","Field you work in",d.work_field):""):
  L=="School"?inp("subject","Subject you study",d.subject):""):"")+
inp("password",edit?"New password (leave blank to keep)":"Password (8+ characters, one capital letter, one special character)","","password")+inp("password2","Confirm password","","password")}
function form(d,edit,go){const f=document.createElement("form");
 const draw=v=>f.innerHTML=fields(v,edit)+`<button>${edit?"Save changes":"Create account"}</button><p class=err></p>`;draw(d);
 f.onchange=e=>{if(["utype","level","working"].includes(e.target.name)){const v=Object.fromEntries(new FormData(f));delete v.password;delete v.password2;draw(v)}};
 f.onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f)),er=f.querySelector(".err");
  if((v.password||v.password2)&&v.password!=v.password2){er.textContent="Passwords do not match.";return}
  try{await go(v);er.style.color="var(--ok)";er.textContent=edit?"Saved.":""}catch(x){er.style.color="";er.textContent=x.message}};return f}
function auth(){$("#app").innerHTML=`<div class=box><div class=hero><span class=blob>🌱</span><h1>Welcome to Fail Forward</h1><p>A soft place to share what went wrong, what you learned, and what came next. You’re not alone here 💜</p></div>
 <div class=row><button class=g id=tl>Log in</button><button class=g id=tr>Register</button><button class=g id=th>Help</button></div><div class=card id=ab style="margin-top:12px"></div></div>`;
 const L=()=>{$("#ab").innerHTML=`<form id=lf>${inp("name","Full name or username")}${inp("email","Email","","email")}${inp("password","Password","","password")}<button>Log in</button><p class=err></p></form>`;
  $("#lf").onsubmit=async e=>{e.preventDefault();try{me=await api("login","POST",Object.fromEntries(new FormData(e.target)));start()}catch(x){e.target.querySelector(".err").textContent=x.message}}};
 $("#th").onclick=()=>helpHtml().then(h=>$("#ab").innerHTML=h).catch(x=>$("#ab").textContent=x.message);$("#tl").onclick=L;$("#tr").onclick=()=>$("#ab").replaceChildren(form({},false,async v=>{me=await api("register","POST",v);start()}));L()}
const IC={home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',chat:'<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.4A8 8 0 1 1 21 12z"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7"/><path d="M12 17h.01"/>',admin:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',dots:'<circle cx="12" cy="5" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.7" fill="currentColor" stroke="none"/>',heart:'<path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',x:'<path d="M6 6l12 12M18 6 6 18"/>'};
const ico=(k,s=24)=>`<svg viewBox="0 0 24 24" width=${s} height=${s} fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round aria-hidden=true>${IC[k]}</svg>`;
const hue=s=>[...String(s)].reduce((a,c)=>(a*31+c.charCodeAt(0))%360,7);
const av=(n,c="")=>`<span class="av ${c}" style="--h:${hue(n)}" aria-hidden=true>${E((String(n||"?").trim()[0]||"?").toUpperCase())}</span>`;
const ago=i=>{const s=(Date.now()-new Date(i))/1e3;return s<60?"just now":s<3600?Math.floor(s/60)+"m ago":s<86400?Math.floor(s/3600)+"h ago":s<604800?Math.floor(s/86400)+"d ago":new Date(i).toLocaleDateString([],{day:"numeric",month:"short",year:"numeric"})};
const closeMenus=()=>document.querySelectorAll(".menu").forEach(m=>m.remove());
document.addEventListener("click",e=>{if(!e.target.closest(".mwrap"))closeMenus()});document.addEventListener("keydown",e=>{if(e.key=="Escape")closeMenus()});
function sheet(html){const o=document.createElement("div");o.className="sheetbg";o.innerHTML=`<div class=sheet role=dialog aria-modal=true>${html}</div>`;
 const k=e=>{if(e.key=="Escape")close()},close=()=>{o.remove();document.removeEventListener("keydown",k)};document.addEventListener("keydown",k);
 o.onclick=e=>{if(e.target==o||e.target.closest("[data-close]"))close()};document.body.append(o);o.close=close;return o}
const tab=(p,l)=>`<button type=button data-p=${p} aria-label="${l}">${ico(p)}<small>${l}</small></button>`;
let F={q:"",category:"",date:""},page="home",loadFeed=()=>{},cache=[];
function start(){F={q:"",category:"",date:""};
 $("#app").innerHTML=`<header class=top><b class=brand>🌱 Fail Forward</b><div class=tools><div class=sbox id=sbox><input id=fq type=search placeholder="Search posts or people" aria-label="Search posts or people" autocomplete=off><button type=button class=ic id=sbtn aria-label=Search aria-expanded=false>${ico("search")}</button></div><button type=button class=avbtn data-p=profile aria-label="My profile" title="My profile">${av(me.nickname||me.name)}</button></div><div class=sres id=sres hidden></div></header><main id=m></main>
 <nav class=tabs aria-label=Main>${tab("home","Home")}${tab("chat","Messages")}${can("report.view")||can("user.suspend")?tab("admin","Moderation"):""}${tab("help","Help")}</nav>`;
 document.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{if(b.dataset.p=="chat")room=0;go(b.dataset.p)});
 const sb=$("#sbox"),fq=$("#fq"),sr=$("#sres");let tm;
 const openS=o=>{sb.classList.toggle("open",o);$("#sbtn").innerHTML=ico(o?"x":"search");$("#sbtn").setAttribute("aria-expanded",o);
  if(o)fq.focus();else{fq.value="";sr.hidden=true;if(F.q){F.q="";if(page=="home")loadFeed()}}};
 $("#sbtn").onclick=()=>openS(!sb.classList.contains("open"));
 fq.onkeydown=e=>{if(e.key=="Escape")openS(false)};
 fq.oninput=()=>{clearTimeout(tm);tm=setTimeout(async()=>{F.q=fq.value.trim();if(page!="home")go("home");else loadFeed();
  if(!F.q){sr.hidden=true;return}
  try{const u=await api("users?q="+encodeURIComponent(F.q));sr.hidden=!u.length;sr.innerHTML=u.map(x=>`<div>${av(x.handle)}<span><b>${E(x.handle)}</b><br><span class=mut>${E(x.utype)} · ${E(x.org)}</span></span><button type=button class=g data-d="${E(x.handle)}">Message</button></div>`).join("")}catch(x){sr.hidden=true}},250)};
 sr.onclick=async e=>{const b=e.target.closest("[data-d]");if(b){try{room=(await api("rooms","POST",{members:b.dataset.d})).id;openS(false);go("chat")}catch(x){alert(x.message)}}};
 go("home")}
function go(p){page=p;clearInterval(timer);document.querySelectorAll("[data-p]").forEach(b=>b.classList.toggle("act",b.dataset.p==p));scrollTo(0,0);({home,profile,chat,admin,help})[p]()}
function home(){const nm=me.nickname||me.name;
 $("#m").innerHTML=`<div class=chips id=chips></div><section class="card compose" id=cp><button type=button class=cbar id=cbar>${av(nm)}<span>Write a post…</span></button>
 <div class=cbody id=cb hidden><div class=who2>${av(nm)}<b>${E(nm)}</b></div><select id=pc aria-label=Category><option value="">Choose a profession category…</option>${CATS.map(c=>`<option>${E(c)}</option>`).join("")}</select>
 <textarea id=pb placeholder="Failure stories, success stories, lessons learned (under 500 words)"></textarea><div class=crow><span class=mut id=wc>0 / 500 words</span><span><button type=button class=g id=pcx>Cancel</button> <button type=button id=ps>Post</button></span></div><p class=err id=pe></p></div></section><div id=feed></div>`;
 const chips=()=>{$("#chips").innerHTML=["",...CATS].map(c=>`<button type=button class="chip ${F.category==c?"cur":""}" data-c="${E(c)}">${c?E(c):"All"}</button>`).join("")+
  `<label class="chip date ${F.date?"cur":""}" title="Pick a date">${ico("cal",16)}<input type=date id=fd value="${F.date}" max="${new Date().toLocaleDateString("en-CA")}" aria-label="Show posts from a specific date"></label>`+(F.date?`<button type=button class=chip id=fx>${ico("x",14)} All dates</button>`:"")};chips();
 $("#chips").onclick=e=>{const c=e.target.closest("[data-c]"),x=e.target.closest("#fx");
  if(c){F.category=c.dataset.c;chips();loadFeed()}else if(x){F.date="";chips();loadFeed()}else if(e.target.closest("label.date")){try{$("#fd").showPicker()}catch(_){}}};
 $("#chips").onchange=e=>{if(e.target.id=="fd"){F.date=e.target.value;chips();loadFeed()}};
 const wc=()=>{const n=$("#pb").value.trim().split(/\s+/).filter(Boolean).length;$("#wc").textContent=n+" / 500 words";return n};$("#pb").oninput=wc;
 const comp=o=>{$("#cb").hidden=!o;$("#cbar").hidden=o;if(o)$("#pb").focus();else{$("#pb").value="";$("#pc").value="";$("#pe").textContent="";wc()}};
 $("#cbar").onclick=()=>comp(true);$("#pcx").onclick=()=>comp(false);
 $("#ps").onclick=async()=>{const er=$("#pe");er.textContent="";if(wc()>500){er.textContent="Posts must be under 500 words.";return}
  try{await api("posts","POST",{category:$("#pc").value,body:$("#pb").value});comp(false);loadFeed()}catch(x){er.textContent=x.message}};
 const post=p=>`<article class="card post" data-id=${p.id}><div class=ph>${av(p.author)}<div class=pmeta><b>${E(p.author)}</b><span class=mut title="${E(new Date(p.iso).toLocaleString())}">${E(p.utype)} · ${ago(p.iso)}</span></div><div class=mwrap><button type=button class=ic data-m=${p.id} aria-label="Post options" aria-haspopup=menu>${ico("dots")}</button></div></div>
  <div class=pbody><span class=tag>${E(p.category)}</span><p class=body>${E(p.body)}</p></div><div class=pf><button type=button class="lk ${p.liked?"liked":""}" data-l=${p.id} aria-pressed=${p.liked} aria-label=Like>${ico("heart",22)}<span>${p.likes}</span></button></div></article>`;
 loadFeed=async()=>{if(!$("#feed"))return;try{const ps=await api("posts?"+new URLSearchParams({q:F.q,category:F.category,date:F.date,tz:new Date().getTimezoneOffset()}));cache=ps;if(!$("#feed"))return;
  $("#feed").innerHTML=ps.length?ps.map(post).join(""):`<div class="card empty">Nothing here yet 🌸<br>Try another filter or date, or be the first to share a story.</div>`}catch(x){if($("#feed"))$("#feed").innerHTML=`<div class="card empty">${E(x.message)}</div>`}};
 const menu=m=>{const had=m.parentElement.querySelector(".menu");closeMenus();if(had)return;const p=cache.find(x=>x.id==m.dataset.m),it=[];
  if(p.mine&&can("post.create"))it.push(["edit","Edit"]);if(p.mine||can("post.delete_any"))it.push(["del","Delete","danger"]);if(!p.mine&&can("report.create"))it.push(["rep","Report"]);
  m.parentElement.insertAdjacentHTML("beforeend",`<div class=menu role=menu>${it.length?it.map(i=>`<button type=button role=menuitem class="${i[2]||""}" data-a=${i[0]} data-id=${p.id}>${i[1]}</button>`).join(""):`<span class=mut style="display:block;padding:8px 12px">No actions</span>`}</div>`)};
 const act=async(a,id)=>{closeMenus();const p=cache.find(x=>x.id==id),card=$(`[data-id="${id}"]`);
  if(a=="del"){if(confirm("Delete this post?")){await api("posts/"+id,"DELETE");loadFeed()}}
  else if(a=="edit"){card.querySelector(".pbody").innerHTML=`<select id=ec aria-label=Category>${CATS.map(c=>`<option ${c==p.category?"selected":""}>${E(c)}</option>`).join("")}</select><textarea id=et>${E(p.body)}</textarea><div class=crow><span></span><span><button type=button class=g data-ec>Cancel</button> <button type=button data-es=${id}>Save</button></span></div><p class=err id=ee></p>`;$("#et").focus()}
  else if(a=="rep"){const o=sheet(`<h3>Report this post</h3><p class=mut>Why are you reporting ${E(p.author)}’s post?</p><form id=rpf>${REASONS.map(r=>`<label class=opt><input type=radio name=reason value="${E(r)}" required> ${E(r)}</label>`).join("")}<p class=err></p><div class=crow><button type=button class=g data-close>Cancel</button><button>Send report</button></div></form>`);
   o.querySelector("#rpf").onsubmit=async e=>{e.preventDefault();const er=e.target.querySelector(".err");try{await api("report","POST",{post_id:id,username:p.author,reason:new FormData(e.target).get("reason")});o.querySelector(".sheet").innerHTML=`<h3>Thank you 💜</h3><p>Your report was sent to the moderators.</p><button type=button data-close>Done</button>`}catch(x){er.textContent=x.message}}}};
 $("#feed").onclick=async e=>{const l=e.target.closest("[data-l]"),m=e.target.closest("[data-m]"),a=e.target.closest("[data-a]"),s=e.target.closest("[data-es]"),c=e.target.closest("[data-ec]");
  try{if(l){const r=await api("posts/"+l.dataset.l+"/like","POST");if(r.likes==null)return loadFeed();l.classList.toggle("liked",r.liked);l.classList.add("pop");setTimeout(()=>l.classList.remove("pop"),350);l.setAttribute("aria-pressed",r.liked);l.querySelector("span").textContent=r.likes}
   else if(m)menu(m);else if(a)await act(a.dataset.a,+a.dataset.id);else if(c)loadFeed();
   else if(s){const er=$("#ee"),b=$("#et").value;if(b.trim().split(/\s+/).filter(Boolean).length>500){er.textContent="Posts must be under 500 words.";return}er.textContent="";await api("posts/"+s.dataset.es,"PUT",{category:$("#ec").value,body:b});loadFeed()}}
  catch(z){const er=$("#ee");if(er&&s)er.textContent=z.message;else alert(z.message)}};
 loadFeed()}
function profile(){const nm=me.nickname||me.name;$("#m").innerHTML=`<section class="card ptop">${av(nm,"big")}<div><h2 id=pn>${E(nm)}</h2><span class=tag>${E(me.role)}</span> <span class=mut>${E(me.utype)}</span></div><button type=button class=g id=lo>Log out</button></section>
 <section class=card><h3>Edit your information</h3><div id=pf></div></section><section class=card><h3>Report a user</h3><form id=rf>${inp("username","Their username")}${sel("reason","Reason",REASONS)}<button>Submit report</button><p class=err></p></form></section>`;
 $("#lo").onclick=async()=>{await api("logout","POST");me=null;clearInterval(timer);auth()};
 $("#pf").append(form(me,true,async v=>{me=await api("me","PUT",v);const n=me.nickname||me.name;$(".avbtn").innerHTML=av(n);$("#pn").textContent=n}));
 $("#rf").onsubmit=async e=>{e.preventDefault();const er=e.target.querySelector(".err");try{await api("report","POST",Object.fromEntries(new FormData(e.target)));er.style.color="var(--ok)";er.textContent="Report sent. Thank you."}catch(x){er.style.color="";er.textContent=x.message}}}
let atab="";
function admin(){
 const T=[["reports","Reports","report.view"],["users","Users","user.suspend"],["add","Add user","user.create"],["roles","Role permissions","role.assign"],["activity","Activity log","activity.view"]].filter(t=>can(t[2]));
 if(!T.length){$("#m").textContent="You don't have access to this page.";return}
 if(!T.some(t=>t[0]==atab))atab=T[0][0];
 $("#m").innerHTML=`<section class=card><h2>Moderation <span class=tag>${E(me.role)}</span></h2><nav class=sub>${T.map(t=>`<button class=g data-t=${t[0]}>${E(t[1])}</button>`).join("")}</nav><p class=err id=ae></p></section><section class=card id=tp></section>`;
 const msg=(t,ok)=>{$("#ae").style.color=ok?"var(--ok)":"";$("#ae").textContent=t||""};
 const run=async(f,ok)=>{try{msg("");await f();await show(atab);if(ok)msg(ok,true)}catch(x){msg(x.message)}};
 const show=async t=>{atab=t;msg("");document.querySelectorAll("[data-t]").forEach(b=>b.classList.toggle("act",b.dataset.t==t));const P=$("#tp");
  if(t=="reports"){const r=await api("reports?status=open");P.innerHTML=`<h3>Open reports</h3><div>`+(r.length?r.map(x=>`<p><b>${E(x.target)}</b> <span class=mut>reported by ${E(x.reporter)} · ${E(x.reason)} · ${E(x.created)}</span> ${can("report.resolve")?`<button class=g data-rs=${x.id}>Resolve</button>`:""}</p>`).join(""):`<p class=mut>No open reports.</p>`)+`</div>`}
  else if(t=="users"){const u=await api("users/all"),RL=can("role.assign")?await api("role-names"):[];P.innerHTML=`<h3>Users</h3><div>`+u.map(x=>`<p><b>${E(x.handle)}</b> <span class=mut>${E(x.utype)} · ${x.active?"active":"suspended"}</span> `+
    (can("role.assign")&&x.id!=me.id?`<select data-ro=${x.id}>${RL.map(r=>`<option ${r==x.role?"selected":""}>${E(r)}</option>`).join("")}</select>`:`<span class=tag>${E(x.role)}</span>`)+
    (x.id!=me.id?` <button class=g data-su=${x.id} data-a=${x.active?0:1}>${x.active?"Suspend":"Restore"}</button>`:"")+`</p>`).join("")+`</div>`}
  else if(t=="add"){const RL=await api("role-names");P.innerHTML=`<h3>Add user</h3><p class=mut>Set an initial password. The user can change it under My profile.</p><label>Role<select id=nr>${RL.map(r=>`<option>${E(r)}</option>`).join("")}</select></label><div id=nu></div>`;
   $("#nu").append(form({},false,async v=>{v.role=$("#nr").value;const n=await api("users/create","POST",v);await show("add");msg("Created "+n.handle+" as "+n.role+".",true)}))}
  else if(t=="roles"){const d=await api("roles");P.innerHTML=`<h3>Role permissions</h3><p class=mut>Tick what each role may do, then Save. Admin permissions are fixed.</p>`+d.roles.map(r=>`<div data-role=${r.role}><b>${E(r.role)}</b> ${r.builtin?(r.custom?"<span class=tag>customised</span>":""):"<span class=tag>custom role</span>"}${r.builtin?"":` <input data-nm value="${E(r.role)}" maxlength=15 style="width:auto">`}<br>`+
    d.all.filter(a=>r.allowed.includes(a.perm)).map(a=>`<label><input type=checkbox value=${a.perm} ${r.permissions.includes(a.perm)?"checked":""} ${r.locked?"disabled":""}> ${E(a.label)}</label>`).join("")+
    (r.locked?"":`<br><button class=g data-sv=${r.role}>Save</button> `+(r.builtin?`<button class=g data-rs2=${r.role}>Reset to default</button>`:`<button class=g data-dl=${r.role}>Delete role</button>`))+`</div><hr>`).join("")+
    `<div id=ncr><h3>Create a new role</h3><p class=mut>Custom roles can use moderator-level permissions only.</p><label>Role name (3-15 letters or numbers)<input id=crn maxlength=15></label>`+
    d.all.filter(a=>d.custom_allowed.includes(a.perm)).map(a=>`<label><input type=checkbox value=${a.perm}> ${E(a.label)}</label>`).join("")+`<br><button data-cr=1>Create role</button></div>`}
  else if(t=="activity"){const a=await api("activity");P.innerHTML=`<h3>Recent activity</h3><div>`+a.map(x=>`<p class=mut>${E(x.created)} · <b>${E(x.user)}</b> ${E(x.action)} ${E(x.detail)}</p>`).join("")+`</div>`}};
 $("#m").onclick=e=>{const t=e.target.closest("[data-t]"),r=e.target.closest("[data-rs]"),s=e.target.closest("[data-su]"),v=e.target.closest("[data-sv]"),z=e.target.closest("[data-rs2]"),c=e.target.closest("[data-cr]"),dl=e.target.closest("[data-dl]");
  if(t)show(t.dataset.t).catch(x=>msg(x.message));
  else if(v){const b=v.closest("[data-role]"),n=b.querySelector("[data-nm]");run(()=>api("roles/"+v.dataset.sv+"/permissions","PUT",{permissions:[...b.querySelectorAll("input[type=checkbox]:checked")].map(i=>i.value),name:n?n.value:undefined}),"Role saved.")}
  else if(c)run(()=>api("roles","POST",{name:$("#crn").value,permissions:[...$("#ncr").querySelectorAll("input:checked")].map(i=>i.value)}),"Role created.");
  else if(dl){if(confirm("Delete role "+dl.dataset.dl+"?"))run(()=>api("roles/"+dl.dataset.dl+"/permissions","DELETE"),"Role deleted.")}
  else if(z)run(()=>api("roles/"+z.dataset.rs2+"/permissions","DELETE"),"Reset to default.");
  else if(r)run(()=>api("reports/"+r.dataset.rs+"/resolve","POST"),"Report resolved.");
  else if(s)run(()=>api("users/"+s.dataset.su+"/suspend","POST",{active:s.dataset.a=="1"}),s.dataset.a=="1"?"User restored.":"User suspended.")};
 $("#m").onchange=e=>{const s=e.target.closest("[data-ro]");if(s)run(()=>api("users/"+s.dataset.ro+"/role","PUT",{role:s.value}),"Role updated.")};
 show(atab).catch(x=>msg(x.message))}

async function helpHtml(){const h=await api("help");
 return `<h2>Help</h2><h3>Getting started</h3><ul><li>Register, then log in with your full name (or nickname), email and password.</li><li>Tap “Write a post…” to share a story under a profession category (under 500 words). Tap the heart to like, use the chips to filter by profession, and pick a day on the calendar chip.</li><li>Tap the search icon at the top to find posts and people, then start a message, or tap “Create group” under Messages to chat with several people. Open a group’s ⓘ to see members, add people or leave.</li><li>Tap your picture (top right) to edit your profile, set a nickname, report a user or log out.</li><li>Use the ⋮ menu on a post to edit or delete your own posts, or to report someone else’s.</li></ul>
 <h3>Roles and what they can do</h3><p class=mut>This list is live. If an admin changes a role, it updates here.</p>`+
 h.roles.map(r=>`<p><b>${E(r.role)}</b> ${r.custom?"<span class=tag>customised</span>":r.builtin?"":"<span class=tag>custom role</span>"}: ${E(r.info)}<br><span class=mut>${r.permissions.map(x=>E(x.label)).join(", ")||"No permissions"}</span></p>`).join("")+
 `<h3>Moderation menu</h3><p class=mut>The Moderation tab at the bottom has a sub-menu. You only see the tabs your role allows.</p><ul><li><b>Reports:</b> open reports from users. Click Resolve once handled.</li><li><b>Users:</b> everyone on the network. Suspend or restore accounts. Admins can also change a user's role here.</li><li><b>Add user:</b> admins create an account with a chosen role and an initial password. The user can change it under My profile.</li><li><b>Role permissions:</b> admins tick what the user and moderator roles may do. Reset to default undoes it. Admin permissions are fixed.</li><li><b>Activity log:</b> recent sign-ins, posts, reports and admin actions.</li></ul>
 <h3>Custom roles</h3><ul><li>Admins create a role at the bottom of Role permissions: a name (3-15 letters or numbers) plus permissions.</li><li>Custom roles can only use the moderator-level permissions. Admin-only powers stay with admin.</li><li>Assign a custom role from the Users tab or when adding a user. Rename it or change its permissions later with Save.</li><li>A custom role can be deleted only when no one has it.</li></ul>
 <h3>Good to know</h3><ul><li>Moderators can delete any post and suspend regular users. Suspended users can't log in until restored.</li><li>You can't change your own role or suspend yourself.</li><li>The first account registered becomes admin.</li></ul>`+
 (h.demo.length?`<h3>Test accounts</h3><p class=mut>Log in with full name, email and password.</p><table>${"<tr><th>Role<th>Name<th>Email<th>Password</tr>"}${h.demo.map(d=>`<tr><td>${E(d.role)}<td>${E(d.name)}<td>${E(d.email)}<td>${E(d.password)}</tr>`).join("")}</table>`
 :`<p class=mut>No test accounts yet. Stop the server and run <code>python server.py --seed</code> to create one per role.</p>`)}function help(){helpHtml().then(h=>$("#m").innerHTML=`<section class=card>${h}</section>`).catch(x=>$("#m").textContent=x.message)}
Object.assign(IC,{users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17" cy="9" r="2.6"/><path d="M17 14.2c2.7.2 4.5 2 4.5 4.8"/>',edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',back:'<path d="M15 5l-7 7 7 7"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'});
const cav=(g,n)=>g?`<span class="av grp" aria-hidden=true>${ico("users",22)}</span>`:av(n);
function pickSheet(o){const sel=new Map();
 const s=sheet(`<h3>${o.title}</h3>${o.name?`<label>Group name (optional)<input id=gn maxlength=60 placeholder="e.g. Study buddies"></label>`:""}<label>${o.hint}<input id=pq placeholder="Search by name or username" autocomplete=off></label><div class=chosen id=pc2></div><div id=pr></div><p class=err id=pe2></p>${o.btn?`<div class=crow><button type=button class=g data-close>Cancel</button><button type=button id=pgo>${o.btn}</button></div>`:""}`);
 const R=s.querySelector("#pr"),draw=()=>{s.querySelector("#pc2").innerHTML=[...sel.values()].map(u=>`<span class=pill>${E(u.handle)}<button type=button data-rm=${u.id} aria-label="Remove ${E(u.handle)}">×</button></span>`).join("")};let tm,res=[];
 s.querySelector("#pq").oninput=e=>{clearTimeout(tm);tm=setTimeout(async()=>{const q=e.target.value.trim();if(!q){R.innerHTML="";return}
  try{res=(await api("users?q="+encodeURIComponent(q))).filter(x=>!(o.skip||[]).includes(x.id));R.innerHTML=res.length?res.map(x=>`<div class=prow data-add=${x.id}>${av(x.handle)}<span><b>${E(x.handle)}</b><br><span class=mut>${E(x.utype)} · ${E(x.org)}</span></span><span class=tag>${sel.has(x.id)?"Added":o.btn?"Add":"Message"}</span></div>`).join(""):`<p class=mut>No one found.</p>`}catch(x){}},250)};
 s.addEventListener("click",async e=>{const a=e.target.closest("[data-add]"),r=e.target.closest("[data-rm]"),er=s.querySelector("#pe2");
  if(a){const u=res.find(x=>x.id==a.dataset.add);if(!u)return;if(!o.btn){try{await o.go([u.id]);s.close()}catch(x){er.textContent=x.message}}else{sel.set(u.id,u);draw();a.querySelector(".tag").textContent="Added"}}
  else if(r){sel.delete(+r.dataset.rm);draw()}
  else if(e.target.id=="pgo"){if(sel.size<o.min){er.textContent=o.minMsg;return}try{await o.go([...sel.keys()],(s.querySelector("#gn")||{}).value||"");s.close()}catch(x){er.textContent=x.message}}});
 s.querySelector("#pq").focus()}
function chat(){clearInterval(timer);room?convo():inbox()}
async function inbox(){$("#m").innerHTML=`<div class=inhead><h2>Messages</h2><span class=acts><button type=button class=g id=nd>${ico("edit",18)} New message</button><button type=button id=ng>${ico("users",18)} Create group</button></span></div><div class=card id=rl></div>`;
 const load=async()=>{const rs=await api("rooms");if(!$("#rl"))return;$("#rl").innerHTML=rs.length?rs.map(r=>`<button type=button class=conv data-r=${r.id}>${cav(r.is_group,r.label)}<span class=ct><b>${E(r.label)}${r.is_group?` <span class=tag>${r.count} members</span>`:""}</b><span class=mut>${E(r.last||"No messages yet")}</span></span></button>`).join(""):`<div class=empty>No chats yet 💬<br>Start a message or create a group.</div>`};
 $("#rl").onclick=e=>{const b=e.target.closest("[data-r]");if(b){room=+b.dataset.r;chat()}};
 $("#nd").onclick=()=>pickSheet({title:"New message",hint:"Find someone to chat with",go:async ids=>{room=(await api("rooms","POST",{members:ids})).id;chat()}});
 $("#ng").onclick=()=>pickSheet({title:"Create a group",name:1,hint:"Add at least 2 people",min:2,minMsg:"Pick at least 2 people for a group.",btn:"Create group",go:async(ids,n)=>{room=(await api("rooms","POST",{group:true,name:n,members:ids})).id;chat()}});
 try{await load()}catch(x){$("#rl").innerHTML=`<div class=empty>${E(x.message)}</div>`}timer=setInterval(()=>load().catch(()=>{}),5000)}
async function convo(){$("#m").innerHTML=`<section class="card cv"><div class=cvh><button type=button class=ic id=bk aria-label="Back to messages">${ico("back")}</button><div id=cvt class=cvt></div><button type=button class=ic id=inf aria-label="Group info" title="Group info" hidden>${ico("info")}</button></div><div id=ms></div><form id=sf class=row><input name=text autocomplete=off placeholder="Message…" aria-label=Message><button style="flex:0">Send</button></form></section>`;
 let info=null;
 const msgs=async f=>{const d=await api("rooms/"+room+"/messages");info=d;if(!$("#ms"))return;
  $("#cvt").innerHTML=`${cav(d.is_group,d.title)}<span><b>${E(d.title)}</b><br><span class=mut>${d.is_group?d.members.length+" members":E((d.members.find(m=>!m.me)||{}).utype||"")}</span></span>`;$("#inf").hidden=!d.is_group;
  const ms=$("#ms"),end=ms.scrollTop+ms.clientHeight>=ms.scrollHeight-20;
  ms.innerHTML=d.messages.length?d.messages.map(m=>`<p class="${m.mine?"me":""}">${d.is_group&&!m.mine?`<b>${E(m.sender)}</b><br>`:""}${E(m.text)}</p>`).join(""):`<p class=mut style="align-self:center;background:none">Say hi 👋</p>`;if(end||f)ms.scrollTop=ms.scrollHeight};
 $("#bk").onclick=()=>{room=0;chat()};
 $("#inf").onclick=()=>groupInfo(info,msgs);
 $("#sf").onsubmit=async e=>{e.preventDefault();const t=e.target.elements.text.value;if(!t.trim())return;e.target.reset();try{await api("rooms/"+room+"/messages","POST",{text:t});await msgs(true)}catch(x){alert(x.message)}};
 try{await msgs(true)}catch(x){room=0;chat();return}
 timer=setInterval(()=>msgs().catch(()=>{}),4000)}
function groupInfo(d,refresh){const s=sheet(`<h3>${E(d.title)}</h3><p class=mut>${d.members.length} members</p><div class=mlist>${d.members.map(m=>`<div class=prow>${av(m.handle)}<span><b>${E(m.handle)}${m.me?" (you)":""}</b><br><span class=mut>${E(m.utype)}</span></span></div>`).join("")}</div><div class=crow><button type=button id=am>${ico("users",18)} Add people</button><button type=button class=g id=lv>Leave group</button></div><p class=err id=ge></p>`);
 s.querySelector("#am").onclick=()=>{s.close();pickSheet({title:"Add people",hint:"Search people to add",min:1,minMsg:"Pick at least 1 person.",btn:"Add to group",skip:d.members.map(m=>m.id),go:async ids=>{await api("rooms/"+d.id+"/members","POST",{members:ids});await refresh(true)}})};
 s.querySelector("#lv").onclick=async()=>{if(!confirm("Leave this group?"))return;try{await api("rooms/"+d.id+"/members","DELETE");s.close();room=0;chat()}catch(x){s.querySelector("#ge").textContent=x.message}}}
api("config").then(c=>{CATS=c.cats;REASONS=c.reasons}).then(()=>api("me")).then(u=>{me=u;start()}).catch(auth)
