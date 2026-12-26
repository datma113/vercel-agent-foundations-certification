import Image from "next/image";
import Link from "next/link";
import {
  isToolPending,
  TOOL_CRASH_MESSAGE,
  ToolNotice,
  ToolProgress,
  ToolState,
} from "@/components/chat/tool-states";
import type { ShoppingPart } from "@/components/agent/shopping-parts";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductSummary } from "@/lib/tools";
import { ShoppingToolPart } from "@/lib/agent";

type SearchPart = ShoppingPart<typeof ShoppingToolPart.SearchProducts>;

/** `searchProducts` results as a browsable grid of product cards. */
export function ProductResults({ part }: { part: SearchPart }) {
  if (isToolPending(part.state)) {
    const query = part.input?.query;
    return <ToolProgress>{query ? `Searching for “${query}”…` : "Browsing the catalog…"}</ToolProgress>;
  }
  if (part.state === ToolState.OutputError) {
    return <ToolNotice title="Search failed">{TOOL_CRASH_MESSAGE}</ToolNotice>;
  }
  if (part.state !== ToolState.OutputAvailable) return null;

  const result = part.output;
  if (!result.ok) {
    return <ToolNotice title="Search failed">{result.error}</ToolNotice>;
  }
  if (result.products.length === 0) {
    return (
      <ToolNotice tone="empty" title="No products found">
        Try a different keyword or category.
      </ToolNotice>
    );
  }

  return (
    <section aria-label="Product results" className="w-full">
      {/* A single result gets the full width instead of half a grid. */}
      <ul className={cn("grid gap-2", result.products.length > 1 && "grid-cols-2")}>
        {result.products.map((product) => (
          <li key={product.id}>
            <ProductTile product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProductTile({ product }: { product: ProductSummary }) {
  return (
    <Link
      href={product.href}
      className="group block overflow-hidden rounded-md border border-border bg-card transition-colors hover:border-foreground/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div className="relative aspect-square overflow-hidden bg-secondary">
        {product.image && (
          <Image
            src={product.image}
            alt=""
            fill
            sizes="(min-width: 768px) 13rem, 45vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
      </div>
      <div className="p-2">
        <p className="line-clamp-2 text-xs font-medium text-foreground">{product.name}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatPrice(product.price, product.currency)}
        </p>
      </div>
    </Link>
  );
}
