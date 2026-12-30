import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalizeNews } from '../src/utils/news.ts';

test('ID duy nhất kể cả khi đọc bản tin cũ, lưu đúng một bài sau reload', () => {
  const rows = JSON.parse(readFileSync('public/data/news.json','utf8')).articles;
  const items = normalizeNews(rows.map(a => ({...a,id:'legacy'})));
  assert.ok(items.length > 1);
  assert.deepEqual(items,rows);
  const saved = JSON.parse(JSON.stringify([items[0].id]));
  assert.deepEqual(items.filter(item => saved.includes(item.id)),[items[0]]);
});
test('giữ query khác nhau, loại URL trùng fragment và URL không hợp lệ', () => {
  const rows = ['https://example.org/a?q=1','https://example.org/a?q=2','https://example.org/a?q=1#x','bad','data:text/plain,bad'];
  assert.equal(normalizeNews(rows.map(url=>({url,title:'Bài'}))).length,2);
  assert.deepEqual(normalizeNews(null),[]);
});
test('RSS một nguồn lỗi vẫn tạo ID riêng, tất cả lỗi giữ file tốt', async t => {
  const root=mkdtempSync(join(tmpdir(),'amies-rss-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,'scripts'));
  const script=join(root,'scripts/fetch-news.mjs');
  copyFileSync('scripts/fetch-news.mjs',script);
  let online=true;
  t.mock.method(console,'warn',()=>{});
  t.mock.method(globalThis,'fetch',async url=>{
    if (!online || !url.includes('suckhoedoisong')) throw Error('offline');
    return new Response([1,2].map(i=>'<item><title>Bài '+i+'</title><link>https://example.org/story/'+i+'</link></item>').join(''));
  });
  const file=join(root,'public/data/news.json');
  const done = n => import(pathToFileURL(script).href+'?v='+n);
  await done(1);
  const raw=readFileSync(file,'utf8');
  const items=JSON.parse(raw).articles;
  assert.equal(items.length,2);
  assert.deepEqual(items,normalizeNews(items));
  online=false;
  await done(2);
  assert.equal(readFileSync(file,'utf8'),raw);
});
