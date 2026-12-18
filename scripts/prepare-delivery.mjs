// Build a source-only delivery and verify an independent installation with a fresh database.
import { readdir, readFile, writeFile, mkdir, copyFile, stat } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import dotenv from '../app/node_modules/dotenv/lib/main.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const stamp=new Date().toISOString().replace(/[-:.]/g,'').toLowerCase();
const mode=process.argv[2]||'verify';
const sha=data=>createHash('sha256').update(data).digest('hex');
const privateConfig=dotenv.parse(await readFile(join(root,'app/.env')));
const privateValues=Object.entries(privateConfig).filter(([k,v])=>/SECRET|PASSWORD|TOKEN|COOKIE/i.test(k)&&v.length>=12).map(([,v])=>Buffer.from(v));
const env={...process.env,...privateConfig};
assert.equal(env.PGHOST,'127.0.0.1');
assert.equal(env.PGPORT,'55434');
assert.equal(env.PGDATABASE,'stockflow_auth');
const includedRoots=['README.md','CONTEXTO_PARA_CLAUDE.md','.gitignore','app','docs','scripts'];
const evidenceFiles=['bitacora.md','REPRODUCTION_COMMANDS.md','resume-unit-tests.txt','resume-unit-run.json',
  'resume-postgres-integration.txt','resume-integration-run.json','postgres-integration.json',
  'integration-before.json','integration-after.json','resume-database-readonly.json',
  'resume-safe-configuration.json','live-token-natural-expiry.json','live-google-natural-expiry-checks.txt',
  'live-google-logout-revocation.txt','live-github-logout-revocation.txt','live-auth0-logout-resource-checks.txt',
  'baseline/verified-business-snapshot.json','baseline/comparison.json',
  'delivery-review.json','reproduction-npm-ci.txt','reproduction-unit-tests.txt',
  'reproduction-postgres-integration.json','reproduction-postgres-integration.txt','screenshots/manifest.json'];
