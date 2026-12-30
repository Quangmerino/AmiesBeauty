/**
 * Nén ảnh trước khi lưu lên Firestore (lưu dạng base64 trong document, giới hạn 1MB/doc).
 * - Giới hạn CẢ chiều rộng lẫn chiều cao (ảnh chụp màn hình dài cũng được thu nhỏ)
 * - Nền trắng cho ảnh PNG trong suốt (tránh bị đen khi chuyển sang JPEG)
 * - Tự giảm chất lượng tới khi ảnh < 350 KB; báo lỗi rõ ràng nếu không đọc được ảnh
 */
const MAX_DATA_URL_LENGTH = 350_000;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          'Không đọc được ảnh này. Hãy chọn ảnh JPG/PNG hoặc chụp lại bằng camera (định dạng HEIC có thể chưa được hỗ trợ trên máy tính).'
        )
      );
    img.src = src;
  });
}

export async function compressImageFile(
  file: File,
  maxSize = 1080,
  quality = 0.8
): Promise<string> {
  if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) {
    throw new Error('File được chọn không phải hình ảnh.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const scale = Math.min(1, maxSize / img.width, maxSize / img.height);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    let q = quality;
    let dataUrl = canvas.toDataURL('image/jpeg', q);
    while (dataUrl.length > MAX_DATA_URL_LENGTH && q > 0.55) {
      q = Math.max(0.55, q - 0.1);
      dataUrl = canvas.toDataURL('image/jpeg', q);
    }
    // Ưu tiên giữ chất lượng JPEG, chỉ giảm kích thước nếu ảnh còn quá nặng.
    while (dataUrl.length > MAX_DATA_URL_LENGTH && Math.max(canvas.width, canvas.height) > 720) {
      canvas.width = Math.max(1, Math.round(canvas.width * 0.85));
      canvas.height = Math.max(1, Math.round(canvas.height * 0.85));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      dataUrl = canvas.toDataURL('image/jpeg', q);
    }
    if (dataUrl.length < 100) {
      throw new Error('Ảnh quá lớn để xử lý trên thiết bị này. Hãy chọn ảnh khác.');
    }
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      throw new Error('Ảnh vẫn quá nặng sau khi nén. Hãy chọn ảnh nhỏ hơn.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
