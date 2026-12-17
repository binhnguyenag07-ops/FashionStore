"use client";
import { useEffect, useRef, useState } from "react";
import type {
  OutfitItems,
  Product,
  Studio,
} from "../../../packages/domain/model";
import { api } from "./client";
import { Icon } from "./icons";
import { Dialog } from "./Dialog";

type Props = {
  photo: string;
  avatarId?: string;
  provider: Studio["photoProvider"];
  items: OutfitItems;
  products: Product[];
  edit: () => void;
  clear: () => void;
};
export default function PhotoStage({
  photo,
  avatarId,
  provider,
  items,
  products,
  edit,
  clear,
}: Props) {
  const enabled = !!provider;
  const space = provider === "huggingface";
  const [dialog, setDialog] = useState<"consent" | "zoom" | "delete" | null>(
    null,
  );
  const [working, setWorking] = useState(false),
    [error, setError] = useState("");
  const selection = JSON.stringify([items.top, items.bottom]);
  const [render, setRender] = useState<{ image: string; selection: string }>();
  const result = render?.selection === selection ? render.image : "";
  const [showOriginal, setShowOriginal] = useState(false);
  const submitted = useRef("");
  const [job, setJob] = useState("");
  const running = useRef(false),
    live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const selected = Object.values(items);
  const hasTemplate = selected.some(
    (item) =>
      !products
        .find((p) => p.id === item.productId)
        ?.listing?.photoColors?.includes(item.color),
  );
  const image = showOriginal || !result ? photo : result;
  async function run(resume = "") {
    if (running.current) return;
    running.current = true;
    if (!resume) submitted.current = selection;
    setWorking(true);
    setError("");
    setDialog(null);
    try {
      const id =
        resume ||
        (
          await api("photo-tryon", "POST", {
            photo,
            items,
            avatarId,
            consent: true,
            provider,
          })
        ).id;
      if (!live.current) return;
      setJob(id);
      const end = Date.now() + (space ? 315000 : 210000);
      while (Date.now() < end) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        if (!live.current) return;
        const response = await api("photo-tryon/" + id);
        if (!live.current) return;
        if (response.status === "completed") {
          setRender({ image: response.image, selection: submitted.current });
          setShowOriginal(false);
          setJob("");
          return;
        }
      }
      throw Error(
        "Ảnh đang xử lý lâu hơn dự kiến. Bạn có thể kiểm tra lại lượt này.",
      );
    } catch (e) {
      if (live.current)
        setError(e instanceof Error ? e.message : "Không nhận được ảnh.");
    } finally {
      running.current = false;
      if (live.current) setWorking(false);
    }
  }
  return (
    <>
      <div className={"stage photo-stage" + (!photo ? " example-stage" : "")}>
        <img
          className="portrait"
          src={image || "/example.png"}
          alt={
            image
              ? showOriginal || !result
                ? "Ảnh gốc của bạn"
                : "Kết quả thử đồ AI"
              : "Ảnh minh họa do AI tạo"
          }
        />
        <span className="stage-label">
          {!photo
            ? "Ảnh minh họa AI"
            : !result || showOriginal
              ? "Ảnh gốc"
              : "Ảnh thử AI"}
        </span>
        {photo && (
          <button
            className="icon-btn photo-expand"
            aria-label="Xem ảnh lớn"
            onClick={() => setDialog("zoom")}
          >
            <Icon name="expand" />
          </button>
        )}
        {result && (
          <div className="compare">
            <button
              aria-pressed={showOriginal}
              onClick={() => setShowOriginal(true)}
            >
              Ảnh gốc
            </button>
            <button
              aria-pressed={!showOriginal}
              onClick={() => setShowOriginal(false)}
            >
              Sau khi thử
            </button>
          </div>
        )}
        {working && (
          <div role="status" className="generating">
            Đang tạo ảnh thử… Giữ trang này mở.
          </div>
        )}
      </div>
      <div className="photo-bar">
        {!photo ? (
          <>
            <button className="primary full" onClick={edit}>
              <Icon name="camera" /> Tải ảnh toàn thân của bạn
            </button>
            <p>
              {enabled
                ? "Ảnh trên là ví dụ. Thêm ảnh một lần để thử nhiều bộ đồ."
                : "Bạn có thể lưu ảnh và số đo. Tính năng tạo ảnh thử chưa được bật."}
            </p>
          </>
        ) : (
          <>
            <div className="photo-actions">
              <button onClick={edit} disabled={working}>
                Đổi ảnh
              </button>
              {result && (
                <a href={result} download="nep-thu-do.jpg">
                  Tải ảnh thử
                </a>
              )}
              <button disabled={working} onClick={() => setDialog("delete")}>
                Xóa ảnh
              </button>
            </div>
            {enabled ? (
              <button
                className="primary full"
                disabled={working || !selected.length || !avatarId}
                onClick={() => (job ? void run(job) : setDialog("consent"))}
              >
                <Icon name="camera" />
                {working
                  ? "Đang xử lý…"
                  : job
                    ? "Kiểm tra lại kết quả"
                    : result
                      ? "Tạo ảnh mới"
                      : "Thử bộ này trên ảnh"}
              </button>
            ) : (
              <p className="photo-notice">
                Thử ảnh đang tắt. Hãy kiểm tra cấu hình dịch vụ AI trên máy chủ.
                Ảnh của bạn chưa được gửi đi.
              </p>
            )}
            {render && !result && (
              <p>Bộ đã chọn đã thay đổi. Tạo ảnh mới để xem bộ này.</p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {error && job && (
              <button
                onClick={() => {
                  setJob("");
                  setError("");
                }}
              >
                Bỏ lượt này
              </button>
            )}
            <p>
              {!selected.length
                ? "Hãy chọn trang phục."
                : hasTemplate
                  ? "Có món dùng hình minh họa từ mẫu 3D."
                  : "Dùng ảnh sản phẩm từ thương hiệu."}{" "}
              Ảnh AI có thể sai khác với thực tế. Kiểm tra bảng size trước khi
              mua.
            </p>
          </>
        )}
      </div>
      {dialog === "zoom" && (
        <Dialog
          title={result && !showOriginal ? "Ảnh thử AI" : "Ảnh gốc"}
          close={() => setDialog(null)}
        >
          <img className="photo-large" src={image} alt="Ảnh xem lớn" />
        </Dialog>
      )}
      {dialog === "delete" && (
        <Dialog title="Xóa ảnh của bạn?" close={() => setDialog(null)}>
          <p>
            Xóa ảnh gốc trên trình duyệt này và ảnh thử đang xem. Số đo và bộ
            phối vẫn được giữ.
          </p>
          <button
            className="primary full"
            onClick={() => {
              setDialog(null);
              clear();
            }}
          >
            Xóa ảnh khỏi máy
          </button>
        </Dialog>
      )}
      {dialog === "consent" && (
        <Dialog title="Xác nhận thử trên ảnh" close={() => setDialog(null)}>
          <p>
            {selected
              .map((i) => products.find((p) => p.id === i.productId)?.name)
              .join(" + ")}
          </p>
          <p>
            Nếp sẽ gửi ảnh toàn thân và ảnh trang phục đến{" "}
            {space
              ? "Space công khai của FASHN trên Hugging Face"
              : "FASHN Try-On Max"}{" "}
            để tạo ảnh thử. Chỉ dùng ảnh bạn có quyền sử dụng.
          </p>
          <p>
            {space
              ? "FASHN VTON 1.5 · " +
                selected.length +
                " lượt xử lý GPU. " +
                (selected.length === 2
                  ? "Ảnh sau khi thử áo sẽ được gửi lại để thử quần. "
                  : "") +
                "Nên dùng ảnh mẫu khi thử dịch vụ công khai. "
              : "Try-On Max · 2K · 4 credit từ tài khoản API của ứng dụng. "}{" "}
            Số đo chỉ dùng để gợi ý size. AI có thể làm thay đổi khuôn mặt, dáng
            người và chi tiết vải.
          </p>
          <p>
            <a
              target="_blank"
              rel="noreferrer"
              href={
                space
                  ? "https://huggingface.co/spaces/fashn-ai/fashn-vton-1.5"
                  : "https://docs.fashn.ai/api-overview/data-retention-privacy"
              }
            >
              {space
                ? "Xem dịch vụ trên Hugging Face ↗"
                : "Cách FASHN xử lý và lưu ảnh ↗"}
            </a>
          </p>
          <button className="primary full" onClick={() => void run()}>
            Đồng ý gửi ảnh và tạo ảnh thử
          </button>
        </Dialog>
      )}
    </>
  );
}
