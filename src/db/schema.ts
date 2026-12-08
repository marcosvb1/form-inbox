import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Members the app has seen, keyed by the Gateway's user id. */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(current_timestamp)`),
});

/** A form endpoint. `id` is the random public id in /f/<id>. */
export const forms = sqliteTable(
  "forms",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    /** JSON array of addresses. */
    emails: text("emails").notNull(),
    allowedDomain: text("allowed_domain"),
    redirectUrl: text("redirect_url"),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    autoresponseEnabled: integer("autoresponse_enabled", { mode: "boolean" })
      .notNull()
      .default(false),
    autoresponseSubject: text("autoresponse_subject"),
    autoresponseMessage: text("autoresponse_message"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("forms_user_idx").on(table.userId)],
);

export const submissions = sqliteTable(
  "submissions",
  {
    id: text("id").primaryKey(),
    formId: text("form_id").notNull(),
    /** JSON array of [name, value] pairs, in the order they were sent. */
    fields: text("fields").notNull(),
    /** Lowercased values, for search. */
    searchText: text("search_text").notNull(),
    origin: text("origin"),
    userAgent: text("user_agent"),
    spam: integer("spam", { mode: "boolean" }).notNull().default(false),
    read: integer("read", { mode: "boolean" }).notNull().default(false),
    /** pending, sent, failed or off. */
    deliveryStatus: text("delivery_status").notNull().default("pending"),
    deliveryError: text("delivery_error"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("submissions_form_idx").on(table.formId, table.createdAt)],
);

export const files = sqliteTable(
  "files",
  {
    id: text("id").primaryKey(),
    submissionId: text("submission_id").notNull(),
    formId: text("form_id").notNull(),
    fieldName: text("field_name").notNull(),
    name: text("name").notNull(),
    size: integer("size").notNull(),
    type: text("type").notNull(),
    key: text("key").notNull(),
  },
  (table) => [
    index("files_submission_idx").on(table.submissionId),
    index("files_form_idx").on(table.formId),
  ],
);
