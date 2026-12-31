import { and, eq, desc } from "drizzle-orm";
import { getDb } from "./index";
import { systems } from "./schema";
import { sampleRecords } from "@/lib/governance/samples";
import {
  fields,
  register,
  ReviewError,
  transition,
  update,
  type AIRecord,
} from "@/lib/governance/model";
import { z } from "zod";

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (message: string, status = 400) => json({ message }, status);
const normalize = (name: string) =>
  name.normalize("NFKC").replace(/\s+/g, " ").toLowerCase();
const columns = {
  id: systems.id,
  record: systems.record,
  updated: systems.updated,
  version: systems.version,
};
const unpack = ({
  record,
  ...metadata
}: Pick<typeof systems.$inferSelect, keyof typeof columns>) => ({
  ...record,
  ...metadata,
});

function row(workspace: string, record: AIRecord) {
  return {
    workspace,
    id: crypto.randomUUID(),
    record,
    updated: record.events[0].at,
    nameKey: normalize(record.name),
  };
}

export async function portfolio(request: Request, id?: string) {
  const scope = z
    .string()
    .uuid()
    .safeParse(request.headers.get("X-Strata-Workspace"));
  if (!scope.success) return fail("Missing demo workspace.", 401);
  const workspace = scope.data;
  const db = getDb();
  const owns = eq(systems.workspace, workspace);
  try {
    if (request.method === "GET") {
      const list = () =>
        db
          .select(columns)
          .from(systems)
          .where(owns)
          .orderBy(desc(systems.updated))
          .all();
      let rows = await list();
      if (!rows.length) {
        // A single atomic insert also handles two tabs opening the same fresh demo.
        await db
          .insert(systems)
          .values(sampleRecords(Date.now()).map((s) => row(workspace, s)))
          .onConflictDoNothing();
        rows = await list();
      }
      return json(rows.map(unpack));
    }
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return fail("Expected JSON.", 415);
    const raw = await request.text();
    if (raw.length > 12000) return fail("Request is too large.", 413);
    const data = JSON.parse(raw);
    if (!id) {
      const input = fields.parse(data);
      const count = await db.$count(systems, owns);
      if (count >= 100)
        return fail("Demo workspaces support up to 100 systems.");
      const [inserted] = await db
        .insert(systems)
        .values(row(workspace, register(input, Date.now())))
        .onConflictDoNothing()
        .returning(columns);
      return inserted
        ? json(unpack(inserted), 201)
        : fail("A system with that name already exists.", 409);
    }
    const { change, version } = update.parse(data);
    const target = and(owns, eq(systems.id, id));
    const current = await db.select(columns).from(systems).where(target).get();
    if (!current) return fail("System not found.", 404);
    const stale = () =>
      fail(
        "This system changed in another tab. Reload the page before trying again.",
        409,
      );
    if (current.version !== version) return stale();
    const updated = Date.now();
    const record = transition(current.record, change, updated);
    const nameKey = normalize(record.name);
    if (change.kind === "edit") {
      const duplicate = await db
        .select({ id: systems.id })
        .from(systems)
        .where(and(owns, eq(systems.nameKey, nameKey)))
        .get();
      if (duplicate && duplicate.id !== id)
        return fail("A system with that name already exists.", 409);
    }
    const [saved] = await db
      .update(systems)
      .set({ record, updated, version: version + 1, nameKey })
      .where(and(target, eq(systems.version, version)))
      .returning(columns);
    return saved ? json(unpack(saved)) : stale();
  } catch (error) {
    if (error instanceof ReviewError) return fail(error.message, 422);
    if (error instanceof z.ZodError)
      return fail(
        "Invalid input. Check " + error.issues[0].path.join(".") + ".",
        422,
      );
    if (error instanceof SyntaxError) return fail("Malformed JSON.");
    return fail("Could not access the register. Please try again.", 500);
  }
}
