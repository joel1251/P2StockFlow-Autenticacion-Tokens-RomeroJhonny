
const el=id=>document.getElementById(id);let data;
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let TOKEN='',csrfToken='',expiresAt=0,currentProvider='';
async function obtainToken(){const r=await fetch('/api/token',{method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrfToken},body:'{}'});const value=await r.json();if(!r.ok)throw new Error(value.error);TOKEN=value.access_token;expiresAt=Date.now()+value.expires_in*1000;}

async function call(path,method='GET',body){if(!TOKEN)throw new Error('Sign in to access the API.');if(Date.now()>=expiresAt)await obtainToken();const r=await fetch('/api/'+path,{method,headers:{'content-type':'application/json','authorization':'Bearer '+TOKEN},...(body!==undefined?{body:JSON.stringify(body)}:{})});const value=await r.json();if(!r.ok)throw Object.assign(new Error(value.message||value.error||('HTTP '+r.status)),{value});return value;}
function status(msg,error=false){el('status').textContent=msg;el('status').className=error?'error':'';}
function table(target,headers,rows){el(target).innerHTML='<table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';}
function options(id,items,key,name){const prev=el(id).value;el(id).innerHTML=items.map(x=>'<option value="'+x[key]+'">'+esc(x[name])+'</option>').join('');if(items.some(x=>String(x[key])===prev))el(id).value=prev;}
function circuitText(c){return c&&typeof c==='object'?(c.state||'?')+' ('+(c.failures==null?0:c.failures)+'/'+(c.limit==null?0:c.limit)+')':String(c==null?'unknown':c);}
function eventLine(e){return [e['@timestamp'],e.level,e.event,e.method&&e.route?e.method+' '+e.route:null,e.statusCode,e.code,e.requestId?'req='+e.requestId:null,e.circuit?'circuit='+circuitText(e.circuit):null].filter(x=>x!==undefined&&x!==null&&x!=='').join(' ');}
async function loadEvents(){try{const r=await call('events');el('events').textContent=(r.events||[]).map(eventLine).reverse().join('\n')||'No events recorded yet.';}catch(e){el('events').textContent='Diagnostics restricted for this role: '+((e.value&&e.value.code)||e.message)+'.';}}
async function refresh(){data=await call('state');el('circuit').textContent='Circuit: '+circuitText(data.circuit);const p=id=>data.products.find(p=>p.product_id===id)?.product_name;const w=id=>data.warehouses.find(w=>w.warehouse_id===id)?.warehouse_name;
el('metrics').innerHTML=[['Active products',data.products.filter(p=>p.is_active).length],['Warehouses',data.warehouses.length],['Units',data.inventory.reduce((n,i)=>n+i.quantity_in_stock,0)],['Orders',data.orders.length]].map(([l,v])=>'<div class="metric"><b>'+v+'</b>'+l+'</div>').join('');
table('products',['ID','Name','SKU','Status'],data.products.map(p=>[p.product_id,p.product_name,p.sku,p.is_active?'Active':'Inactive']));
el('products').querySelectorAll('tbody tr').forEach((tr,i)=>tr.onclick=()=>{const p=data.products[i];el('pid').value=p.product_id;el('name').value=p.product_name;el('sku').value=p.sku;});
options('product',data.products.filter(p=>p.is_active),'product_id','product_name');options('source',data.warehouses,'warehouse_id','warehouse_name');options('destination',data.warehouses,'warehouse_id','warehouse_name');if(el('source').value===el('destination').value)el('destination').selectedIndex=1;
table('inventory',['Product','Warehouse','Stock'],data.inventory.map(i=>[p(i.product_id),w(i.warehouse_id),i.quantity_in_stock]));table('orders',['ID','Product','Source','Destination','Qty.','Actor','Status'],data.orders.map(o=>[o.order_id,p(o.product_id),w(o.source_id),w(o.destination_id),o.quantity,o.actor,o.order_status]));await loadEvents();}
async function action(fn){try{await fn();await refresh();status('Operation processed and data refreshed.');}catch(e){status(e.message,true);el('result').textContent=JSON.stringify(e.value||{error:e.message},null,2);await refresh().catch(()=>{});}}
function movement(fail=false,actor=el('actor').value){return {product:+el('product').value,source:+el('source').value,destination:+el('destination').value,quantity:+el('quantity').value,actor,fail};}
el('movement').onsubmit=e=>{e.preventDefault();action(async()=>el('result').textContent=JSON.stringify(await call('move','POST',movement()),null,2));};
el('rollback').onclick=()=>action(async()=>el('result').textContent=JSON.stringify(await call('move','POST',movement(true)),null,2));
el('concurrent').onclick=()=>action(async()=>{const pair=await Promise.allSettled(['Client A','Client B'].map(a=>call('move','POST',movement(false,a))));el('result').textContent=JSON.stringify(pair.map(r=>r.status==='fulfilled'?r.value:r.reason.value),null,2);});
el('productForm').onsubmit=e=>{e.preventDefault();action(async()=>{await call('products'+(el('pid').value?'/'+el('pid').value:''),el('pid').value?'PUT':'POST',{name:el('name').value,sku:el('sku').value});});};
el('clear').onclick=()=>el('productForm').reset();el('remove').onclick=()=>action(()=>call('products/'+el('pid').value,'DELETE'));
const RUTA={fail:'lab/dependency?mode=down',recover:'lab/dependency?mode=ok',external:'external'};for(const id of ['fail','recover','external'])el(id).onclick=()=>action(async()=>el('externalResult').textContent=JSON.stringify(await call(RUTA[id],id==='external'?'GET':'POST'),null,2));el('refresh').onclick=()=>action(refresh);