const excludedDirectory=new Set(['node_modules','runtime','.git','logs','pgdata','pgdata_auth','resultados','informe']);
const excludedFile=path=>/^\.env(?:\.|$)/.test(path)&&path!=='.env.example'||/\.(backup|zip|pdf|png|key|pem|pfx|log)$/i.test(path);
async function walk(path) {
  const info=await stat(path);
  if(!info.isDirectory()) return excludedFile(path.split(/[\\/]/).at(-1))?[]:[path];
  const out=[];
  for(const entry of await readdir(path,{withFileTypes:true})) {
    if(excludedDirectory.has(entry.name)||excludedFile(entry.name))continue;
    out.push(...await walk(join(path,entry.name)));
  }
  return out;
}
async function sourceFiles(){
  const files=[];
  for(const path of includedRoots)files.push(...await walk(join(root,path)));
  for(const path of evidenceFiles){const full=join(root,'evidence',path);try{await stat(full);files.push(full);}catch{}}
  return [...new Set(files)].sort();
}
async function copySource(target) {
  await mkdir(target,{recursive:true});
  for(const path of await sourceFiles()) {
    const dest=join(target,relative(root,path));await mkdir(dirname(dest),{recursive:true});await copyFile(path,dest);
  }
}
async function audit(target) {
  async function checkExcluded(directory) {
    for(const entry of await readdir(directory,{withFileTypes:true})) {
      const full=join(directory,entry.name);
      assert(!excludedDirectory.has(entry.name),'Excluded directory found in delivery: '+relative(target,full));
      assert(!excludedFile(entry.name),'Excluded file found in delivery: '+relative(target,full));
      if(entry.isDirectory())await checkExcluded(full);
    }
  }
  await checkExcluded(target);
  const payload=[];const findings=[];
  for(const path of await walk(target)) {
    const name=relative(target,path).replaceAll('\\','/');
    if(name==='docs/DELIVERY_AUDIT.json')continue;
    const bytes=await readFile(path);
    if(privateValues.some(value=>bytes.includes(value)))findings.push({path:name,rule:'private_environment_value'});
    const text=bytes.toString('utf8');
    if(/eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{20,}/.test(text))findings.push({path:name,rule:'complete_jwt'});
    if(/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/.test(text))findings.push({path:name,rule:'private_key'});
    if(/(?:gh[opusr]_[A-Za-z0-9]{20,}|GOCSPX-[A-Za-z0-9_-]{15,})/.test(text))findings.push({path:name,rule:'provider_credential'});
    if(/stockflow(?:\.sid|_auth0)=[^\s;"']{16,}/.test(text))findings.push({path:name,rule:'session_cookie_value'});
    payload.push({path:name,bytes:bytes.length,sha256:sha(bytes)});
  }
  assert.equal(findings.length,0,'Secret review blocked delivery: '+JSON.stringify(findings));
  const audit={checkedAt:new Date().toISOString(),files:payload.length,knownPrivateValuesChecked:privateValues.length,
    secretFindings:findings,excluded:['.env','credentials','cookies','complete tokens','node_modules','PostgreSQL physical data','runtime','screenshots','Git metadata','binary backups'],payload};
  await writeFile(join(target,'docs/DELIVERY_AUDIT.json'),JSON.stringify(audit,null,2));
  return audit;
}
async function run(executable,args,cwd,environment,logName) {
  const log=join(root,'evidence',logName);const chunks=[];
  const child=spawn(executable,args,{cwd,env:environment,windowsHide:true,stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',x=>chunks.push(x));child.stderr.on('data',x=>chunks.push(x));
  const code=await new Promise((done,reject)=>{child.on('error',reject);child.on('close',done);});
  const text=Buffer.concat(chunks).toString('utf8');await writeFile(log,text);
  assert.equal(code,0,'Command failed; see evidence/'+logName);
  return text;
}
const statePath=join(root,'runtime/delivery-state.json');
if(mode==='refresh') {
  const state=JSON.parse(await readFile(statePath,'utf8'));
  await copySource(state.candidate);
  const review=await audit(state.candidate);
  for(const x of state.testedApplicationFiles)assert.equal(sha(await readFile(join(state.candidate,x.path))),x.sha256,'Application changed since reproduction: '+x.path);
  state.sourceOnlyFiles=review.files;state.finalReviewedAt=new Date().toISOString();
  await writeFile(statePath,JSON.stringify(state,null,2));
  console.log(JSON.stringify({candidate:state.candidate,files:review.files,secretFindings:0,applicationMatchesReproduction:true}));
} else {
  const candidate=join(root,'delivery','StockFlow_Token_Authentication_Romero_Jhonny_'+stamp);
  const replica=join(root,'runtime','reproduction_'+stamp);
  await copySource(candidate);const review=await audit(candidate);
  await mkdir(replica,{recursive:true});
  for(const x of review.payload){const dest=join(replica,x.path);await mkdir(dirname(dest),{recursive:true});await copyFile(join(candidate,x.path),dest);assert.equal(sha(await readFile(dest)),x.sha256);}
  const database='stockflow_auth_repro_'+stamp.replace(/[^a-z0-9]/g,'');
  assert.match(database,/^stockflow_auth_repro_[a-z0-9]+$/);
  const reproEnv={...env,PGDATABASE:database,SESSION_SECRET:randomBytes(48).toString('base64url'),JWT_SECRET:randomBytes(48).toString('base64url'),
    AUTH0_DOMAIN:'',AUTH0_CLIENT_ID:'',AUTH0_CLIENT_SECRET:'',AUTH0_SECRET:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:'',GITHUB_CLIENT_ID:'',GITHUB_CLIENT_SECRET:'',
    LOG_FILE:join(replica,'runtime','verification.ndjson')};
  // No private .env is copied: the database password exists only in the subprocess environment.
  await run(env.PSQL,['-X','-v','ON_ERROR_STOP=1','-d','postgres','-c',`CREATE DATABASE "${database}";`],root,env,'reproduction-create-database.txt');
  for(const [index,file] of ['01_stockflow_adaptado.sql','02_preserved_personalized_data.sql'].entries())
    await run(env.PSQL,['-X','-v','ON_ERROR_STOP=1','-f',join(replica,'app/database',file)],root,reproEnv,'reproduction-import-'+index+'.txt');
  const npmCli=join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js');
  const app=join(replica,'app');
  await run(process.execPath,[npmCli,'ci','--no-fund'],app,reproEnv,'reproduction-npm-ci.txt');
  const unit=await run(process.execPath,[npmCli,'test'],app,reproEnv,'reproduction-unit-tests.txt');
  assert.match(unit,/# pass 55\b/);assert.match(unit,/# fail 0\b/);
  await run(process.execPath,[npmCli,'run','test:integration'],app,reproEnv,'reproduction-postgres-integration.txt');
  const integration=JSON.parse(await readFile(join(replica,'evidence/postgres-integration.json'),'utf8'));
  assert.equal(integration.results.length,15);assert(integration.results.every(x=>x.pass));
  await copyFile(join(replica,'evidence/postgres-integration.json'),join(root,'evidence/reproduction-postgres-integration.json'));
  const tested=review.payload.filter(x=>/^app\/(?:src\/|public\/|test\/|package(?:-lock)?\.json)/.test(x.path));
  for(const x of tested)assert.equal(sha(await readFile(join(candidate,x.path))),x.sha256);
  const record={checkedAt:new Date().toISOString(),candidate:relative(root,candidate).replaceAll('\\','/'),
    replica:relative(root,replica).replaceAll('\\','/'),freshDatabase:database,port:55434,
    sourceOnlyFiles:review.files,secretFindings:0,envCopied:false,nodeModulesInDelivery:false,physicalDatabaseInDelivery:false,
    allCopiedHashesMatched:true,unitTests:'55/55',postgresqlChecks:'15/15',exactBusinessRowsRestored:integration.results.at(-1).pass,
    providerAuthentication:'Seeded test sessions and controlled provider tests; real-provider logins documented separately',
    publication:'Not performed; no ZIP uploaded'};
  await writeFile(join(root,'evidence/delivery-review.json'),JSON.stringify(record,null,2));
  await writeFile(statePath,JSON.stringify({...record,candidate,replica,testedApplicationFiles:tested},null,2));
  console.log(JSON.stringify(record));
}
