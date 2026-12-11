import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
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
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');

  useEffect(() => {
    if (!open || photos.length < 2) return;
    const chronological = [...photos].sort((a, b) => a.takenAt.localeCompare(b.takenAt));
    const beforeCandidate =
      chronological.find((p) => p.tag === 'before') || chronological[0];
    const afterCandidate =
      [...chronological].reverse().find((p) => p.id !== beforeCandidate.id && p.tag === 'after') ||
      [...chronological].reverse().find((p) => p.id !== beforeCandidate.id) ||
      chronological[chronological.length - 1];

    setLeftId(beforeCandidate.id);
    setRightId(afterCandidate.id);
  }, [open, photos]);

  const leftPhoto = photos.find((p) => p.id === leftId) || photos[0];
  const rightPhoto = photos.find((p) => p.id === rightId) || photos[1];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`So sánh Trước – Sau • ${customerName}`}
    >
      {photos.length < 2 ? (
        <p className="text-xs text-spa-muted text-center py-6">
          Cần ít nhất 2 ảnh tình trạng da để so sánh Trước – Sau.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-amber-700 mb-1">
                Ảnh Trước (Trái)
              </label>
              <select
                value={leftId}
                onChange={(e) => setLeftId(e.target.value)}
                className="w-full px-2 py-1.5 rounded-xl border border-spa-border bg-white text-xs"
              >
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatDateVN(p.takenAt)}{' '}
                    {p.tag ? `(${PHOTO_TAG_LABELS[p.tag]})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-emerald-700 mb-1">
                Ảnh Sau (Phải)
              </label>
              <select
                value={rightId}
                onChange={(e) => setRightId(e.target.value)}
                className="w-full px-2 py-1.5 rounded-xl border border-spa-border bg-white text-xs"
              >
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatDateVN(p.takenAt)}{' '}
                    {p.tag ? `(${PHOTO_TAG_LABELS[p.tag]})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {leftPhoto && (
              <div className="space-y-1">
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-spa-border bg-spa-cream">
                  <img
                    src={leftPhoto.dataUrl}
                    alt="Trước điều trị"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-amber-600/85 text-white text-[10px] font-bold">
                    TRƯỚC
                  </span>
                  <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px]">
                    {formatDateVN(leftPhoto.takenAt)}
                  </span>
                </div>
                {leftPhoto.caption && (
                  <p className="text-[11px] text-spa-muted text-center truncate">
                    {leftPhoto.caption}
                  </p>
                )}
              </div>
            )}

            {rightPhoto && (
              <div className="space-y-1">
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-spa-border bg-spa-cream">
                  <img
                    src={rightPhoto.dataUrl}
                    alt="Sau điều trị"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-emerald-600/85 text-white text-[10px] font-bold">
                    SAU
                  </span>
                  <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px]">
                    {formatDateVN(rightPhoto.takenAt)}
                  </span>
                </div>
                {rightPhoto.caption && (
                  <p className="text-[11px] text-spa-muted text-center truncate">
                    {rightPhoto.caption}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
