import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import OpenAI from "openai";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import s3Client from "@/lib/s3.mjs";
import { resolveOrgRole, isSuperAdmin } from "@/lib/orgGuard";
import { getSetting } from "@/lib/settings";
import { getOrgOpenAIKey } from "@/utils/key_helper";
import { LOGO_MAX_BYTES, sniffLogoType } from "@/lib/branding/colors.mjs";
import { suggestBrandSchemes } from "@/lib/branding/suggest";

export const dynamic = "force-dynamic";

// POST { image: "data:image/png;base64,…", palette?: ["#rrggbb"] }
//   or { useCurrentLogo: true }
// Super admin. Suggests colour schemes from the logo with the org's own
// OpenAI key. Nothing is saved: the admin applies a scheme separately.
export async function POST(req, { params }) {
  const session = await getServerSession();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { orgId } = await params;
  const { user, role } = await resolveOrgRole(session.user.email, orgId);
  if (!user || !role) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!isSuperAdmin(role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const apiKey = await getOrgOpenAIKey(orgId);
  if (!apiKey) return NextResponse.json({ error: "Add your OpenAI API key in Org Settings → API key to use AI suggestions.", code: "NO_API_KEY" }, { status: 400 });

  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  let bytes;
  if (body?.useCurrentLogo) {
    const branding = await getSetting(orgId, "branding", { fresh: true });
    if (!branding.logoKey) return NextResponse.json({ error: "There is no saved logo yet. Upload one." }, { status: 400 });
    const obj = await s3Client.send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: branding.logoKey }));
    bytes = new Uint8Array(await obj.Body.transformToByteArray());
  } else {
    const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(body?.image || ""));
    if (!match) return NextResponse.json({ error: "Send the logo as a PNG or JPG image." }, { status: 400 });
    bytes = new Uint8Array(Buffer.from(match[2], "base64"));
  }
  if (bytes.length > LOGO_MAX_BYTES) return NextResponse.json({ error: "The logo is over 1 MB. Export a smaller PNG or JPG." }, { status: 413 });
  const type = sniffLogoType(bytes);
  if (!type) return NextResponse.json({ error: "The logo must be a PNG or JPG image (SVG and other formats are not accepted)." }, { status: 415 });

  try {
    const schemes = await suggestBrandSchemes({
      openai: new OpenAI({ apiKey }),
      imageDataUrl: `data:${type};base64,${Buffer.from(bytes).toString("base64")}`,
      palette: Array.isArray(body?.palette) ? body.palette : [],
    });
    if (!schemes.length) return NextResponse.json({ error: "The AI didn't return usable colours. Try again." }, { status: 502 });
    return NextResponse.json({ schemes });
  } catch (error) {
    console.error("Brand scheme suggestion failed:", error?.message);
    const status = error?.status === 401 ? 400 : 502;
    return NextResponse.json({ error: status === 400 ? "The organization's OpenAI key was refused. Check it in Org Settings → API key." : "The AI suggestion failed. Try again in a moment." }, { status });
  }
}