async function initialize(){
 const response=await fetch('/api/me');const session=await response.json();csrfToken=session.csrf;el('csrf').value=csrfToken;
 for(const provider of ['google','github','auth0']){if(!session.providers[provider]){el(provider).removeAttribute('href');el(provider).textContent=provider+' (configuration required)';}}
 currentProvider=session.user?.provider||'';el('logout').hidden=!session.authenticated;
 if(!session.authenticated){el('profile').textContent='Signed out. No API token is stored in browser storage.';return;}
 el('profile').textContent=session.user.name+' · '+session.user.email+' · '+session.user.provider+' · '+session.role;
 el('actor').value=session.user.name;const photo=session.user.picture;if(photo&&photo.startsWith('https://')){el('avatar').src=photo;el('avatar').hidden=false;}
 el('auth0Check').hidden=session.user.provider!=='auth0';
 await obtainToken();await refresh();status('Authenticated access to PostgreSQL confirmed.');
}
el('auth0Check').onclick=async()=>{const r=await fetch('/api/auth0/state');el('auth0Result').hidden=false;el('auth0Result').textContent=JSON.stringify({status:r.status,data:await r.json()},null,2);};
initialize().catch(e=>status(e.message,true));

// Display observed HTTP outcomes without exposing access tokens or session cookies.
el('verifyAccess').onclick = async () => {
  const output = el('apiChecksOutput');
  output.hidden = false;
  output.textContent = 'Checking protected resources...';
  const trials = [
    { path: '/api/state', credential: 'absent' },
    { path: '/api/events', credential: 'absent' }
  ];
  if (TOKEN) {
    trials.push(
      { path: '/api/state', credential: 'current access token', bearer: TOKEN },
      { path: '/api/events', credential: 'current access token', bearer: TOKEN }
    );
    const pieces = TOKEN.split('.');
    pieces[2] = (pieces[2][0] === 'A' ? 'B' : 'A') + pieces[2].slice(1);
    trials.push({ path: '/api/state', credential: 'modified signature', bearer: pieces.join('.') });
  }
  const results = [];
  for (const trial of trials) {
    try {
      const response = await fetch(trial.path, {
        headers: trial.bearer ? { authorization: 'Bearer ' + trial.bearer } : {}
      });
      results.push({ resource: trial.path, credential: trial.credential, httpStatus: response.status });
      await response.arrayBuffer();
    } catch {
      results.push({ resource: trial.path, credential: trial.credential, error: 'Network request failed' });
    }
  }
  output.textContent = [
    'Observed: ' + new Date().toISOString(),
    'HTTP  Resource             Credential',
    ...results.map(result => String(result.httpStatus || 'ERR').padEnd(6) + result.resource.padEnd(21) + result.credential)
  ].join('\n');
};

// Preserve the exact bearer in memory long enough to verify server-side logout revocation.
el('logout').addEventListener('submit', async event => {
  if (currentProvider === 'auth0') return;
  event.preventDefault();
  const button = el('logout').querySelector('button');
  button.disabled = true;
  try {
    await obtainToken();
    const retainedToken = TOKEN;
    const headers = { authorization: 'Bearer ' + retainedToken };
    const before = await fetch('/api/state', { headers });
    await before.arrayBuffer();
    await fetch('/auth/logout', { method: 'POST', redirect: 'manual', headers: { 'x-csrf-token': csrfToken } });
    const after = await fetch('/api/state', { headers });
    await after.arrayBuffer();
    const session = await (await fetch('/api/me')).json();
    TOKEN = ''; expiresAt = 0; currentProvider = ''; csrfToken = session.csrf;
    el('csrf').value = csrfToken;
    el('profile').textContent = session.authenticated ? 'The server still reports an authenticated session.' : 'Signed out. No API token is stored in browser storage.';
    el('avatar').hidden = true; el('logout').hidden = !session.authenticated;
    el('auth0Check').hidden = true; el('auth0Result').hidden = true;
    for (const id of ['metrics', 'products', 'inventory', 'orders', 'events', 'externalResult', 'product', 'source', 'destination']) el(id).textContent = '';
    el('actor').value = ''; el('circuit').textContent = 'Signed out';
    el('apiChecksOutput').hidden = false;
    el('apiChecksOutput').textContent = [
      'Observed: ' + new Date().toISOString(),
      'HTTP ' + before.status + ' /api/state before logout',
      'HTTP ' + after.status + ' /api/state after logout, same previously issued token',
      'Server session authenticated: ' + session.authenticated
    ].join('\n');
    status('Logout verification completed; inspect the observed HTTP results.');
  } catch {
    status('Logout could not be verified. Retry sign out.', true);
  } finally {
    button.disabled = false;
  }
});
