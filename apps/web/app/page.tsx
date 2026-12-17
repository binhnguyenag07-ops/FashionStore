"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  defaultBody,
  ranges,
  tones,
  haircuts,
  maxInseam,
  templates,
  sizes,
  suggest,
  optionsFor,
  slotOf,
  seedProducts,
  type Product,
  type Body,
  type Studio,
  type OutfitItems,
  type Avatar,
  type Slot,
  type Look,
  type Size,
  type Item,
  type Measure,
} from "../../../packages/domain/model";
import { Icon } from "./icons";
import { IconButton, Dialog } from "./Dialog";
import { api, thumbnail, money } from "./client";
import BrandStudio from "./BrandStudio";
import PhotoGuide from "./PhotoGuide";
import PhotoStage from "./PhotoStage";
import { localPhoto, preparePhoto } from "./photo";
const Viewer = dynamic(() => import("./Viewer"), { ssr: false });
const demo: Product[] = seedProducts.map(([id, style, name, brand, price]) => ({
  id,
  style,
  name,
  brand,
  price,
  status: "published",
}));
const initialItems: OutfitItems = {
  top: { productId: "forma-polo", color: templates.polo.palette[2], size: "M" },
  bottom: {
    productId: "arc-pants",
    color: templates.trousers.palette[1],
    size: "M",
  },
};
type Panel =
  "avatar" | "looks" | "save" | "details" | "account" | "shop" | null;
