// EKP F1-M1 (E10): see what confidence real questions get in an org, to check
// or tune the `answers.confidence` setting. Read-only: it runs the same
// retrieval as chat (hybridOrgSearch, which logs no SearchEvent) and scores it.
// It makes one embedding call per question with the OpenAI key of --key-org.
//
//   unset DATABASE_URL
//   node --import ./scripts/task-12/register-alias-hook.mjs scripts/ekp/p3/f1-confidence-calibrate.mjs \
//     --org <orgId> --key-org <orgId whose OpenAI key to use> "question 1" "question 2" …
import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { getOrgOpenAIKey } from "@/utils/key_helper";
import { getSetting } from "@/lib/settings";
import { hybridOrgSearch } from "@/lib/hybridSearch";
import { computeConfidenceScore, documentEvidence, questionTerms } from "@/lib/answers/confidence.mjs";

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
const orgId = flag("--org");
const keyOrgId = flag("--key-org") || orgId;
const questions = args;
if (!orgId || !questions.length) {
  console.error('Usage: … f1-confidence-calibrate.mjs --org <orgId> [--key-org <orgId>] "question" …');
  process.exit(1);
}
try {
  const apiKey = await getOrgOpenAIKey(keyOrgId);
  if (!apiKey) throw new Error("That org has no OpenAI key");
  const admin = await prisma.organizationMember.findFirst({ where: { orgId, role: "super_admin" }, select: { userId: true } });
  if (!admin) throw new Error("The org has no super admin to search as");
  const settings = await getSetting(orgId, "answers.confidence");
  const openai = new OpenAI({ apiKey });
  for (const question of questions) {
    const emb = await openai.embeddings.create({ model: "text-embedding-3-small", input: [question] });
    const chunks = await hybridOrgSearch({
      queries: [question], embeddings: emb.data.map((d) => d.embedding), userId: admin.userId, orgId,
      limit: 8, isSuperAdmin: true, exactTermQuestion: question,
    });
    const outdatedIds = chunks.filter((c) => c.mayBeOutdated).map((c) => c.document_id);
    const r = computeConfidenceScore({ question, chunks, outdatedIds, settings });
    const evidence = documentEvidence(chunks, questionTerms(question)).slice(0, 5)
      .map((e) => `${e.match.toFixed(2)}[${e.matchedBy.join(",") || "-"}]`).join(" ");
    console.log(`${String(r.score ?? "—").padStart(4)} ${r.band.padEnd(6)} ${question}\n     signals ${JSON.stringify(r.signals)}\n     best documents ${evidence || "none"}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
