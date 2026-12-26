/**
 * Shopping agent tools. Customer-facing and read-only, except `returnOrder`,
 * which hands the actual work to a durable workflow.
 *
 * Every `execute` is a workflow step ("use step"): it is retried on transient
 * failures and its result is recorded, so a resumed conversation never runs
 * a completed tool again.
 */
import { tool } from "ai";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { z } from "zod";
import { getCategories, getOrder, getProductById, getProductStock, getProducts } from "@/lib/api";
import {
  fail,
  toToolFailure,
  ToolFailureReason,
  type ToolResult,
} from "@/lib/tool-result";
import { RETURNABLE_ORDER_STATUS, type Product, type StockInfo } from "@/lib/types";
import { returnFlow } from "@/lib/workflows/return-flow";

const SEARCH_DEFAULT_LIMIT = 8;
const SEARCH_MAX_LIMIT = 24;
const RETURN_REASON_MIN = 3;
const RETURN_REASON_MAX = 500;

export const productPath = (slug: string) => `/products/${slug}`;

export type ProductSummary = {
  id: string;
  name: string;
  slug: string;
  category: string;
  price: number;
  currency: string;
  image: string | null;
  href: string;
};

function toProductSummary(product: Product): ProductSummary {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    category: product.category,
    price: product.price,
    currency: product.currency,
    image: product.images[0] ?? null,
    href: productPath(product.slug),
  };
}

export type CategorySummary = { slug: string; name: string; productCount: number };

export type SearchProductsResult = ToolResult<{
  query: string | null;
  category: string | null;
  products: ProductSummary[];
}>;

export const searchProducts = tool({
  description:
    "Search the Ship It Shop catalog by text and/or category. Omit both to browse the whole catalog. Only pass a category slug returned by getAllCategories.",
  inputSchema: z.object({
    query: z
      .string()
      .trim()
      .max(100)
      .optional()
      .describe("Keywords to match in product names, descriptions and tags."),
    category: z
      .string()
      .trim()
      .optional()
      .describe("A category slug from getAllCategories, e.g. the value of `slug`."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(SEARCH_MAX_LIMIT)
      .optional()
      .describe(`How many products to return (default ${SEARCH_DEFAULT_LIMIT}).`),
  }),
  execute: async ({ query, category, limit }): Promise<SearchProductsResult> => {
    "use step";
    try {
      if (category) {
        const categories = await getCategories();
        if (!categories.some(({ slug }) => slug === category)) {
          const valid = categories.map(({ slug }) => slug).join(", ");
          return fail(
            ToolFailureReason.InvalidRequest,
            `"${category}" is not a store category. Valid categories: ${valid}.`,
          );
        }
      }

      const products = await getProducts({
        search: query || undefined,
        category: category || undefined,
        limit: limit ?? SEARCH_DEFAULT_LIMIT,
      });
      return {
        ok: true,
        query: query || null,
        category: category || null,
        products: products.map(toProductSummary),
      };
    } catch (error) {
      return toToolFailure(error, { notFound: "No matching products were found." });
    }
  },
});

export type GetAllCategoriesResult = ToolResult<{ categories: CategorySummary[] }>;

export const getAllCategories = tool({
  description:
    "List the store's current product categories. Use this to discover valid category filters instead of assuming them.",
  inputSchema: z.object({}),
  execute: async (): Promise<GetAllCategoriesResult> => {
    "use step";
    try {
      const categories = await getCategories();
      return {
        ok: true,
        categories: categories.map(({ slug, name, productCount }) => ({
          slug,
          name,
          productCount,
        })),
      };
    } catch (error) {
      return toToolFailure(error, { notFound: "No categories are available right now." });
    }
  },
});

export type ProductDetails = ProductSummary & {
  description: string;
  images: string[];
  tags: string[];
};

export type GetProductDetailsResult = ToolResult<{
  product: ProductDetails;
  /** `null` when the stock service could not be reached. */
  stock: Pick<StockInfo, "stock" | "inStock" | "lowStock"> | null;
}>;

export const getProductDetails = tool({
  description:
    "Get the full details of one product: description, price, images, tags and current stock. Accepts a product id or slug.",
  inputSchema: z.object({
    productId: z.string().trim().min(1).describe("Product id or slug, e.g. from searchProducts."),
  }),
  execute: async ({ productId }): Promise<GetProductDetailsResult> => {
    "use step";
    try {
      const [product, stock] = await Promise.all([
        getProductById(productId),
        // Stock is a nice-to-have: the product is still useful without it.
        getProductStock(productId).catch(() => null),
      ]);
      return {
        ok: true,
        product: {
          ...toProductSummary(product),
          description: product.description,
          images: product.images,
          tags: product.tags,
        },
        stock: stock && { stock: stock.stock, inStock: stock.inStock, lowStock: stock.lowStock },
      };
    } catch (error) {
      return toToolFailure(error, { notFound: `No product matches "${productId}".` });
    }
  },
});

export type ReturnOrderResult = ToolResult<{
  orderId: string;
  /** Workflow run filing the return; `null` if the existing run is unknown. */
  runId: string | null;
  itemCount: number;
  orderTotal: number;
  currency: string;
  /** True when a return for this order was already in progress. */
  alreadyInProgress: boolean;
}>;

export const returnOrder = tool({
  description:
    "Request a return for a customer's order. Needs the order id and the customer's reason. Checks the order, then files the return in the background (customer notification, refund pre-authorization, return filing).",
  inputSchema: z.object({
    orderId: z.string().trim().min(1).describe("The order id, e.g. 11111."),
    reason: z
      .string()
      .trim()
      .min(RETURN_REASON_MIN)
      .max(RETURN_REASON_MAX)
      .describe("Why the customer is returning the order, in their words."),
  }),
  execute: async ({ orderId, reason }): Promise<ReturnOrderResult> => {
    "use step";
    try {
      // Validate before starting, so we never confirm a return that the
      // store would reject.
      const order = await getOrder(orderId);
      if (order.status !== RETURNABLE_ORDER_STATUS) {
        return fail(
          ToolFailureReason.InvalidRequest,
          `Order ${order.id} is "${order.status}". Only fulfilled orders can be returned.`,
        );
      }

      const summary = {
        orderId: order.id,
        itemCount: order.items.reduce((total, item) => total + item.quantity, 0),
        orderTotal: order.total,
        currency: order.currency,
      };

      try {
        // The hook token makes the start idempotent: one in-flight return per
        // order, even if this step retries or the customer asks twice.
        const run = await start(returnFlow, [order.id, reason], {
          hook: { token: `return:${order.id}` },
        });
        return { ok: true, ...summary, runId: run.runId, alreadyInProgress: false };
      } catch (error) {
        if (!HookConflictError.is(error)) throw error;
        return { ok: true, ...summary, runId: error.conflictingRunId ?? null, alreadyInProgress: true };
      }
    } catch (error) {
      return toToolFailure(error, { notFound: `No order matches "${orderId}".` });
    }
  },
});

export const shoppingTools = {
  searchProducts,
  getAllCategories,
  getProductDetails,
  returnOrder,
};
