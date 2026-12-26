/**
 * Store admin agent tools. Employee-facing only: never add these to the
 * shopping agent.
 *
 * Back-office tools are read-only. Each returns a compact result for the
 * model and also writes the full rows to a JSON file in the admin sandbox, so
 * aggregates and joins are computed by code (via `bash`) over the real data
 * instead of the model copying rows by hand or guessing arithmetic.
 */
import { tool } from "ai";
import { getStepMetadata } from "workflow";
import { z } from "zod";
import {
  getBackOfficeReturns,
  getBackOfficeSales,
  getBackOfficeStock,
  getBackOfficeSupportTickets,
} from "@/lib/api";
import { getAdminSandbox } from "@/lib/sandbox";
import { DATA_DIR, MEMORY_FILE, SANDBOX_HOME } from "@/lib/sandbox-paths";
import { getAllCategories, searchProducts } from "@/lib/tools";
import { fail, toToolFailure, ToolFailureReason, type ToolResult } from "@/lib/tool-result";
import type {
  BackOfficeDateRangeMeta,
  BackOfficeReturnDecision,
  BackOfficeReturnStatus,
  BackOfficeSalesMeta,
  BackOfficeStockMeta,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from "@/lib/types";

/** Rows returned to the model inline; the sandbox file always has all of them. */
const PREVIEW_ROWS = 20;
const MAX_COMMAND_OUTPUT = 8_000;
const COMMAND_TIMEOUT_MS = 60_000;
const MEMORY_NOTE_MAX = 500;

// Mirrors the API's filter enums; `satisfies` keeps them in sync with lib/types.
const SUPPORT_TICKET_STATUSES = ["open", "pending", "resolved", "closed"] as const satisfies readonly SupportTicketStatus[];
const SUPPORT_TICKET_PRIORITIES = ["low", "normal", "high", "urgent"] as const satisfies readonly SupportTicketPriority[];
const SUPPORT_TICKET_CATEGORIES = [
  "shipping",
  "returns",
  "product_quality",
  "sizing",
  "billing",
  "payment",
  "account",
  "other",
] as const satisfies readonly SupportTicketCategory[];
const RETURN_STATUSES = ["pending", "processing", "completed"] as const satisfies readonly BackOfficeReturnStatus[];
const RETURN_DECISIONS = ["approved", "rejected", "needs_info"] as const satisfies readonly BackOfficeReturnDecision[];

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/, "Use YYYY-MM-DD or ISO 8601")
  .describe("YYYY-MM-DD or ISO 8601 datetime.");

const dateRange = {
  from: dateSchema.optional().describe("Start of the window. Defaults to 30 days before `to`."),
  to: dateSchema.optional().describe("End of the window. Defaults to now."),
};

type DataResult<Row, Meta> = ToolResult<{
  meta: Meta;
  /** Total rows fetched (all of them are in `dataFile`). */
  rowCount: number;
  /** First rows, for a quick look. */
  preview: Row[];
  /** Sandbox path of the full JSON array, for analysis with `bash`. */
  dataFile: string | null;
}>;

/**
 * Saves fetched rows in the sandbox. The file name uses the step id, which is
 * stable across retries, so a retried step overwrites its own file.
 */
async function saveDataset(name: string, rows: unknown[]): Promise<string | null> {
  const { stepId } = getStepMetadata();
  const path = `${DATA_DIR}/${name}-${stepId}.json`;
  try {
    const sandbox = await getAdminSandbox();
    const content = JSON.stringify(rows, null, 2);
    // `-latest` gives saved scripts a stable path to reuse in later chats.
    await sandbox.writeFiles([
      { path, content },
      { path: `${DATA_DIR}/${name}-latest.json`, content },
    ]);
    return path;
  } catch (error) {
    // The data is still useful inline; analysis just won't have a file.
    console.error(`[admin-tools] could not save ${name} to the sandbox`, error);
    return null;
  }
}

async function toDataResult<Row, Meta>(
  name: string,
  rows: Row[],
  meta: Meta,
): Promise<DataResult<Row, Meta>> {
  return {
    ok: true,
    meta,
    rowCount: rows.length,
    preview: rows.slice(0, PREVIEW_ROWS),
    dataFile: await saveDataset(name, rows),
  };
}

export const getSupportTickets = tool({
  description:
    "Read customer support tickets, filtered by date window, status, priority, category and assignee.",
  inputSchema: z.object({
    ...dateRange,
    status: z.enum(SUPPORT_TICKET_STATUSES).optional(),
    priority: z.enum(SUPPORT_TICKET_PRIORITIES).optional(),
    category: z.enum(SUPPORT_TICKET_CATEGORIES).optional(),
    assignee: z.string().trim().min(1).optional().describe("Staff username, e.g. alex."),
    limit: z.number().int().min(1).max(500).optional().describe("Max tickets (default 25)."),
  }),
  execute: async (input) => {
    "use step";
    try {
      const { data, meta } = await getBackOfficeSupportTickets(input);
      return toDataResult<(typeof data)[number], BackOfficeDateRangeMeta>("support-tickets", data, meta);
    } catch (error) {
      return toToolFailure(error, { notFound: "No support tickets matched those filters." });
    }
  },
});

