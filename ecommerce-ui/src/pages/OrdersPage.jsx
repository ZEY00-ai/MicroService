import { useCallback, useEffect, useState } from "react";
import { getUserOrders, payOrder } from "../api/orderApi";
import { useAuth } from "../auth/AuthContext";

const STATUS_OPTIONS = [
  { value: "", label: "Semua status" },
  { value: "PENDING", label: "PENDING" },
  { value: "PAID", label: "PAID" },
];

const rupiah = (n) => `Rp ${Number(n).toLocaleString("id-ID")}`;

export default function OrdersPage() {
  const { user } = useAuth();
  const userId = user.id;
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [payingId, setPayingId] = useState(null);
  const [open, setOpen] = useState(false);

  const selectedLabel = STATUS_OPTIONS.find((o) => o.value === status)?.label;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getUserOrders(userId, status);
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setOrders([]);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [userId, status]);

  useEffect(() => {
    load();
  }, [load]);

  async function handlePay(id) {
    setPayingId(id);
    setError(null);
    try {
      await payOrder(id);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setPayingId(null);
    }
  }

  return (
    <main className="orders-page">
      <header className="orders-header">
        <div>
          <p className="eyebrow">Riwayat belanja</p>
          <h1>Pesanan Saya</h1>
        </div>

        <div
          className="custom-select-picker status-filter"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
          }}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        >
          <button
            type="button"
            className={`custom-select-trigger ${open ? "is-open" : ""}`}
            aria-expanded={open}
            onClick={(e) => {
              e.currentTarget.focus();
              setOpen((prev) => !prev);
            }}
          >
            <span>{selectedLabel}</span>
            <span className={`custom-select-chevron ${open ? "is-open" : ""}`}>
              ▾
            </span>
          </button>

          {open && (
            <div className="user-menu-dropdown">
              {STATUS_OPTIONS.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  className={`user-menu-item ${
                    option.value === status ? "is-selected" : ""
                  }`}
                  onClick={(e) => {
                    e.currentTarget.focus();
                    setStatus(option.value);
                    setOpen(false);
                  }}
                >
                  <span>{option.label}</span>
                  {option.value === status && (
                    <span className="check-mark">✓</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {error && <div className="error">{error}</div>}
      {loading && <p className="muted">Memuat pesanan...</p>}
      {!loading && !error && orders.length === 0 && (
        <p className="muted">Belum ada pesanan untuk User {userId}.</p>
      )}

      {orders.map((order) => (
        <article className="order-card" key={order.id}>
          <div className="order-card-head">
            <strong>Pesanan #{order.id}</strong>
            <span
              className={`status-pill status-${order.status?.toLowerCase()}`}
            >
              {order.status}
            </span>
          </div>

          <ul className="order-items">
            {order.items?.map((item) => (
              <li key={item.id}>
                <span>
                  {item.product_name} × {item.quantity}
                </span>
                <span>{rupiah(item.subtotal)}</span>
              </li>
            ))}
          </ul>

          <div className="order-card-foot">
            <span>
              Total <strong>{rupiah(order.total_amount)}</strong>
            </span>
            {order.status === "PENDING" && (
              <button
                type="button"
                className="pay-btn"
                disabled={payingId === order.id}
                onClick={() => handlePay(order.id)}
              >
                {payingId === order.id ? "Memproses..." : "Bayar"}
              </button>
            )}
          </div>
        </article>
      ))}
    </main>
  );
}