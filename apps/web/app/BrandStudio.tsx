import { useState } from "react";
import {
  templates,
  sizes,
  defaultsFor,
  slotOf,
  type Listing,
  type Studio,
  type Style,
} from "../../../packages/domain/model";
import { money, thumbnail, labels, api } from "./client";
import { preparePhoto } from "./photo";
function listingFromForm(form: FormData): Listing {
  const chart: Listing["chart"] = {};
  for (const size of sizes)
    if (form.has(size)) {
      chart[size] = [
        Number(form.get(size + "Min")),
        Number(form.get(size + "Max")),
      ];
    }
  return {
    chart,
    colors: form.getAll("color").map(String),
    purchaseUrl: String(form.get("purchaseUrl") ?? "").trim(),
  };
}
function ListingEditor({ style }: { style: Style }) {
  const defaults = defaultsFor(style);
  const [enabled, setEnabled] = useState<Set<string>>(new Set(sizes));
  return (
    <>
      <fieldset className="listing-options">
        <legend>Màu bán</legend>
        <div className="color-choices">
          {defaults.colors.map((color, i) => (
            <label key={color}>
              <input
                type="checkbox"
                name="color"
                defaultChecked
                value={color}
                aria-label={"Màu bán " + (i + 1)}
              />
              <img src={"/garments/" + style + "-" + i + ".png"} alt="" />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="listing-options product-photos">
        <legend>Ảnh thật theo màu</legend>
        <p className="muted">
          Chụp chính diện từng món trên nền sáng, không có người mẫu. Màu thiếu
          ảnh sẽ dùng hình minh họa.
        </p>
        {defaults.colors.map((color, i) => (
          <label key={color}>
            <i style={{ background: color }} />
            Màu {i + 1}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              name={"photo" + color}
              aria-label={"Ảnh màu " + (i + 1)}
            />
          </label>
        ))}
      </fieldset>
      <fieldset className="listing-options">
        <legend>
          {slotOf(style) === "top" ? "Vòng ngực" : "Vòng hông"} người mặc (cm)
        </legend>
        {sizes.map((size) => (
          <div className="chart-row" key={size}>
            <label>
              <input
                type="checkbox"
                name={size}
                checked={enabled.has(size)}
                onChange={(e) => {
                  const next = new Set(enabled);
                  if (e.target.checked) next.add(size);
                  else next.delete(size);
                  setEnabled(next);
                }}
              />
              {size}
            </label>
            <input
              type="number"
              name={size + "Min"}
              aria-label={size + " từ"}
              min={40}
              max={180}
              required
              disabled={!enabled.has(size)}
              defaultValue={defaults.chart[size]?.[0]}
            />
            –
            <input
              type="number"
              name={size + "Max"}
              aria-label={size + " đến"}
              min={40}
              max={180}
              required
              disabled={!enabled.has(size)}
              defaultValue={defaults.chart[size]?.[1]}
            />
          </div>
        ))}
      </fieldset>
      <label>
        Trang mua hàng (tùy chọn)
        <input
          name="purchaseUrl"
          type="url"
          maxLength={1500}
          placeholder="https://…"
        />
      </label>
    </>
  );
}
type Props = {
  studio: Studio | null;
  busy: boolean;
  work: (fn: () => Promise<void>) => Promise<void>;
  reload: () => Promise<Studio>;
  signIn: () => void;
  setToast: (v: string) => void;
};
export default function BrandStudio({
  studio,
  busy,
  work,
  reload,
  signIn,
  setToast,
}: Props) {
  const [shopStyle, setShopStyle] = useState<Style>("tee");
  const [submitted, setSubmitted] = useState(0);
  return (
    <>
      {studio?.account.role === "admin" && (
        <section>
          <h3>Sản phẩm chờ duyệt</h3>
          {!studio.pending.length && <p className="muted">Đã xử lý hết.</p>}
          {studio.pending.map((p) => (
            <div className="review" key={p.id}>
              <img src={thumbnail(p)} alt="" />
              <div>
                <b>{p.name}</b>
                <small>
                  {p.brand} · {money(p.price)}
                </small>
                {p.listing?.purchaseUrl && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={p.listing.purchaseUrl}
                  >
                    {new URL(p.listing.purchaseUrl).hostname}
                  </a>
                )}
              </div>
              {["published", "rejected"].map((status, i) => (
                <button
                  disabled={busy}
                  key={status}
                  onClick={() =>
                    work(async () => {
                      await api("moderation/" + p.id, "POST", {
                        status,
                      });
                      await reload();
                    })
                  }
                >
                  {i ? "Từ chối" : "Duyệt"}
                </button>
              ))}
            </div>
          ))}
        </section>
      )}
      {!studio?.account.email ? (
        <>
          <p className="muted">
            Đăng ký để quản lý thương hiệu và đưa sản phẩm vào phòng thử.
          </p>
          <button className="primary" onClick={signIn}>
            Mở tài khoản
          </button>
        </>
      ) : !studio.shop ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const name = new FormData(e.currentTarget).get("name");
            void work(async () => {
              await api("shop", "POST", { name });
              await reload();
            });
          }}
        >
          <label>
            Tên thương hiệu
            <input required name="name" maxLength={50} />
          </label>
          <button className="primary full" disabled={busy}>
            Tạo gian hàng
          </button>
        </form>
      ) : (
        <>
          <h3>{studio.shop.name}</h3>
          {studio.own.map((p) => (
            <p className="shop-item" key={p.id}>
              <b>{p.name}</b>
              <span>{labels[p.status]}</span>
            </p>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                f = new FormData(form);
              void work(async () => {
                const listing = listingFromForm(f);
                const photos: Record<string, string> = {};
                for (const color of listing.colors) {
                  const file = f.get("photo" + color);
                  if (file instanceof File && file.size)
                    photos[color] = await preparePhoto(file, 1440);
                }
                await api("products", "POST", {
                  name: f.get("name"),
                  price: Number(f.get("price")),
                  style: shopStyle,
                  listing,
                  photos,
                });
                await reload();
                form.reset();
                setShopStyle("tee");
                setSubmitted((n) => n + 1);
                setToast("Sản phẩm đã gửi duyệt.");
              });
            }}
          >
            <label>
              Tên sản phẩm
              <input required name="name" maxLength={70} />
            </label>
            <label>
              Giá bán (VND)
              <input
                type="number"
                min="1"
                max="1000000000"
                required
                name="price"
              />
            </label>
            <label>
              Mẫu 3D
              <select
                value={shopStyle}
                onChange={(e) => setShopStyle(e.target.value as Style)}
              >
                {Object.entries(templates).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
            <ListingEditor key={shopStyle + submitted} style={shopStyle} />
            <button className="primary full" disabled={busy}>
              Gửi duyệt sản phẩm
            </button>
          </form>
        </>
      )}
    </>
  );
}
