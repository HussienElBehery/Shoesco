"use client";

import { type ComponentProps, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { ProductGrid } from "@/components/product/ProductGrid";
import { ProductQuickView } from "@/components/product/ProductQuickView";
import { Drawer } from "@/components/ui/Drawer";
import { trackEvent } from "@/lib/analytics";
import {
  catalogColors,
  defaultCatalogFilters,
  filterAndSortProducts,
  matchesColor,
  parseCatalogFilters,
  serializeCatalogFilters,
  type CatalogFilters,
} from "@/lib/catalog-filters";
import { CATALOG_GENDER_OPTIONS } from "@/lib/product-labels";
import type { Product } from "@/types/product";

const controlClass =
  "h-12 min-w-0 w-full rounded-xl border border-[#414651] bg-[#101216] px-4 text-base tracking-normal transition-colors hover:border-neutral-400 focus:border-[#c6ff3a]";

function CatalogSelect({ value, ...props }: ComponentProps<"select">) {
  return (
    <span className="relative block min-w-0">
      <select {...props} value={value} className={`${controlClass} cursor-pointer appearance-none truncate pr-11`} />
      <svg aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-neutral-700" viewBox="0 0 16 16" fill="none">
        <path d="m3 6 5 5 5-5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
      </svg>
    </span>
  );
}

function ClearFilters({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#c6ff3a]/60 bg-[#c6ff3a]/10 px-2 sm:px-4 text-sm font-semibold text-[#c6ff3a] transition hover:bg-[#c6ff3a]/20 disabled:cursor-default disabled:border-white/15 disabled:bg-transparent disabled:text-neutral-500">
      <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8" />
      </svg>
      Clear filters
    </button>
  );
}

function choiceClass(selected: boolean) {
  return `min-h-10 cursor-pointer rounded-lg px-1 lg:px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c6ff3a] ${
    selected
      ? "bg-[#c6ff3a] text-[#0f1115]"
      : "text-neutral-700 hover:bg-[#343943] hover:text-white"
  }`;
}

function FilterFields({
  colors,
  filters,
  setFilters,
  products,
}: {
  colors: string[];
  filters: CatalogFilters;
  setFilters: (filters: CatalogFilters) => void;
  products: Product[];
}) {
  const showColor = filters.category !== "Shoe Care";
  const sizes = Array.from(
    new Set(products.flatMap((product) => product.sizes.map((size) => size.size))),
  )
    .filter((size) => {
      const normalized = size.trim();
      return normalized !== "" && normalized !== "-" && normalized !== "_";
    })
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  function update<K extends keyof CatalogFilters>(
    key: K,
    value: CatalogFilters[K],
  ) {
    setFilters({ ...filters, [key]: value });
  }

  const fieldClass = "grid min-w-0 gap-2 text-sm text-neutral-700";
  const groupClass = "grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-[#242830] p-1 lg:bg-[#0f1115]";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm text-neutral-700">Category</legend>
          <div className={groupClass}>
            {(["All", "Sneakers", "Running", "Shoe Care"] as const).map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={filters.category === category}
                className={choiceClass(filters.category === category)}
                onClick={() => setFilters({
                  ...filters,
                  category,
                  color: category === "Shoe Care" ? "" : filters.color,
                })}
              >
                {category}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm text-neutral-700">Gender</legend>
          <div className={groupClass}>
            {[{ value: "All" as const, label: "All" }, ...CATALOG_GENDER_OPTIONS].map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={filters.gender === value}
                className={choiceClass(filters.gender === value)}
                onClick={() => update("gender", value)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className={`grid min-w-0 grid-cols-2 gap-4 ${
        showColor ? "lg:grid-cols-[1.4fr_0.9fr_1.1fr_1fr_1fr]" : "lg:grid-cols-4"
      }`}>
        {showColor && (
          <label className={`col-span-2 lg:col-span-1 ${fieldClass}`}>
            Color
            <CatalogSelect onChange={(event) => update("color", event.target.value)} value={filters.color}>
              <option value="">All colors</option>
              {colors.map((color) => <option key={color} value={color}>{color}</option>)}
            </CatalogSelect>
          </label>
        )}
        <label className={fieldClass}>
          Size
          <CatalogSelect onChange={(event) => update("size", event.target.value)} value={filters.size}>
            <option value="">Any size</option>
            {sizes.map((size) => <option key={size}>{size}</option>)}
          </CatalogSelect>
        </label>
        <label className={fieldClass}>
          Availability
          <CatalogSelect onChange={(event) => update("availability", event.target.value as CatalogFilters["availability"])} value={filters.availability}>
            <option value="all">All</option>
            <option value="available">Available</option>
            <option value="sold-out">Sold out</option>
          </CatalogSelect>
        </label>
        <fieldset className="col-span-2 min-w-0">
          <legend className="mb-2 text-sm text-neutral-700">Price range (EGP)</legend>
          <div className="flex items-center gap-2">
            <input aria-label="Min price" className={controlClass} min="0" onChange={(event) => update("minPrice", event.target.value ? Number(event.target.value) : null)} placeholder="Min" type="number" value={filters.minPrice ?? ""} />
            <span aria-hidden="true" className="text-neutral-500">–</span>
            <input aria-label="Max price" className={controlClass} min="0" onChange={(event) => update("maxPrice", event.target.value ? Number(event.target.value) : null)} placeholder="Max" type="number" value={filters.maxPrice ?? ""} />
          </div>
        </fieldset>
      </div>
    </div>
  );
}

export function ProductCatalog({ products }: { products: Product[] }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const colors = useMemo(() => catalogColors(products), [products]);
  const [selection, setFilters] = useState(() =>
    parseCatalogFilters(new URLSearchParams(searchParams.toString())),
  );
  const filters = useMemo(() => ({
    ...selection,
    color: colors.includes(selection.color) ? selection.color : "",
  }), [colors, selection]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const closeFilters = useCallback(() => setFiltersOpen(false), []);
  const [quickView, setQuickView] = useState<Product | null>(null);
  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  useEffect(() => {
    const next = serializeCatalogFilters(filters);
    const query = next.toString();
    const currentQuery = window.location.search.replace(/^\?/, "");
    if (query !== currentQuery) {
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    }
    trackEvent("filter_use", {
      category: filters.category,
      gender: filters.gender,
      size: filters.size,
      sort: filters.sort,
    });
  }, [filters, pathname, router]);

  const matchingProducts = useMemo(
    () => filterAndSortProducts(products, { ...filters, color: "" }),
    [filters, products],
  );
  const colorOptions = useMemo(() => {
    const options = catalogColors(matchingProducts, colors);
    // Keep the chosen color visible even if another filter rules it out.
    return filters.color && !options.includes(filters.color)
      ? [filters.color, ...options]
      : options;
  }, [matchingProducts, filters.color, colors]);
  const filteredProducts = useMemo(
    () => filters.color
      ? matchingProducts.filter((product) => matchesColor(product, filters.color))
      : matchingProducts,
    [matchingProducts, filters.color],
  );

  const activeFilterCount = [
    filters.category !== "All",
    filters.gender !== "All",
    Boolean(filters.color),
    Boolean(filters.size),
    filters.availability !== "all",
    filters.minPrice !== null,
    filters.maxPrice !== null,
  ].filter(Boolean).length;

  const canClear = Boolean(filters.query || activeFilterCount || filters.sort !== "featured");
  const clear = <ClearFilters disabled={!canClear} onClick={() => setFilters(defaultCatalogFilters)} />;

  return (
    <div className="mt-8 min-w-0 max-w-full scroll-mt-24" id="catalog">
      <div className="sticky top-20 z-30 rounded-2xl border border-white/10 bg-[#181b21]/95 p-3 shadow-lg backdrop-blur-xl lg:static lg:rounded-3xl lg:p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search products</span>
            <svg aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="10.5" cy="10.5" r="7" />
              <path d="M16 16l5 5" strokeLinecap="round" />
            </svg>
            <input
              className={`${controlClass} pl-12 text-sm sm:text-base`}
              disabled={!hydrated}
              onChange={(event) => setFilters({ ...filters, query: event.target.value })}
              placeholder="Search products, colors, or collections"
              type="search"
              value={filters.query}
            />
          </label>
          <div className="grid min-w-0 grid-cols-[1fr_1.5fr] gap-3 lg:grid-cols-[210px_auto]">
            <button className="flex items-center justify-center gap-2 rounded-xl bg-[#c6ff3a] text-sm font-semibold text-neutral-950 lg:hidden" onClick={() => setFiltersOpen(true)} type="button">
              <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 7h5m4 0h9M3 17h9m4 0h5M9 4v6m6 4v6" /></svg>
              Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}
            </button>
            <CatalogSelect
              aria-label="Sort products"
              onChange={(event) => setFilters({ ...filters, sort: event.target.value as CatalogFilters["sort"] })}
              value={filters.sort}
            >
              <option value="featured">Featured</option>
              <option value="newest">Newest</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </CatalogSelect>
            <div className="hidden lg:grid">{clear}</div>
          </div>
        </div>
        <div className="mt-5 hidden border-t border-white/10 pt-4 lg:block">
          <FilterFields colors={colorOptions} filters={filters} products={products} setFilters={setFilters} />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3 lg:mt-5 lg:pt-4">
          <p aria-live="polite" className="text-base text-neutral-700">
            <strong className="text-white">{filteredProducts.length}</strong> {filteredProducts.length === 1 ? "product" : "products"}
          </p>
          <div className="lg:hidden">{clear}</div>
        </div>
      </div>

      {filteredProducts.length ? (
        <ProductGrid className="mt-8 lg:grid-cols-3" onQuickView={setQuickView} products={filteredProducts} />
      ) : (
        <div className="mt-8 rounded-[1.75rem] border border-[#2a2e36] bg-[#181b21] px-6 py-16 text-center">
          <h2 className="text-xl font-semibold">No matching products found</h2>
          <p className="mt-2 text-sm text-neutral-500">Try a wider price range or clear one of the filters.</p>
        </div>
      )}

      <Drawer onClose={closeFilters} open={filtersOpen} side="left" title="Filter the collection">
        <div className="p-4 sm:p-5">
          <FilterFields colors={colorOptions} filters={filters} products={products} setFilters={setFilters} />
          <div className="sticky bottom-0 mt-5 grid grid-cols-2 gap-3 border-t border-white/10 bg-[#0f1115] py-4">
            {clear}
            <button className="rounded-xl bg-[#c6ff3a] px-2 py-3.5 font-semibold text-[#0f1115]" onClick={closeFilters} type="button">
              Show {filteredProducts.length} {filteredProducts.length === 1 ? "product" : "products"}
            </button>
          </div>
        </div>
      </Drawer>
      <ProductQuickView onClose={() => setQuickView(null)} product={quickView} />
    </div>
  );
}
