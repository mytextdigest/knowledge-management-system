import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(`../../../${path}`, import.meta.url), 'utf8');
async function access() {
  const calls = [];
  const prisma = {
    topic: { findFirst: async ({where}) => { calls.push(where); return where.orgId === 'o' && where.scope === 'repository' && where.id === 't' ? {name:'Topic'} : null; } },
    term: { findFirst: async ({where}) => { calls.push(where); return where.termSet.orgId === 'o' && where.status === 'active' && where.id === 'a' ? {label:'Term'} : null; } },
    document: { findMany: async () => { throw Error('Unexpected document scan'); }, findFirst: async () => ({filename:'Restricted'}) },
  };
  const adapters = {'next-auth':{getServerSession:async()=>null}, 'next/server':{NextResponse:{}}, '@/lib/prisma':{prisma}, '@/lib/orgGuard':{resolveOrgRole:async()=>({})}, '@/lib/access/documentAccess':{canViewDocument:async()=>false}};
  const context = vm.createContext({encodeURIComponent});
  const mod = new vm.SourceTextModule(await read('src/lib/discovery/access.js'), {context});
  await mod.link(key => new vm.SyntheticModule(Object.keys(adapters[key]), function(){for(const [k,v] of Object.entries(adapters[key]))this.setExport(k,v);},{context}));
  await mod.evaluate();
  return {target:mod.namespace.target,calls};
}
test('active term and repository topic follow without document scans',async()=>{const {target}=await access();const c={orgId:'o',userId:'u',role:'member'};assert.equal((await target(c,'term','a')).label,'Term');assert.equal((await target(c,'topic','t')).label,'Topic');});
test('foreign targets and inactive terms are rejected; document ACL retained',async()=>{const {target}=await access();const c={orgId:'o',userId:'u',role:'member'};assert.equal(await target({...c,orgId:'foreign'},'term','a'),null);assert.equal(await target({...c,orgId:'foreign'},'topic','t'),null);assert.equal(await target(c,'term','inactive'),null);assert.equal(await target(c,'document','d'),null);});
test('repository cards share a provider outside the document map',async()=>{const page=await read('src/app/(app)/org/[orgId]/repository/page.jsx');assert.equal((page.match(/<WatchProvider\b/g)||[]).length,1);for(const file of ['RepositoryDocumentCard','RepositoryTable','RepositorySplitView','DocumentDetail','DocumentParts'])assert.doesNotMatch(await read(`src/components/repository/${file}.jsx`),/WatchProvider/);const ui=await read('src/components/discovery/Discovery.jsx');assert.match(ui,/shared\s*\?\s*\(?\s*<FollowControl\b/);assert.doesNotMatch(ui,/window\.(prompt|confirm|alert)/);});
