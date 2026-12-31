import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { AIRecord } from "../lib/governance/model";

export const systems = sqliteTable(
  "systems",
  {
    id: text("id").primaryKey(),
    workspace: text("workspace").notNull(),
    nameKey: text("name_key").notNull(),
    version: integer("version").notNull().default(1),
    updated: integer("updated").notNull(),
    record: text("record", { mode: "json" }).$type<AIRecord>().notNull(),
  },
  (t) => [uniqueIndex("workspace_system_name").on(t.workspace, t.nameKey)],
);
