import test from 'node:test';import assert from 'node:assert/strict';
import {departmentScope,dateWindow,reportCsv,qualityMetrics} from '../../../src/lib/analytics/quality.mjs';
import {newKey,hashKey,authenticateReporting,pagination} from '../../../src/lib/analytics/reporting.mjs';
import {scanSearchGaps} from '../../../src/lib/analytics/gapScan.mjs';
import {readFileSync} from 'node:fs';
test('role and department isolation',()=>{for(const role of ['employee','member','guest',null])assert.equal(departmentScope(role,['a'],'a'),null);assert.equal(departmentScope('dept_admin',['a'],'b'),null);assert.deepEqual(departmentScope('dept_admin',['a'],null),{departmentId:{in:['a']}});});
test('date and pagination validation',()=>{assert.throws(()=>dateWindow(new URLSearchParams('from=2026-02-30')));assert.throws(()=>pagination(new URLSearchParams('pageSize=501')));assert.equal(pagination(new URLSearchParams('page=2')).skip,100);});
test('formula safe CSV',()=>assert.equal(reportCsv([{q:'=1'}],['q']),"q\r\n'=1"));
test('key authentication scopes and rejects revoked keys',async()=>{const key=newKey();assert.equal(key.length,68);const db={reportingApiKey:{findFirst:async({where})=>{assert.equal(where.revokedAt,null);return where.keyHash===hashKey(key)?{id:'k',orgId:'a'}:null;}}};assert.equal((await authenticateReporting(db,'Bearer '+key)).orgId,'a');assert.equal(await authenticateReporting(db,'Bearer '+newKey()),null);assert.equal(await authenticateReporting(db,key),null);});
test('quality denominators and null handling',async()=>{const counts=[10,2,3,5,7,2,4,1];const db={searchEvent:{count:async()=>counts.shift(),findMany:async()=>[{orgMessage:{feedback:'up'}}],groupBy:async()=>[{normalizedQuery:'x',_count:{_all:2}}]},searchClick:{aggregate:async()=>({_avg:{dwellSeconds:12},_count:{dwellSeconds:2}})}};const r=await qualityMetrics(db,{orgId:'a'});assert.equal(r.ctr1,30);assert.equal(r.ctr10,70);assert.equal(r.lowConfidenceRate,25);assert.equal(r.feedback.up,1);});
test('gap scan replaces only linked org snapshot and retains query IDs',async()=>{let n=0;const db={searchEvent:{findMany:async({where})=>{assert.equal(where.orgId,'a');return n++?[]:[{id:'x',normalizedQuery:'q',resultCount:0,createdAt:new Date()}];}},$transaction:async fn=>fn({knowledgeGap:{deleteMany:async({where})=>assert.equal(where.orgId,'a'),createMany:async({data})=>assert.deepEqual(data[0].queryIds,['x'])}})};assert.deepEqual(await scanSearchGaps(db,{orgId:'a'}),{gaps:1});});
test('reporting route uses key org and no content output',()=>{const s=readFileSync('src/app/api/reporting/v1/[dataset]/route.js','utf8');assert.match(s,/orgId=key.orgId/);assert.match(s,/repositoryAccessWhere/);assert.match(s,/columns\[dataset\]/);assert.match(s,/status:403/);});

import {metricScope,metricBreakdown} from '../../../src/lib/analytics/quality.mjs';
test('drill-through preserves tenant and department scope for every metric',()=>{const where={orgId:'a',departmentId:{in:['d']},createdAt:{gte:new Date()}};for(const metric of ['total','noResults','ctr1','ctr3','ctr10','reformulationRate','averageDwellSeconds','dwellSamples','lowConfidenceRate','knownConfidenceAnswers']){const scope=metricScope(where,metric);for(const k of Object.keys(where))assert.deepEqual(scope[k],where[k]);}assert.equal(metricScope(where,'unknown'),null);});
test('drill-through is bounded and aggregate only',async()=>{const db={searchEvent:{groupBy:async args=>{assert.equal(args.take,51);assert.equal(args.skip,50);assert.deepEqual(args.by,['normalizedQuery']);return Array.from({length:51},(_,i)=>({normalizedQuery:String(i),_count:{_all:1},userId:'private'}));}}};const r=await metricBreakdown(db,{orgId:'a'},'total',2);assert.equal(r.rows.length,50);assert.equal(r.hasMore,true);assert.deepEqual(Object.keys(r.rows[0]),['query','count']);});

// 2026-12-03 review fixes
import {sourceSystemOf} from '../../../src/lib/analytics/quality.mjs';
import {dedupeGaps} from '../../../src/lib/analytics/gapScan.mjs';
import {readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
test('source system read from repository option and search-page filters, unknown values dropped',()=>{assert.equal(sourceSystemOf({sourceProvider:'sharepoint'}),'sharepoint');assert.equal(sourceSystemOf({filters:{sourceProvider:'servicenow'}}),'servicenow');assert.equal(sourceSystemOf({filters:{sourceProvider:'evil'}}),null);assert.equal(sourceSystemOf({}),null);assert.match(readFileSync('src/lib/search/searchService.js','utf8'),/sourceSystemOf\(options\)/);});
test('knowledge gaps deduplicated by topic, highest score kept',()=>{const g=[{topic:'Pumps',gapScore:9,id:'linked'},{topic:' pumps ',gapScore:5,id:'legacy'},{topic:'valves',gapScore:4}];assert.deepEqual(dedupeGaps(g).map(x=>x.id??x.topic),['linked','valves']);assert.equal(dedupeGaps(g,1).length,1);assert.match(readFileSync('src/app/api/org/[orgId]/health/route.js','utf8'),/dedupeGaps\(topGaps, TOP_GAPS\)/);});
test('every analytics and reporting endpoint is gated (D-12 static guard)',()=>{
  const files=[];const walk=d=>{for(const f of readdirSync(d)){const p=join(d,f);if(statSync(p).isDirectory())walk(p);else if(f==='route.js')files.push(p);}};
  for(const d of ['src/app/api/org/[orgId]/analytics','src/app/api/reporting'])walk(d);
  files.push('src/app/api/org/[orgId]/health/route.js','src/app/api/org/[orgId]/reporting-keys/route.js');
  assert.ok(files.length>=7);
  for(const f of files){const s=readFileSync(f,'utf8');
    if(f.includes('api/reporting/'))assert.match(s,/authenticateReporting\(/,f);
    else{assert.match(s,/getServerSession\(/,f);assert.match(s,/resolveOrgRole\(/,f);assert.match(s,/super_admin|isSuperAdmin/,f);assert.match(s,/403/,f);}}
});
