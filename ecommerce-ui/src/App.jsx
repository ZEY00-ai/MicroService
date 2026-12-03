import { useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import RequireAuth from "./components/RequireAuth";
import CartPage from "./pages/CartPage";
import LoginPage from "./pages/LoginPage";
import OrdersPage from "./pages/OrdersPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import ProductListPage from "./pages/ProductListPage";

export default function App() {
  const [cartVersion, setCartVersion] = useState(0);
  const location = useLocation();
  const isLoginPage = location.pathname === "/login";

  function notifyCartChange() {
    setCartVersion((version) => version + 1);
  }

  return (
    <>
      {!isLoginPage && <Navbar />}
      <Routes>
        <Route
          path="/"
          element={
            <main className="store-layout">
              <ProductListPage onCartChange={notifyCartChange} />
              <CartPage
                refreshKey={cartVersion}
                onCartChange={notifyCartChange}
              />
            </main>
          }
        />
        <Route
          path="/products/:id"
          element={
            <main className="review-layout">
              <ProductDetailPage onCartChange={notifyCartChange} />
            </main>
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/orders"
          element={
            <RequireAuth>
              <OrdersPage />
            </RequireAuth>
          }
        />
        <Route
          path="/cart"
          element={
            <RequireAuth>
              <main className="review-layout">
                <CartPage
                  refreshKey={cartVersion}
                  onCartChange={notifyCartChange}
                />
              </main>
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
