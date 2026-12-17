# Kiến trúc FashionStore

## Luồng thử đồ trên ảnh

Tab mặc định dùng ảnh toàn thân do người dùng chọn. [Mã trình duyệt](../apps/web/app/photo.ts) thu nhỏ ảnh về cạnh dài tối đa 2048 px và chỉ ghi vào IndexedDB khi người dùng chọn ghi nhớ. Mỗi hồ sơ có khóa theo ID tài khoản trên trình duyệt hiện tại. Ảnh này không đồng bộ sang thiết bị khác. Xóa ảnh trong phòng thử để xóa bản ghi cục bộ. Đăng xuất không tự xóa ảnh đã chọn ghi nhớ.

Sau khi xác nhận, trình duyệt gọi `POST /api/photo-tryon` với ảnh, ID avatar và bộ phối. NestJS xác thực phiên, quyền sở hữu, sản phẩm, màu và size. Sharp giải mã và mã hóa lại ảnh để loại bỏ metadata. Server lấy ảnh sản phẩm theo màu từ `product_photos` hoặc dùng ảnh minh họa đi kèm, ghép các món trên một nền trắng. Server giữ chỗ trong hạn mức chung trước khi gửi ảnh cho FASHN. Khóa API, email và số đo không xuất hiện trong nội dung ảnh gửi cho dịch vụ. Khóa chỉ dùng làm thông tin xác thực từ máy chủ.

