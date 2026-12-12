import { prisma } from "@/lib/prisma";
import { context, scope, reply, target } from "@/lib/discovery/access";
const types = new Set(["document", "topic", "term", "saved_search"]);
export async function GET(req, { params }) {
    const c = await context(params);
    if (c.error)
        return c.error;
    const rows = await prisma.watch.findMany({
        where: scope(c), orderBy: {
            createdAt: "desc"
        }
    });
    const result = [];
    for (const w of rows) {
        const t = await target(c, w.targetType, w.targetId);
        result.push(t ? {
            ...w, ...t
        } : {
            id: w.id, label: "Unavailable target", unavailable: true
        });
    }
    return reply(result);
}
export async function POST(req, { params }) {
    const c = await context(params);
    if (c.error)
        return c.error;
    const b = await req.json().catch(() => null);
    if (!b || !types.has(b.targetType) || typeof b.targetId !== "string")
        return reply({
            error: "Invalid target"
        }, 400);
    if (!await target(c, b.targetType, b.targetId))
        return reply({
            error: "Not found"
        }, 404);
    const where = {
        ...scope(c), targetType: b.targetType, targetId: b.targetId
    };
    try {
        const existing = await prisma.watch.findFirst({
            where
        });
        return reply(existing || await prisma.watch.create({
            data: where
        }));
    }
    catch (e) {
        if (e.code === "P2002")
            return reply({
                error: "Already followed"
            }, 409);
        throw e;
    }
}
export async function DELETE(req, { params }) {
    const c = await context(params);
    if (c.error)
        return c.error;
    const id = new URL(req.url).searchParams.get("id");
    if (!id)
        return reply({
            error: "Missing id"
        }, 400);
    await prisma.watch.deleteMany({
        where: {
            ...scope(c), id
        }
    });
    return reply({
        ok: true
    });
}
