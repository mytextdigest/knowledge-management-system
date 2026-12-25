import {NextResponse} from 'next/server';
import {getServerSession} from 'next-auth';
import {prisma} from '@/lib/prisma';
import {resolveOrgRole} from '@/lib/orgGuard';
import {validOutcome,addDays} from '@/lib/governance/reviewCycles.mjs';
import {AUDIT_EVENTS} from '@/lib/audit/events';
import {notify} from '@/lib/notifications/notify';
import {withReason} from '@/lib/notifications/types.mjs';
const fail=(error,status)=>NextResponse.json({error},{status});
export async function POST(req,{params}){const {orgId,reviewId}=await params;const session=await getServerSession();if(!session?.user?.email)return fail('Unauthorized',401);const {user,role}=await resolveOrgRole(session.user.email,orgId);if(!user||!role)return fail('Forbidden',403);let b;try{b=await req.json()}catch{return fail('Invalid JSON',400)}if(!validOutcome(b?.outcome)||typeof(b?.note??'')!=='string'||(b.note||'').length>2000)return fail('Invalid outcome or note',400);if(b.outcome!=='valid'&&!(b.note||'').trim())return fail('Reason required',400);try{const result=await prisma.$transaction(async tx=>{const record=await tx.reviewRecord.findFirst({where:{id:reviewId,orgId,status:'pending'},include:{policy:true,document:{select:{id:true,ownerId:true,lifecycle:true,deletedAt:true}}}});if(!record)return null;if(record.reviewerId!==user.id&&role!=='super_admin')throw new Error('FORBIDDEN');if(record.document.deletedAt)throw new Error('GONE');const claim=await tx.reviewRecord.updateMany({where:{id:reviewId,status:'pending'},data:{status:b.outcome,completedAt:new Date(),note:(b.note||'').trim()||null}});if(claim.count!==1)throw new Error('CONFLICT');const next=addDays(new Date(),record.policy.intervalDays);await tx.document.update({where:{id:record.documentId},data:{lastReviewedAt:new Date(),nextReviewAt:b.outcome==='valid'?next:null,...(b.outcome==='update'?{lifecycle:'draft'}:{})}});await tx.auditLog.create({data:{orgId,actorUserId:user.id,action:AUDIT_EVENTS.REVIEW_COMPLETED,entityType:'document',entityId:record.documentId,metadata:{reviewId,outcome:b.outcome}}});return {documentId:record.documentId,ownerId:record.document.ownerId,outcome:b.outcome}} ,{isolationLevel:'Serializable'});if(!result)return fail('Review not pending',409);if(result.outcome==='retire'&&result.ownerId){
  await notify({
    orgId,
    userIds:[result.ownerId],
    type:'review.due',
    title:'Document retirement recommended',
    body:withReason('A periodic review recommended retiring this document. Submit a decommission workflow for approval before changing its lifecycle.',b.note),
    link:`/document?id=${encodeURIComponent(result.documentId)}`
  });
}
if(result.outcome==='update'&&result.ownerId)await notify({orgId,userIds:[result.ownerId],type:'review.due',title:'Document update requested',body:withReason('Periodic review found this document needs updating.',b.note),link:`/document?id=${encodeURIComponent(result.documentId)}`});return NextResponse.json({status:result.outcome});}catch(e){if(e.message==='FORBIDDEN')return fail('Forbidden',403);if(e.message==='GONE')return fail('Document unavailable',409);if(e.message==='CONFLICT'||e.code==='P2034')return fail('Concurrent review; retry',409);console.error(e);return fail('Unable to complete review',500)}}
