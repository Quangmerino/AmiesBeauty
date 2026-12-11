import { useEffect, useState } from 'react';
import { Download, MessageCircle, Share2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import type { Customer, CustomerPackage } from '../../types/models';
import { formatDateVN, formatVND } from '../../utils/format';
import { openZaloWithMessage } from '../../services/zaloService';

interface CareCardModalProps {
  open: boolean;
  onClose: () => void;
  spaName: string;
  spaPhone: string;
  spaAddress?: string;
  customer: Customer;
  pkg: CustomerPackage | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function renderCareCardDataUrl(params: {
  spaName: string;
  spaPhone: string;
  spaAddress?: string;
  customer: Customer;
  pkg: CustomerPackage;
}): string {
  const { spaName, spaPhone, spaAddress, customer, pkg } = params;
  const W = 720;
  const H = 900;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Cream background
  ctx.fillStyle = '#FFFBF9';
  ctx.fillRect(0, 0, W, H);

  // Header gradient banner
  const grad = ctx.createLinearGradient(0, 0, W, 210);
  grad.addColorStop(0, '#C9848F');
  grad.addColorStop(1, '#9E5563');
  drawRoundedRect(ctx, 28, 28, W - 56, 175, 28);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(spaName, 60, 96);

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('PHIẾU THEO DÕI LIỆU TRÌNH & THANH TOÁN', 60, 138);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Hotline: ${spaPhone}${spaAddress ? `  •  ${spaAddress}` : ''}`, 60, 174, W - 120);

  // Main Card
  drawRoundedRect(ctx, 28, 228, W - 56, 590, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#F0DDE0';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Customer info
  ctx.fillStyle = '#8C7A7E';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('KHÁCH HÀNG', 60, 278);

  ctx.fillStyle = '#3E2A31';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(customer.fullName, 60, 316, W - 120);

  ctx.fillStyle = '#7A646B';
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`SĐT: ${customer.phone}`, 60, 348);

  // Divider
  ctx.strokeStyle = '#F4E6E8';
  ctx.beginPath();
  ctx.moveTo(60, 374);
  ctx.lineTo(W - 60, 374);
  ctx.stroke();

  // Package info
  ctx.fillStyle = '#8C7A7E';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('GÓI DỊCH VỤ', 60, 412);

  ctx.fillStyle = '#9E5563';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(pkg.serviceName, 60, 448, W - 120);

  const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
  const progress = pkg.totalSessions > 0 ? pkg.usedSessions / pkg.totalSessions : 0;

  // Progress Box
  drawRoundedRect(ctx, 60, 472, W - 120, 128, 20);
  ctx.fillStyle = '#FFF5F6';
  ctx.fill();

  ctx.fillStyle = '#3E2A31';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Đã làm: ${pkg.usedSessions}/${pkg.totalSessions} buổi`, 84, 514);

  ctx.fillStyle = '#9E5563';
  ctx.textAlign = 'right';
  ctx.fillText(`Còn lại: ${remaining} buổi`, W - 84, 514);
  ctx.textAlign = 'left';

  // Bar background
  drawRoundedRect(ctx, 84, 536, W - 168, 20, 10);
  ctx.fillStyle = '#F0D7DC';
  ctx.fill();

  // Bar fill
  if (progress > 0) {
    drawRoundedRect(ctx, 84, 536, Math.max(20, (W - 168) * Math.min(1, progress)), 20, 10);
    ctx.fillStyle = '#B76E79';
    ctx.fill();
  }

  ctx.fillStyle = '#7A646B';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  const nextText =
    pkg.status === 'completed'
      ? 'Đã hoàn thành liệu trình'
      : pkg.status === 'paused'
        ? 'Trạng thái: Đang bảo lưu'
        : `Hẹn buổi tiếp theo: ${formatDateVN(pkg.nextDueDate)}`;
  ctx.fillText(nextText, 84, 584);

  // Payment Summary
  const debt = Math.max(0, pkg.totalPrice - pkg.paidAmount);
  const boxY = 626;
  const colW = (W - 144) / 3;

  const cols = [
    { label: 'Tổng giá trị', value: formatVND(pkg.totalPrice), bg: '#FAF6F5', color: '#3E2A31' },
    { label: 'Đã thanh toán', value: formatVND(pkg.paidAmount), bg: '#ECFDF5', color: '#047857' },
    {
      label: debt > 0 ? 'Còn công nợ' : 'Trạng thái',
      value: debt > 0 ? formatVND(debt) : 'Đã tất toán',
      bg: debt > 0 ? '#FEF2F2' : '#ECFDF5',
      color: debt > 0 ? '#DC2626' : '#047857',
    },
  ];

  cols.forEach((col, i) => {
    const cx = 60 + i * (colW + 12);
    drawRoundedRect(ctx, cx, boxY, colW, 104, 18);
    ctx.fillStyle = col.bg;
    ctx.fill();
    ctx.fillStyle = '#7A646B';
    ctx.font = '600 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(col.label, cx + 16, boxY + 38);
    ctx.fillStyle = col.color;
    ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(col.value, cx + 16, boxY + 76, colW - 24);
  });

  // Footer
  ctx.fillStyle = '#8C7A7E';
  ctx.font = 'italic 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Ngày xuất phiếu: ${formatDateVN(new Date().toISOString().slice(0, 10))}  •  Cảm ơn chị đã tin chọn ${spaName}!`,
    60,
    784,
    W - 120
  );

  return canvas.toDataURL('image/png');
}

