import { BookmarkCheck, PackageSearch, Tags } from "lucide-react";
import type { ReactNode } from "react";
import { BashTerminal } from "@/components/admin/bash-terminal";
import { DataResult } from "@/components/admin/data-result";
import {
  isToolPending,
  TOOL_CRASH_MESSAGE,
  ToolNotice,
  ToolProgress,
  ToolState,
} from "@/components/chat/tool-states";
import { AdminToolPart, type AdminAgentUIMessage } from "@/lib/admin-agent";
import { formatPrice } from "@/lib/format";

type AnyAdminPart = AdminAgentUIMessage["parts"][number];

/** The UI part for one admin tool, e.g. `AdminPart<"tool-bash">`. */
export type AdminPart<T extends AnyAdminPart["type"]> = Extract<AnyAdminPart, { type: T }>;

const formatDate = (iso: string) => iso.slice(0, 10);
const dateWindow = (meta: { from: string; to: string }) =>
  `${formatDate(meta.from)} → ${formatDate(meta.to)}`;

/** Maps each admin tool part to its chat component. */
export function renderAdminPart(part: AnyAdminPart, key: string): ReactNode {
  switch (part.type) {
    case AdminToolPart.Bash:
      return <BashTerminal key={key} part={part} />;

    case AdminToolPart.GetSupportTickets:
      return (
        <DataResult
          key={key}
          state={part.state}
          output={part.output}
          title="Support tickets"
          loadingLabel="Reading support tickets…"
          summary={(o) => `${o.rowCount} tickets · ${dateWindow(o.meta)}`}
          rowKey={(row) => row.id}
          columns={[
            { header: "Subject", cell: (row) => row.subject },
            { header: "Status", cell: (row) => row.status },
            { header: "Priority", cell: (row) => row.priority },
            { header: "Assignee", cell: (row) => row.assignee ?? "—" },
          ]}
        />
      );

    case AdminToolPart.GetReturnsHistory:
      return (
        <DataResult
          key={key}
          state={part.state}
          output={part.output}
          title="Returns"
          loadingLabel="Reading returns history…"
          summary={(o) => `${o.rowCount} returns · ${dateWindow(o.meta)}`}
          rowKey={(row) => row.id}
          columns={[
            { header: "Order", cell: (row) => row.orderId },
            { header: "Status", cell: (row) => row.status },
            { header: "Decision", cell: (row) => row.decision ?? "—" },
            {
              header: "Refund",
              numeric: true,
              cell: (row) => (row.refundAmount === null ? "—" : formatPrice(row.refundAmount)),
            },
          ]}
        />
      );

    case AdminToolPart.GetInventoryStock:
      return (
        <DataResult
          key={key}
          state={part.state}
          output={part.output}
          title="Inventory"
          loadingLabel="Reading inventory…"
          summary={(o) =>
            `${o.rowCount} products · page ${o.meta.pagination.page} of ${o.meta.pagination.totalPages}`
          }
          rowKey={(row) => row.productId}
          columns={[
            { header: "Product", cell: (row) => row.product.name },
            { header: "Stock", numeric: true, cell: (row) => row.stock },
            {
              header: "Status",
              cell: (row) => (!row.inStock ? "Out" : row.lowStock ? "Low" : "OK"),
            },
          ]}
        />
      );

    case AdminToolPart.GetSalesAnalytics:
      return (
        <DataResult
          key={key}
          state={part.state}
          output={part.output}
          title="Sales"
          loadingLabel="Reading sales analytics…"
          summary={(o) =>
            `${formatPrice(o.meta.totals.revenue, o.meta.currency)} revenue · ${o.meta.totals.unitsSold} units · ${dateWindow(o.meta)}`
          }
          rowKey={(row) => row.productId}
          columns={[
            { header: "Product", cell: (row) => row.product.name },
            { header: "Units", numeric: true, cell: (row) => row.unitsSold },
            { header: "Revenue", numeric: true, cell: (row) => formatPrice(row.revenue, row.currency) },
          ]}
        />
      );

    case AdminToolPart.SaveMemory:
      return <MemoryNote key={key} part={part} />;

    case AdminToolPart.SearchProducts:
      return <CatalogNote key={key} part={part} />;

    case AdminToolPart.GetAllCategories:
      if (isToolPending(part.state)) return <ToolProgress key={key}>Checking categories…</ToolProgress>;
      if (part.state !== ToolState.OutputAvailable || !part.output.ok) return null;
      return (
        <p key={key} className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Tags className="size-3.5" aria-hidden /> Checked {part.output.categories.length} categories
        </p>
      );

    default:
      return null;
  }
}

function MemoryNote({ part }: { part: AdminPart<typeof AdminToolPart.SaveMemory> }) {
  if (isToolPending(part.state)) return <ToolProgress>Saving to memory…</ToolProgress>;
  if (part.state === ToolState.OutputError) {
    return <ToolNotice title="Memory not saved">{TOOL_CRASH_MESSAGE}</ToolNotice>;
  }
  if (part.state !== ToolState.OutputAvailable) return null;
  if (!part.output.ok) return <ToolNotice title="Memory not saved">{part.output.error}</ToolNotice>;
  return (
    <p className="flex items-start gap-1.5 rounded-md bg-muted/50 px-3 py-2 text-xs">
      <BookmarkCheck className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span>
        <span className="font-medium">Saved to memory:</span> {part.output.note}
      </span>
    </p>
  );
}

function CatalogNote({ part }: { part: AdminPart<typeof AdminToolPart.SearchProducts> }) {
  if (isToolPending(part.state)) return <ToolProgress>Searching the catalog…</ToolProgress>;
  if (part.state === ToolState.OutputError) {
    return <ToolNotice title="Catalog search failed">{TOOL_CRASH_MESSAGE}</ToolNotice>;
  }
  if (part.state !== ToolState.OutputAvailable) return null;
  if (!part.output.ok) return <ToolNotice title="Catalog search failed">{part.output.error}</ToolNotice>;
  const names = part.output.products.map((product) => product.name);
  return (
    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
      <PackageSearch className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>
        {names.length === 0 ? "No matching products in the catalog" : `Catalog: ${names.join(", ")}`}
      </span>
    </p>
  );
}