export const getReturnsHistory = tool({
  description:
    "Read historical returns with their order and refund details, filtered by date window, status and decision. A decision implies status=completed.",
  inputSchema: z.object({
    ...dateRange,
    status: z.enum(RETURN_STATUSES).optional(),
    decision: z.enum(RETURN_DECISIONS).optional(),
    limit: z.number().int().min(1).max(500).optional().describe("Max returns (default 25)."),
  }),
  execute: async (input) => {
    "use step";
    try {
      const { data, meta } = await getBackOfficeReturns(input);
      return toDataResult<(typeof data)[number], BackOfficeDateRangeMeta>("returns", data, meta);
    } catch (error) {
      return toToolFailure(error, { notFound: "No returns matched those filters." });
    }
  },
});

export const getInventoryStock = tool({
  description:
    "Read inventory levels, sorted by stock ascending. Filter by product ids, low stock (1–5 units) or availability. Paginated: check meta.pagination.hasNextPage.",
  inputSchema: z.object({
    productIds: z.array(z.string().trim().min(1)).max(100).optional(),
    lowStock: z.boolean().optional().describe("true: only 1–5 units left; false: exclude those."),
    inStock: z.boolean().optional().describe("true: at least one unit; false: out of stock."),
    page: z.number().int().min(1).optional(),
    limit: z.number().int().min(1).max(200).optional().describe("Page size (default 50)."),
  }),
  execute: async (input) => {
    "use step";
    try {
      const { data, meta } = await getBackOfficeStock(input);
      return toDataResult<(typeof data)[number], BackOfficeStockMeta>("inventory", data, meta);
    } catch (error) {
      return toToolFailure(error, { notFound: "No inventory matched those filters." });
    }
  },
});

export const getSalesAnalytics = tool({
  description:
    "Read units sold, order count and revenue per product for a date window, sorted by units sold. meta.totals has the window totals. Revenue is in cents.",
  inputSchema: z.object({
    ...dateRange,
    productId: z.string().trim().min(1).optional().describe("Restrict to one product id."),
  }),
  execute: async (input) => {
    "use step";
    try {
      const { data, meta } = await getBackOfficeSales(input);
      return toDataResult<(typeof data)[number], BackOfficeSalesMeta>("sales", data, meta);
    } catch (error) {
      return toToolFailure(error, {
        notFound: input.productId
          ? `No product matches "${input.productId}".`
          : "No sales data for that window.",
      });
    }
  },
});

export type BashResult = ToolResult<{
  exitCode: number;
  stdout: string;
  stderr: string;
  truncated: boolean;
}>;

function clip(text: string): { text: string; clipped: boolean } {
  return text.length > MAX_COMMAND_OUTPUT
    ? { text: `${text.slice(0, MAX_COMMAND_OUTPUT)}\n… [output truncated]`, clipped: true }
    : { text, clipped: false };
}

export const bash = tool({
  description:
    "Run a bash command in the admin's isolated, persistent sandbox (no network access). Use python3 (standard library only) to compute aggregates and joins over the JSON files that back-office tools save in /vercel/sandbox/data.",
  inputSchema: z.object({
    command: z.string().min(1).max(10_000).describe("The bash command to run."),
  }),
  execute: async ({ command }): Promise<BashResult> => {
    "use step";
    try {
      const sandbox = await getAdminSandbox();
      // A login shell starts in /vercel; run from the documented working dir.
      const result = await sandbox.runCommand("bash", ["-lc", `cd ${SANDBOX_HOME} && ${command}`], {
        timeoutMs: COMMAND_TIMEOUT_MS,
      });
      const [stdout, stderr] = await Promise.all([result.stdout(), result.stderr()]);
      const out = clip(stdout);
      const err = clip(stderr);
      return {
        ok: true,
        exitCode: result.exitCode,
        stdout: out.text,
        stderr: err.text,
        truncated: out.clipped || err.clipped,
      };
    } catch (error) {
      const { attempt, maxAttempts } = getStepMetadata();
      if (attempt < maxAttempts) throw error;
      return fail(ToolFailureReason.Unavailable, "The sandbox could not run this command.");
    }
  },
});

export type SaveMemoryResult = ToolResult<{ note: string }>;

export const saveMemory = tool({
  description:
    "Save a durable note for future admin conversations: an employee preference, a correction, or business context. Do not save store figures; those must always be fetched fresh.",
  inputSchema: z.object({
    note: z.string().trim().min(3).max(MEMORY_NOTE_MAX).describe("One self-contained sentence."),
  }),
  execute: async ({ note }): Promise<SaveMemoryResult> => {
    "use step";
    try {
      const sandbox = await getAdminSandbox();
      const existing = await sandbox.readFileToBuffer({ path: MEMORY_FILE });
      const current = existing ? new TextDecoder().decode(existing) : "# Admin agent memory\n";
      const date = new Date().toISOString().slice(0, 10);
      const line = `- ${date}: ${note.replace(/\s+/g, " ")}`;
      // Retries re-read the file, so skip a note that is already saved.
      if (!current.includes(line)) {
        await sandbox.writeFiles([
          { path: MEMORY_FILE, content: `${current.trimEnd()}\n${line}\n` },
        ]);
      }
      return { ok: true, note };
    } catch (error) {
      const { attempt, maxAttempts } = getStepMetadata();
      if (attempt < maxAttempts) throw error;
      return fail(ToolFailureReason.Unavailable, "Memory could not be saved right now.");
    }
  },
});

export const adminTools = {
  searchProducts,
  getAllCategories,
  getSupportTickets,
  getReturnsHistory,
  getInventoryStock,
  getSalesAnalytics,
  bash,
  saveMemory,
};
