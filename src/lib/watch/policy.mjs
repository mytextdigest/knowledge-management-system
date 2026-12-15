export const discoveryTypes = ['watch.document_changed','watch.new_match','saved_search.new_results'];
export const defaultEmail = type => !['watch.new_match','saved_search.new_results'].includes(type);
export const hourAgo = now => new Date(now.getTime()-3600000);
export const termMatches = (term, id) => term.status === 'active' && (term.id === id || term.ancestorIds.includes(id));

// Keep the org boundary and published-only discovery policy explicit.
export function discoveryScope(orgId, userId, admin, lifecycle = 'published') {
 const member = admin ? {} : {department:{members:{some:{userId}}}};
 return {deletedAt:null,lifecycle,OR:[{scope:'repository',orgId,...(admin?{}:{OR:[{departmentId:null},member]})},{project:{scope:'org',orgId,...member}}]};
}
export function groupUpdates(rows) {
 const groups = new Map();
 for (const row of rows) {
  const hour = new Date(row.createdAt).toISOString().slice(0,13);
  const key = `${row.type}:${hour}`;
  const existing = groups.get(key);
  if(existing) existing.count++;
  else groups.set(key,{...row,count:1});
 }
 return [...groups.values()];
}
