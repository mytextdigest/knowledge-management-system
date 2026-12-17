import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import LandingHome from '@/components/landing/LandingHome';

export const dynamic = 'force-dynamic';

// EKP E1.1 (F1-M2): the org landing page is every user's entry point.
// Departments stay one click away in the sidebar.
export default async function OrgHomePage({ params }) {
  const { orgId } = await params;

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/auth/signin');

  const membership = await prisma.organizationMember.findUnique({
    where: { orgId_userId: { orgId, userId: session.user.id } },
  });
  if (!membership) redirect('/welcome-back');

  return <LandingHome orgId={orgId} />;
}
