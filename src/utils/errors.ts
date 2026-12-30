export function getFriendlyErrorMessage(err: unknown): string {
  if (!err) return 'Đã có lỗi xảy ra, vui lòng thử lại.';

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : '';

  if (code.includes('permission-denied') || message.includes('Missing or insufficient permissions')) {
    return 'Không có quyền lưu dữ liệu (Firebase Rules). Hãy cập nhật & Publish lại Firestore Rules trên Firebase Console.';
  }
  if (code.includes('unauthenticated')) {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng xuất và đăng nhập lại.';
  }
  if (
    code.includes('unavailable') ||
    code.includes('network-request-failed') ||
    message.toLowerCase().includes('network')
  ) {
    return 'Mất kết nối mạng. Vui lòng kiểm tra Wi-Fi/4G và thử lại.';
  }
  if (code.includes('resource-exhausted')) {
    return 'Firebase báo hết tài nguyên. Hãy kiểm tra Firestore Usage trước khi thử lại.';
  }
  if (code.includes('invalid-argument')) {
    return 'Dữ liệu nhập vào chưa hợp lệ. Vui lòng kiểm tra lại các trường.';
  }

  return message || 'Đã có lỗi xảy ra, vui lòng thử lại.';
}
