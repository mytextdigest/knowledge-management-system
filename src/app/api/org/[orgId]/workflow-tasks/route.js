import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { prisma } from '@/lib/prisma';
import { resolveOrgRole } from '@/lib/orgGuard';
import { normalizeTaskFilter, taskWhere } from '@/lib/workflows/taskInbox.mjs';

// The oldest open tasks and the latest finished ones, so the limit never hides what has waited longest.
const ORDER = {
  pending: [{ createdAt: 'asc' }, { id: 'asc' }],
  completed: [{ decidedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
  all: [{ createdAt: 'desc' }, { id: 'desc' }],
};
const SELECT = {
  id: true, status: true, createdAt: true, decidedAt: true,
  stage: { select: { name: true, position: true, approvalMode: true } },
  decisions: { select: { comment: true } },
  instance: {
    select: {
      id: true, status: true, documentId: true, submittedById: true, createdAt: true, targetLifecycle: true,
      submittedBy: { select: { name: true, email: true } },
      document: { select: { id: true, filename: true, contentType: true, deletedAt: true } },
      definition: { select: { name: true, kind: true, _count: { select: { stages: true } } } },
    },
  },
};

export async function GET(request, { params }) {
  const { orgId } = await params;
  const session = await getServerSession();
  if (!session?.user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !role) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const filter = normalizeTaskFilter(new URL(request.url).searchParams.get('status'));
  try {
    const where = taskWhere({ orgId, userId: user.id, filter });
    const [items, total, pendingCount] = await Promise.all([
      prisma.workflowTask.findMany({ where, orderBy: ORDER[filter], take: 100, select: SELECT }),
      prisma.workflowTask.count({ where }),
      prisma.workflowTask.count({ where: taskWhere({ orgId, userId: user.id, filter: 'pending' }) }),
    ]);
    return NextResponse.json({ items, total, pendingCount, filter, limit: 100 });
  } catch (error) {
    console.error('Workflow task inbox failed', error);
    return NextResponse.json({ error: 'Unable to load tasks' }, { status: 500 });
  }
}
