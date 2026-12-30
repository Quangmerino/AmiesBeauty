import {
  getDoc as fetchOne, getDocFromServer, getDocs as fetchMany, getDocsFromServer as fetchServer,
  limit, query, startAfter,
  type DocumentReference, type Query, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { availableReads, reserveReads, charge, ensureBudget, limits, usage } from '../../utils/sparkBudget.ts';

const encoder = new TextEncoder();

function recordBytes(bytes: number) {
  // Dữ liệu đã được nhận. Lưu cả khi trang cuối chạm ngưỡng.
  const available = Math.max(0, limits.bytes - usage().bytes);
  charge({ bytes: Math.min(available, bytes) });
}

export async function getDoc(ref: DocumentReference, server = false) {
  charge({ reads: 1, bytes: 1 });
  const snap = await (server ? getDocFromServer(ref) : fetchOne(ref));
  recordBytes(encoder.encode(JSON.stringify(snap.data() ?? {})).length);
  return snap;
}

// Không trả danh sách bị cắt khi hết ngân sách giữa truy vấn.
async function readAll(source: Query, server: boolean, max = Infinity) {
  const docs: QueryDocumentSnapshot[] = [];
  while (docs.length < max) {
    const current = ensureBudget({ reads: 1, bytes: 1 });
    const remaining = availableReads();
    const byteRoom = Math.max(1, Math.floor((limits.bytes - current.bytes) / 1024 ** 2));
    const count = Math.min(250, max - docs.length, remaining, byteRoom);
    const cursor = docs[docs.length - 1];
    const page = cursor ? query(source, startAfter(cursor), limit(count)) : query(source, limit(count));
    const release = reserveReads(count);
    let snap;
    try {
      snap = await (server ? fetchServer(page) : fetchMany(page));
    } finally {
      release();
    }
    charge({ reads: Math.max(1, snap.size) });
    recordBytes(snap.docs.reduce((sum, d) => sum + encoder.encode(JSON.stringify(d.data())).length, 0));
    docs.push(...snap.docs);
    if (snap.size < count) break;
  }
  return { docs, empty: docs.length === 0 };
}

export const getDocs = (source: Query, max?: number) => readAll(source, false, max);
export const getDocsFromServer = (source: Query, max?: number) => readAll(source, true, max);
