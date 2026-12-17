import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import s3Client from "@/lib/s3.mjs";
import { generateSignedUrl } from "@/lib/s3SignedUrl";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { getSetting, setSetting } from "@/lib/settings";
import { LOGO_MAX_BYTES, LOGO_TYPES, sniffLogoType } from "@/lib/branding/colors.mjs";

export const dynamic = "force-dynamic";

async function authorize(params) {
  const session = await getServerSession();
  if (!session?.user?.email) return { error: "Unauthorized", status: 401 };
  const { orgId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !role) return { error: "Forbidden", status: 403 };
  return { orgId, user, role };
}

// Any member: redirect to a short-lived signed URL for the logo.
export async function GET(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = await getSetting(auth.orgId, "branding", { fresh: true });
  if (!b.logoKey) return NextResponse.json({ error: "No logo" }, { status: 404 });
  // ?inline=1: the bytes from this origin, so the Branding tab can measure the
  // logo's colours in the browser (a canvas can't read the cross-origin S3 URL).
  if (new URL(req.url).searchParams.get("inline") === "1") {
    const obj = await s3Client.send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: b.logoKey }));
    const bytes = await obj.Body.transformToByteArray();
    return new NextResponse(bytes, { headers: { "Content-Type": obj.ContentType || "image/png", "Cache-Control": "private, max-age=300" } });
  }
  const res = NextResponse.redirect(await generateSignedUrl(b.logoKey), 302);
  res.headers.set("Cache-Control", "private, max-age=300");
  return res;
}

// Super admin: upload a PNG or JPG up to 1 MB (multipart field "file").
// The type is read from the file's bytes, not its name: SVG is refused so
// no script can ride in on a logo.
export async function POST(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!isSuperAdmin(auth.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let file;
  try { file = (await req.formData()).get("file"); } catch { return NextResponse.json({ error: "Send the logo as a file upload" }, { status: 400 }); }
  if (!file || typeof file.arrayBuffer !== "function") return NextResponse.json({ error: "Choose a logo file" }, { status: 400 });
  if (file.size > LOGO_MAX_BYTES) {
    return NextResponse.json({ error: `The logo is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 1 MB: export a smaller PNG or JPG.` }, { status: 413 });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffLogoType(bytes);
  if (!type) return NextResponse.json({ error: "The logo must be a PNG or JPG image (SVG and other formats are not accepted)." }, { status: 415 });

  const key = `branding/${auth.orgId}/logo`;
  await s3Client.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: bytes, ContentType: type, CacheControl: "private, max-age=300" }));
  const current = await getSetting(auth.orgId, "branding", { fresh: true });
  const version = Date.now().toString(36);
  await setSetting({ orgId: auth.orgId, key: "branding", value: { ...current, mode: "custom", logoKey: key, logoVersion: version }, actorUserId: auth.user.id });
  return NextResponse.json({ logoUrl: `/api/org/${auth.orgId}/branding/logo?v=${version}`, type: LOGO_TYPES[type] });
}

// Super admin: remove the logo; the app falls back to the KMS logo.
export async function DELETE(req, { params }) {
  const auth = await authorize(params);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!isSuperAdmin(auth.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const current = await getSetting(auth.orgId, "branding", { fresh: true });
  if (current.logoKey) await s3Client.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: current.logoKey })).catch(() => {});
  await setSetting({ orgId: auth.orgId, key: "branding", value: { ...current, logoKey: null, logoVersion: null }, actorUserId: auth.user.id });
  return NextResponse.json({ logoUrl: null });
}
