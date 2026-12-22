/**
 * Loại bỏ đệ quy toàn bộ trường có giá trị `undefined` trong plain object / array
 * trước khi ghi lên Firestore (Firestore SDK sẽ ném lỗi nếu có `undefined` ở cấp lồng nhau).
 * Giữ nguyên các đối tượng đặc biệt không phải plain object (VD: Firestore FieldValue / Date).
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }

  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    const isPlainObject = proto === Object.prototype || proto === null;
    if (!isPlainObject) {
      return value;
    }

    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }

  return value;
}

/**
 * Helper chuẩn hóa object trước khi gọi setDoc / batch.set trên Firestore.
 */
export function stripUndefined<T extends object>(obj: T): Record<string, unknown> {
  return stripUndefinedDeep(obj) as unknown as Record<string, unknown>;
}
