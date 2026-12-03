import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export default function LoginPage() {
  const { user, notice, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || "/";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (user) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setError("Username dan password wajib diisi.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await login(trimmedUsername, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || "Gagal masuk. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-layout">
      <section className="login-card" aria-labelledby="login-title">
        {/* Left Welcome Pane with 3D Spheres */}
        <div className="login-visual-pane">
          <div className="login-sphere login-sphere-main" aria-hidden="true" />
          <div className="login-sphere login-sphere-bl" aria-hidden="true" />
          <div className="login-sphere login-sphere-mid" aria-hidden="true" />

          <div className="login-welcome-content">
            <span className="login-welcome-title">WELCOME</span>
            <p className="login-welcome-brand">WarungPakDep .id</p>
            <p className="login-welcome-desc">
              Masuk untuk mengelola keranjang belanja, memantau status pesanan,
              dan menulis ulasan produk favorit Anda.
            </p>
          </div>
        </div>

        {/* Right Form Pane */}
        <div className="login-form-pane">
          <div className="login-sphere login-sphere-br" aria-hidden="true" />

          <div className="login-form-inner">
            <div className="login-form-header">
              <h1 id="login-title">Masuk</h1>
              <p className="muted login-form-subtitle">
                Silakan masuk menggunakan akun Anda.
              </p>
            </div>

            {notice && (
              <div className="alert alert-error" role="status">
                {notice}
              </div>
            )}

            {error && (
              <div className="alert alert-error" role="alert">
                {error}
              </div>
            )}

            <form className="login-form" onSubmit={handleSubmit} noValidate>
              <div className="login-soft-field">
                <span className="login-field-icon" aria-hidden="true">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
                  </svg>
                </span>
                <input
                  id="login-username"
                  className="login-soft-input"
                  type="text"
                  name="username"
                  autoComplete="username"
                  placeholder="Username"
                  aria-label="Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={submitting}
                  autoFocus
                  required
                />
              </div>

              <div className="login-soft-field">
                <span className="login-field-icon" aria-hidden="true">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
                  </svg>
                </span>
                <input
                  id="login-password"
                  className="login-soft-input"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  placeholder="Password"
                  aria-label="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="login-show-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "Sembunyikan password" : "Lihat password"
                  }
                  disabled={submitting}
                >
                  {showPassword ? "TUTUP" : "LIHAT"}
                </button>
              </div>

              <div className="login-options-row">
                <label className="login-remember">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Ingat saya</span>
                </label>
                <span className="login-hint-inline">Sesi aktif 15 menit</span>
              </div>

              <button
                type="submit"
                className="login-primary-btn"
                disabled={submitting}
              >
                {submitting ? "Memproses..." : "Masuk"}
              </button>

              <div className="login-divider">
                <span>atau</span>
              </div>

              <Link to="/" className="login-secondary-btn">
                Kembali ke Katalog Produk
              </Link>
            </form>

            <p className="muted login-demo-hint">
              Akun contoh: <strong>budi</strong>, <strong>siti</strong>, atau{" "}
              <strong>admin</strong> · Password: <strong>12345678</strong>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
