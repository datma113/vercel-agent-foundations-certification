import { Tags } from "lucide-react";
import type { ReactNode } from "react";
import { ProductDetailsCard } from "@/components/agent/product-details";
import { ProductResults } from "@/components/agent/product-results";
import { ReturnStatusCard } from "@/components/agent/return-status";
import {
  isToolPending,
  TOOL_CRASH_MESSAGE,
  ToolNotice,
  ToolProgress,
  ToolState,
} from "@/components/chat/tool-states";
import { ShoppingToolPart, type ShoppingAgentUIMessage } from "@/lib/agent";

type AnyShoppingPart = ShoppingAgentUIMessage["parts"][number];

/** The UI part for one shopping tool, e.g. `ShoppingPart<"tool-searchProducts">`. */
export type ShoppingPart<T extends AnyShoppingPart["type"]> = Extract<AnyShoppingPart, { type: T }>;

/** Maps each shopping tool part to its chat component. */
export function renderShoppingPart(part: AnyShoppingPart, key: string): ReactNode {
  switch (part.type) {
    case ShoppingToolPart.SearchProducts:
      return <ProductResults key={key} part={part} />;
    case ShoppingToolPart.GetProductDetails:
      return <ProductDetailsCard key={key} part={part} />;
    case ShoppingToolPart.ReturnOrder:
      return <ReturnStatusCard key={key} part={part} />;
    case ShoppingToolPart.GetAllCategories:
      return <CategoriesNote key={key} part={part} />;
    default:
      return null;
  }
}

/** Categories feed the agent's filtering; the shopper only sees a quiet note. */
function CategoriesNote({ part }: { part: ShoppingPart<typeof ShoppingToolPart.GetAllCategories> }) {
  if (isToolPending(part.state)) return <ToolProgress>Checking categories…</ToolProgress>;
  if (part.state === ToolState.OutputError) {
    return <ToolNotice title="Couldn't load categories">{TOOL_CRASH_MESSAGE}</ToolNotice>;
  }
  if (part.state !== ToolState.OutputAvailable) return null;
  if (!part.output.ok) {
    return <ToolNotice title="Couldn't load categories">{part.output.error}</ToolNotice>;
  }
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Tags className="size-3.5" aria-hidden />
      Checked {part.output.categories.length} store categories
    </p>
  );
}
