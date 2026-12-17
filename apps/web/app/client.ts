import { templates, type Product } from "../../../packages/domain/model";
export const money = (n: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    n,
  );
export const thumbnail = (p: Product, color = p.listing?.colors[0] ?? "") =>
  p.listing?.photoColors?.includes(color)
    ? "/api/product-photo/" + p.id + "/" + color.slice(1)
    : "/garments/" +
      p.style +
      "-" +
      Math.max(
        0,
        templates[p.style].palette.indexOf(color ?? p.listing?.colors[0] ?? ""),
      ) +
      ".png";
export const labels: Record<string, string> = {
  published: "Đã đăng",
  pending: "Chờ duyệt",
  rejected: "Từ chối",
};

export async function api(path: string, method = "GET", body?: unknown) {
  const res = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: method === "GET" ? {} : { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      typeof err.message === "string"
        ? err.message
        : "Máy chủ chưa sẵn sàng. Hãy thử lại.",
    );
  }
  return res.json();
}
