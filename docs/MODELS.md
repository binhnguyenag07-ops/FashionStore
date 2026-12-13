# Mẫu 3D trong Nếp Studio

Ứng dụng phân phối các tệp GLB trong [public/models](../apps/web/public/models) cùng mã nguồn web. Mint công bố từng mẫu bên dưới theo [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Các liên kết dẫn tới trang gốc có mô tả, tệp và thông tin giấy phép.

| Tệp | Nguồn |
| --- | --- |
| `short.glb` | [Young Man Head](https://mint.gg/free-3d-models/young-man-head) |
| `bob.glb` | [Young Woman Head](https://mint.gg/free-3d-models/young-woman-head) |
| `bun.glb` | [Southeast Asian Woman Head](https://mint.gg/free-3d-models/southeast-asian-woman-head) |
| `shoe.glb` | [White Leather Sneaker](https://mint.gg/free-3d-models/white-leather-sneaker) |
| `tee.glb` | [White Crew Neck T Shirt](https://mint.gg/free-3d-models/white-crew-neck-t-shirt) |
| `polo.glb` | [White Polo Shirt](https://mint.gg/free-3d-models/white-polo-shirt) |
| `sweater.glb` | [Knit Wool Sweater](https://mint.gg/free-3d-models/knit-wool-sweater) |
| `tank.glb` | [White Tank Top](https://mint.gg/free-3d-models/white-tank-top) |
| `denim.glb` | [Blue Jeans](https://mint.gg/free-3d-models/blue-jeans) |
| `trousers.glb` | [Khaki Chino Pants](https://mint.gg/free-3d-models/khaki-chino-pants) |
| `skirt.glb` | [Pleated Skirt](https://mint.gg/free-3d-models/pleated-skirt) |
| `shorts.glb` | [Denim Shorts](https://mint.gg/free-3d-models/denim-shorts) |
| `limbs.glb` | Phần tay và chân trích từ [Realistic Male Body Model](https://mint.gg/free-3d-models/realistic-male-body-model) |

Ánh sáng môi trường dùng [Studio Small 08](https://polyhaven.com/a/studio_small_08) của Sergej Majboroda trên Poly Haven, bản HDR 1K, CC0. Tệp `studio.hdr` đi kèm ứng dụng. Nếu không tải được, đèn bán cầu trong phòng thử sẽ bù sáng.

## Cách ghép mẫu

1. [Viewer](../apps/web/app/Viewer.tsx) chọn tệp theo khuôn mặt, giày và từng món của bộ đồ. Trình duyệt tải từ cùng máy chủ với trang web và dùng lại tệp khi đổi số đo hoặc màu. Nếu một tệp lỗi, phần tương ứng dùng hình học dự phòng.
2. [fitted.mjs](../packages/scene/fitted.mjs) chuẩn hóa tọa độ theo chiều cao từng mẫu, sau đó tính vị trí mỗi đỉnh theo vùng cơ thể. Cổ áo đi theo chiều cao và chiều dài cổ. Gấu quần phụ thuộc chiều dài chân. Hệ số độ rộng thay đổi theo size. Các bản sao dùng chung bản đồ màu, độ nhám và pháp tuyến của mẫu gốc.
3. [mannequin.mjs](../packages/scene/mannequin.mjs) dựng các vùng cơ thể còn nhìn thấy. Giao diện lưu lựa chọn khuôn mặt và tóc chung trong trường `hair` để giữ tương thích với các avatar cũ. Mỗi kiểu tóc hiện gắn với một khuôn mặt.
4. [pose.mjs](../packages/scene/pose.mjs) đặt tay, chân theo số đo, bỏ phần bị tay áo và ống quần che, rồi điều chỉnh tư thế đồng thời cho cơ thể và quần áo. Các khuôn mặt dùng chung một mẫu tay chân. Để xuất lại mẫu này từ đúng tệp gốc ở bảng trên, dùng `node scripts/limbs.mjs duong-dan/realistic-male-body-model.glb`.
5. [fabric.mjs](../packages/scene/fabric.mjs) tạo nếp gấp nhỏ ở eo, gối và gấu bằng cách dịch chuyển các đỉnh và điều chỉnh độ sáng. [thumbnails.mjs](../scripts/thumbnails.mjs) dùng cùng mẫu trang phục để kết xuất ảnh đại diện ở size M và từng màu.

Các hệ số biến dạng được chỉnh riêng cho những tệp trên. Khi thay một tệp cần kiểm tra lại hướng trước, tỷ lệ giữa thân và tay áo, đường cổ, cạp và gấu. Hãy thử cả hai góc nghiêng và các tổ hợp số đo ở biên. Nếp nhăn mang tính minh họa. Ứng dụng chưa dự đoán được điểm căng, độ co giãn hay độ rủ thực tế của vải trên từng cơ thể.
