import test from 'node:test';
import assert from 'node:assert/strict';
import { openZaloWithMessage, zaloFeedback } from '../src/services/zaloService.ts';

test('thiếu số không mở liên kết hoặc sao chép', async () => {
  await assert.rejects(openZaloWithMessage('  - ','test'),/số điện thoại/);
});
test('phản hồi đúng khi từ chối clipboard và sao chép được, không xác nhận gửi', async () => {
  const urls=[];
  globalThis.window={open:url=>urls.push(url)};
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}});
  try {
    const denied=await openZaloWithMessage('090 123 4567','test');
    assert.equal(urls[0],'https://zalo.me/0901234567');
    assert.equal(denied,false);
    assert.match(zaloFeedback(denied),/Không sao chép/);
    navigator.clipboard.writeText=async()=>{};
    const copied=await openZaloWithMessage('0901234567','test');
    assert.equal(copied,true);
    assert.doesNotMatch(zaloFeedback(copied),/đã gửi|đã nhắc|đã mở/i);
  } finally { delete navigator.clipboard; delete globalThis.window; }
});
