# Lộ trình — avatar 3D là trung tâm

Avatar được tạo/lưu một lần và tái sử dụng cho mọi sản phẩm. MVP phải có thay đồ trên avatar; không dùng ảnh AI 2D để thay thế tiêu chí này.

| Mốc | Kết quả quan sát được | Tiêu chí hoàn thành |
| --- | --- | --- |
| M0 — thiết kế | Luồng avatar bền vững, outfit, asset pipeline | Có tài liệu kèm bản triển khai được mô tả trong [README](../README.md) |
| M1 — proof of concept 3D | Body chỉnh được + ít nhất hai garment thay trên cùng model | Kiểm tra mesh/rig/license, miền hình thể, clipping, đổi món không reset body; không cần AI |
| M2 — tài khoản và avatar | Web/API/DB, login, lưu và tải lại avatar | Reload/login lại giữ hình thể và avatar ID; version khi sửa |
| M3 — catalog và phòng đồ | Áo/quần, màu/size có mapping, manifest và slot rules | Chọn nhiều sản phẩm không nhập lại số đo; xử lý tương thích, loading và race |
| M4 — outfit và size | Lưu/mở lại bộ đồ, wishlist, size từ profile đã lưu | Snapshot avatar/asset version đúng; đề xuất giải thích được và có trạng thái thiếu dữ liệu |
| M5 — brand studio | Brand, thành viên, đăng sản phẩm/asset và duyệt | Kiểm tra quyền chéo brand, file an toàn, preview và công bố capability |
| M6 — demo public | Docker, HTTPS, CI/CD, backup và tối ưu asset | Chạy từ README, smoke test, restore, benchmark desktop/mobile |
| M7 — avatar/garment nâng cao | Thêm số đo, loại đồ, ảnh khởi tạo avatar, pose | Mỗi capability có proof of concept, đánh giá sai số và tương thích |
| M8 — commerce | Checkout, seller orders, payment, inventory và return | Transaction/concurrency, webhook lặp, hoàn tiền và phân quyền seller |

M1 là bước kiểm chứng sớm quan trọng nhất: tính khả thi của bộ body/garment và quy trình chuẩn bị asset phải được chứng minh trước khi đầu tư đầy đủ marketplace. Body quá đơn giản hoặc chỉ đổi nhãn size mà không đổi hình học chưa đạt.

MVP gồm M1–M6, với bộ hình thể và garment được hỗ trợ rõ ràng. Số mẫu ít nhưng phải thử được trên avatar đã lưu. Chưa chốt deadline khi chưa biết thời gian rảnh, kỹ năng làm asset và ngân sách.

## Task nhỏ phù hợp mùa thi

1. Làm camera xoay/zoom và trạng thái load mesh.
2. Thêm một morph slider và kiểm tra giới hạn.
3. Chuẩn bị một garment tương thích và metadata license.
4. Thêm API lưu avatar và test ownership.
5. Thay một món ở slot top mà giữ bottom/body.
6. Lưu một outfit và mở lại sau reload.
7. Sửa một lỗi clipping hoặc race khi chọn đồ nhanh.
8. Bổ sung hướng dẫn export asset và cách chạy đã kiểm tra.

Mỗi phiên chọn task vừa sức; không mặc định một task chỉ mất 15 phút. Ghi điểm dừng và bước tiếp theo khi hết giờ. Mỗi PR có hành vi quan sát được, kiểm chứng tương ứng, file chính và cách chạy để người học đọc được luồng UI → scene/API → DB.

## Contribution GitHub

Commit dùng email gắn tài khoản và đáp ứng điều kiện repository/branch của GitHub; nhánh tính năng thường cần được merge về default branch để commit được tính. Xem [quy định GitHub](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference).

Code, bugfix, tài liệu asset và test cần thiết đều tạo tiến triển thật. Không cần commit rỗng hoặc đổi ngày commit. Repository Git local dùng nhánh main. Chủ project chọn tài khoản GitHub, thời điểm commit và push.
