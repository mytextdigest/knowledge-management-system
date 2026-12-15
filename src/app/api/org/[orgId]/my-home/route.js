import { prisma } from '@/lib/prisma';
import { context,scope,reply } from '@/lib/discovery/access';
import { recipientWhere } from '@/lib/watch/events';
import { groupUpdates } from '@/lib/watch/policy.mjs';
import { matchingDocuments } from '@/lib/watch/scan';
export async function GET(req,{params}){
 const c=await context(params);if(c.error)return c.error;
 const access=await recipientWhere(prisma,c.orgId,c.userId);if(!access)return reply({error:'Forbidden'},403);
 const [views,searches,updates]=await Promise.all([
 prisma.documentInteraction.findMany({where:{...scope(c),type:'view',document:access},orderBy:{createdAt:'desc'},distinct:['documentId'],take:10,select:{document:{select:{id:true,filename:true}}}}),
 prisma.savedSearch.findMany({where:scope(c)}),
 prisma.notification.findMany({where:{...scope(c),type:{in:['watch.document_changed','watch.new_match','saved_search.new_results']}},orderBy:{createdAt:'desc'},take:20,select:{id:true,type:true,createdAt:true}})
 ]);
 const saved=await Promise.all(searches.map(async s=>({id:s.id,name:s.name,newCount:await matchingDocuments(prisma,s,s.lastSeenAt||s.createdAt).then(rows=>rows.length).catch(()=>null)})));
 return reply({recent:views.map(v=>v.document),saved,updates:groupUpdates(updates)});
}
