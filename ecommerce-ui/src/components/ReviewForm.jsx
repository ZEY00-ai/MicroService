import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { createReview } from "../api/reviewApi";
import { useAuth } from "../auth/AuthContext";
import { describeError } from "../utils/format";

const RATINGS = [5, 4, 3, 2, 1];

export default function ReviewForm({ productId, onCreated }) {
  const { user } = useAuth();
  const location = useLocation();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [isRatingOpen, setIsRatingOpen] = useState(false);
  const ratingPickerRef = useRef(null);

  useEffect(() => {
    if (!isRatingOpen) return undefined;

    function handlePointerDown(event) {
      if (!ratingPickerRef.current?.contains(event.target)) {
        setIsRatingOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsRatingOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isRatingOpen]);

  async function handleSubmit(event) {
    event.preventDefault(); // cegah browser memuat ulang halaman
    if (!user) return;
    setSubmitting(true);
    setError(null);
    try {
      await createReview({ productId, userId: user.id, rating, comment });
      setComment("");
      onCreated();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <div className="form review-login-prompt">
        <p className="muted">
          <Link
            to="/login"
            state={{ from: location.pathname }}
            className="review-login-link"
          >
            Masuk
          </Link>{" "}
          untuk menulis review.
        </p>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <h3>Tulis review sebagai {user.name}</h3>

      <div className="form-field">
        <label className="form-label" id="rating-label">
          Rating
        </label>
        <div className="custom-select-picker" ref={ratingPickerRef}>
          <button
            type="button"
            className={`custom-select-trigger${isRatingOpen ? " is-open" : ""}`}
            aria-labelledby="rating-label"
            aria-haspopup="menu"
            aria-expanded={isRatingOpen}
            onClick={() => setIsRatingOpen((open) => !open)}
          >
            <span>{rating} bintang</span>
            <svg
              className={`custom-select-chevron${isRatingOpen ? " is-open" : ""}`}
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {isRatingOpen && (
            <div
              className="user-menu-dropdown custom-rating-dropdown"
              role="menu"
              aria-label="Pilih rating"
            >
              <div className="user-menu-header">
                <small>Rating terpilih</small>
                <strong>{rating} bintang</strong>
              </div>
              <div className="user-menu-divider" />
              {RATINGS.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="menuitemradio"
                  aria-checked={rating === n}
                  className={`user-menu-item ${rating === n ? "is-selected" : ""}`}
                  onClick={() => {
                    setRating(n);
                    setIsRatingOpen(false);
                  }}
                >
                  <span>{n} bintang</span>
                  {rating === n && (
                    <span className="check-mark" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <label>
        Komentar
        <textarea
          rows="3"
          maxLength="1000"
          value={comment}
          placeholder="Tulis ulasan produk..."
          onChange={(e) => setComment(e.target.value)}
        />
      </label>

      {error && <p className="alert alert-error">{describeError(error)}</p>}

      <button type="submit" className="form-submit-btn" disabled={submitting}>
        {submitting ? "Mengirim..." : "Kirim review"}
      </button>
    </form>
  );
}
