const $ = (s) => document.querySelector(s);
const state = { user: null, page: "dashboard", authMode: "login", newKey: "" };
const money = n => "₹" + Number(n || 0).toLocaleString("en-IN", {minimumFractionDigits:2, maximumFractionDigits:2});
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
async function api(url, options={}) {
  const res = await fetch(url, options);
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
function toast(message){ const el=$("#toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2600); }
function authHeaders(){return {}}
function pageTitle(p){return ({dashboard:"Dashboard",marketplace:"API Marketplace","my-apis":"My APIs",keys:"API Keys",wallet:"Wallet",transactions:"Transactions",analytics:"API Analytics",docs:"Documentation",settings:"Settings",support:"Support"})[p]||"Dashboard";}
function setPage(p){state.page=p;document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===p));$("#crumbPage").textContent=pageTitle(p);$("#sidebar").classList.remove("open");render();}
function updateUser(){const u=state.user;$("#sideName").textContent=u?u.name:"Guest developer";$("#sideRole").textContent=u?(u.role==="admin"?"Administrator":"Developer"):"Sign in to continue";$("#userAvatar").textContent=u?u.name.slice(0,1).toUpperCase():"G";$("#topBalance").textContent=money(u?.walletBalance||0);$("#authButton").textContent=u?"↪":"↗";$("#authButton").title=u?"Sign out":"Sign in";}
async function refreshUser(){try{const d=await api("/api/me");state.user=d.user;}catch{state.user=null;}updateUser();}
function shell(title,sub,body,action=""){return `<div class="eyebrow">OVERVIEW</div><div class="hero-row"><div><h1 class="page-title">${title}</h1><p class="sub">${sub}</p></div>${action}</div>${body}`;}
async function render(){
 updateUser(); const c=$("#content");
 if(!state.user){c.innerHTML=shell("Welcome to Adarsh Maurya API Hub","Your developer workspace for discovering and managing APIs.",`<div class="panel"><div class="empty"><div class="empty-icon">⌘</div><b>Sign in to your workspace</b>Create an account or sign in to access API tools, keys and wallet features.<br><br><button class="primary-btn" id="openAuth">Sign in / Create account →</button></div></div>`);$("#openAuth").onclick=()=>openAuth();return;}
 try{
  if(state.page==="dashboard") await dashboard(c);
  else if(state.page==="marketplace") await marketplace(c);
  else if(state.page==="my-apis"||state.page==="keys") await myApis(c);
  else if(state.page==="wallet") await wallet(c);
  else if(state.page==="transactions") await transactions(c);
  else if(state.page==="analytics") await analytics(c);
  else if(state.page==="docs") docs(c);
  else if(state.page==="settings") settings(c);
  else support(c);
 }catch(e){c.innerHTML=`<div class="panel"><p>${esc(e.message)}</p></div>`;}
}
async function dashboard(c){
 const d=await api("/api/dashboard");
 c.innerHTML=shell(`Welcome back, ${esc(state.user.name)}.`,`Here is what is happening in your developer workspace.`,`<div class="stats-grid">
 <div class="stat-card"><div class="stat-label">WALLET BALANCE</div><div class="stat-value">${money(d.walletBalance)}</div><div class="stat-note">Available demo credits</div></div>
 <div class="stat-card"><div class="stat-label">TOTAL API REQUESTS</div><div class="stat-value">${d.totalRequests}</div><div class="stat-note">All-time requests</div></div>
 <div class="stat-card"><div class="stat-label">ACTIVE API ACCESS</div><div class="stat-value">${d.activeApis}</div><div class="stat-note">Enabled services</div></div>
 <div class="stat-card"><div class="stat-label">TOTAL API SPEND</div><div class="stat-value">${money(d.totalSpend)}</div><div class="stat-note">Recorded API usage</div></div></div>
 <div class="panel"><div class="panel-head"><div><h3>Recent transactions</h3><p class="panel-desc">Your latest wallet activity.</p></div><button class="link-btn" data-go="transactions">View all →</button></div>${d.transactions.length?transactionTable(d.transactions):`<div class="empty"><div class="empty-icon">▣</div><b>No transactions yet</b>Your wallet activity will show up here.<br><br><button class="link-btn" data-go="wallet">Add balance request →</button></div>`}</div>
 <div class="panel"><div class="panel-head"><div><h3>Quick actions</h3><p class="panel-desc">Jump back into your workflow.</p></div></div><div class="quick-grid"><button class="quick-action" data-go="keys"><b>Manage API keys</b><small>Create or revoke credentials.</small></button><button class="quick-action" data-go="marketplace"><b>Browse marketplace</b><small>Explore available APIs.</small></button></div></div>`);
 bindGo();
}
function transactionTable(rows){return `<div class="table-wrap"><table><thead><tr><th>TYPE</th><th>AMOUNT</th><th>STATUS</th><th>DATE</th></tr></thead><tbody>${rows.map(t=>`<tr><td>${esc(t.type)}</td><td>${money(t.amount)}</td><td><span class="status ${t.status}">${esc(t.status)}</span></td><td>${new Date(t.created_at).toLocaleDateString()}</td></tr>`).join("")}</tbody></table></div>`;}
function bindGo(){document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>setPage(b.dataset.go));}
async function marketplace(c){
 const d=await api("/api/catalog");
 c.innerHTML=shell("API Marketplace","Discover APIs available in the Adarsh Maurya developer ecosystem.",`<div class="api-grid">${d.apis.map(a=>`<article class="api-card"><div class="eyebrow">${esc(a.category)}</div><h3>${esc(a.name)}</h3><p>${esc(a.description)}</p><div class="api-meta"><span>${esc(a.endpoint)}</span><b>${money(a.price_per_1000)} / 1K</b></div><button class="primary-btn full-btn" data-add="${a.id}">Enable API →</button></article>`).join("")}</div>`);
 document.querySelectorAll("[data-add]").forEach(b=>b.onclick=async()=>{try{const d=await api("/api/my-apis",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({apiId:Number(b.dataset.add)})});state.newKey=d.apiKey;$("#newKey").textContent=d.apiKey;$("#keyDialog").showModal();}catch(e){toast(e.message);}});
}
async function myApis(c){
 const d=await api("/api/my-apis");
 c.innerHTML=shell(state.page==="keys"?"API Keys":"My APIs","Manage your enabled API services and credentials.",`<div class="panel"><div class="panel-head"><div><h3>Connected APIs</h3><p class="panel-desc">Your secret key is shown only once when generated.</p></div><button class="secondary-btn" data-go="marketplace">Browse APIs</button></div>${d.apis.length?d.apis.map(a=>`<div class="key-line"><div><b>${esc(a.name)}</b><div><code>${esc(a.api_key_prefix)}••••••••••••</code> <span class="status ${a.active?"":"rejected"}">${a.active?"active":"disabled"}</span></div><small style="color:#9aa3b1">${esc(a.endpoint)}</small></div><div style="display:flex;gap:7px"><button class="secondary-btn" data-toggle="${a.id}">${a.active?"Disable":"Enable"}</button><button class="secondary-btn" data-delete="${a.id}">Revoke</button></div></div>`).join(""):`<div class="empty"><b>No API keys yet</b>Enable an API from the marketplace to generate your first key.</div>`}</div>`);
 bindGo();
 document.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=async()=>{await api(`/api/my-apis/${b.dataset.toggle}`,{method:"PATCH"});render();});
 document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(confirm("Revoke this API key? This cannot be undone.")){await api(`/api/my-apis/${b.dataset.delete}`,{method:"DELETE"});render();}});
}
async function wallet(c){
 const d=await api("/api/wallet/requests");
 c.innerHTML=shell("Your wallet","Wallet credits are a demo ledger in this starter project. No real payment is processed.",`<div class="panel"><div class="stat-label">AVAILABLE BALANCE</div><div class="stat-value">${money(state.user.walletBalance)}</div></div>
 <div class="panel"><div class="panel-head"><div><h3>Request wallet credit</h3><p class="panel-desc">Submit a demo request for admin review.</p></div><span class="status pending">Manual review</span></div>
 <div class="phonepe-payment">
 <div class="phonepe-heading"><span class="phonepe-logo">पे</span><div><b>PhonePe</b><small>Scan &amp; Pay</small></div></div>
 <img class="phonepe-qr" src="/phonepe-qr.png" alt="PhonePe UPI payment QR code">
 <b class="qr-owner">ADARSH MOURYA</b>
 <p>Scan this QR code using a supported UPI app. Verify the recipient name and amount in your payment app before confirming.</p>
 </div>
 <div class="notice">Wallet credit is not automatic. After completing payment, upload the payment confirmation screenshot below. The admin must verify it before approving the wallet credit. Never share your UPI PIN or OTP.</div>
 <form id="walletForm" class="form-stack" style="margin-top:18px"><label>Amount (demo credits)<input name="amount" type="number" min="1" max="100000" step="1" placeholder="500" required></label><label>Optional reference image<input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp"></label><button class="primary-btn">Submit request for review →</button></form></div>
 <div class="panel"><h3>Payment requests</h3><div class="table-wrap"><table><thead><tr><th>REQUEST</th><th>AMOUNT</th><th>STATUS</th><th>DATE</th></tr></thead><tbody>${d.requests.map(r=>`<tr><td>#${r.id}</td><td>${money(r.amount)}</td><td><span class="status ${r.status}">${r.status}</span></td><td>${new Date(r.created_at).toLocaleDateString()}</td></tr>`).join("")||`<tr><td colspan="4">No requests yet.</td></tr>`}</tbody></table></div></div>`);
 $("#walletForm").onsubmit=async e=>{e.preventDefault();try{const fd=new FormData(e.target);await api("/api/wallet/request",{method:"POST",body:fd});toast("Demo request submitted.");render();}catch(err){toast(err.message);}};
}
async function transactions(c){const d=await api("/api/transactions");c.innerHTML=shell("Transactions","A record of wallet credits and API activity.",`<div class="panel">${d.transactions.length?transactionTable(d.transactions):`<div class="empty"><b>No transactions yet</b>Your transactions will appear here.</div>`}</div>`);}
async function analytics(c){const d=await api("/api/dashboard");c.innerHTML=shell("API Analytics","Usage overview for your developer account.",`<div class="stats-grid"><div class="stat-card"><div class="stat-label">TOTAL REQUESTS</div><div class="stat-value">${d.totalRequests}</div></div><div class="stat-card"><div class="stat-label">ACTIVE APIS</div><div class="stat-value">${d.activeApis}</div></div></div><div class="panel"><h3>Usage overview</h3><div class="empty"><div class="empty-icon">▥</div><b>Analytics are ready for your next step</b>Per-endpoint charts and date filters can be added after connecting production usage metering.</div></div>`);}
function docs(c){c.innerHTML=shell("Documentation","Connect to Adarsh Maurya APIs from your application.",`<div class="panel"><h3>Authentication</h3><p class="sub">Send your API key in the Authorization header.</p><pre class="key-output">Authorization: Bearer adarsh_YOUR_API_KEY</pre><h3>Example request</h3><pre class="key-output">curl -X POST https://YOUR-DOMAIN/api/demo/text \\
  -H "Authorization: Bearer adarsh_YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"text":"  Hello   Adarsh Maurya  "}'</pre><h3>Example response</h3><pre class="key-output">{"ok":true,"result":"Hello Adarsh Maurya","characters":17}</pre><p class="notice">Never share your API key in public repositories or browser-side code. Store it in a server-side environment variable.</p></div>`);}
function settings(c){c.innerHTML=shell("Settings","Your account information.",`<div class="panel"><h3>Developer profile</h3><p class="sub">${esc(state.user.name)} · ${esc(state.user.email)}</p><span class="status">${esc(state.user.role)}</span><p class="notice" style="margin-top:18px">Account password changes and email verification should be enabled before public production use.</p></div>`);}
function support(c){c.innerHTML=shell("Support","Need help with your developer workspace?",`<div class="panel"><h3>Support center</h3><p class="sub">For this starter project, contact your platform administrator through your configured support channel.</p></div>`);}
function openAuth(){state.authMode="login";$("#authTitle").textContent="Welcome back";$("#authSubmit").textContent="Sign in →";$("#nameWrap").classList.add("hidden");$("#switchAuth").innerHTML='New here? <button type="button">Create account</button>';$("#switchAuth button").onclick=()=>{state.authMode="register";$("#authTitle").textContent="Create your account";$("#authSubmit").textContent="Create account →";$("#nameWrap").classList.remove("hidden");$("#switchAuth").innerHTML='Already registered? <button type="button">Sign in</button>';$("#switchAuth button").onclick=openAuth;};$("#authDialog").showModal();}
$("#authForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const body=Object.fromEntries(f.entries());try{const d=await api(`/api/auth/${state.authMode}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});state.user=d.user;$("#authDialog").close();toast("Welcome to Adarsh Maurya API Hub.");render();}catch(err){toast(err.message);}};
$("#authButton").onclick=async()=>{if(state.user){await api("/api/auth/logout",{method:"POST"});state.user=null;setPage("dashboard");}else openAuth();};
$("#menuBtn").onclick=()=>$("#sidebar").classList.toggle("open");
document.querySelectorAll(".nav-item").forEach(b=>b.onclick=()=>setPage(b.dataset.page));
$("#copyKey").onclick=async()=>{await navigator.clipboard.writeText(state.newKey);toast("API key copied.");$("#keyDialog").close();setPage("my-apis");};
$("#year").textContent=new Date().getFullYear();
refreshUser().then(render);