export default function Home() {
  const [studio, setStudio] = useState<Studio | null>(null),
    [view, setView] = useState<Avatar | null>(null),
    [draft, setDraft] = useState<Body>(defaultBody);
  const [items, setItems] = useState<OutfitItems>(initialItems),
    [panel, setPanel] = useState<Panel>(null),
    [filter, setFilter] = useState("all"),
    [query, setQuery] = useState(""),
    [searchOpen, setSearchOpen] = useState(false);
  const [chosen, choose] = useState<Product>(demo[0]),
    [size, setSize] = useState<Size>("M"),
    [color, setColor] = useState(templates.tee.palette[0]),
    [pending, setPending] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false),
    lock = useRef(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState("");
  const [turn, setTurn] = useState(0),
    [zoom, setZoom] = useState(1),
    [reset, setReset] = useState(0),
    [wide, setWide] = useState(false);
  const [authMode, setAuthMode] = useState("register"),
    [refreshKey, setRefreshKey] = useState(0);
  const products = studio?.products ?? demo,
    body = view?.body ?? defaultBody;

  const [photoMode, setPhotoMode] = useState(true);
  const [portrait, setPortrait] = useState<{
    owner: string;
    src: string;
    stored: boolean;
    revision: number;
  }>();
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [remember, setRemember] = useState(false);
  const owner = studio?.account.id;
  const savedPhoto = owner && portrait?.owner === owner ? portrait : undefined;
  useEffect(() => {
    let live = true;
    setPortrait(undefined);
    if (owner)
      void localPhoto(owner)
        .then((src) => {
          if (live && src)
            setPortrait({ owner, src, stored: true, revision: Date.now() });
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [owner]);
  async function removePhoto() {
    if (!owner) return;
    if (savedPhoto?.stored)
      await localPhoto(owner, null).catch(() => {
        throw Error("Không xóa được ảnh đã lưu trong trình duyệt.");
      });
    setPortrait(undefined);
    setPhotoFile(null);
    setRemember(false);
  }
  async function reload() {
    const s: Studio = await api("studio");
    setStudio(s);
    return s;
  }
  const sessionRequest = useRef<{
    key: number;
    request: Promise<Studio>;
  } | null>(null);
  useEffect(() => {
    let active = true;
    if (sessionRequest.current?.key !== refreshKey)
      sessionRequest.current = {
        key: refreshKey,
        request: api("session", "POST"),
      };
    sessionRequest.current.request
      .then((s: Studio) => {
        if (active) {
          setStudio(s);
          setView(s.avatar);
          setItems(s.looks[0]?.items ?? initialItems);
          setError("");
        }
      })
      .catch(() => {
        if (active) setError("Chưa kết nối được máy chủ.");
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!wide) return;
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWide(false);
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [wide]);
  async function work(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Có lỗi khi lưu.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function open(p: Panel) {
    setError("");
    setPanel(p);
  }
  function close() {
    if (lock.current) return;
    setPanel(null);
    setPhotoFile(null);
    setPending(null);
    setError("");
  }
  function avatarEditor() {
    setPhotoFile(null);
    setRemember(!!savedPhoto?.stored);
    setPending(null);
    setDraft(studio?.avatar?.body ?? body);
    open("avatar");
  }
  function details(p: Product) {
    choose(p);
    const worn = items[slotOf(p.style)];
    setColor(worn?.productId === p.id ? worn.color : optionsFor(p).colors[0]);
    setSize(
      worn?.productId === p.id
        ? worn.size
        : (suggest(body, p) ?? sizes.find((s) => optionsFor(p).chart[s])!),
    );
    open("details");
  }
  function equip() {
    const item = { productId: chosen.id, color, size };
    if (!view || (photoMode && !savedPhoto)) {
      avatarEditor();
      setPending(item);
      return;
    }
    setItems((prev) => ({ ...prev, [slotOf(chosen.style)]: item }));
    close();
    returnToAvatar();
    setToast((photoMode ? "Đã chọn " : "Đã thử ") + chosen.name);
  }
  function saveAvatar() {
    void work(async () => {
      const src = photoFile ? await preparePhoto(photoFile) : savedPhoto?.src;
      const a: Avatar = await api("avatar", "POST", {
        body: draft,
        previousVersion: studio?.avatar?.version ?? null,
      });
      setView(a);
      await reload();
      if (owner && photoMode && src) {
        if (remember || savedPhoto?.stored) {
          try {
            await localPhoto(owner, remember ? src : null);
          } catch {
            throw Error(
              "Đã lưu số đo nhưng không cập nhật được ảnh trong trình duyệt. Hãy kiểm tra bộ nhớ trên máy.",
            );
          }
        }
        setPortrait({
          owner,
          src,
          stored: remember,
          revision: photoFile
            ? Date.now()
            : (savedPhoto?.revision ?? Date.now()),
        });
      }
      setPhotoFile(null);
      if (pending)
        setItems((prev) => ({ ...prev, [slotOf(chosen.style)]: pending }));
      setPending(null);
      setPanel(null);
      returnToAvatar();
      setToast("Đã lưu avatar của bạn.");
    });
  }
  function openLook(l: Look) {
    setView(l.avatar);
    setItems({ ...l.items });
    close();
    returnToAvatar();
    setToast("Đã mở " + l.name);
  }
  function returnToAvatar() {
    if (window.matchMedia("(max-width:735px)").matches)
      requestAnimationFrame(() =>
        document
          .querySelector(".stage-card")
          ?.scrollIntoView({ block: "start" }),
      );
  }
  const listing = optionsFor(chosen);
  const recommendation = suggest(body, chosen);
  const isTop = slotOf(chosen.style) === "top";
  const previewItems = {
    ...items,
    [slotOf(chosen.style)]: { productId: chosen.id, color, size },
  };
  const visible = products.filter(
    (p) =>
      (filter === "all" ||
        filter === slotOf(p.style) ||
        (filter === "favorites" && studio?.favorites.includes(p.id))) &&
      [p.name, p.brand, templates[p.style].label]
        .join(" ")
        .toLocaleLowerCase("vi")
        .includes(query.toLocaleLowerCase("vi")),
  );
  const err = error ? (
    <p className="error" role="alert">
      {error}{" "}
      {!studio && (
        <button onClick={() => setRefreshKey((k) => k + 1)}>Thử lại</button>
      )}
    </p>
  ) : null;
  const viewer = (
    <Viewer
      body={body}
      products={products}
      items={items}
      turn={turn}
      zoom={zoom}
      reset={reset}
    />
  );
  return (
    <>
      <header className="nav">
        <div className="shell nav-inner">
          <a className="wordmark" href="/" aria-label="Nếp Studio">
            <span className="brand-mark">
              <i />
              <i />
              <i />
            </span>
            nếp<span className="word-dot">.</span>
            <small>STUDIO</small>
          </a>
          <nav aria-label="Điều hướng">
            <button
              className={
                !panel || !["looks", "shop"].includes(panel) ? "nav-on" : ""
              }
              onClick={() => open(null)}
            >
              <Icon name="hanger" />
              Phòng thử đồ
            </button>
            <button onClick={() => open("looks")}>
              <Icon name="book" />
              Bộ phối
            </button>
            <button onClick={() => open("shop")}>
              <Icon name="shop" />
              Gian hàng
            </button>
          </nav>
          <button
            className="account"
            aria-label="Tài khoản"
            onClick={() => open("account")}
          >
            <span className="user-avatar">
              <Icon name="user" size={16} />
            </span>
            <span>{studio?.account.email?.split("@")[0] || "Tài khoản"}</span>
          </button>
        </div>
      </header>
      <main className="shell">
        <div className="page-head">
          <div>
            <div className="crumb">
              Studio <span>/</span> Phòng thử đồ
            </div>
            <h1>
              Phòng thử đồ<span>.</span>
            </h1>
            <p>Dùng ảnh toàn thân của bạn để thử đồ và chọn size theo số đo.</p>
          </div>
          <button
            className="secondary"
            disabled={!studio}
            onClick={avatarEditor}
          >
            <Icon name="sliders" />
            {view ? "Chỉnh avatar" : "Tạo avatar"}
          </button>
        </div>
        {!panel && err}
        <div className="workspace">
          <section
            className={"stage-card " + (wide ? "stage-wide" : "")}
            aria-label="Phòng thử cá nhân"
          >
            <div className="mode-tabs">
              <button
                aria-pressed={photoMode}
                onClick={() => {
                  setWide(false);
                  setPhotoMode(true);
                }}
              >
                <Icon name="camera" />
                Ảnh của tôi
              </button>
              <button
                aria-pressed={!photoMode}
                onClick={() => setPhotoMode(false)}
              >
                <Icon name="cube" />
                Avatar 3D
              </button>
            </div>
            <div hidden={!photoMode}>
              <PhotoStage
                key={(owner ?? "guest") + "-" + (savedPhoto?.revision ?? 0)}
                photo={savedPhoto?.src ?? ""}
                provider={studio?.photoProvider ?? null}
                avatarId={view?.id}
                products={products}
                items={items}
                edit={avatarEditor}
                clear={() => void work(removePhoto)}
              />
            </div>
            {!photoMode && (
              <div className="stage">
                <div className="stage-label">
                  <span className="dot" />{" "}
                  {view &&
                  studio?.avatar &&
                  view.version !== studio.avatar.version ? (
                    <button onClick={() => setView(studio.avatar)}>
                      Bản cũ · Dùng avatar hiện tại
                    </button>
                  ) : view ? (
                    "Avatar của bạn"
                  ) : (
                    "Avatar mẫu"
                  )}
                </div>
                <div className="stage-expand">
                  <IconButton
                    name={wide ? "close" : "expand"}
                    title={wide ? "Thu nhỏ" : "Phóng to phòng thử"}
                    onClick={() => setWide(!wide)}
                  />
                </div>
                <div className="stage-canvas">{viewer}</div>
                <div className="stage-tools">
                  <IconButton
                    name="left"
                    title="Xoay trái"
                    onClick={() => setTurn((v) => v - 0.4)}
                  />
                  <IconButton
                    name="rotate"
                    title="Góc nhìn ban đầu"
                    onClick={() => {
                      setTurn(0);
                      setZoom(1);
                      setReset((n) => n + 1);
                    }}
                  />
                  <IconButton
                    name="right"
                    title="Xoay phải"
                    onClick={() => setTurn((v) => v + 0.4)}
                  />
                  <b />
                  <IconButton
                    name="minus"
                    title="Thu nhỏ avatar"
                    onClick={() => setZoom((v) => Math.max(0.8, v - 0.1))}
                  />
                  <IconButton
                    name="plus"
                    title="Phóng to avatar"
                    onClick={() => setZoom((v) => Math.min(1.6, v + 0.1))}
                  />
                </div>
                <span className="stage-hint">Kéo để xoay</span>
              </div>
            )}
            <div className="wearing">
              <div className="section-line">
                <h2>{photoMode ? "Bộ đồ đã chọn" : "Đang mặc"}</h2>
                <span>{Object.keys(items).length} món</span>
              </div>
              <div className="worn-list">
                {Object.entries(items).map(([slot, i]) => {
                  const p = products.find((p) => p.id === i.productId);
                  return (
                    p && (
                      <div className="worn" key={slot}>
                        <img src={thumbnail(p, i.color)} alt="" />
                        <button
                          className="worn-info"
                          onClick={() => details(p)}
                        >
                          <strong>{p.name}</strong>
                          <small>Size {i.size}</small>
                        </button>
                        <IconButton
                          title={"Cởi " + p.name}
                          name="close"
                          onClick={() =>
                            setItems((prev) => {
                              const next = { ...prev };
                              delete next[slot as Slot];
                              return next;
                            })
                          }
                        />
                      </div>
                    )
                  );
                })}
              </div>
              {(view || !photoMode) && (
                <button
                  className="primary save-look"
                  disabled={!studio || !Object.keys(items).length}
                  onClick={() => (view ? open("save") : avatarEditor())}
                >
                  <Icon name="save" />
                  {view ? "Lưu bộ phối" : "Tạo avatar cá nhân"}
                </button>
              )}
            </div>
          </section>
          <section className="collection">
            <div className="collection-head">
              <div>
                <h2>Tủ trang phục</h2>
              </div>
              <IconButton
                name="search"
                title="Tìm trang phục hoặc brand"
                onClick={() => {
                  setSearchOpen(!searchOpen);
                  setQuery("");
                }}
              />
            </div>
            {searchOpen && (
              <input
                autoFocus
                aria-label="Tìm trang phục"
                placeholder="Tìm theo tên, thương hiệu…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
            <div className="filters">
              {[
                ["all", "Tất cả"],
                ["top", "Áo"],
                ["bottom", "Quần & váy"],
                ["favorites", "Yêu thích"],
              ].map(([id, text]) => (
                <button
                  key={id}
                  aria-pressed={filter === id}
                  className={filter === id ? "selected" : ""}
                  onClick={() => setFilter(id)}
                >
                  {id === "favorites" && <Icon name="heart" size={14} />} {text}
                </button>
              ))}
            </div>
            <div className="card-grid">
              {visible.map((p) => {
                const item = items[slotOf(p.style)],
                  on = item?.productId === p.id,
                  fav = !!studio?.favorites.includes(p.id);
                return (
                  <article className="card" key={p.id}>
                    <div className={"image-area " + p.style}>
                      <button
                        className="try-image"
                        onClick={() => details(p)}
                        aria-label={"Thử " + p.name}
                      >
                        <img
                          src={thumbnail(p, on ? item.color : undefined)}
                          alt={p.name}
                        />
                      </button>
                      {on && (
                        <span className="on-body">
                          <Icon name="check" size={12} />
                          {photoMode ? "Đã chọn" : "Đang mặc"}
                        </span>
                      )}
                      <button
                        className={"favorite " + (fav ? "is-fav" : "")}
                        disabled={!studio || busy}
                        aria-label={(fav ? "Bỏ lưu " : "Yêu thích ") + p.name}
                        aria-pressed={fav}
                        onClick={() =>
                          work(async () => {
                            await api("favorites/" + p.id, "POST", {
                              saved: !fav,
                            });
                            await reload();
                          })
                        }
                      >
                        <Icon name="heart" size={16} fill={fav} />
                      </button>
                    </div>
                    <div className="product-copy">
                      <small>{p.brand}</small>
                      <button onClick={() => details(p)}>{p.name}</button>
                      <div className="price-row">
                        <span>{money(p.price)}</span>
                        <span className="mini-colors" aria-hidden="true">
                          {optionsFor(p).colors.map((c) => (
                            <i style={{ background: c }} key={c} />
                          ))}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            {!visible.length && (
              <p className="empty">
                Chưa có trang phục ở đây.{" "}
                {filter === "favorites"
                  ? "Chạm biểu tượng trái tim để lưu món bạn thích."
                  : "Hãy thử từ khóa khác."}
              </p>
            )}
          </section>
        </div>
      </main>
      {panel && (
        <Dialog
          key={panel}
          title={
            {
              avatar: photoMode
                ? "Ảnh và số đo"
                : view
                  ? "Chỉnh avatar"
                  : "Tạo avatar của bạn",
              details: chosen.name,
              looks: "Bộ phối của bạn",
              save: "Lưu bộ phối",
              account: "Tài khoản",
              shop: "Gian hàng",
            }[panel]
          }
          close={close}
        >
          {panel === "avatar" && (
            <>
              <p className="muted">
                Lưu số đo một lần để dùng khi thử mọi trang phục.
              </p>
              {photoMode && (
                <>
                  {savedPhoto && !photoFile && (
                    <img
                      className="saved-portrait"
                      src={savedPhoto.src}
                      alt="Ảnh đã chọn"
                    />
                  )}
                  <PhotoGuide
                    opened
                    height={draft.height}
                    apply={(shape) => setDraft((d) => ({ ...d, ...shape }))}
                    onPhoto={setPhotoFile}
                  />
                  {photoFile && (
                    <p className="muted">Đã chọn {photoFile.name}</p>
                  )}
                  <label className="remember">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />{" "}
                    Ghi nhớ ảnh trên trình duyệt này để thử lần sau
                  </label>
                  <p className="muted">
                    Chỉ bật trên thiết bị riêng. Nếu không bật, ảnh sẽ mất khi
                    tải lại trang.
                  </p>
                </>
              )}
              <div className={photoMode ? "photo-measures" : "editor"}>
                {!photoMode && (
                  <div className="mini-stage">
                    <Viewer
                      body={draft}
                      items={pending ? previewItems : items}
                      products={products}
                      turn={0}
                      zoom={1}
                      reset={0}
                    />
                  </div>
                )}
                <div>
                  {Object.entries(ranges).map(([k, [min, max, , label]]) => (
                    <label key={k} className="measure">
                      <span>
                        {label}
                        <b>
                          {draft[k as Measure]} {k === "weight" ? "kg" : "cm"}
                        </b>
                      </span>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={draft[k as Measure]}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, [k]: +e.target.value }))
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>
              {draft.inseam > maxInseam(draft) && (
                <p className="error" role="alert">
                  Với chiều cao và dài cổ này, avatar hỗ trợ dài chân trong tối
                  đa {maxInseam(draft)} cm. Hãy chỉnh lại trước khi lưu.
                </p>
              )}
              {!photoMode && (
                <>
                  <PhotoGuide
                    height={draft.height}
                    apply={(shape) => setDraft((b) => ({ ...b, ...shape }))}
                  />
                  <label>
                    Khuôn mặt và kiểu tóc
                    <select
                      value={draft.hair}
                      onChange={(e) =>
                        setDraft((b) => ({
                          ...b,
                          hair: e.target.value as Body["hair"],
                        }))
                      }
                    >
                      {Object.entries(haircuts).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>Màu da</label>
                  <div className="swatches">
                    {tones.map((c, i) => (
                      <button
                        key={c}
                        className={draft.tone === c ? "picked" : ""}
                        style={{ background: c }}
                        aria-label={"Màu da " + (i + 1)}
                        aria-pressed={draft.tone === c}
                        onClick={() => setDraft({ ...draft, tone: c })}
                      />
                    ))}
                  </div>
                </>
              )}
              <button
                className="primary full"
                disabled={
                  busy ||
                  !studio ||
                  draft.inseam > maxInseam(draft) ||
                  (photoMode && !photoFile && !savedPhoto)
                }
                onClick={saveAvatar}
              >
                {photoMode
                  ? "Lưu ảnh và số đo"
                  : "Lưu avatar" + (pending ? " và thử đồ" : "")}
              </button>
            </>
          )}
          {panel === "details" && (
            <>
              {photoMode ? (
                <img
                  className="item-photo"
                  src={thumbnail(chosen, color)}
                  alt={chosen.name}
                />
              ) : (
                <div className="detail-preview">
                  <Viewer
                    body={body}
                    items={previewItems}
                    products={products}
                    turn={0}
                    zoom={1}
                    reset={0}
                  />
                  <img src={thumbnail(chosen, color)} alt={chosen.name} />
                </div>
              )}
              <div className="detail-meta">
                <span>{chosen.brand}</span>
                <strong>{money(chosen.price)}</strong>
              </div>
              <label>Màu sắc</label>
              <div className="swatches">
                {listing.colors.map((c, i) => (
                  <button
                    aria-label={"Màu " + (i + 1)}
                    aria-pressed={c === color}
                    key={c}
                    className={c === color ? "picked" : ""}
                    style={{ background: c }}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
              <label>Kích cỡ</label>
              <div className="size-list">
                {sizes
                  .filter((s) => listing.chart[s])
                  .map((s) => (
                    <button
                      key={s}
                      aria-pressed={size === s}
                      className={size === s ? "selected" : ""}
                      onClick={() => setSize(s)}
                    >
                      {s}
                    </button>
                  ))}
              </div>
              <p className="muted">
                {isTop ? "Vòng ngực" : "Vòng hông"} cho size {size} ·{" "}
                {listing.chart[size]?.join("–")} cm
                {view && (
                  <>
                    <br />
                    {isTop ? body.chest : body.hips} cm trên avatar ·{" "}
                    {recommendation
                      ? "Gợi ý size " + recommendation
                      : "Ngoài bảng size"}
                  </>
                )}
                <br />
                {chosen.listing
                  ? "Bảng size của " + chosen.brand
                  : "Bảng size mẫu"}
                . Mô hình minh họa phom dáng.
              </p>
              <button
                disabled={!studio}
                className="primary full"
                onClick={equip}
              >
                <Icon name="hanger" />
                {photoMode ? "Chọn để thử trên ảnh" : "Thử trên avatar"}
              </button>
              {listing.purchaseUrl && (
                <a
                  className="secondary full"
                  href={listing.purchaseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Mua tại {new URL(listing.purchaseUrl).hostname}
                  <Icon name="arrow" />
                </a>
              )}
            </>
          )}
          {panel === "save" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void work(async () => {
                  await api("looks", "POST", {
                    name: data.get("name"),
                    version: view?.version,
                    items,
                  });
                  await reload();
                  setPanel("looks");
                  setToast("Đã lưu bộ phối.");
                });
              }}
            >
              <label>
                Tên bộ phối
                <input
                  name="name"
                  autoFocus
                  required
                  maxLength={70}
                  placeholder="Ví dụ: Cuối tuần ở Đà Lạt"
                />
              </label>
              <button className="primary full" disabled={busy}>
                Lưu bộ phối
              </button>
            </form>
          )}
          {panel === "looks" && (
            <>
              {!studio?.looks.length ? (
                <p className="empty">
                  Thử vài món rồi chọn “Lưu bộ phối” để mở lại sau.
                </p>
              ) : (
                studio.looks.map((l) => (
                  <div className="look-row" key={l.id}>
                    <div className="look-images">
                      {Object.values(l.items).map((i) => {
                        const p = products.find((p) => p.id === i.productId);
                        return (
                          p && (
                            <img
                              key={p.id}
                              alt={p.name}
                              src={thumbnail(p, i.color)}
                            />
                          )
                        );
                      })}
                    </div>
                    <button className="textbtn" onClick={() => openLook(l)}>
                      {l.name}
                      <small>
                        Mở bộ phối <Icon name="arrow" size={12} />
                      </small>
                    </button>
                    <IconButton
                      name="trash"
                      title={"Xóa " + l.name}
                      onClick={() =>
                        work(async () => {
                          await api("looks/" + l.id, "DELETE");
                          await reload();
                        })
                      }
                    />
                  </div>
                ))
              )}
            </>
          )}
          {panel === "account" &&
            (studio?.account.email ? (
              <>
                <p>{studio.account.email}</p>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    work(async () => {
                      await api("logout", "POST");
                      setStudio(null);
                      setView(null);
                      setItems(initialItems);
                      setPanel(null);
                      setRefreshKey((v) => v + 1);
                    })
                  }
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <>
                <div className="filters">
                  <button
                    className={authMode === "register" ? "selected" : ""}
                    onClick={() => setAuthMode("register")}
                  >
                    Đăng ký
                  </button>
                  <button
                    className={authMode === "login" ? "selected" : ""}
                    onClick={() => setAuthMode("login")}
                  >
                    Đăng nhập
                  </button>
                </div>
                <p className="muted">
                  {authMode === "register"
                    ? "Giữ avatar và bộ phối hiện tại để mở lại trên thiết bị khác."
                    : "Mở avatar và bộ phối đã lưu trong tài khoản của bạn."}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = Object.fromEntries(new FormData(e.currentTarget));
                    void work(async () => {
                      await api(authMode, "POST", f);
                      const s = await reload();
                      setView(s.avatar);
                      if (authMode === "login")
                        setItems(s.looks[0]?.items ?? initialItems);
                      setPanel(null);
                      setToast("Đã vào tài khoản.");
                    });
                  }}
                >
                  <label>
                    Email
                    <input
                      type="email"
                      required
                      name="email"
                      autoComplete="email"
                    />
                  </label>
                  <label>
                    Mật khẩu
                    <input
                      type="password"
                      required
                      minLength={10}
                      maxLength={128}
                      name="password"
                      placeholder="Tối thiểu 10 ký tự"
                      autoComplete={
                        authMode === "register"
                          ? "new-password"
                          : "current-password"
                      }
                    />
                  </label>
                  <button className="primary full" disabled={busy || !studio}>
                    {authMode === "register" ? "Tạo tài khoản" : "Đăng nhập"}
                  </button>
                </form>
              </>
            ))}
          {panel === "shop" && (
            <BrandStudio
              studio={studio}
              busy={busy}
              work={work}
              reload={reload}
              signIn={() => open("account")}
              setToast={setToast}
            />
          )}
          {err}
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" size={16} />
          {toast}
        </div>
      )}
    </>
  );
}