export function CareCardModal({
  open,
  onClose,
  spaName,
  spaPhone,
  spaAddress,
  customer,
  pkg,
}: CareCardModalProps) {
  const [imageUrl, setImageUrl] = useState('');

  useEffect(() => {
    if (!open || !pkg) return;
    setImageUrl(
      renderCareCardDataUrl({ spaName, spaPhone, spaAddress, customer, pkg })
    );
  }, [open, spaName, spaPhone, spaAddress, customer, pkg]);

  if (!pkg) return null;

  const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
  const debt = Math.max(0, pkg.totalPrice - pkg.paidAmount);

  const handleDownload = () => {
    if (!imageUrl) return;
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = `phieu-lieu-trinh-${customer.fullName.replace(/\s+/g, '-')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleShareImage = async () => {
    if (!imageUrl) return;
    try {
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      const file = new File([blob], 'phieu-lieu-trinh.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Phiếu liệu trình - ${customer.fullName}`,
          files: [file],
        });
        return;
      }
    } catch {
      // fallback to download
    }
    handleDownload();
  };

  const handleSendZaloText = async () => {
    const shortName =
      customer.fullName.trim().split(' ').slice(-1)[0] || customer.fullName;
    const debtLine =
      debt > 0 ? `Còn lại: ${formatVND(debt)}.` : 'Thanh toán: Đã tất toán.';
    const nextLine = pkg.nextDueDate
      ? `Hẹn buổi tiếp theo: ${formatDateVN(pkg.nextDueDate)}.`
      : '';
    const msg = `Chào chị ${shortName}, ${spaName} gửi chị thông tin liệu trình "${pkg.serviceName}": Đã làm ${pkg.usedSessions}/${pkg.totalSessions} buổi (còn ${remaining} buổi). ${debtLine} ${nextLine} Cảm ơn chị đã đồng hành cùng spa!`;
    await openZaloWithMessage(customer.phone, msg);
  };

  return (
    <Modal open={open} onClose={onClose} title="Phiếu liệu trình gửi khách">
      <div className="space-y-3">
        {imageUrl && (
          <img
            src={imageUrl}
            alt="Phiếu theo dõi liệu trình"
            className="w-full rounded-2xl border border-spa-border shadow-sm"
          />
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownload}
            className="py-2.5 rounded-xl bg-spa-cream border border-spa-border text-spa-plum text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Tải ảnh phiếu</span>
          </button>
          <button
            type="button"
            onClick={handleShareImage}
            className="py-2.5 rounded-xl bg-spa-rose text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Share2 className="w-4 h-4" />
            <span>Chia sẻ ảnh</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleSendZaloText}
          className="w-full py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Copy tin nhắn tóm tắt & Mở Zalo khách</span>
        </button>
      </div>
    </Modal>
  );
}
