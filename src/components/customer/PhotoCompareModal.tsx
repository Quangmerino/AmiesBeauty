import { useEffect, useId, useMemo, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Field, Select } from '../ui/form';
import type { CustomerPhoto } from '../../types/models';
import { PHOTO_TAG_LABELS, formatDateVN } from '../../utils/format';

interface PhotoCompareModalProps {
  open: boolean;
  onClose: () => void;
  photos: CustomerPhoto[];
  customerName: string;
}

export function PhotoCompareModal({
  open,
  onClose,
  photos,
  customerName,
}: PhotoCompareModalProps) {
  const uid = useId();
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');

  // Ảnh theo thứ tự thời gian + nhãn có số thứ tự để phân biệt ảnh cùng ngày
  const ordered = useMemo(() => {
    const chronological = [...photos].sort((a, b) => a.takenAt.localeCompare(b.takenAt));
    return chronological.map((p, idx) => {
      const parts = [`#${idx + 1}`, formatDateVN(p.takenAt)];
      if (p.tag) parts.push(PHOTO_TAG_LABELS[p.tag]);
      let label = parts.join(' • ');
      if (p.caption) {
        const cap = p.caption.length > 24 ? `${p.caption.slice(0, 24)}…` : p.caption;
        label += ` – ${cap}`;
      }
      return { photo: p, label };
    });
  }, [photos]);

  useEffect(() => {
    if (!open || ordered.length < 2) return;
    const chronological = ordered.map((o) => o.photo);
    const beforeCandidate = chronological.find((p) => p.tag === 'before') || chronological[0];
    const reversed = [...chronological].reverse();
    const afterCandidate =
      reversed.find((p) => p.id !== beforeCandidate.id && p.tag === 'after') ||
      reversed.find((p) => p.id !== beforeCandidate.id) ||
      chronological[chronological.length - 1];

    setLeftId(beforeCandidate.id);
    setRightId(afterCandidate.id);
    // Chỉ chọn lại khi mở modal hoặc khi số ảnh thay đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ordered.length]);

  const leftPhoto = photos.find((p) => p.id === leftId) || ordered[0]?.photo;
  const rightPhoto =
    photos.find((p) => p.id === rightId) ||
    ordered.find((o) => o.photo.id !== leftPhoto?.id)?.photo;

  // Không cho chọn cùng 1 ảnh ở 2 bên: nếu trùng thì hoán đổi
  const handleLeftChange = (id: string) => {
    if (id === rightId) setRightId(leftId);
    setLeftId(id);
  };
  const handleRightChange = (id: string) => {
    if (id === leftId) setLeftId(rightId);
    setRightId(id);
  };

  const renderSide = (photo: CustomerPhoto | undefined, side: 'before' | 'after') => {
    if (!photo) return <div />;
    const isBefore = side === 'before';
    return (
      <div className="space-y-1 min-w-0">
        <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-spa-border bg-spa-cream">
          <img
            src={photo.dataUrl}
            alt={isBefore ? 'Trước điều trị' : 'Sau điều trị'}
            className="w-full h-full object-cover"
          />
          <span
            className={`absolute top-2 left-2 px-2 py-0.5 rounded-lg text-white text-xs font-bold ${
              isBefore ? 'bg-amber-600/85' : 'bg-emerald-600/85'
            }`}
          >
            {isBefore ? 'TRƯỚC' : 'SAU'}
          </span>
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/65 text-white text-xs">
            {formatDateVN(photo.takenAt)}
          </span>
        </div>
        {photo.caption && (
          <p className="text-xs text-spa-muted text-center truncate">{photo.caption}</p>
        )}
      </div>
    );
  };

  return (
    <Modal open={open} onClose={onClose} title={`So sánh Trước – Sau • ${customerName}`}>
      {photos.length < 2 ? (
        <p className="text-sm text-spa-muted text-center py-6">
          Cần ít nhất 2 ảnh để so sánh Trước – Sau.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="space-y-3">
            <Field label="Ảnh Trước (trái)" htmlFor={`${uid}-left`}>
              <Select
                id={`${uid}-left`}
                value={leftPhoto?.id || ''}
                onChange={(e) => handleLeftChange(e.target.value)}
              >
                {ordered.map(({ photo, label }) => (
                  <option key={photo.id} value={photo.id} disabled={photo.id === rightPhoto?.id}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ảnh Sau (phải)" htmlFor={`${uid}-right`}>
              <Select
                id={`${uid}-right`}
                value={rightPhoto?.id || ''}
                onChange={(e) => handleRightChange(e.target.value)}
              >
                {ordered.map(({ photo, label }) => (
                  <option key={photo.id} value={photo.id} disabled={photo.id === leftPhoto?.id}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {renderSide(leftPhoto, 'before')}
            {renderSide(rightPhoto, 'after')}
          </div>
        </div>
      )}
    </Modal>
  );
}
