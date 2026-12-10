# Amies Spa & Beauty

Ứng dụng Mobile-First PWA quản lý khách hàng, liệu trình, công nợ, nhắc lịch định kỳ và đặt lịch online cho **Amies Spa & Beauty**.

## Tính năng chính

- **Cổng Quản trị (PIN mặc định `1234` hoặc vào nhanh Local Demo)**:
  - **Tổng quan & Nhắc lịch**: Thống kê đơn chờ duyệt, lịch hôm nay, công nợ; danh sách nhắc lịch theo chu kỳ (`Quá hạn`, `Hôm nay`, `Sắp tới 3 ngày`) với nút **Gọi**, **Nhắn Zalo 1 chạm** (tự copy mẫu tin nhắn), và **Xuất lịch `.ics`**.
  - **Đặt lịch & Sức chứa theo ca**: Duyệt đơn online, đặt lịch hộ khách, tăng/giảm số khách tối đa từng ca theo số KTV hoặc tạm đóng ca.
  - **Khách hàng (CRM)**: Lưu hồ sơ, cảnh báo dị ứng, tag bệnh lý da, phác đồ điều trị, thông số máy; theo dõi gói dịch vụ trực quan (`ProgressBar` + `SessionDots`), check-in trừ buổi, thu tiền & công nợ.
  - **Tin tức chuyên ngành**: Tự động cập nhật kiến thức Da liễu, xu hướng Nail & Mi hàng ngày từ RSS qua GitHub Actions.
  - **Cài đặt & Sao lưu**: Quản lý dịch vụ, khung giờ mặc định, danh sách công nợ toàn spa, Export/Import JSON.
- **Cổng Đặt lịch công khai (`/#/book`)**: Khách hàng xem trực tiếp khung giờ còn chỗ / hết chỗ / tạm đóng và gửi yêu cầu đặt lịch không cần đăng nhập.

## Chạy ở máy cá nhân

```bash
npm install
npm run dev
```

Build bản production:

```bash
npm run build
```

## Triển khai lên GitHub Pages

1. Đẩy mã nguồn lên GitHub (nhánh `main`).
2. Vào **Settings → Pages** → mục **Build and deployment** chọn **Source: GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` sẽ tự động build và xuất bản ứng dụng.
4. Workflow `.github/workflows/fetch-news.yml` chạy tự động lúc `06:00 AM` giờ Việt Nam hàng ngày để cập nhật `public/data/news.json`.

## Cài đặt lên màn hình chính điện thoại (PWA)

- **iPhone (Safari)**: Mở link web → bấm nút **Chia sẻ (Share)** → chọn **Thêm vào MH chính (Add to Home Screen)**.
- **Android (Chrome)**: Mở link web → bấm menu **⋮** → chọn **Cài đặt ứng dụng / Thêm vào màn hình chính**.

## Đồng bộ Cloud (Tùy chọn)

Mặc định ứng dụng chạy ở chế độ **Local IndexedDB** kèm dữ liệu mẫu. Để đồng bộ dữ liệu real-time giữa trang `/#/book` của khách và máy chủ Spa, cấu hình adapter trong `src/services/repository/cloudRepository.ts` và thêm biến môi trường (`VITE_SUPABASE_URL` / `VITE_FIREBASE_API_KEY`) vào `.env.local` hoặc GitHub Secrets.
