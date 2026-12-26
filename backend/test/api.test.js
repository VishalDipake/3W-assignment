import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import mongoose from 'mongoose';
import {createApp} from '../src/app.js';
import {User,Post} from '../src/models.js';

test('HTTP errors, health and authentication guard',async()=>{
  const server=createApp({secret:'test-secret-at-least-32-characters-long'}).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  try{
    const root='http://127.0.0.1:'+server.address().port+'/api';
    assert.equal((await fetch(root+'/health')).status,200);
    assert.equal((await fetch(root+'/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401);
    assert.equal((await fetch(root+'/auth/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,400);
    assert.equal((await fetch(root+'/users/not-an-id')).status,400);
    assert.equal((await fetch(root+'/users/me',{method:'PUT'})).status,401);
    assert.equal((await fetch(root+'/posts/507f1f77bcf86cd799439011',{method:'DELETE'})).status,401);
    assert.equal((await fetch(root+'/missing')).status,404);
  }finally{await new Promise(r=>server.close(r));}
});
test('full persistent flow with real MongoDB',{skip:!process.env.MONGO_TEST_URI},async()=>{
  const dbName='gather_test_'+randomUUID().replaceAll('-','');
  await mongoose.connect(process.env.MONGO_TEST_URI,{dbName});
  let server;
  try{
    await Promise.all([User.init(),Post.init()]);
    server=createApp({secret:'test-secret-at-least-32-characters-long'}).listen(0,'127.0.0.1');
    await new Promise(r=>server.once('listening',r));
    const root='http://127.0.0.1:'+server.address().port+'/api';
    async function request(path,method='GET',body,token,status=200){
      const response=await fetch(root+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
      const json=await response.json();assert.equal(response.status,status,JSON.stringify(json));return json;
    }
    const credentials={username:'Asha',email:'asha@example.com',password:'password123'};
    const a=await request('/auth/signup','POST',credentials,null,201);
    const b=await request('/auth/signup','POST',{username:'Ravi',email:'ravi@example.com',password:'password123'},null,201);
    assert.ok(a.token);assert.equal(a.user.passwordHash,undefined);assert.equal(a.user.email,undefined);
    assert.notEqual((await User.findById(a.user.id).select('+passwordHash')).passwordHash,credentials.password);
    await request('/auth/signup','POST',credentials,null,409);
    await request('/auth/login','POST',{email:credentials.email,password:'wrong'},null,401);
    const login=await request('/auth/login','POST',credentials);
    assert.equal(login.user.id,a.user.id);
    assert.equal((await request('/auth/me','GET',null,a.token)).user.username,'Asha');
    await request('/posts','POST',{},a.token,400);
    const p=(await request('/posts','POST',{text:'Hello from Asha'},a.token,201)).post;
    const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLXYAAAAASUVORK5CYII=';
    const image=(await request('/posts','POST',{image:png},b.token,201)).post;
    assert.equal(image.text,'');
    const bPost=(await request('/posts','POST',{image:png,text:'Both fields'},b.token,201)).post;
    assert.equal((await request('/posts')).posts.length,3);
    const like='/posts/'+p._id+'/like';
    assert.equal((await request(like,'PUT',null,b.token)).post.likes[0].username,'Ravi');
    assert.equal((await request(like,'PUT',null,b.token)).post.likes.length,0);
    await request(like,'PUT',null,b.token);
    const comments='/posts/'+p._id+'/comment';
    await request(comments,'POST',{text:'  '},b.token,400);
    assert.equal((await request(comments,'POST',{text:'Nice post!'},b.token,201)).post.comments[0].username,'Ravi');
    assert.equal((await request('/posts?sort=liked')).posts[0]._id,p._id);
    assert.equal((await request('/posts?sort=commented')).posts[0]._id,p._id);
    const bPostLike='/posts/'+bPost._id+'/like';
    await request(bPostLike,'PUT',null,a.token);
    await request('/posts/'+bPost._id+'/comment','POST',{text:'Hello from Asha'},a.token,201);
    const stored=await Post.findById(p._id);assert.equal(stored.likes.length,1);assert.equal(stored.comments.length,1);
    const profile=(await request('/users/'+a.user.id)).user;
    assert.equal(profile.username,'Asha');assert.equal(profile.email,undefined);assert.equal(profile.passwordHash,undefined);
    assert.deepEqual((await request('/users/'+a.user.id)).stats,{posts:1,likes:1,comments:1});
    assert.equal((await request('/users/'+a.user.id+'/posts')).posts[0]._id,p._id);
    await request('/posts/'+p._id,'DELETE',null,b.token,403);
    assert.ok(await Post.exists({_id:p._id}));
    await request('/users/me','PUT',{username:'Asha New',bio:'Hello community',profileImage:png},a.token);
    const updatedProfile=await request('/users/'+a.user.id);
    assert.equal(updatedProfile.user.username,'Asha New');assert.equal(updatedProfile.user.bio,'Hello community');
    assert.equal(updatedProfile.user.profileImage,png);assert.equal(updatedProfile.user.email,undefined);
    const refreshedFeed=await request('/posts');
    assert.equal(refreshedFeed.posts.find(post=>post._id===p._id).username,'Asha New');
    const interactions=refreshedFeed.posts.find(post=>post._id===bPost._id);
    assert.equal(interactions.likes[0].username,'Asha New');assert.equal(interactions.likes[0].profileImage,png);
    assert.equal(interactions.comments[0].username,'Asha New');assert.equal(interactions.comments[0].profileImage,png);
    await request('/posts/'+p._id,'DELETE',null,a.token);
    assert.equal(await Post.exists({_id:p._id}),null);
    assert.equal((await request('/users/'+a.user.id+'/posts')).posts.length,0);
    assert.deepEqual((await request('/users/'+a.user.id)).stats,{posts:0,likes:0,comments:0});
    assert.deepEqual((await mongoose.connection.db.listCollections().toArray()).map(x=>x.name).sort(),['posts','users']);
  }finally{if(server)await new Promise(r=>server.close(r));await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
