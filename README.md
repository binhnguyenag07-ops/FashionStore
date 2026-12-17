# Nếp Studio · FashionStore

Thử đồ trên ảnh toàn thân hoặc avatar 3D. Chọn áo và quần từ các thương hiệu khác nhau, xem gợi ý size và lưu bộ phối. Ảnh thử do AI tạo có thể khác người thật. Chế độ 3D vẫn hoạt động khi chưa có khóa API.

![Phòng thử đồ và tủ trang phục trong Nếp Studio](docs/studio.png)

## Mở trên máy

Cài Node.js 24.14 trở lên trong dòng 24. Tại thư mục chứa `package.json`, chạy các lệnh sau trong PowerShell.

```powershell
npm.cmd ci
npm.cmd run dev
```

Mở [Nếp Studio trên máy](http://127.0.0.1:3000). Trên macOS/Linux dùng `npm` thay cho `npm.cmd`. API dùng cổng 4100. Lần đầu mở trang, server tạo phiên khách và SQLite ở `.data/fashion.sqlite`, cùng tám mẫu của ba thương hiệu demo. Số đo và bộ phối thuộc phiên khách trên trình duyệt đó. Đăng ký để giữ dữ liệu và đăng nhập từ thiết bị khác. Có thể dừng ứng dụng bằng Ctrl+C.

## Thử trên ảnh của bạn

1. Ở tab **Ảnh của tôi**, chọn **Tải ảnh toàn thân của bạn**. Chọn ảnh chính diện đủ sáng, rõ mặt và cả hai bàn chân. Điền số đo, chọn ghi nhớ trên trình duyệt riêng nếu muốn, rồi bấm **Lưu ảnh và số đo**. Ảnh minh họa AI ban đầu chỉ hướng dẫn cách chụp.
2. Chọn sản phẩm, màu, size và bấm **Chọn để thử trên ảnh**. Bỏ món không cần thử ở phần **Bộ đồ đã chọn**. Thương hiệu có thể đăng ảnh sản phẩm theo từng màu. Với màu thiếu ảnh thật, ứng dụng dùng ảnh từ mẫu 3D.
3. Khi dịch vụ đã bật, bấm **Thử bộ này trên ảnh** và đọc thông tin trước khi xác nhận gửi ảnh cho FASHN. So sánh với ảnh gốc, tải ảnh kết quả về máy nếu muốn giữ. Khi thay đồ, ứng dụng dùng lại ảnh gốc để tránh tích lũy sai lệch. **Lưu bộ phối** lưu sản phẩm và phiên bản số đo. Ảnh kết quả chỉ nằm trong bộ nhớ trang.

### Bật thử đồ qua Hugging Face

1. Nếu chưa có `.env`, sao chép `.env.example` thành `.env` ở thư mục gốc. Giữ `AI_PROVIDER=huggingface`.
2. [Tạo token chỉ đọc cho Space của FASHN](https://huggingface.co/settings/tokens/new?tokenType=fineGrained&displayName=FashionStore&repos=space%3Afashn-ai%2Ffashn-vton-1.5&repoPermissions=repo.content.read). Dán giá trị vào `HF_TOKEN=` trong `.env`, lưu rồi khởi động lại ứng dụng. Giữ bí mật token.
3. Bắt đầu với một áo và [ảnh mẫu](apps/web/public/example.png). Sau khi xác nhận, ảnh được gửi đến [Space công khai](https://huggingface.co/spaces/fashn-ai/fashn-vton-1.5). Chỉ dùng ảnh được phép chia sẻ với bên thứ ba.

Một bộ gồm áo và quần dùng hai lượt GPU liên tiếp. [Hạn mức GPU của Hugging Face](https://huggingface.co/docs/hub/spaces-api-endpoints) tính riêng với giới hạn số bộ của ứng dụng. Khi hết hạn mức, ứng dụng dừng và báo lỗi. Ứng dụng không tự chuyển sang Try-On Max.

### Bật dịch vụ trả phí

Tạo khóa theo [hướng dẫn FASHN](https://docs.fashn.ai/getting-started/api-setup). Đặt `AI_PROVIDER=fashn` và `FASHN_API_KEY` trong `.env` ở thư mục gốc rồi khởi động lại ứng dụng. Nếu dùng Compose, chạy lại `docker compose up -d --build`. Không đưa khóa vào Git, mã frontend hay biến `NEXT_PUBLIC_*`.

Ứng dụng yêu cầu một ảnh [Try-On Max chất lượng cao 2K](https://docs.fashn.ai/api-reference/tryon-max) với chi phí theo tài liệu là 4 credit mỗi ảnh. `FASHN_DAILY_LIMIT=5` giới hạn toàn máy chủ ở 5 yêu cầu mỗi ngày UTC, bao gồm yêu cầu đã gửi nhưng gặp lỗi. Đặt bằng 0 để chặn gửi. Phiên khách có thể dùng hạn mức này. Trước khi công khai dịch vụ trả phí, nên cấp quyền theo tài khoản và giới hạn ngân sách.

Nếp dùng số đo để gợi ý size và dựng hình 3D. Ảnh AI được tạo từ ảnh người và hình sản phẩm, không mô phỏng kích thước may của từng size. Kiểm tra bảng size của hãng trước khi mua.

## Thử một bộ phối trên tab Avatar 3D

1. Chọn **Tạo avatar**. Chỉnh chiều cao, ngực, eo, hông, vai, dài chân trong, dài cổ, dài bàn chân, kiểu tóc và màu da. Cân nặng được lưu trong hồ sơ. Để bắt đầu từ ảnh, chỉnh chiều cao rồi mở **Tạo dáng người từ ảnh toàn thân**.
2. Chọn một món trong **Tủ trang phục**, chọn màu và size rồi bấm **Thử trên avatar**. Thay áo giữ lại quần đang mặc. Kéo để xoay hoặc dùng các nút bên phải avatar để đổi góc nhìn.
3. Bấm **Lưu bộ phối**, đặt tên và mở lại từ **Bộ phối**. Khi đăng nhập lại, ứng dụng mặc các món từ bản lưu mới nhất lên avatar hiện tại. Mở bộ cũ từ danh sách để xem đúng hình thể khi lưu. Biểu tượng trái tim lưu từng sản phẩm vào mục **Yêu thích**.

**Ước lượng từ ảnh** chạy trong trình duyệt. Chọn một ảnh chính diện thấy rõ đầu và chân, nền trơn tương phản, tay cách thân và hai chân tách nhẹ. Bấm **Ước lượng tự động**, xem các giá trị nhận diện được rồi áp dụng và chỉnh lại. Ứng dụng dùng chiều cao làm tỉ lệ, đo bề rộng đường viền ở từng vùng và giả định tiết diện elip cho ngực, eo và hông. Quần áo rộng, nền phức tạp và góc chụp dễ gây sai lệch. Chế độ thủ công cho phép đánh dấu đỉnh đầu, gót và hai vai. Kết quả mang tính tham khảo, chưa được hiệu chuẩn trên người thật.

Phòng thử kết hợp cơ thể dựng theo số đo với ba mẫu đầu, giày và tám mẫu trang phục GLB có sẵn. Khuôn mặt đi cùng kiểu tóc đã chọn. Ảnh toàn thân chỉ hỗ trợ ước lượng số đo. Xem [nguồn mẫu, giấy phép và cách ghép](docs/MODELS.md). Ảnh catalog được kết xuất từ các mẫu này. Size thay đổi độ rộng hình học. Bảng gợi ý mẫu dùng vòng ngực cho áo và vòng hông cho quần/váy. Chất liệu và độ vừa thực tế cần dữ liệu sản phẩm và kiểm chứng riêng. Chế độ tương tác cần WebGL 2. Trình duyệt thiếu hỗ trợ sẽ hiển thị ảnh minh họa.

## Gian hàng

Đăng ký bằng email/mật khẩu, mở **Gian hàng**, đặt tên thương hiệu, chọn mẫu 3D, nhập tên và giá sản phẩm. Chọn màu và kích cỡ đang bán. Nhập khoảng số đo cơ thể cho từng size theo thứ tự tăng dần, có thể thêm đường dẫn HTTPS đến trang bán sản phẩm rồi gửi duyệt. Mỗi màu đã chọn dùng chung bảng size của sản phẩm. Để thử vai trò quản trị trên máy của bạn, cấp quyền cho một tài khoản **đã đăng ký** trong cùng database.

```powershell
npm.cmd run admin -- ban@example.com
```

Lệnh dùng bản API đã biên dịch sau `npm run dev` hoặc `npm run build`. Tải lại trang, mở **Gian hàng** trong tài khoản quản trị để duyệt hoặc từ chối. Sản phẩm đã duyệt xuất hiện trong catalog khi khách tải lại. Có thể dùng cửa sổ riêng tư để thử tài khoản khách độc lập.

## Luồng code

| Khi người dùng | Code chạy ở đâu |
| --- | --- |
| Thử trên ảnh và so sánh với bản gốc | [PhotoStage](apps/web/app/PhotoStage.tsx), [API thử đồ](apps/api/src/photo.controller.ts) và [xử lý ảnh](apps/api/src/photos.ts) |
| Chỉnh hình thể, thay đồ và xoay avatar | [Viewer React Three Fiber](apps/web/app/Viewer.tsx) gọi [bộ ghép mẫu GLB](packages/scene/fitted.mjs) và [hình học cơ thể](packages/scene/mannequin.mjs) |
| Chọn sản phẩm, lưu hoặc mở bộ phối | [Phòng thử đồ](apps/web/app/page.tsx) và [API avatar/outfit](apps/api/src/fitting.controller.ts) |
| Nhập số đo hoặc chọn size | [Kiểu dữ liệu, miền số đo và bảng size](packages/domain/model.ts) |
| Khởi tạo hình thể từ ảnh | [Tách đường viền và ước lượng kích thước](apps/web/app/silhouette.ts) |
| Đăng ký hoặc quay lại trên thiết bị khác | [Tài khoản và session](apps/api/src/accounts.controller.ts) |
| Đăng và duyệt sản phẩm | [Giao diện gian hàng](apps/web/app/BrandStudio.tsx) và [API brand](apps/api/src/brands.controller.ts) |
| Ghi dữ liệu | [Schema, transaction, seed và driver SQL](apps/api/src/db.ts) |

Next.js phục vụ giao diện và chuyển request cùng origin từ `/api` sang NestJS. Avatar gồm ID cố định và các phiên bản số đo. Một outfit tham chiếu phiên bản avatar, sản phẩm, màu, size và vị trí mặc. Mesh được dựng ở trình duyệt từ những tham số đó. Khi đổi món, trình duyệt cập nhật scene ngay. Server xác thực quyền sở hữu và dữ liệu khi lưu.

## Build và kiểm tra

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:ui
npm.cmd run build
npm.cmd start
```

Dừng bản dev trước khi chạy bản production trên cùng cổng. Test API tạo database SQLite riêng. Có thể đặt `TEST_DATABASE_URL` trỏ đến **database PostgreSQL dành cho test** để chạy lại cùng bộ kiểm tra. Test sẽ ghi dữ liệu vào database này. Test giao diện tự mở server ở cổng 3417/4517 và dùng Chrome/Edge/Chromium headless. Nếu cần, đặt `BROWSER_PATH` tới trình duyệt. Ảnh chụp desktop và mobile nằm trong `test-results/`.

Chạy `npm run assets` để kết xuất lại ảnh catalog sau khi sửa hình học hoặc bảng màu. Lệnh này dùng trình duyệt như test giao diện. Chạy `npm run format` để định dạng code. GitHub Actions chạy typecheck, kiểm tra SQLite/PostgreSQL và production build ở mỗi pull request/push.

## Chạy bằng Docker và PostgreSQL

Sao chép `.env.example` thành `.env`. Đặt `POSTGRES_PASSWORD` bằng một chuỗi ngẫu nhiên dài gồm chữ và số, sau đó chạy Docker Desktop với Linux containers.

```powershell
docker compose up -d --build
docker compose ps
```

Truy cập cùng địa chỉ local. Service app chứa Next.js và NestJS. PostgreSQL chạy trong service db có volume riêng. Cấp quyền quản trị trong môi trường này bằng `docker compose exec app npm run admin -- ban@example.com`. Khi chuyển từ SQLite sang PostgreSQL, ứng dụng mở kho dữ liệu riêng của môi trường đó.

Với VPS, đặt tên miền trỏ về server, chạy Compose trên VPS, dùng [Caddyfile](infra/Caddyfile) với Caddy cài trên host và đặt `STUDIO_DOMAIN` bằng tên miền của bạn. Đặt `COOKIE_SECURE=true` cho HTTPS rồi tạo lại container app. Kiểm tra `/api/health`. Sao lưu volume PostgreSQL bằng quy trình pg_dump/pg_restore của môi trường triển khai. Workflow **Container image** cho phép chủ repo build/publish image lên GHCR khi chủ động chạy từ GitHub Actions.

## Phạm vi phiên bản

Bản hiện tại có avatar tham số, tám template, outfit, tài khoản, brand studio và duyệt sản phẩm. Phần tạo avatar tự động hoàn toàn từ ảnh, nhập mesh GLB riêng cho từng thương hiệu, mô phỏng vải, tồn kho và thanh toán nằm trong [lộ trình](docs/ROADMAP.md). [Tài liệu kiến trúc](docs/ARCHITECTURE.md) mô tả cả kiến trúc mục tiêu cho những phần mở rộng. Trạng thái triển khai thực tế được ghi trong README này.
