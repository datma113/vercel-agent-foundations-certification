"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { ShoppingPart } from "@/components/agent/shopping-parts";
import {
  isToolPending,
  TOOL_CRASH_MESSAGE,
  ToolNotice,
  ToolProgress,
  ToolState,
} from "@/components/chat/tool-states";
import { Badge } from "@/components/ui/badge";
import { ShoppingToolPart } from "@/lib/agent";
import { formatPrice } from "@/lib/format";
import type { GetProductDetailsResult } from "@/lib/tools";
import { cn } from "@/lib/utils";

type DetailsPart = ShoppingPart<typeof ShoppingToolPart.GetProductDetails>;
type Stock = Extract<GetProductDetailsResult, { ok: true }>["stock"];

/** `getProductDetails` result as a rich product card with gallery and stock. */
export function ProductDetailsCard({ part }: { part: DetailsPart }) {
  if (isToolPending(part.state)) return <ToolProgress>Looking up product details…</ToolProgress>;
  if (part.state === ToolState.OutputError) {
    return <ToolNotice title="Couldn't load this product">{TOOL_CRASH_MESSAGE}</ToolNotice>;
  }
  if (part.state !== ToolState.OutputAvailable) return null;

  const result = part.output;
  if (!result.ok) {
    return <ToolNotice title="Product not found">{result.error}</ToolNotice>;
  }

  const { product, stock } = result;
  return (
    <article
      aria-label={product.name}
      className="w-full overflow-hidden rounded-lg border border-border bg-card"
    >
      <Gallery images={product.images} name={product.name} />
      <div className="flex flex-col gap-3 p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">{product.name}</h3>
            <p className="text-xs capitalize text-muted-foreground">{product.category}</p>
          </div>
          <p className="shrink-0 text-sm font-semibold">
            {formatPrice(product.price, product.currency)}
          </p>
        </div>
        <StockBadge stock={stock} />
        <p className="text-sm text-muted-foreground">{product.description}</p>
        {product.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1" aria-label="Tags">
            {product.tags.map((tag) => (
              <li key={tag}>
                <Badge variant="secondary">{tag}</Badge>
              </li>
            ))}
          </ul>
        )}
        <Link
          href={product.href}
          className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          View product
        </Link>
      </div>
    </article>
  );
}

function Gallery({ images, name }: { images: string[]; name: string }) {
  const [active, setActive] = useState(0);
  if (images.length === 0) return null;

  return (
    <div>
      <div className="relative aspect-square bg-secondary">
        <Image
          src={images[active]}
          alt={`${name}, image ${active + 1} of ${images.length}`}
          fill
          sizes="(min-width: 768px) 26rem, 90vw"
          className="object-cover"
        />
      </div>
      {images.length > 1 && (
        <div className="flex gap-1.5 p-2" role="group" aria-label="Product images">
          {images.map((src, index) => (
            <button
              key={src}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`Show image ${index + 1}`}
              aria-pressed={index === active}
              className={cn(
                "relative size-12 overflow-hidden rounded border",
                index === active ? "border-foreground" : "border-border opacity-70",
              )}
            >
              <Image src={src} alt="" fill sizes="3rem" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StockBadge({ stock }: { stock: Stock }) {
  if (!stock) {
    return <p className="text-xs text-muted-foreground">Stock information is unavailable right now.</p>;
  }
  if (!stock.inStock) return <Badge variant="destructive">Out of stock</Badge>;
  if (stock.lowStock) {
    return (
      <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">
        Only {stock.stock} left
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-green-600 text-green-700 dark:text-green-400">
      In stock ({stock.stock} available)
    </Badge>
  );
}
