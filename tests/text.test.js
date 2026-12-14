import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS } from '../src/data/toolsCatalog.js';
import { supportsAction, transform } from '../src/utils/textActions.js';
const cases = {
  camelcase:'httpServer',pascalcase:'HttpServer','constant-case':'HTTP_SERVER',
  'snake-case':'http_server','kebab-case':'http-server','slug-generator':'http-server',
  'path-case':'http/server','dot-case':'http.server',lowercase:'httpserver',uppercase:'HTTPSERVER',
  'title-case':'Httpserver','sentence-case':'HTTPServer',
};
for (const [id,expected] of Object.entries(cases)) {
  test(id,()=>assert.equal(transform(id,'HTTPServer'),expected));
}
test('all routes process sample input',()=>{
  const tools = TOOLS.filter(t=>supportsAction(t.id));
  assert.equal(tools.length,28);
  for (const t of tools) assert.equal(typeof transform(t.id,'abc\nabc'),'string');
});
test('line order and newlines',()=>{
  assert.equal(transform('sort-lines','b10\r\nb2\r\n'),'b2\nb10\n');
  assert.equal(transform('reverse-lines','a\nb\n'),'b\na\n');
  assert.equal(transform('remove-duplicate-lines','a\nb\na'),'a\nb');
  assert.equal(transform('remove-empty-lines',' \n\n'),'');
});
test('literal replacement and Unicode',()=>{
  assert.equal(transform('find-replace','..',{find:'.',replacement:'$&'}),'$&$&');
  assert.equal(transform('extract-hashtags','#भारत #भारत'),'#भारत');
  assert.equal(transform('extract-mentions','a@example.com @user'),'@user');
  assert.equal(transform('extract-numbers','-3.5 9'),'-3.5\n9');
});
