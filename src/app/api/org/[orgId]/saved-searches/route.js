import { prisma } from "@/lib/prisma";
import { context, scope, reply } from "@/lib/discovery/access";
import {
  normalize,
  resolveFacets,
  searchUrl,
} from "@/lib/discovery/filters.mjs";
export async function GET(req, { params }) {
  const c = await context(params);
  if (c.error) return c.error;
  const id = new URL(req.url).searchParams.get("run");
  if (id) {
    const s = await prisma.savedSearch.findFirst({
      where: {
        ...scope(c),
        id,
      },
    });
    if (!s)
      return reply(
        {
          error: "Not found",
        },
        404,
      );
    const { filters, notes } = await resolveFacets(prisma, c.orgId, s.filters);
    await prisma.savedSearch.updateMany({
      where: { ...scope(c), id },
      data: { lastSeenAt: new Date(), newDocumentIds: [] },
    });
    return reply({
      url: searchUrl(c.orgId, s.query, filters),
      notes,
    });
  }
  return reply(
    await prisma.savedSearch.findMany({
      where: scope(c),
      orderBy: {
        createdAt: "desc",
      },
    }),
  );
}
export async function POST(req, { params }) {
  const c = await context(params);
  if (c.error) return c.error;
  const b = await req.json().catch(() => null);
  if (
    !b ||
    (b.notify !== undefined && typeof b.notify !== "boolean") ||
    (b.replace !== undefined && typeof b.replace !== "boolean") ||
    typeof b.name !== "string" ||
    !b.name.trim() ||
    b.name.trim().length > 120
  )
    return reply(
      {
        error: "Invalid name",
      },
      400,
    );
  let data;
  try {
    data = normalize(b.query, b.filters);
  } catch (e) {
    return reply(
      {
        error: e.message,
      },
      400,
    );
  }
  const name = b.name.trim();
  const existing = await prisma.savedSearch.findFirst({
    where: {
      ...scope(c),
      name,
    },
  });
  if (existing && (!b.replace || existing.orgId !== c.orgId))
    return reply(
      {
        error: "Name already used",
      },
      409,
    );
  try {
    const row = existing
      ? await prisma.savedSearch.update({
          where: {
            id: existing.id,
            ...scope(c),
          },
          data: {
            ...data,
            notify: b.notify !== false,
            newDocumentIds: [],
            lastRunAt: new Date(),
            lastSeenAt: new Date(),
          },
        })
      : await prisma.savedSearch.create({
          data: {
            ...scope(c),
            ...data,
            name,
            notify: b.notify !== false,
          },
        });
    return reply(row, existing ? 200 : 201);
  } catch (e) {
    if (e.code === "P2002")
      return reply(
        {
          error: "Name already used",
        },
        409,
      );
    throw e;
  }
}
export async function PATCH(req, { params }) {
  const c = await context(params);
  if (c.error) return c.error;
  const b = await req.json().catch(() => null);
  if (
    !b ||
    (b.notify !== undefined && typeof b.notify !== "boolean") ||
    typeof b.id !== "string"
  )
    return reply(
      {
        error: "Invalid request",
      },
      400,
    );
  const data = {};
  if (b.name !== undefined) {
    if (
      typeof b.name !== "string" ||
      !b.name.trim() ||
      b.name.trim().length > 120
    )
      return reply(
        {
          error: "Invalid name",
        },
        400,
      );
    data.name = b.name.trim();
  }
  if (typeof b.notify === "boolean") data.notify = b.notify;
  if (!Object.keys(data).length)
    return reply(
      {
        error: "No changes",
      },
      400,
    );
  try {
    const r = await prisma.savedSearch.updateMany({
      where: {
        ...scope(c),
        id: b.id,
      },
      data,
    });
    return r.count
      ? reply({
          ok: true,
        })
      : reply(
          {
            error: "Not found",
          },
          404,
        );
  } catch (e) {
    if (e.code === "P2002")
      return reply(
        {
          error: "Name already used",
        },
        409,
      );
    throw e;
  }
}
export async function DELETE(req, { params }) {
  const c = await context(params);
  if (c.error) return c.error;
  const id = new URL(req.url).searchParams.get("id");
  if (!id)
    return reply(
      {
        error: "Missing id",
      },
      400,
    );
  await prisma.$transaction([
    prisma.watch.deleteMany({
      where: {
        ...scope(c),
        targetType: "saved_search",
        targetId: id,
      },
    }),
    prisma.savedSearch.deleteMany({
      where: {
        ...scope(c),
        id,
      },
    }),
  ]);
  return reply({
    ok: true,
  });
}
