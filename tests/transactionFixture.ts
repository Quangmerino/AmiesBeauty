import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import assert from 'node:assert/strict';

// Chỉ tạo DocumentReference. Không gọi mạng hay dùng cấu hình Firebase của app.
export const db = getFirestore(initializeApp({ projectId: 'demo-v11' }));
export function fixture(seed: Record<string, object>) {
  const docs = new Map(Object.entries(structuredClone(seed)));
  let revision = 0;
  async function run<T>(fn: (tx: any) => Promise<T>) {
    // Mô phỏng đọc cùng snapshot và chạy lại callback nếu giao dịch khác ghi trước.
    for (let i = 0; i < 5; i++) {
      const start = revision;
      const next = new Map(docs);
      let writing = false;
      const result = await fn({
        async get({path}) {
          assert.equal(writing, false, 'Firestore cần đọc xong trước khi ghi');
          return { exists: () => next.has(path), data: () => next.get(path) };
        },
        update({path}, fields) {
          writing = true;
          assert.ok(next.has(path));
          next.set(path, { ...next.get(path), ...fields });
        },
        set({path}, data) { writing = true; next.set(path, data); },
        delete({path}) { writing = true; next.delete(path); },
      });
      if (start !== revision) continue;
      docs.clear();
      for (const [path, value] of next) docs.set(path, value);
      revision++;
      return result;
    }
    throw new Error('Quá nhiều lần thử lại');
  }
  return { docs, run };
}
