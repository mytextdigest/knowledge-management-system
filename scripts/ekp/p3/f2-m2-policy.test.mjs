import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultEmail,hourAgo,termMatches,discoveryScope,groupUpdates} from '../../../src/lib/watch/policy.mjs';
test('discovery email defaults',()=>{assert.equal(defaultEmail('watch.document_changed'),true);assert.equal(defaultEmail('watch.new_match'),false);assert.equal(defaultEmail('saved_search.new_results'),false)});
test('term matching includes descendants but not deprecated terms',()=>{assert.equal(termMatches({id:'child',ancestorIds:['parent'],status:'active'},'parent'),true);assert.equal(termMatches({id:'child',ancestorIds:['parent'],status:'deprecated'},'parent'),false)});
test('hourly throttle boundary',()=>assert.equal(hourAgo(new Date(3600000)).getTime(),0));

test('discovery scope restricts both branches to org and members to departments',()=>{const w=discoveryScope('org','user',false);assert.equal(w.lifecycle,'published');assert.equal(w.deletedAt,null);assert.equal(w.OR[0].orgId,'org');assert.equal(w.OR[1].project.orgId,'org');assert.equal(w.OR[1].project.department.members.some.userId,'user');assert.equal(discoveryScope('org','user',true).OR[1].project.department,undefined)});
test('home groups only matching types in same UTC hour',()=>{const rows=[{id:'a',type:'watch.new_match',createdAt:'2026-12-15T10:01:00Z'},{id:'b',type:'watch.new_match',createdAt:'2026-12-15T10:59:00Z'},{id:'c',type:'watch.new_match',createdAt:'2026-12-15T11:00:00Z'},{id:'d',type:'watch.document_changed',createdAt:'2026-12-15T10:01:00Z'}];assert.deepEqual(groupUpdates(rows).map(x=>x.count),[2,1,1]);assert.equal(groupUpdates([]).length,0)});
