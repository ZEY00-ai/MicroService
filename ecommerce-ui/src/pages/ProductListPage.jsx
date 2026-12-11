import { useState } from "react";
import { getProductsWithRating } from "../api/aggregate";
import AsyncView from "../components/AsyncView";
import ProductCard from "../components/ProductCard";
import { useAsync } from "../hooks/useAsync";

const CATEGORIES = [
  "Mobile",
  "All Products",
  "Grocery",
  "Most Purchased",
  "Shoes",
  "Funtiture",
];

export default function ProductListPage({ onCartChange }) {
  const { loading, data, error, reload } = useAsync(getProductsWithRating);
  const [activeCategory, setActiveCategory] = useState("Mobile");
  const [searchQuery, setSearchQuery] = useState("");

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // data sekarang berbentuk { products, meta } dari gateway (/catalog).
  // meta.stale: daftar produk berasal dari data cadangan.
  const products = data?.products ?? [];
  const meta = data?.meta;

  const filteredProducts = products.filter((product) => {
    if (!normalizedQuery) return true;
    return (
      product.name?.toLowerCase().includes(normalizedQuery) ||
      product.description?.toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <section className="products-panel">
      {/* Top Header Toolbar */}
      <div className="panel-toolbar-header">
        <h1 className="panel-title">Cart Products</h1>
        <div className="panel-toolbar-controls">
          <div className="search-pill">
            <svg
              className="search-pill-icon"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              placeholder="Search..."
              aria-label="Search products"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>

          <button type="button" className="filter-pill-btn">
            <span>Filter</span>
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="6" y1="12" x2="18" y2="12" />
              <line x1="9" y1="18" x2="15" y2="18" />
            </svg>
          </button>
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="category-chips-bar" role="tablist" aria-label="Kategori">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            className={`chip-pill ${activeCategory === category ? "is-active" : ""}`}
            onClick={() => setActiveCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>

      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            {meta?.stale && (
              <p className="stale-banner" role="status">
                Daftar produk ditampilkan dari data terakhir yang tersimpan.
                Stok dan harga mungkin belum yang terbaru.
              </p>
            )}

            {filteredProducts.length > 0 ? (
              <div className="product-grid">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAdded={onCartChange}
                  />
                ))}
              </div>
            ) : (
              <p className="muted">
                Produk &ldquo;{searchQuery.trim()}&rdquo; tidak ditemukan.
              </p>
            )}
          </>
        )}
      </AsyncView>
    </section>
  );
}