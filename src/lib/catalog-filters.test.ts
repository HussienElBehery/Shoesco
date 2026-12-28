import { describe, expect, it } from "vitest";

import { products } from "../data/products";
import {
  catalogColors,
  defaultCatalogFilters,
  filterAndSortProducts,
  parseCatalogFilters,
  serializeCatalogFilters,
} from "./catalog-filters";

describe("catalog filters", () => {
  const sneaker = {
    ...products[0],
    colors: ["black", "WHITE", "bLue", " light  grey ", "dark_grey", ".", "-", "_"],
  };
  const runner = { ...products[3], colors: ["DARK GREY", "grey-WHITE"] };
  const care = { ...products[0], category: "Shoe Care" as const, colors: [".", "Black", "Tan"] };
  const catalog = [sneaker, runner, care];

  it("lists distinct, title-cased footwear colors without editing the product", () => {
    const colors = catalogColors(catalog);
    expect(colors).toEqual(["Black", "Blue", "Dark Grey", "Grey & White", "Light Grey", "White"]);
    expect(catalogColors([runner], colors)).toEqual(["Dark Grey", "Grey & White"]);
    expect(catalogColors([care])).toEqual([]);
    expect(sneaker.colors).toContain("dark_grey");
  });

  it("groups equivalent combinations while keeping the main color first", () => {
    const pairs = ["Black - White", "BLACK & WHITE", "black/white", "Black White"]
      .map((color) => ({ ...sneaker, colors: [color] }));
    const reverse = { ...runner, colors: ["White & Black"] };
    expect(catalogColors([...pairs, reverse])).toEqual(["Black & White", "White & Black"]);
    const filters = parseCatalogFilters(new URLSearchParams({ color: "Black - White" }));
    expect(filters.color).toBe("Black & White");
    expect(filterAndSortProducts([...pairs, reverse], filters)).toEqual(pairs);
  });

  it("only fixes known whole labels, leaving similar names alone", () => {
    const pair = { ...sneaker, colors: ["Wite", "WITE_CEMENT", "Wite Sand", "Off-White"] };
    expect(catalogColors([pair])).toEqual(["Off-White", "White", "White Cement", "Wite Sand"]);
    expect(filterAndSortProducts([pair], { ...defaultCatalogFilters, query: "white cement" }))
      .toEqual([pair]);
    expect(pair.colors[1]).toBe("WITE_CEMENT");
  });

  it("matches a saved color link against both underscored and spaced names", () => {
    const filters = parseCatalogFilters(new URLSearchParams("color=dArK_grey"));
    expect(filters.color).toBe("Dark Grey");
    expect(filterAndSortProducts(catalog, filters)).toEqual([sneaker, runner]);
    expect(filterAndSortProducts(catalog, { ...filters, query: "dark grey" }))
      .toEqual([sneaker, runner]);
    expect(parseCatalogFilters(new URLSearchParams("color=.")).color).toBe("");
  });

  it("keeps shoe care browsable but excludes its colors from filters and search", () => {
    expect(filterAndSortProducts(catalog, { ...defaultCatalogFilters, color: "Black" }))
      .toEqual([sneaker]);
    expect(filterAndSortProducts(catalog, { ...defaultCatalogFilters, query: "tan" }))
      .toEqual([]);
    const filters = parseCatalogFilters(new URLSearchParams("category=Shoe+Care&color=Black"));
    expect(filters.color).toBe("");
    expect(filterAndSortProducts(catalog, filters)).toEqual([care]);
  });

  it("round-trips URL state", () => {
    const filters = {
      ...defaultCatalogFilters,
      query: "runner",
      category: "Running" as const,
      gender: "Men" as const,
      size: "42",
      availability: "available" as const,
      minPrice: 3000,
      maxPrice: 5000,
      sort: "price-desc" as const,
    };
    expect(parseCatalogFilters(serializeCatalogFilters(filters))).toEqual(filters);
  });

  it("filters searchable product content and available sizes", () => {
    const result = filterAndSortProducts(products, {
      ...defaultCatalogFilters,
      query: "responsive",
      category: "Running",
      size: "42",
    });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((product) => product.category === "Running")).toBe(true);
  });

  it("recognizes the Shoe Care category in URL state", () => {
    const filters = parseCatalogFilters(
      new URLSearchParams("category=Shoe+Care"),
    );
    expect(filters.category).toBe("Shoe Care");
  });

  it("does not expose the internal Unisex value as a catalog filter", () => {
    const filters = parseCatalogFilters(new URLSearchParams("gender=Unisex"));
    expect(filters.gender).toBe("All");
  });

  it("sorts products by ascending price", () => {
    const result = filterAndSortProducts(products, {
      ...defaultCatalogFilters,
      sort: "price-asc",
    });
    expect(result.map((product) => product.price)).toEqual(
      [...result].map((product) => product.price).sort((a, b) => a - b),
    );
  });
});