Trình duyệt gọi `GET /api/photo-tryon/:id` mỗi 3 giây. Chỉ chủ lượt thử được nhận kết quả. Bảng `photo_jobs` lưu mã lượt, chủ sở hữu, mã xử lý và thời gian. Khi tạo lượt mới, máy chủ dọn các bản ghi cũ hơn 24 giờ. Ảnh người và kết quả không được ghi vào database. Xem [chính sách dữ liệu của FASHN](https://docs.fashn.ai/api-overview/data-retention-privacy) cho cách họ xử lý đầu vào và đầu ra base64.

Với `AI_PROVIDER=huggingface`, [backend](../apps/api/src/space.ts) gửi từng món đến [Space FASHN VTON 1.5](https://huggingface.co/spaces/fashn-ai/fashn-vton-1.5) qua Gradio. Ảnh sản phẩm cần chụp riêng trên nền phẳng. Nếu chọn cả bộ, kết quả thử áo trở thành ảnh đầu vào cho lượt thử quần. Backend giữ kết quả trong RAM tối đa 10 phút sau khi hoàn tất. Khởi động lại máy chủ sẽ mất lượt đang xử lý. Chế độ này dành cho một tiến trình backend. Chính sách của API trả phí ở trên không áp dụng cho Space công khai.

Kiểm thử tích hợp và giao diện dùng [phản hồi mô phỏng](../tests/mock-fashn.mjs) trong tiến trình test riêng. Muốn đánh giá khuôn mặt và độ đúng sản phẩm cần dùng ảnh được phép sử dụng và hạn mức GPU hoặc credit. Ảnh ví dụ trên trang đầu được tạo riêng bằng AI.

## 1. Mô hình sản phẩm

Tab Avatar 3D cho phép tạo hình thể theo số đo, lưu vào tài khoản và thử nhiều sản phẩm. Các phần dưới mô tả kiến trúc và lộ trình của chế độ này.

```text
Tạo tài khoản → tạo/chỉnh avatar → lưu avatar mặc định
                                         ↓
                         Vào catalog / phòng thay đồ
                                         ↓
                   Chọn áo, quần, màu, size được hỗ trợ
                                         ↓
                     Thay garment trên avatar đã lưu
                                         ↓
                    Xoay/zoom → lưu outfit → thử món khác
```

Số đo chỉ nhập ở bước tạo hoặc chủ động sửa avatar. Đổi sản phẩm, đổi size, mở outfit hoặc đăng nhập lại không yêu cầu nhập lại số đo hay tạo lại người. Khi chưa có avatar, thao tác thử đồ đưa tới onboarding một lần và quay lại sản phẩm đã chọn.

MVP có một avatar mặc định trên mỗi tài khoản; schema cho phép thêm nhiều avatar về sau. Khi mở lại ứng dụng, mesh được nạp và dựng lại từ cấu hình đã lưu: đây vẫn là cùng danh tính avatar, không phải tạo người mới cho mỗi sản phẩm.

## 2. MVP và hướng mở rộng

### Có ngay trong MVP

- Chọn cơ thể cơ sở và chỉnh các thông số mà mesh hỗ trợ; có hướng dẫn và đơn vị đo.
- Lưu avatar, tải lại qua tài khoản, đổi hình thể trong màn hình chỉnh sửa.
- Phòng thay đồ 3D, xoay/zoom, thay áo/quần, đổi màu và size có asset tương ứng.
- Một bộ garment demo nhỏ do project chuẩn bị, có quyền sử dụng rõ ràng.
- Trang sản phẩm/brand, wishlist, lưu và mở lại outfit.
- Tài khoản brand, đăng và duyệt sản phẩm; asset thử đồ cần đạt kiểm tra tương thích.
- Gợi ý size từ hồ sơ đã lưu, không hỏi lại trong luồng thử đồ.
- Docker, CI/CD và demo public sau khi proof of concept 3D đạt tiêu chí.

Sản phẩm chưa có asset đạt yêu cầu vẫn có thể hiển thị catalog nhưng phải báo chưa hỗ trợ thử 3D. Phòng thử đồ MVP chỉ hiển thị những sản phẩm có hỗ trợ.

### Phát triển sau

- Ước lượng số đo/hình thể từ ảnh để khởi tạo avatar, người dùng xác nhận và sửa rồi lưu.
- Mở rộng kiểu cơ thể, kiểu trang phục, tóc/phụ kiện, pose và chuyển động.
- Hỗ trợ brand chuẩn bị asset, fit garment phức tạp và nghiên cứu vật lý vải.
- Checkout, đơn hàng, tồn kho, thanh toán, đổi trả và đối soát nhiều brand.

AI ảnh thử đồ 2D không nằm trên đường xử lý chính và không phải phụ thuộc của MVP.

## 3. Stack

| Phần | Công nghệ | Vai trò |
| --- | --- | --- |
| Web | TypeScript, React, Next.js | Catalog, tài khoản, brand studio |
| Phòng 3D | Three.js, React Three Fiber, Drei | Load mesh, morph, vật liệu, camera và tương tác |
| Trạng thái phòng đồ | Zustand | Avatar hiện tại, preview, món đang mặc, undo; không chứa secret |
| Giao diện | Tailwind CSS, React Hook Form, Zod | Component, nhập số đo, validation UX |
| API client | TanStack Query, client sinh từ OpenAPI | Dữ liệu server, lưu avatar/outfit |
| Backend | Node.js, TypeScript, NestJS | Auth, quyền, catalog, phiên bản avatar, outfit, fit |
| Database | PostgreSQL, Prisma, SQL migrations | Quan hệ, transaction và lịch sử phiên bản |
| Asset | GLB/glTF, object storage tương thích S3, CDN | Mesh, texture, thumbnails và metadata |
| Tạo asset | Blender và pipeline kiểm tra | Chuẩn bị mesh, rig, morph và vật liệu |
| Job, khi cần | BullMQ, Redis, worker | Kiểm tra/chuyển đổi asset, thumbnail và tác vụ nặng |
| Deployment | Docker Compose, Linux VPS, Caddy | Chạy dịch vụ và HTTPS |
| CI/CD | GitHub Actions, GHCR | Kiểm tra, build image theo commit SHA, deploy |

TypeScript xuyên suốt giúp giảm số ngôn ngữ cần học trong mùa thi. Java/Spring Boot có thể thay NestJS nếu mục tiêu học đổi sang Java; domain và API không phụ thuộc frontend framework. Chưa cần Python, GPU hay API AI trả phí để thay đồ trên avatar.

Chọn phiên bản stable tương thích, khóa lockfile và container version. glTF/GLB là định dạng phân phối; file có cùng phần mở rộng không bảo đảm tương thích rig, hình thể hay kích thước.

## 4. Kiến trúc tổng thể

```mermaid
flowchart TD
    U[Trình duyệt] --> WEB[Next.js UI]
    WEB --> ROOM[Three.js fitting room]
    WEB --> API[NestJS API]
    API --> DB[(PostgreSQL)]
    API --> OBJ[(Object storage)]
    ROOM --> CDN[CDN / asset delivery]
    CDN --> OBJ
    API -. Xử lý asset khi cần .-> Q[(BullMQ / Redis)]
    Q --> W[Asset worker]
    W --> OBJ
    W --> DB
```

Backend là modular monolith; API và worker có thể chạy riêng khi cần. Frontend render phòng 3D ở client. Backend lưu cấu hình, kiểm tra quyền và tương thích; thao tác xoay camera, preview màu và thay garment đã tải không cần round-trip server theo từng frame.

Các module: Identity, BodyProfiles, Avatars, Garments, FittingRoom/Outfits, Brands, Catalog, Fit, Media và Moderation. Commerce và PhotoToAvatar là phần mở rộng.

## 5. Avatar là tài sản bền vững của người dùng

Tách ba lớp dữ liệu:

1. **Body profile version:** số đo người dùng nhập/xác nhận, đơn vị chuẩn và nguồn dữ liệu.
2. **Avatar version:** body template, mesh/rig version, tham số biến dạng, diện mạo, phiên bản thuật toán fit và sai số.
3. **Outfit:** những sản phẩm/SKU/asset đang mặc trên một phiên bản avatar cụ thể.

`avatar_id` giữ nguyên khi đổi trang phục. Chỉnh hình thể tạo `avatar_version` mới trong cùng avatar, không ghi đè version cũ đang được outfit tham chiếu. Trang phục thuộc outfit, không ghi vào cấu hình hình thể của avatar.

Avatar có thể được tái dựng từ mesh cơ sở dùng chung và JSON tham số riêng của user. Không cần lưu một GLB cá nhân khổng lồ cho mỗi tổ hợp quần áo. Nếu có bước bake mesh đắt, cache theo avatar version/algorithm version; dữ liệu cá nhân vẫn private.

Bộ số đo mục tiêu gồm chiều cao, cân nặng, ngực, eo, hông, vai, thân trên, dài chân/inseam, cổ và bàn chân. MVP chỉ cho điều khiển những trường đã có morph/rig và đã được kiểm thử. Trường chỉ lưu nhưng chưa áp dụng lên mesh phải được giải thích rõ. Cân nặng là thông tin bổ sung, không tự xác định duy nhất hình thể.

Mesh cơ sở có skeleton, topology, hệ tọa độ và morph targets được chuẩn bị trước. Morph targets là các biến dạng có sẵn của lưới; chúng không tự sinh ra từ một form số đo. Bộ fitting ánh xạ số đo vào các tham số, đo lại trên mesh và lưu sai số. Không chỉ scale toàn bộ người rồi coi mọi số đo đều chính xác.

Chỉnh slider preview tại client. Khi lưu, API xác thực khoảng giá trị, quyền sở hữu và phiên bản thuật toán; tham số canonical được xác nhận/tính lại bằng logic dùng chung hoặc tác vụ fitting phù hợp. Không tin số đo do client tự đo lại nếu dùng để tính recommendation. Có thể dùng revision/optimistic concurrency khi hai tab cùng sửa.

## 6. Quần áo phải là asset có thể mặc

### Pipeline brand và asset

```text
Brand tạo sản phẩm và SKU
          ↓
Upload garment 3D hoặc chọn template đã duyệt
          ↓
Chuẩn hóa / kiểm tra / fit thử trong studio
          ↓
Admin hoặc người làm asset xác nhận
          ↓
Publish asset version gắn sản phẩm, màu, size và vùng hỗ trợ
```

Ảnh sản phẩm dùng cho catalog. Garment 3D dùng trong phòng đồ. Một ảnh catalog không tự thành quần áo 3D.

Trong bản đầu, project chuẩn bị thủ công vài mẫu áo/quần với Blender. Template phù hợp có thể giúp brand đổi chất liệu, màu hoặc họa tiết và có nhãn mức tương đồng. Template áo cơ bản không đại diện chính xác cho mọi sản phẩm có ảnh na ná nhau. Sản phẩm có thiết kế khác cần asset riêng để hiển thị trung thực hơn.

### Hợp đồng tương thích asset

Mỗi version công bố:

- `body_template_version`, `rig_version`, đơn vị, trục, pose chuẩn và bind pose.
- Slot: top, bottom, full-body, footwear hoặc accessory; quy tắc xung đột/layer.
- SKU/size, màu/vật liệu và số đo quần áo tương ứng.
- Miền hình thể đã hỗ trợ; mapping cho morph, corrective shapes hoặc dữ liệu deformation.
- Body coverage mask nếu cần giảm phần cơ thể xuyên qua đồ; mask chỉ hỗ trợ hiển thị.
- Bounds, LOD, kích thước file/texture, license và asset version bất biến.

Dùng chung skeleton giúp chuyển động tương thích nhưng không tự làm áo vừa mọi hình thể. Thay đổi body morph không tự biến dạng garment đúng cách. Cần garment morph/correctives hoặc kỹ thuật chuyển biến dạng đã kiểm thử. MVP chọn miền hình thể hữu hạn, pose đứng đơn giản và garment được chuẩn bị cho miền đó. Tổ hợp chưa hỗ trợ phải báo rõ, không âm thầm vẽ sai rồi kết luận vừa.

Mỗi size cần mapping tới asset/hình học đã chuẩn bị tương ứng; có thể dùng một template với biến dạng theo size nếu được xây dựng và kiểm chứng. Đổi nhãn S sang M nhưng giữ nguyên hình học không phải thử size 3D.

Vật lý rủ vải động, ma sát, co giãn và mọi chuyển động là nghiên cứu tiếp theo. Rendering thay đồ như game có thể triển khai trước; độ chính xác về fit và vật liệu cần đánh giá riêng.

## 7. Luồng thử đồ và lưu outfit

1. Đăng nhập, tải avatar mặc định và avatar version hiện tại cùng outfit gần nhất.
2. Tải body template và áp dụng tham số; cache asset public theo version.
3. Chọn sản phẩm: API trả manifest chứa asset, size/màu và điều kiện tương thích.
4. Client kiểm tra capability, tải garment, áp dụng deformation/rig mapping đã định nghĩa.
5. Thay item trong slot; body shape và avatar ID giữ nguyên. Preview không cần lưu sau từng click.
6. Đổi màu dùng material variant khi phù hợp; đổi kiểu/size tải hoặc áp hình học tương ứng.
7. Lưu outfit qua API. Server kiểm tra ownership, trạng thái asset, compatibility và các slot.
8. Mở outfit sau này: tải lại đúng avatar version và garment asset version đã lưu.

Ví dụ API lưu outfit chỉ cần `avatarVersionId` và danh sách `variantId`, `garmentAssetVersionId`, `slot`; không cần gửi lại các số đo. Server lấy hồ sơ đã lưu khi tính gợi ý size.

Áo + quần có thể cùng tồn tại. Váy liền có thể thay cả top/bottom theo quy tắc slot. Khi avatar được chỉnh hình thể, app tạo preview outfit trên version mới và kiểm tra lại tương thích; outfit cũ giữ nguyên. Người dùng quyết định lưu outfit mới/cập nhật, không migrate âm thầm.

Sản phẩm bị ngừng bán vẫn có thể xuất hiện trong outfit nếu quyền phân phối asset còn cho phép, kèm nhãn ngừng bán. Asset bị thu hồi phải hiển thị unavailable, không tự đổi sang sản phẩm khác. Scene snapshot không khóa giá hay tồn kho để mua hàng.

## 8. Frontend

| Trang | Vai trò |
| --- | --- |
| `/onboarding/avatar` | Tạo avatar lần đầu; quay lại sản phẩm đang muốn thử |
| `/account/avatar` | Xem/sửa avatar, cập nhật số đo và diện mạo |
| `/fitting-room` | Avatar ở giữa, catalog/wardrobe bên cạnh, slot đồ và camera |
| `/outfits`, `/outfits/:id` | Bộ đồ đã lưu và mở lại |
| `/products`, `/products/[slug]` | Catalog và thử trên avatar mặc định |
| `/brands/[slug]` | Trang shop |
| `/studio/*` | Quản lý sản phẩm, asset, preview tương thích |
| `/admin/*` | Duyệt và xử lý báo cáo |

Phòng đồ giữ một scene trong phiên; chọn sản phẩm không khởi động lại avatar. Khi tải garment mới, giữ scene/body hiện tại và báo tiến trình/lỗi. Nếu người dùng chọn liên tiếp A rồi B, kết quả tải A về muộn không được ghi đè B. Morph weights/material của mỗi instance tách biệt để tránh sửa cache dùng chung làm đổi avatar hoặc preview khác.

Lazy-load engine 3D, dùng texture/LOD phù hợp, giải phóng tài nguyên theo vòng đời có xét cache chia sẻ. Đặt ngân sách polygon/texture/file sau benchmark trên máy/điện thoại mục tiêu. Hỗ trợ bàn phím và form accessible. Thiết bị không chạy được 3D có thông báo và catalog thay thế, không gọi ảnh tĩnh là phòng 3D tương đương.

## 9. Database

Dùng UUID, timestamp UTC; tiền dùng số nguyên và currency, số đo chuẩn mm/g. DB lưu metadata/object key, file nằm ở storage.

| Bảng | Ý nghĩa |
| --- | --- |
| `users`, `auth_accounts`, `sessions` | Tài khoản và đăng nhập |
| `body_profiles`, `body_profile_versions` | Số đo đã lưu, nguồn nhập/xác nhận |
| `avatars` | owner, tên, current_version_id, avatar mặc định |
| `avatar_versions` | profile version, body template version, morph/appearance, algorithm, residual |
| `body_template_versions` | Mesh/rig, giới hạn tham số, license, compatibility |
| `brands`, `brand_members` | Shop và quyền OWNER/EDITOR |
| `products`, `product_colors`, `product_variants` | Sản phẩm, màu, SKU, size, giá |
| `size_charts`, `size_chart_rows` | Version bảng size, phương pháp đo và loại số đo |
| `garment_assets`, `garment_asset_versions` | File, rig/body mapping, slot, miền hỗ trợ, trạng thái duyệt |
| `variant_garment_assets` | Ánh xạ SKU/màu/size với asset version |
| `outfits`, `outfit_items` | owner, avatar version, item, slot và asset version |
| `fit_recommendations` | Profile/chart/rule version, đề xuất và giải thích |
| `media_assets` | Storage key, owner, visibility, purpose, MIME, license, lifecycle |
| `asset_jobs`, `outbox_events` | Xử lý asset bền vững khi cần |
| `wishlists`, `reports`, `audit_logs` | Lưu đồ, báo cáo, hành động quản trị |

User có thể thuộc nhiều brand nhưng không xem/sửa shop khác. FK, unique constraints và kiểm tra server ngăn gắn asset/SKU sai brand, outfit sai owner hoặc avatar version của người khác. Avatar mặc định phải thuộc chính user đó. Lưu outfit/items trong transaction và không tạo snapshot dở dang.

### Gợi ý size độc lập với hình ảnh hiển thị

Backend đọc số đo từ profile version của avatar. Phân biệt `BODY_RANGE` (khoảng số đo người phù hợp) với `GARMENT_MEASUREMENTS` (số đo thành phẩm). Kiểm tra phương pháp đo và độ dư mặc theo kiểu/chất liệu. Thiếu dữ liệu trả `INSUFFICIENT_DATA`; không có size phù hợp thì nói rõ. Không suy ra vừa chỉ vì mesh đã được kéo cho ôm người và không hiển thị phần trăm chính xác chưa được hiệu chuẩn.

## 10. API dự kiến

REST `/api/v1`, OpenAPI làm hợp đồng, backend xác thực mọi đầu vào.

| API | Mục đích |
| --- | --- |
| `GET /me/avatar` | Avatar mặc định và version hiện tại |
| `POST /avatars` | Tạo avatar từ số đo/cấu hình lần đầu |
| `POST /avatars/:id/versions` | Chủ động cập nhật hình thể/diện mạo |
| `GET /body-templates/:version/manifest` | Cấu hình mesh, rig, tham số hỗ trợ |
| `GET /products`, `GET /products/:id` | Catalog đã duyệt |
| `GET /variants/:id/fitting-manifest` | Asset, size/màu và capability cho thử đồ |
| `POST /fit-recommendations` | Nhận avatar version + sản phẩm, đọc số đo đã lưu |
| `POST /outfits`, `PATCH /outfits/:id` | Lưu/cập nhật danh sách món đang mặc |
| `GET /me/outfits`, `GET /outfits/:id` | Mở outfit của mình |
| `DELETE /outfits/:id` | Xóa bộ đồ |
| `POST /brands/:id/products` | Tạo sản phẩm đúng brand |
| `POST /brands/:id/garment-assets` | Đăng ký asset cần xử lý/duyệt |
| `POST /media/uploads`, `POST /media/:id/complete` | Upload qua URL có hạn và xác minh |
| `GET /health/live`, `GET /health/ready` | Quan sát vận hành |

Mutation có revision/idempotency khi cần. Session cookie HttpOnly/Secure, kiểm tra CSRF/Origin tương ứng, phân quyền backend. Client không gửi avatar body measurements lại khi chỉ thay đồ.

## 11. Asset, quyền riêng tư và job

Asset public đã publish có URL cache theo version; cấu hình avatar/số đo private mặc định. Brand không được đọc cơ thể người dùng vì họ thử sản phẩm. Chia sẻ outfit là opt-in về sau và phải xác định có chia sẻ hình thể hay chỉ danh sách món.

Upload file giới hạn dung lượng, số vertex/texture, kích thước ảnh, loại file và tổng tài nguyên sau giải nén. Kiểm tra glTF, chặn external URI tùy ý, chỉ chấp nhận extension được hỗ trợ; không fetch URL do file chỉ tới trên server. Tool xử lý asset chạy cô lập với timeout/memory limit. File hợp lệ về glTF vẫn cần kiểm tra compatibility và chất lượng mặc thử.

Worker dùng cho kiểm tra/chuyển đổi asset/thumbnail, không chạy một lượt tạo người mới mỗi khi chọn đồ. DB/outbox và job ID bền vững chống mất tác vụ; xử lý idempotent vì queue có thể giao lặp. Bản proof of concept có thể kiểm tra asset trước trong pipeline offline và chưa cần Redis; chỉ thêm job khi có nhu cầu xử lý bất đồng bộ.

Ảnh đầu vào tạo avatar từ ảnh, nếu triển khai sau, có consent, retention và xóa rõ ràng. Xóa avatar phải xử lý các version/outfit liên quan, file bake private và tombstone; asset cơ sở public dùng chung không bị xóa theo một user. Không log token, signed URL, ảnh hoặc toàn bộ số đo.

## 12. Deployment

Local: web/API chạy Node để debug, PostgreSQL qua Compose; asset demo được chuẩn bị sẵn. Thêm Dockerfile cho web/API và worker nếu cần. Bản public: Caddy + web + API trên Linux VPS, PostgreSQL có volume hoặc managed DB, object storage/CDN ngoài container. Chỉ mở HTTPS/HTTP cần thiết, DB/Redis ở mạng private.

Phòng 3D dùng GPU thiết bị khách. Server không phải render mỗi frame và MVP không phụ thuộc GPU server. Chi phí gồm VPS/DB, storage, asset/CDN egress, domain và công sức tạo asset; không có phí AI bắt buộc cho mỗi lần thay đồ. Nếu bổ sung solver/AI phía server thì tính ngân sách riêng.

Pull request chạy lint/typecheck, test nghiệp vụ, integration DB, build và kiểm tra asset. Main build image theo commit SHA, migrate rồi deploy/smoke test. Migration expand/contract; rollback image không tự hoàn tác schema. Backup DB và storage, kiểm tra restore, không coi một VPS là high availability.

Theo dõi API errors, load time asset, lỗi WebGL, bộ nhớ và frame rate ở thiết bị mục tiêu. Không ghi số đo cá nhân vào telemetry. Mục tiêu hiệu năng được chốt sau prototype, không gọi tốc độ đã đo nếu chưa benchmark.

## 13. Kiểm chứng

- Tạo avatar, logout/login, thử sản phẩm A/B/C vẫn cùng avatar ID và hình thể.
- Thử đồ gửi avatar version/variant IDs, không yêu cầu nhập hoặc gửi lại số đo.
- Reload mở lại outfit đúng version; đổi hình thể tạo version mới và kiểm tra lại garment.
- Thay top giữ bottom; full-body xử lý xung đột; đổi màu/size dùng mapping đúng.
- Tải bất đồng bộ không bị race; không mutate mesh/material cache giữa các instance.
- Kiểm tra xuyên mesh với body ở min/max và các tổ hợp hỗ trợ, pose chuẩn và screenshot so sánh theo tolerance.
- Asset sai rig/thiếu morph/ngoài miền hỗ trợ bị chặn hoặc báo rõ.
- User A không đọc/sửa avatar/outfit của B; brand A không sửa asset của B.
- Tổ hợp đã render đẹp không tự trở thành bằng chứng vừa thật. Kiểm chứng fit cần số đo và thử ngoài đời.

## 14. Repository mục tiêu và commerce

```text
apps/web                  # Next.js + fitting room
apps/api                  # NestJS
apps/worker               # Khi cần xử lý asset nền
packages/avatar-core      # Tham số, measurement mapping, versioned fitting logic
packages/fitting-core     # Manifest validation, slot rules, compatibility
packages/api-client       # Sinh từ OpenAPI
prisma                    # Schema, migrations, seed
assets/source             # Mesh nguồn nhỏ có license; asset lớn qua LFS/storage
assets/manifests          # Version và metadata
tools/asset-pipeline      # Validate/export/thumbnail
infra                     # Docker, Caddy, deployment
docs                      # Thiết kế, ADR, hướng dẫn asset và vận hành
.github                   # CI/CD, PR và issue templates
```

Đây là cấu trúc mục tiêu. Bản chạy hiện tại dùng Next.js, NestJS, SQL trực tiếp và mesh được dựng bằng Three.js. [README](../README.md) liệt kê từng entry point, cách chạy và giới hạn triển khai.

Commerce về sau bổ sung carts, inventory/reservations, orders/seller_orders, order_items, payments/payment_events, refunds, shipments, returns và settlements. Giá/tồn kho được kiểm tra ở server khi checkout; outfit không phải order. Xác nhận thanh toán bằng webhook có xác minh/idempotency, giữ hàng bằng transaction và chọn mô hình đối soát nhiều brand trước khi triển khai.
