import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Download, MessageCircle, Share2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/form';
import { useToast } from '../ui/Toast';
import type { Customer, CustomerPackage } from '../../types/models';
import { formatDateVN, formatVND } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';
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

const FONT = 'system-ui, -apple-system, sans-serif';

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

/**
 * Tách chữ thành nhiều dòng theo độ rộng thật (measureText). Từ quá dài sẽ bị cắt theo ký tự.
 * Vượt quá maxLines thì dòng cuối có dấu "…".
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  const pushPiecewise = (word: string) => {
    // Từ dài hơn 1 dòng: cắt theo ký tự
    let chunk = '';
    for (const ch of word) {
      if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    return chunk;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = ctx.measureText(word).width > maxWidth ? pushPiecewise(word) : word;
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 0 && ctx.measureText(`${last}…`).width > maxWidth) {
    last = last.slice(0, -1);
  }
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
}

/** Vẽ các dòng đã wrap, trả về y sau dòng cuối */
function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number
): number {
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
  return y + (lines.length - 1) * lineHeight;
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
  const MAX_H = 1400;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = MAX_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const textW = W - 120;

  // --- Đo trước phần header để biết chiều cao ---
  ctx.font = `bold 34px ${FONT}`;
  const spaNameLines = wrapText(ctx, spaName || 'Spa', textW, 2);
  ctx.font = `18px ${FONT}`;
  const contactLines = wrapText(
    ctx,
    `Hotline: ${spaPhone}${spaAddress ? `  •  ${spaAddress}` : ''}`,
    textW,
    2
  );
  const headerH = 40 + spaNameLines.length * 40 + 40 + contactLines.length * 24 + 20;

  // Background
  ctx.fillStyle = '#FFFBF9';
  ctx.fillRect(0, 0, W, MAX_H);

  // Header banner
  const grad = ctx.createLinearGradient(0, 0, W, headerH);
  grad.addColorStop(0, '#C9848F');
  grad.addColorStop(1, '#9E5563');
  drawRoundedRect(ctx, 28, 28, W - 56, headerH, 28);
  ctx.fillStyle = grad;
  ctx.fill();

  let y = 28 + 52;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold 34px ${FONT}`;
  y = drawLines(ctx, spaNameLines, 60, y, 40);

  y += 40;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText('PHIẾU THEO DÕI LIỆU TRÌNH & THANH TOÁN', 60, y, textW);

  y += 32;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `18px ${FONT}`;
  drawLines(ctx, contactLines, 60, y, 24);

  // --- Main card (vẽ nền sau khi biết chiều cao) ---
  const cardTop = 28 + headerH + 24;
  y = cardTop + 50;

  // Đo nội dung card
  ctx.font = `bold 30px ${FONT}`;
  const nameLines = wrapText(ctx, customer.fullName, textW, 2);
  ctx.font = `bold 26px ${FONT}`;
  const serviceLines = wrapText(ctx, pkg.serviceName, textW, 3);
  ctx.font = `italic 18px ${FONT}`;
  const footerText = `Ngày xuất phiếu: ${format(new Date(), 'dd/MM/yyyy')}  •  Cảm ơn chị đã tin chọn ${spaName}!`;
  const footerLines = wrapText(ctx, footerText, textW, 3);

  const cardH =
    50 + // label KHÁCH HÀNG
    38 + (nameLines.length - 1) * 36 + // tên
    32 + // SĐT
    26 + // divider
    38 + // label GÓI
    36 + (serviceLines.length - 1) * 32 + // tên gói
    24 + 128 + // progress box
    26 + 104 + // payment cols
    40 + footerLines.length * 24 + 20; // footer

  drawRoundedRect(ctx, 28, cardTop, W - 56, cardH, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#F0DDE0';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Customer info
  ctx.fillStyle = '#8C7A7E';
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText('KHÁCH HÀNG', 60, y);

  y += 38;
  ctx.fillStyle = '#3E2A31';
  ctx.font = `bold 30px ${FONT}`;
  y = drawLines(ctx, nameLines, 60, y, 36);

  y += 32;
  ctx.fillStyle = '#7A646B';
  ctx.font = `20px ${FONT}`;
  ctx.fillText(`SĐT: ${customer.phone}`, 60, y, textW);

  // Divider
  y += 26;
  ctx.strokeStyle = '#F4E6E8';
  ctx.beginPath();
  ctx.moveTo(60, y);
  ctx.lineTo(W - 60, y);
  ctx.stroke();

  // Package info
  y += 38;
  ctx.fillStyle = '#8C7A7E';
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText('GÓI DỊCH VỤ', 60, y);

  y += 36;
  ctx.fillStyle = '#9E5563';
  ctx.font = `bold 26px ${FONT}`;
  y = drawLines(ctx, serviceLines, 60, y, 32);

  const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
  const progress = pkg.totalSessions > 0 ? pkg.usedSessions / pkg.totalSessions : 0;

  // Progress box
  const boxTop = y + 24;
  drawRoundedRect(ctx, 60, boxTop, W - 120, 128, 20);
  ctx.fillStyle = '#FFF5F6';
  ctx.fill();

  ctx.fillStyle = '#3E2A31';
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillText(`Đã làm: ${pkg.usedSessions}/${pkg.totalSessions} buổi`, 84, boxTop + 42);

  ctx.fillStyle = '#9E5563';
  ctx.textAlign = 'right';
  ctx.fillText(`Còn lại: ${remaining} buổi`, W - 84, boxTop + 42);
  ctx.textAlign = 'left';

  drawRoundedRect(ctx, 84, boxTop + 64, W - 168, 20, 10);
  ctx.fillStyle = '#F0D7DC';
  ctx.fill();
  if (progress > 0) {
    drawRoundedRect(ctx, 84, boxTop + 64, Math.max(20, (W - 168) * Math.min(1, progress)), 20, 10);
    ctx.fillStyle = '#B76E79';
    ctx.fill();
  }

  ctx.fillStyle = '#7A646B';
  ctx.font = `18px ${FONT}`;
  const nextText =
    pkg.status === 'completed'
      ? 'Đã hoàn thành liệu trình'
      : pkg.status === 'paused'
        ? 'Trạng thái: Đang bảo lưu'
        : `Hẹn buổi tiếp theo: ${formatDateVN(pkg.nextDueDate)}`;
  ctx.fillText(nextText, 84, boxTop + 112, W - 168);

  // Payment Summary
  const debt = Math.max(0, pkg.totalPrice - pkg.paidAmount);
  const colTop = boxTop + 128 + 26;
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
    drawRoundedRect(ctx, cx, colTop, colW, 104, 18);
    ctx.fillStyle = col.bg;
    ctx.fill();
    ctx.fillStyle = '#7A646B';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(col.label, cx + 16, colTop + 38, colW - 24);
    ctx.fillStyle = col.color;
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillText(col.value, cx + 16, colTop + 76, colW - 24);
  });

  // Footer
  y = colTop + 104 + 40;
  ctx.fillStyle = '#8C7A7E';
  ctx.font = `italic 18px ${FONT}`;
  drawLines(ctx, footerLines, 60, y, 24);

  // Cắt canvas theo chiều cao thực tế
  const finalH = Math.min(MAX_H, cardTop + cardH + 28);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = finalH;
  const outCtx = out.getContext('2d');
  if (!outCtx) return canvas.toDataURL('image/png');
  outCtx.drawImage(canvas, 0, 0, W, finalH, 0, 0, W, finalH);
  return out.toDataURL('image/png');
}

function isAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: string }).name === 'AbortError'
  );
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
  const { showToast } = useToast();
  const [imageUrl, setImageUrl] = useState('');
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!open || !pkg) return;
    try {
      setImageUrl(renderCareCardDataUrl({ spaName, spaPhone, spaAddress, customer, pkg }));
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (!imageUrl || sharing) return;
    setSharing(true);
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
      // Trình duyệt không hỗ trợ chia sẻ file → tải ảnh về
      handleDownload();
      showToast('Thiết bị không hỗ trợ chia sẻ ảnh, đã tải ảnh về máy', 'info');
    } catch (err) {
      // Người dùng bấm Hủy trong bảng chia sẻ → không làm gì
      if (isAbortError(err)) return;
      handleDownload();
      showToast('Không mở được bảng chia sẻ, đã tải ảnh về máy', 'info');
    } finally {
      setSharing(false);
    }
  };

  const handleSendZaloText = async () => {
    const shortName = customer.fullName.trim().split(' ').slice(-1)[0] || customer.fullName;
    const debtLine = debt > 0 ? `Còn lại: ${formatVND(debt)}.` : 'Thanh toán: Đã tất toán.';
    const nextLine = pkg.nextDueDate ? `Hẹn buổi tiếp theo: ${formatDateVN(pkg.nextDueDate)}.` : '';
    const msg = `Chào chị ${shortName}, ${spaName} gửi chị thông tin liệu trình "${pkg.serviceName}": Đã làm ${pkg.usedSessions}/${pkg.totalSessions} buổi (còn ${remaining} buổi). ${debtLine} ${nextLine} Cảm ơn chị đã đồng hành cùng spa!`;
    try {
      await openZaloWithMessage(customer.phone, msg);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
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
          <Button
            variant="outline"
            onClick={handleDownload}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Tải ảnh
          </Button>
          <Button
            onClick={handleShareImage}
            loading={sharing}
            leftIcon={<Share2 className="w-4 h-4" />}
          >
            Chia sẻ ảnh
          </Button>
        </div>

        <Button
          variant="secondary"
          block
          onClick={handleSendZaloText}
          leftIcon={<MessageCircle className="w-4 h-4" />}
        >
          Copy tin nhắn & mở Zalo
        </Button>
      </div>
    </Modal>
  );
}
