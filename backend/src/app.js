import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import {User,Post,publicUser} from './models.js';
import {clean,emailValid,validatePost,validateProfile,MAX_COMMENT} from './validation.js';

const run = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
export function createApp({secret,clientOrigin,trustProxy=0}) {
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
  const app = express();
  if (trustProxy) app.set('trust proxy',trustProxy);
  app.use(helmet());
  const origins = (clientOrigin || 'http://localhost:5173').split(',').map(x=>x.trim());
  app.use(cors({origin:(origin,cb)=>cb(null,!origin || origins.includes(origin))}));
  app.use(express.json({limit:'3mb'}));
  app.get('/api/health',(_req,res)=>res.json({status:'ok'}));
  const authLimiter = rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Too many attempts. Try again later.'}});
  const writeLimiter = rateLimit({windowMs:60*1000,limit:100,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Too many updates. Try again shortly.'}});
  const session = user => ({user:publicUser(user),token:jwt.sign({sub:String(user._id)},secret,{expiresIn:'7d',algorithm:'HS256'})});
  const auth = run(async(req,res,next)=>{
    const header = req.get('Authorization') || '';
    if (!header.startsWith('Bearer ')) return res.status(401).json({error:'Please log in first.'});
    let subject;
    try {subject=jwt.verify(header.slice(7),secret,{algorithms:['HS256']}).sub;} catch {return res.status(401).json({error:'Session expired. Please log in again.'});}
    if (!mongoose.isValidObjectId(subject)) return res.status(401).json({error:'Invalid session.'});
    const user = await User.findById(subject);
    if (!user) return res.status(401).json({error:'Account unavailable.'});
    req.user=user; next();
  });
  app.post('/api/auth/signup',authLimiter,run(async(req,res)=>{
    const username=clean(req.body.username),email=clean(req.body.email).toLowerCase(),password=req.body.password;
    if (username.length<2 || username.length>40) return res.status(400).json({error:'Use a username between 2 and 40 characters.'});
    if (!emailValid(email)) return res.status(400).json({error:'Enter a valid email address.'});
    if (typeof password !== 'string' || password.length<8 || Buffer.byteLength(password,'utf8')>72) return res.status(400).json({error:'Password must be at least 8 characters and no more than 72 bytes.'});
    const passwordHash=await bcrypt.hash(password,12);
    const user=await User.create({username,email,passwordHash});
    res.status(201).json(session(user));
  }));
  app.post('/api/auth/login',authLimiter,run(async(req,res)=>{
    const email=clean(req.body.email).toLowerCase(),password=req.body.password;
    if (!emailValid(email) || typeof password!=='string' || Buffer.byteLength(password,'utf8')>72) return res.status(401).json({error:'Invalid email or password.'});
    const user=await User.findOne({email}).select('+passwordHash');
    if (!user || !await bcrypt.compare(password,user.passwordHash)) return res.status(401).json({error:'Invalid email or password.'});
    res.json(session(user));
  }));
  app.get('/api/auth/me',auth,(req,res)=>res.json({user:publicUser(req.user)}));
  const validUserId=(req,res,next)=>mongoose.isValidObjectId(req.params.id)?next():res.status(400).json({error:'Invalid user ID.'});
  app.get('/api/users/:id',validUserId,run(async(req,res)=>{
    const user=await User.findById(req.params.id).select('_id username bio profileImage createdAt');
    if (!user) return res.status(404).json({error:'User not found.'});
    const [stats]=await Post.aggregate([
      {$match:{userId:user._id}},
      {$group:{_id:null,posts:{$sum:1},likes:{$sum:{$size:'$likes'}},comments:{$sum:{$size:'$comments'}}}}
    ]);
    res.json({user:publicUser(user),stats:{posts:stats?.posts || 0,likes:stats?.likes || 0,comments:stats?.comments || 0}});
  }));
  app.get('/api/users/:id/posts',validUserId,run(async(req,res)=>{
    if (!await User.exists({_id:req.params.id})) return res.status(404).json({error:'User not found.'});
    const posts=await Post.find({userId:req.params.id}).sort({createdAt:-1,_id:-1}).lean();
    res.json({posts});
  }));
  app.put('/api/users/me',auth,writeLimiter,run(async(req,res)=>{
    const update=validateProfile(req.body);
    if (update.error) return res.status(400).json(update);
    const user=await User.findByIdAndUpdate(req.user._id,{$set:update},{new:true,runValidators:true});
    if (!user) return res.status(404).json({error:'Account unavailable.'});
    if (update.username !== undefined || update.profileImage !== undefined) {
      const identityUpdate={};
      if (update.username !== undefined) identityUpdate.username=update.username;
      if (update.profileImage !== undefined) identityUpdate.profileImage=update.profileImage;
      const id=req.user._id;
      const refreshIdentity=(value)=>({$map:{
        input:{$ifNull:[value,[]]},
        as:'identity',
        in:{$cond:[
          {$eq:['$$identity.userId',id]},
          {$mergeObjects:['$$identity',Object.fromEntries(Object.entries(identityUpdate).map(([key,value])=>[key,{$literal:value}]))]},
          '$$identity'
        ]}
      }});
      await Post.updateMany(
        {$or:[{userId:id},{'likes.userId':id},{'comments.userId':id}]},
        [{$set:{
          username:{$cond:[{$eq:['$userId',id]},{$literal:user.username},'$username']},
          profileImage:{$cond:[{$eq:['$userId',id]},{$literal:user.profileImage},'$profileImage']},
          likes:refreshIdentity('$likes'),
          comments:refreshIdentity('$comments')
        }}]
      );
    }
    res.json({user:publicUser(user)});
  }));
  app.get('/api/posts',run(async(req,res)=>{
    const sort = ['latest','liked','commented'].includes(req.query.sort) ? req.query.sort : 'latest';
    const page= Math.max(1, Math.min(100000, Number.parseInt(req.query.page,10)||1));
    const limit=10;
    const order=sort==='liked'?{likeCount:-1,createdAt:-1,_id:-1}:sort==='commented'?{commentCount:-1,createdAt:-1,_id:-1}:{createdAt:-1,_id:-1};
    const posts=await Post.aggregate([
      {$addFields:{likeCount:{$size:'$likes'},commentCount:{$size:'$comments'}}},
      {$sort:order},{$skip:(page-1)*limit},{$limit:limit+1}
    ]).allowDiskUse(true);
    res.json({posts:posts.slice(0,limit),hasMore:posts.length>limit});
  }));
  const author=req=>({userId:req.user._id,username:req.user.username,profileImage:req.user.profileImage || ''});
  const validId=(req,res,next)=>mongoose.isValidObjectId(req.params.id)?next():res.status(400).json({error:'Invalid post ID.'});
  app.post('/api/posts',auth,writeLimiter,run(async(req,res)=>{
    const data=validatePost(req.body);
    if (data.error) return res.status(400).json(data);
    const post=await Post.create({...data,...author(req)});
    res.status(201).json({post});
  }));
  app.delete('/api/posts/:id',auth,writeLimiter,validId,run(async(req,res)=>{
    const post=await Post.findOneAndDelete({_id:req.params.id,userId:req.user._id});
    if (!post) {
      if (await Post.exists({_id:req.params.id})) return res.status(403).json({error:'You can only delete your own posts.'});
      return res.status(404).json({error:'Post not found.'});
    }
    res.json({success:true,id:req.params.id});
  }));
  // Single atomic pipeline: concurrent requests cannot create duplicate likes.
  app.put('/api/posts/:id/like',auth,writeLimiter,validId,run(async(req,res)=>{
    const identity=author(req);
    const post=await Post.findOneAndUpdate({_id:req.params.id},[{$set:{
      likes:{$cond:[
        {$in:[identity.userId,'$likes.userId']},
        {$filter:{input:'$likes',as:'like',cond:{$ne:['$$like.userId',identity.userId]}}},
        {$concatArrays:['$likes',[{$literal:identity}]]}
      ]},updatedAt:'$$NOW'
    }}],{new:true});
    if (!post) return res.status(404).json({error:'Post not found.'});
    res.json({post});
  }));
  app.post('/api/posts/:id/comment',auth,writeLimiter,validId,run(async(req,res)=>{
    const text=clean(req.body.text);
    if (!text || text.length>MAX_COMMENT) return res.status(400).json({error:'Enter between 1 and 500 characters.'});
    const post=await Post.findOneAndUpdate({_id:req.params.id},{$push:{comments:{...author(req),text,createdAt:new Date()}}},{new:true,runValidators:true});
    if (!post) return res.status(404).json({error:'Post not found.'});
    res.status(201).json({post});
  }));
  app.use((_req,res)=>res.status(404).json({error:'Endpoint not found.'}));
  app.use((err,_req,res,_next)=>{
    if (err.code===11000) return res.status(409).json({error:'An account already exists with that email.'});
    if (err.type==='entity.too.large') return res.status(413).json({error:'Image or request is too large.'});
    if (err.status===400 || err.name==='ValidationError') return res.status(400).json({error:'Invalid request data.'});
    console.error(err);
    res.status(500).json({error:'Something went wrong. Please try again.'});
  });
  return app;
}
