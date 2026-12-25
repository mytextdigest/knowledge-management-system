import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import OpenAI from "openai";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { getAccessibleExperts } from "@/lib/knowledgeContext";
import { resolveOpenAIKey } from "@/utils/key_helper";
import { expertDirectory } from "@/lib/experts/directory";

// Enough person-topic rows to group into people without cutting anyone's topics short.
const DIRECTORY_ROWS = 500;

export async function GET(req, { params }) {
  const session=await getServerSession();
  if(!session?.user?.email) return NextResponse.json({error:'Unauthorized'},{status:401});
  const {orgId}=await params;
  const {user,role}=await resolveOrgRole(session.user.email,orgId);
  if(!user||!role) return NextResponse.json({error:'Forbidden'},{status:403});
  const searchParams = new URL(req.url).searchParams;
  const query=searchParams.get('q')||'';
  const topicId=searchParams.get('topicId')||null;
  const limit=searchParams.get('limit')||20;
  const departmentId=searchParams.get('departmentId')||null;
  const byPerson=searchParams.get('groupBy')==='person';

  // Rank topics by meaning rather than requiring an exact substring match -
  // falls back to word-based text matching (inside getAccessibleExperts) if
  // no key is configured or the embedding call fails.
  let queryEmbedding = null;
  const trimmedQuery = query.trim();
  if (trimmedQuery) {
    try {
      const apiKey = await resolveOpenAIKey({ userId: user.id, orgId });
      if (apiKey) {
        const openai = new OpenAI({ apiKey });
        const embRes = await openai.embeddings.create({ model: "text-embedding-3-small", input: trimmedQuery });
        queryEmbedding = embRes.data[0].embedding;
      }
    } catch (err) {
      console.error("Expert search embedding failed, falling back to text search:", err);
    }
  }

  const search={orgId,userId:user.id,query,topicId,departmentId,isSuperAdmin:isSuperAdmin(role),queryEmbedding};
  if(byPerson){
    const rows=await getAccessibleExperts({...search,limit:DIRECTORY_ROWS,maxLimit:DIRECTORY_ROWS});
    const people=await expertDirectory({orgId,viewerUserId:user.id,role,rows});
    return NextResponse.json({people,viewerUserId:user.id,truncated:rows.length===DIRECTORY_ROWS});
  }
  const experts=await getAccessibleExperts({...search,limit});
  return NextResponse.json({ experts, viewerUserId: user.id, canAdminConfirm: role === "dept_admin" || isSuperAdmin(role) });
}
