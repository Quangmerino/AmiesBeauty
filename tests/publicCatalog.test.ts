import test from 'node:test';
import assert from 'node:assert/strict';
import { publicService,publicContact,publicProduct,catalogChanges } from '../src/utils/publicCatalog.ts';
test('chỉ xuất trường công khai, không đưa KTV và dữ liệu nội bộ lên web',()=>{
  assert.deepEqual(publicContact({spaName:'Demo',technicians:[{name:'private'}]}),{spaName:'Demo',spaAddress:''});
  assert.deepEqual(publicService({name:'A',defaultCycleDays:7,isPublished:true}),{name:'A',displayPriority:0});
  assert.deepEqual(publicProduct({name:'A',price:10,updatedAt:'yesterday'}),{name:'A',price:10,displayPriority:0});
});
test('bỏ qua thứ tự khóa, nhận diện thay đổi ưu đãi, mục mới và mục cần gỡ',()=>{
  const a=new Map([['same',{name:'test',offers:[{a:1,b:2}]}],['new',{price:3}],['changed',{offers:[1,2]}]]);
  const b=new Map([['same',{offers:[{b:2,a:1}],name:'test'}],['old',{price:1}],['changed',{offers:[2,1]}]]);
  assert.deepEqual(catalogChanges(a,b),['new','changed','old']);
});
