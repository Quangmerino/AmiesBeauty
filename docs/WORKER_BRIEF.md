# AmiesBeauty — Brief chung cho các worker (đọc kỹ trước khi sửa)

Repo: d:\QuangMerino\AmiesBeauty (React 18 + TS + Tailwind + Firebase Firestore, mobile-first PWA, UI tiếng Việt, người dùng chính dùng iPhone 1 tay).

## Quy tắc làm việc
- CHỈ sửa các file thuộc nhóm của bạn (liệt kê trong brief riêng). Các worker khác đang sửa song song file khác.
- KHÔNG sửa: src/store/AppContext.tsx, src/services/repository/*, src/types/models.ts, src/utils/format.ts, src/utils/image.ts, src/components/ui/form.tsx, src/components/ui/DateTimePicker.tsx, src/components/ui/Modal.tsx, src/components/ui/Toast.tsx, src/components/ui/Card.tsx (đã được chuẩn bị sẵn). Nếu thật sự cần thay đổi ở đó, ghi vào báo cáo cuối thay vì sửa.
- KHÔNG chạy git (commit/push/checkout/stash). KHÔNG chạy npm install.
- Kiểm tra bằng `npx tsc -b` trong thư mục repo. Lỗi ở file của nhóm khác có thể xuất hiện do họ đang sửa — chỉ sửa lỗi trong file của bạn.
- Giữ nguyên toàn bộ tính năng hiện có (không xóa tính năng), chỉ sửa lỗi + chuẩn hóa UI.
- Text hiển thị bằng tiếng Việt có dấu.

## BỘ UI CHUẨN (bắt buộc dùng thay cho input/button tự viết className)
Import từ `src/components/ui/form.tsx`:
- `Field` ({label, htmlFor, required, hint, error, action, className, children}) — bọc mọi ô nhập; dùng `useId()` để nối label ↔ input.
- `FieldRow` ({cols?: 2|3}) — lưới 2 cột (tự về 1 cột khi màn hình < 360px). Không xếp 3 control trong 1 hàng trừ trường hợp rất ngắn.
- `Input` (cao 44px, prop `invalid`, `leftIcon`), `MoneyInput` ({value:number, onValueChange}) cho MỌI ô số tiền (tự định dạng 1.500.000, bàn phím số), `NumberInput` ({value, onValueChange}) cho số buổi/chu kỳ/ngày/phút (số nguyên dương), `Select`, `Textarea`.
- `Button` ({variant: 'primary'|'secondary'|'outline'|'ghost'|'danger'|'success'|'soft', size: 'sm'(36px)|'md'(44px)|'lg', block, loading, leftIcon}). Nút chính trong form/modal: size md. Nút phụ trong thẻ (card): size sm. KHÔNG tự viết <button className="px-.. py-..">.
- `IconButton` ({label (bắt buộc, làm aria-label), variant: 'default'|'danger'|'soft'|'ghost'}) — luôn 40×40px. Dùng cho mọi nút chỉ có icon (sửa, xóa, hoàn tác...).
- `Segmented` ({value, onChange, options:[{value,label}]}) cho lựa chọn 2–4 giá trị (Chuyển khoản/Tiền mặt, loại thu...).
- `ToggleChip` ({active, onClick}) cho tag/chip bật tắt (cao 36px, aria-pressed).
- `CheckboxRow` ({checked, onChange, children}) cho checkbox có vùng chạm 44px.
Import từ `src/components/ui/DateTimePicker.tsx`:
- `DatePickerField` ({value 'YYYY-MM-DD', onChange, mode: 'future'|'past', label, required, error, min, max}) — chip chọn nhanh Hôm nay/Ngày mai(Hôm qua)/các ngày + nút "Ngày khác" mở lịch gốc + dòng hiển thị "Thứ Ba, 16/12/2026". Dùng cho ngày hẹn (future) và ngày thu/chi/check-in/mua gói (past).
- `TimePickerField` ({value 'HH:mm', onChange, label, required, error, date, busyTimes?: string[]}) — nút lớn hiển thị giờ, mở bảng khung giờ 30 phút (sáng/chiều/tối) + chọn giờ lẻ. Dùng cho giờ hẹn.
- Ngày sinh / hạn sử dụng: dùng `<Input type="date">` (đã chuẩn 44px).
Import từ `src/components/ui/Modal.tsx`: `Modal` (props mới: `busy` — chặn đóng bằng chạm nền/ESC khi đang lưu; `confirmCloseMessage` — hỏi trước khi đóng nếu form đã sửa) và `ModalActions` (lưới 2 cột cho [Hủy][Lưu] ở footer). Mọi form modal: đặt nút ở `footer`, truyền `busy={saving}`.
- `FormErrorBanner` (src/components/ui/FormErrorBanner.tsx) hiển thị lỗi phía trên nút Lưu trong footer.
- `useToast()` → `showToast(msg, 'success'|'error'|'info')`. Mọi hành động ghi dữ liệu phải try/catch, lỗi → toast 'error' với `getFriendlyErrorMessage(err)` (src/utils/errors.ts), thành công → toast 'success'.

Quy chuẩn kích thước: control/nút chính 44px; nút phụ 36px; nút icon 40px; chữ nội dung tối thiểu 12px (`text-xs`), tránh `text-[9px]`, `text-[10px]`; nhãn phụ có thể `text-[11px]` nhưng không cho thông tin quan trọng. Khoảng cách form `space-y-4`, giữa các field trong hàng `gap-3`. Thẻ (Card) có hàng hành động: dùng `flex flex-wrap gap-2` để không tràn ở 360px; chữ dài dùng `min-w-0` + `truncate`/`break-words`.

## API dữ liệu (AppContext — dùng qua `useApp()`), đã cập nhật:
- `today` (YYYY-MM-DD, tự đổi khi qua ngày) — DÙNG THAY `todayISO()` trong component để hiển thị/nhóm theo ngày.
- `dataVersion` (tăng khi nạp lại dữ liệu, ví dụ sau khi khôi phục JSON).
- `saveCustomer(customer)` — ghi đè hồ sơ nhưng tự giữ lastVisitDate; `skinPhotos` truyền vào chỉ được THÊM, không bao giờ xóa ảnh. Xóa ảnh phải dùng `deleteCustomerPhoto`.
- `savePackage(pkg, initialPayment?, initialSession?)` — ghi nguyên tử.
- `markPackageReminded(pkgId, snoozeUntil?)` — snoozeUntil là ngày tạm ẩn (lưu ở `pkg.snoozedUntil`), KHÔNG đổi `nextDueDate`.
- `checkinSession(input)` → {pkg, log}; ném lỗi nếu gói đã hết buổi.
- `undoSessionLog(log)` — chỉ hoàn tác buổi mới nhất của gói (ném lỗi nếu không phải). `isLatestLogOfPackage(log)` để ẩn/hiện nút hoàn tác.
- `recordPayment(input)` — tự giới hạn số tiền ≤ công nợ, ném lỗi nếu ≤0 hoặc gói đã trả đủ.
- `deletePayment`, `deletePackage`, `deleteCustomer` — phiếu thu được giữ lại với `orphaned: true` (vẫn tính doanh thu).
- `loadCustomerHistory(id)`, `loadFinanceHistory(scope)` — có thể ném lỗi → bắt và toast.
- Model mới: `CustomerPackage.snoozedUntil?`, `CustomerPackage.pausedAt?`, `SpaAppointment.checkinLogId?`, `PaymentRecord.orphaned?`.
Helper mới trong src/utils/format.ts: `normalizePhone` (đã đổi +84→0), `isValidVNPhone(phone)` (10 số bắt đầu 0, cho phép 11), `formatShortVND` (đã sửa làm tròn/âm), `exportToCsv(filename, headers, rows, {textColumns?: number[]})` (đã chống chèn công thức, `textColumns` giữ số 0 đầu SĐT), `getAlarmInfo(date, time, lead=15)` → {alarmTime, alarmDate, isPreviousDay, isPast, canUseClockAlarm, ...}, `normalizeVietnamese`.
`compressImageFile(file)` (src/utils/image.ts) đã giới hạn 2 chiều và ném lỗi tiếng Việt rõ ràng → luôn try/catch + toast.

## Báo cáo cuối (gửi lại cho coordinator)
- Danh sách file đã sửa + tóm tắt thay đổi theo từng mã lỗi.
- Kết quả `npx tsc -b` (chỉ lỗi trong file của bạn phải bằng 0).
- Những điểm chưa làm / cần coordinator quyết định.
