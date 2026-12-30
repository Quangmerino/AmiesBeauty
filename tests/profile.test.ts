import test from 'node:test';
import assert from 'node:assert/strict';
import { profileChanges } from '../src/utils/customerWrites.ts';

const old={id:'c',fullName:'Test',allergies:'A',lastVisitDate:'2026-11-20',skinConditions:['tag'],updatedAt:'1'};
test('chỉ sửa trường thay đổi và cho phép xóa dị ứng, không đụng ảnh hay ngày ghé',()=>{
  const next={...old,updatedAt:'2',skinPhotos:[],lastVisitDate:'2026-11-19',allergies:undefined,skinConditions:['tag']};
  assert.deepEqual(profileChanges(old,next),{updatedAt:'2',allergies:undefined});
});
test('không thay đổi hồ sơ thì không ghi',()=>{
  assert.deepEqual(profileChanges(old,{...old,updatedAt:'2'}),{});
});
