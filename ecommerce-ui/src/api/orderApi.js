import { request } from "./http";

const BASE_URL = import.meta.env.VITE_ORDER_URL;

export const getUserOrders = (userId, status) => {
  const query = status ? `?status=${status}` : "";
  return request(BASE_URL, `/orders/user/${userId}${query}`).then(
    (res) => res.data
  );
};

export const payOrder = (id) =>
  request(BASE_URL, `/orders/${id}/pay`, { method: "PATCH" });

export const createOrder = (userId) =>
  request(BASE_URL, `/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId }),
  });