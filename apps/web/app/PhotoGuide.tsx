"use client";
import { useEffect, useRef, useState } from "react";
import {
  ranges,
  type Body,
  type Measure,
} from "../../../packages/domain/model";
import { estimateShape } from "./silhouette";

type Point = { x: number; y: number };
const landmarks = ["Đỉnh đầu", "Gót chân", "Vai trái", "Vai phải"];
export default function PhotoGuide({
  height,
  apply,
  onPhoto,
  opened,
}: {
  height: number;
  apply: (shape: Partial<Body>) => void;
  onPhoto?: (photo: File) => void;
  opened?: boolean;
}) {
  const [photo, setPhoto] = useState<File | null>(null),
    [url, setUrl] = useState(""),
    [points, setPoints] = useState<Point[]>([]),
    [error, setError] = useState("");
  const image = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [estimate, setEstimate] = useState<Partial<Body> | null>(null);
  useEffect(() => setEstimate(null), [height, photo]);
  function confirm(shape: Partial<Body>) {
    apply(shape);
    if (!onPhoto) setPhoto(null);
    setPoints([]);
    setEstimate(null);
    if (!onPhoto) setLoaded(false);
  }
  useEffect(() => {
    if (!photo) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(photo);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [photo]);
  const value =
    points.length === 4
      ? Math.round(
          (height * Math.abs(points[3].x - points[2].x)) /
            Math.abs(points[1].y - points[0].y),
        )
      : null;
  const valid =
    value !== null &&
    value >= ranges.shoulders[0] &&
    value <= ranges.shoulders[1] &&
    points[1].y > points[0].y;
  return (
    <details className="photo-guide" open={opened}>
      <summary>
        {opened ? "Ảnh toàn thân" : "Tạo dáng người từ ảnh toàn thân"}
      </summary>
      <p className="muted">
        Đặt chiều cao trước. Chọn ảnh chính diện trên nền trơn tương phản, thấy
        cả đầu và chân, hai tay hơi tách thân. Ước lượng số đo diễn ra trên máy.{" "}
        {onPhoto
          ? "Chỉ gửi ảnh đến dịch vụ AI khi bạn xác nhận tạo ảnh thử."
          : ""}
      </p>
      <input
        type="file"
        aria-label="Chọn ảnh toàn thân"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          setLoaded(false);
          setPoints([]);
          setError("");
          if (!f) {
            if (!onPhoto) setPhoto(null);
            return;
          }
          if (
            f.size > 12 * 1024 * 1024 ||
            !["image/jpeg", "image/png", "image/webp"].includes(f.type)
          ) {
            if (!onPhoto) setPhoto(null);
            setError("Chọn ảnh JPEG, PNG hoặc WebP dưới 12 MB.");
            return;
          }
          setPhoto(f);
          onPhoto?.(f);
        }}
      />
      {url && (
        <div
          className="photo-board"
          onClick={(e) => {
            if (points.length === 4 || !image.current?.naturalWidth) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x =
                ((e.clientX - rect.left) / rect.width) *
                image.current.naturalWidth,
              y =
                ((e.clientY - rect.top) / rect.height) *
                image.current.naturalHeight;
            setPoints((p) => [...p, { x, y }].slice(0, 4));
          }}
        >
          <img
            ref={image}
            src={url}
            onLoad={() => setLoaded(true)}
            alt="Ảnh tham chiếu để đánh dấu đỉnh đầu, gót chân và hai vai"
            onError={() => {
              setError("Không đọc được ảnh này.");
              setPhoto(null);
            }}
          />
          {points.map((p, i) => (
            <i
              key={i}
              style={{
                left: (100 * p.x) / (image.current?.naturalWidth || 1) + "%",
                top: (100 * p.y) / (image.current?.naturalHeight || 1) + "%",
              }}
            >
              {i + 1}
            </i>
          ))}
        </div>
      )}
      {loaded && (
        <div className="photo-results">
          <button
            className="secondary"
            type="button"
            onClick={() => {
              if (image.current)
                setEstimate(estimateShape(image.current, height));
            }}
          >
            Ước lượng tự động
          </button>
          {estimate &&
            (Object.keys(estimate).length ? (
              <>
                <p>
                  Ước lượng theo đường viền trang phục. Bạn có thể chỉnh từng số
                  đo trước khi lưu.
                </p>
                <ul>
                  {Object.entries(estimate).map(([key, v]) => (
                    <li key={key}>
                      {ranges[key as Measure][3]} · {v} cm
                    </li>
                  ))}
                </ul>
                <button
                  className="primary"
                  type="button"
                  onClick={() => confirm(estimate)}
                >
                  Dùng số đo ước lượng
                </button>
              </>
            ) : (
              <p>
                Chưa tách được dáng người. Thử nền khác hoặc đánh dấu vai bằng
                tay.
              </p>
            ))}
          <p>Đo vai bằng tay trên ảnh</p>
        </div>
      )}
      {url && (
        <div className="photo-actions">
          <span>
            {points.length < 4
              ? "Chạm điểm " +
                (points.length + 1) +
                " · " +
                landmarks[points.length]
              : valid
                ? "Rộng vai ước lượng " + value + " cm"
                : "Kiểm tra lại các điểm và chiều cao."}
          </span>
          {points.length > 0 && (
            <button type="button" onClick={() => setPoints([])}>
              Đánh dấu lại
            </button>
          )}
        </div>
      )}
      {valid && (
        <button
          type="button"
          className="secondary"
          onClick={() => confirm({ shoulders: value! })}
        >
          Áp dụng {value} cm
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
