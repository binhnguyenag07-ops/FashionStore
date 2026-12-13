import type { Metadata } from "next";
import "./studio.css";
export const metadata: Metadata = {
  title: "Nếp Studio · Phòng thử đồ 3D",
  description: "Tạo avatar cá nhân, thử trang phục và lưu bản phối của bạn.",
  icons: { icon: "/icon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
