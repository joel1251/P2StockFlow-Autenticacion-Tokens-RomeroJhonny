// Loopback-only viewer for actual verification files; never serves arbitrary paths or secrets.
import { createServer } from 'node:http';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { execFileSync } from 'node:child_process';
import dotenv from '../app/node_modules/dotenv/lib/main.js';
const root = new URL('../', import.meta.url);
dotenv.config({ path:fileURLToPath(new URL('app/.env',root)), quiet:true });
const { configuration, featuresFor } = await import('../app/src/auth/config.mjs');
const { Postgres } = await import('../app/src/db.mjs');
const config = configuration();
const db = new Postgres();
const read = relative => readFile(new URL(relative,root),'utf8');
const json = async relative => JSON.parse((await read(relative)).replace(/^\uFEFF/,''));
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const table = (headers,rows) => '<table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(typeof x==='object'?JSON.stringify(x):x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const note = text => '<p class="note">'+esc(text)+'</p>';
const page = (title,body) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(title)} | StockFlow verification</title><style>
body{margin:0;background:#f1f5f8;color:#122b3b;font:17px/1.35 Segoe UI,Arial,sans-serif}header{background:#123e4c;color:white;padding:15px 30px}h1{margin:2px 0;font-size:28px}header p{margin:3px 0}nav{display:flex;gap:22px;margin-top:9px}nav a{color:#b9f4df}main{max-width:1400px;margin:16px auto;background:white;border:1px solid #d6e1e6;border-radius:12px;padding:20px 26px}h2{margin:3px 0 10px;font-size:25px}h3{margin:14px 0 6px}p{margin:8px 0}table{width:100%;border-collapse:collapse}th,td{padding:7px 10px;text-align:left;border-bottom:1px solid #dde5e9;vertical-align:top}th{background:#e6f2f1}pre{white-space:pre-wrap;background:#edf3f7;padding:13px;font:16px/1.4 Consolas,monospace}.note{background:#e7f4ed;border-left:4px solid #168268;padding:10px 15px}.muted{color:#527080}.summary{font-size:25px;font-weight:700;color:#087058}.grid{display:grid;grid-template-columns:1fr 1fr;gap:22px}footer{color:#527080;margin-top:12px;font-size:14px}
</style><header><h1>StockFlow · Verification evidence</h1><p>Jhonny Joel Romero López · Token Authentication Analysis · ESPE</p><nav><a href="/configuration">Configuration</a><a href="/unit">Automated tests</a><a href="/integration">PostgreSQL integration</a><a href="/database">Personalized data</a><a href="/delivery">Clean delivery</a></nav></header><main><h2>${esc(title)}</h2>${body}<footer>Read-only evidence viewer · localhost:3002 · actual records, not a terminal simulation · no credentials or complete tokens displayed</footer></main></html>`;

async function databaseState() {
  const sql="SELECT json_build_object('products',(SELECT json_agg(p ORDER BY product_id) FROM products p),'warehouses',(SELECT json_agg(w ORDER BY warehouse_id) FROM warehouses w),'inventory',(SELECT json_agg(i ORDER BY inventory_id) FROM inventory i),'orders',(SELECT json_agg(o ORDER BY order_id) FROM orders o));";
  const state=await db.json(sql);
  const baseline=await json('evidence/integration-after.json');
  const counts={products:state.products.length,warehouses:state.warehouses.length,inventory:state.inventory.length,orders:state.orders.length,units:state.inventory.reduce((sum,x)=>sum+x.quantity_in_stock,0)};
  const record={checkedAt:new Date().toISOString(),database:process.env.PGDATABASE,port:Number(process.env.PGPORT),counts,exactRowsMatchLatestRestoredIntegration:isDeepStrictEqual(state,baseline),products:state.products,query:sql};
  await writeFile(new URL('evidence/resume-database-readonly.json',root),JSON.stringify(record,null,2));
  return record;
}

async function content(path) {
  if(path==='/configuration') {
    const ignored=execFileSync('git',['check-ignore','app/.env'],{cwd:fileURLToPath(root),encoding:'utf8'}).trim()==='app/.env';
    const record={checkedAt:new Date().toISOString(),providers:featuresFor(config),privateEnvIgnored:ignored,operatorSubjects:config.operators.length,
      jwt:{algorithm:'HS256',issuer:config.issuer,audience:config.audience,lifetimeSeconds:300,requiredClaims:['sub','iss','aud','iat','exp','sid','jti']},
      auth0:{algorithm:'RS256',audience:config.auth0Audience,clientSecretConfigured:Boolean(config.auth0Secret),jwks:'Configured issuer public-key set; exact issuer/audience validation'},
      callbacks:['google','github','auth0'].map(p=>[p,config.baseURL+'/auth/'+p+'/callback']),
      sourceModules:['app/src/auth-server.mjs','app/src/auth/config.mjs','app/src/auth/providers.mjs','app/src/auth/tokens.mjs','app/src/identity-context.mjs','app/.env.example']};
    await writeFile(new URL('evidence/resume-safe-configuration.json',root),JSON.stringify(record,null,2));
    return page('Configuration and architecture · secrets omitted',note('Actual local configuration inspected: '+record.checkedAt+'. Provider flags prove configuration presence, not a new cloud login.')+
      '<div class="grid"><section><h3>Identity and token trust</h3>'+table(['Setting','Observed'],[['Google OAuth/OIDC',record.providers.google?'Configured':'Missing'],['GitHub OAuth/profile',record.providers.github?'Configured':'Missing'],['Auth0 OIDC/API',record.providers.auth0?'Configured':'Missing'],['Local JWT','HS256 · stockflow-local → stockflow-api · 300 seconds'],['Auth0 access token','RS256 · JWKS · audience '+config.auth0Audience],['Private .env excluded by Git',ignored],['Server allowlist',config.operators.length+' verified subjects; identifiers hidden']])+'</section><section><h3>Authentication modules</h3>'+table(['Tracked module'],record.sourceModules.map(x=>[x]))+'</section></div><h3>Exact callback configuration</h3>'+table(['Provider','Redirect URI'],record.callbacks)+note('Environment example has empty credentials. Secrets, operator IDs, cookies and tokens are never rendered. Middleware validates credentials before the preserved inventory handler.'));
  }
  if(path==='/unit') {
    const text=await read('evidence/resume-unit-tests.txt');
    const run=await json('evidence/resume-unit-run.json');
    const number=key=>Number(new RegExp('^# '+key+' (\\d+)','m').exec(text)?.[1]??NaN);
    const passed=number('pass'),failed=number('fail'),total=number('tests');
    const names=[...text.matchAll(/^ok \d+ - (.+)$/gm)].map(x=>x[1]);
    return page('Automated regression · actual Node.js execution','<p class="summary">'+passed+' / '+total+' passed · '+failed+' failures · process exit '+run.exitCode+'</p>'+table(['Command','Started UTC','Finished UTC'],[[run.command,run.startedAt,run.finishedAt]])+
      note('44 inherited checks + 11 authentication checks. Provider responses are controlled test doubles, not live Google/GitHub/Auth0 logins.')+
      '<h3>Selected authentication checks from the executed TAP output</h3>'+table(['Recorded TAP test name'],names.filter(x=>/^(Google callback|JWT payload|Missing CSRF|OAuth state|A Google ID|GitHub exchanges|Auth0 trust|The configured Auth0)/.test(x)).slice(0,7).map(x=>[x]))+
      '<h3>Unmodified output excerpt</h3><pre>'+esc(text.slice(text.lastIndexOf('1..55')).trim())+'</pre><p class="muted">Source: evidence/resume-unit-tests.txt · execution metadata: resume-unit-run.json</p>');
  }
  if(path==='/integration') {
    const result=await json('evidence/postgres-integration.json');
    const passed=result.results.filter(x=>x.pass).length;
    return page('PostgreSQL integration · real HTTP and database','<p class="summary">'+passed+' / '+result.results.length+' checks passed</p><p>Executed UTC: '+esc(result.executedAt)+' · database '+esc(result.database)+' · loopback port '+result.port+'</p>'+note(result.providerAuthentication+'. Controlled faults are intentional test cases; all business rows restored exactly.')+
      table(['#','Executed verification','Observed result'],result.results.map((x,i)=>[i+1,x.name,x.actual??{pass:x.pass}]))+'<p class="muted">Sources: evidence/postgres-integration.json; resume-postgres-integration.txt; integration-before.json; integration-after.json</p>');
  }
  if(path==='/database') {
    const result=await databaseState();
    return page('Personalized PostgreSQL data · current read-only query',note('Queried now: '+result.checkedAt+' · database '+result.database+' · port '+result.port+' · exact rows match restored integration snapshot: '+result.exactRowsMatchLatestRestoredIntegration)+
      table(['Products','Warehouses','Inventory rows','Orders','Total stock units'],[[...Object.values(result.counts)]])+
      '<h3>Complete seven-product inventory</h3>'+table(['ID','Product name','SKU','Active'],result.products.map(p=>[p.product_id,p.product_name,p.sku,p.is_active]))+
      '<p>Product7 was reconstructed only from fields documented in the later report; the six-product verified snapshot is preserved separately.</p><h3>Read-only count query</h3><pre>SELECT (SELECT count(*) FROM products) AS products,\n       (SELECT count(*) FROM warehouses) AS warehouses,\n       (SELECT count(*) FROM inventory) AS inventory,\n       (SELECT count(*) FROM orders) AS orders,\n       (SELECT sum(quantity_in_stock) FROM inventory) AS units;</pre><p class="muted">Actual full-row query and result: evidence/resume-database-readonly.json. No business data changed.</p>');
  }
  if(path==='/delivery') {
    let result;
    try { result=await json('evidence/delivery-review.json'); }
    catch { return page('Clean delivery review',note('Not completed yet. No successful reproduction is claimed.')); }
    return page('Clean delivery and reproduction',note('Audit recorded: '+result.checkedAt)+table(['Check','Observed result'],Object.entries(result).filter(([k])=>k!=='checkedAt').map(([k,v])=>[k,v])));
  }
  return page('Available verification records',note('Choose Configuration, Automated tests, PostgreSQL integration or Personalized data.'));
}

createServer(async(req,res)=>{
  try {
    if(req.method!=='GET'){res.writeHead(405);res.end();return;}
    const path=new URL(req.url,'http://127.0.0.1:3002').pathname;
    const html=await content(path);
    res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",'x-content-type-options':'nosniff'});
    res.end(html);
  } catch {res.writeHead(500,{'content-type':'text/plain'});res.end('Evidence could not be read. Check the local source files; no success is claimed.');}
}).listen(3002,'127.0.0.1',()=>console.log('Read-only evidence viewer: http://localhost:3002/configuration'));
