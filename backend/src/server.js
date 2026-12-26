import 'dotenv/config';
import mongoose from 'mongoose';
import {createApp} from './app.js';
import {User,Post} from './models.js';
const {MONGODB_URI,JWT_SECRET,CLIENT_ORIGIN,PORT=5000,TRUST_PROXY='0'}=process.env;
try {
  if (!MONGODB_URI) throw new Error('Set MONGODB_URI in .env.');
  const app=createApp({secret:JWT_SECRET,clientOrigin:CLIENT_ORIGIN,trustProxy:Number(TRUST_PROXY)});
  await mongoose.connect(MONGODB_URI);
  await Promise.all([User.init(),Post.init()]);
  const server=app.listen(PORT,'0.0.0.0',()=>console.log('API listening on port '+PORT));
  for(const signal of ['SIGTERM','SIGINT']) process.on(signal,()=>server.close(async()=>{await mongoose.disconnect();process.exit(0);}));
} catch(error) {console.error(error.message);process.exit(1);}
