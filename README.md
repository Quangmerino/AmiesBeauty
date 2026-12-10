# Amies Spa & Beauty

Ứng dụng Mobile-First PWA quản trị khách hàng, hồ sơ bệnh lý da (có ảnh đính kèm), liệu trình (bao gồm **Tiêm Filler / Botox**), công nợ và nhắc lịch định kỳ cho **Amies Spa & Beauty**.

## Tính năng chính

- **Tổng quan & Nhắc lịch**: Thống kê khách hàng, gói đang chạy, công nợ; danh sách nhắc lịch theo chu kỳ (`Quá hạn`, `Hôm nay`, `Sắp tới 3 ngày`) với nút **Gọi**, **Nhắn Zalo 1 chạm** và **Xuất lịch `.ics`**.
- **Khách hàng & Hồ sơ da (CRM)**:
  - Lưu cảnh báo dị ứng, tag bệnh lý, phác đồ điều trị, thông số máy / liều lượng (Filler cc, Botox unit).
  - **Upload hình ảnh tình trạng da**: Tự động nén ảnh gọn nhẹ, xem phóng to trước/sau điều trị.
  - Theo dõi gói dịch vụ trực quan (`ProgressBar` + `SessionDots`), check-in trừ buổi, thu tiền & công nợ.
- **Tin tức chuyên ngành**: Tự động cập nhật kiến thức Da liễu, xu hướng Nail & Mi hàng ngày từ RSS qua GitHub Actions.
- **Cài đặt & Sao lưu**: Quản lý dịch vụ, danh sách công nợ toàn spa, Export/Import JSON.

## Kiến trúc Firebase Free (Spark Plan)

Để tối ưu hoàn toàn trong hạn mức miễn phí của Firebase (50.000 lượt đọc/ngày, 1 GiB lưu trữ, không cần thẻ tín dụng):
- **Tách ảnh sang Subcollection**: `customers/{customerId}` chỉ lưu thông tin chữ nhẹ; ảnh da được nén JPEG và lưu riêng trong `customers/{customerId}/photos/{photoId}` (chỉ tải khi mở chi tiết khách hàng).
- **Persistent Local Cache**: Bật `persistentLocalCache()` giúp dữ liệu cache ngay trên IndexedDB của thiết bị, hạn chế tối đa lượt đọc lại từ server.
- **Bảo mật**: File [firestore.rules](file:///Users/minhquang98/Documents/Amies/firestore.rules) chặn toàn bộ truy cập chưa đăng nhập (`request.auth != null`).

### Hướng dẫn nối Firebase (5 phút)
1. Tạo project miễn phí tại [Firebase Console](https://console.firebase.google.com/).
2. Bật **Authentication → Sign-in method → Email/Password**, tạo 1 tài khoản Admin cho chủ Spa.
3. Vào **Authentication → Settings → Authorized domains**, thêm `quangmerino.github.io`.
4. Tạo **Firestore Database** (chọn region `asia-southeast1` Singapore), dán nội dung file `firestore.rules` vào tab **Rules** và bấm **Publish**.
5. Lấy 6 thông số Web App Config (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`) điền vào:
   - Máy cá nhân: tạo file `.env.local` theo mẫu `.env.example`.
   - GitHub Pages: vào **Repo Settings → Secrets and variables → Actions → New repository secret** và thêm 6 biến `VITE_FIREBASE_*`.

> Khi chưa gắn biến `VITE_FIREBASE_*`, ứng dụng tự động chạy ở chế độ **Local IndexedDB** kèm dữ liệu mẫu.
