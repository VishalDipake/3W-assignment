import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePost,validateProfile,validImage,emailValid,MAX_IMAGE_BYTES} from '../src/validation.js';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLXYAAAAASUVORK5CYII=';
test('text only, image only, both',()=>{
  assert.deepEqual(validatePost({text:' hi '}),{text:'hi',image:''});
  assert.deepEqual(validatePost({image:png}),{text:'',image:png});
  assert.deepEqual(validatePost({text:'photo',image:png}),{text:'photo',image:png});
});
test('empty and oversized posts rejected',()=>{
  assert.ok(validatePost({text:'  '}).error);
  assert.ok(validatePost({text:'x'.repeat(2001)}).error);
  assert.ok(validatePost({text:42}).error);
});
test('image validates MIME, base64, signature and size',()=>{
  assert.equal(validImage(png),true);
  for(const invalid of ['https://example.com/photo.jpg','data:image/svg+xml;base64,AAAA','data:image/png;base64,AAAA','data:image/png;base64,@@@',png+'=']) assert.equal(validImage(invalid),false);
  const oversized=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(MAX_IMAGE_BYTES)]).toString('base64');
  assert.equal(validImage('data:image/png;base64,'+oversized),false);
});
test('email validation',()=>{
  assert.equal(emailValid('user@example.com'),true);
  assert.equal(emailValid('invalid'),false);
  assert.equal(emailValid('user @example.com'),false);
});
test('profile updates allow only valid public profile fields',()=>{
  assert.deepEqual(validateProfile({username:'  Asha  ',bio:' hello ',profileImage:''}),{username:'Asha',bio:'hello',profileImage:''});
  assert.ok(validateProfile({username:'x'}).error);
  assert.ok(validateProfile({bio:'x'.repeat(501)}).error);
  assert.ok(validateProfile({profileImage:'https://example.com/avatar.png'}).error);
  assert.ok(validateProfile({email:'private@example.com'}).error);
});
