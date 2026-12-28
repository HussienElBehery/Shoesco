import type { Product, ProductCategory, ProductGender } from "@/types/product";

export type CatalogSort = "featured" | "newest" | "price-asc" | "price-desc";

export type CatalogFilters = {
  query: string;
  category: ProductCategory | "All";
  gender: ProductGender | "All";
  color: string;
  size: string;
  availability: "all" | "available" | "sold-out";
  minPrice: number | null;
  maxPrice: number | null;
  sort: CatalogSort;
};

export const defaultCatalogFilters: CatalogFilters = {
  query: "",
  category: "All",
  gender: "All",
  color: "",
  size: "",
  availability: "all",
  minPrice: null,
  maxPrice: null,
  sort: "featured",
};

// Only correct confirmed, whole color labels. Other names may be intentional.
const colorAliases = new Map([
  ["Wite", "White"],
  ["Wite Cement", "White Cement"],
  ["Black White", "Black & White"],
  ["Black-White", "Black & White"],
  ["White Black", "White & Black"],
  ["White-Black", "White & Black"],
  ["Grey-White", "Grey & White"],
]);

function colorLabel(value: string) {
  if (!/[\p{L}\p{N}]/u.test(value)) return "";
  const label = value
    .replace(/[\s_]+/g, " ")
    .replace(/\s*[&/]\s*|\s+[-–—]\s+/g, " & ")
    .trim()
    .toLowerCase()
    .replace(/\p{L}+/gu, (word) => word[0].toUpperCase() + word.slice(1));
  return colorAliases.get(label) ?? label;
}

function productColorLabels(product: Product) {
  if (product.category === "Shoe Care") return [];
  return product.colors.map(colorLabel).filter(Boolean);
}

export function catalogColors(products: Product[], labels?: string[]) {
  const colors = new Set(products.flatMap(productColorLabels));
  if (labels) return labels.filter((label) => colors.has(label));
  return [...colors].sort((a, b) => a.localeCompare(b, "en"));
}

export function matchesColor(product: Product, color: string) {
  const label = colorLabel(color);
  return !label || productColorLabels(product).includes(label);
}

export function parseCatalogFilters(params: URLSearchParams): CatalogFilters {
  const category = params.get("category");
  const gender = params.get("gender");
  const availability = params.get("availability");
  const sort = params.get("sort");
  const minPrice = Number(params.get("minPrice"));
  const maxPrice = Number(params.get("maxPrice"));

  return {
    query: params.get("q") ?? "",
    category:
      category === "Sneakers" ||
      category === "Running" ||
      category === "Shoe Care"
        ? category
        : "All",
    gender: gender === "Men" || gender === "Women" ? gender : "All",
    color: category === "Shoe Care" ? "" : colorLabel(params.get("color") ?? ""),
    size: params.get("size") ?? "",
    availability:
      availability === "available" || availability === "sold-out"
        ? availability
        : "all",
    minPrice: Number.isFinite(minPrice) && minPrice > 0 ? minPrice : null,
    maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : null,
    sort:
      sort === "newest" || sort === "price-asc" || sort === "price-desc"
        ? sort
        : "featured",
  };
}

export function serializeCatalogFilters(filters: CatalogFilters) {
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.category !== "All") params.set("category", filters.category);
  if (filters.gender !== "All") params.set("gender", filters.gender);
  if (filters.color) params.set("color", filters.color);
  if (filters.size) params.set("size", filters.size);
  if (filters.availability !== "all") {
    params.set("availability", filters.availability);
  }
  if (filters.minPrice !== null) params.set("minPrice", String(filters.minPrice));
  if (filters.maxPrice !== null) params.set("maxPrice", String(filters.maxPrice));
  if (filters.sort !== "featured") params.set("sort", filters.sort);
  return params;
}

export function filterAndSortProducts(
  products: Product[],
  filters: CatalogFilters,
) {
  const query = filters.query.trim().toLowerCase();
  const colorQuery = colorLabel(query).toLowerCase();
  const filtered = products.filter((product) => {
    const available = product.sizes.some((size) => size.available);
    const searchable = [
      product.name,
      product.shortDescription,
      product.description,
      product.merchandisingLabel,
    ]
      .join(" ")
      .toLowerCase();
    const matchesQuery =
      !query ||
      searchable.includes(query) ||
      (colorQuery !== "" && productColorLabels(product).some((label) =>
        label.toLowerCase().includes(colorQuery),
      ));
    return (
      matchesQuery &&
      (filters.category === "All" || product.category === filters.category) &&
      (filters.gender === "All" || product.gender === filters.gender) &&
      matchesColor(product, filters.color) &&
      (!filters.size ||
        product.sizes.some(
          (size) => size.size === filters.size && size.available,
        )) &&
      (filters.availability === "all" ||
        (filters.availability === "available" ? available : !available)) &&
      (filters.minPrice === null || product.price >= filters.minPrice) &&
      (filters.maxPrice === null || product.price <= filters.maxPrice)
    );
  });

  return [...filtered].sort((a, b) => {
    if (filters.sort === "newest") {
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    }
    if (filters.sort === "price-asc") return a.price - b.price;
    if (filters.sort === "price-desc") return b.price - a.price;
    return Number(b.featured) - Number(a.featured);
  });
}
