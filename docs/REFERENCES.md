# Nguồn và các quyết định cần kiểm chứng

Đọc/cập nhật ngày 12/12/2026. Kiến trúc hiện tại lấy avatar 3D được lưu và tái sử dụng làm trung tâm. Các nguồn AI ảnh 2D chỉ liên quan tính năng tùy chọn trong tương lai.

| Nguồn | Điều dùng trong thiết kế |
| --- | --- |
| [React Three Fiber: loading models](https://r3f.docs.pmnd.rs/tutorials/loading-models) | Load model glTF trong scene React; có thể chuẩn bị asset trước |
| [Three.js docs](https://threejs.org/docs/) | Mesh, skeleton, morph và quản lý scene; cần đọc API đúng phiên bản |
| [Khronos glTF](https://www.khronos.org/gltf/) | Định dạng truyền/tải scene, mesh, vật liệu, skin và animation; định dạng không bảo đảm garment tương thích |
| [Next.js deployment](https://nextjs.org/docs/app/getting-started/deploying) | Chạy Node server hoặc Docker |
| [NestJS queues](https://docs.nestjs.com/techniques/queues) | Tổ chức xử lý asset bất đồng bộ khi có nhu cầu |
| [CVPR workshop: body estimation](https://openaccess.thecvf.com/content/CVPR2024W/CVFAD/papers/Mao_A_Simple_Strategy_for_Body_Estimation_from_Partial-View_Images_CVPRW_2024_paper.pdf) | Giới hạn khi suy ra hình thể/số đo từ ảnh; liên quan bước tạo avatar sau MVP |
| [Google Shopping try-on](https://support.google.com/googleshopping/answer/16253678) | Giới hạn của ảnh AI với fit thực tế; không phải kiến trúc phòng đồ 3D |
| [GitHub contributions](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference) | Điều kiện contribution |

Các quyết định cần proof of concept:

- Mesh người có quyền sử dụng phù hợp, rig và morph thực sự hỗ trợ những số đo nào.
- Garment biến dạng theo body bằng phương pháp nào, miền hỗ trợ và mức clipping chấp nhận được.
- Pipeline Blender/export, hợp đồng asset, mapping size và quy trình kiểm duyệt template.
- Dung lượng model/texture, frame rate và bộ nhớ trên thiết bị mục tiêu.
- Ngân sách VPS/storage/CDN và công sức chuẩn bị asset; AI/GPU không bắt buộc cho luồng thay đồ MVP.
- Nếu bổ sung ảnh tạo avatar: model/provider, điều khoản ảnh, sai số và bước người dùng xác nhận.

Source code, mesh, texture, model weights và dataset có license riêng. Chưa chọn một bộ asset hoặc mô hình người cụ thể; không giả định đã có license thương mại hay chất lượng fitting đã được kiểm chứng.
