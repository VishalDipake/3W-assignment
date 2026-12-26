import mongoose from 'mongoose';
const {Schema, model} = mongoose;
const identity = {userId:{type:Schema.Types.ObjectId, required:true}, username:{type:String,required:true}, profileImage:{type:String,default:''}};
const userSchema = new Schema({
  username:{type:String,required:true,trim:true,maxlength:40},
  email:{type:String,required:true,unique:true,lowercase:true,trim:true},
  passwordHash:{type:String,required:true,select:false},
  bio:{type:String,default:'',maxlength:500},
  profileImage:{type:String,default:''}
},{timestamps:true,collection:'users'});
const likeSchema = new Schema(identity,{_id:false});
const commentSchema = new Schema({...identity,text:{type:String,required:true,maxlength:500},createdAt:{type:Date,default:Date.now}});
const postSchema = new Schema({
  ...identity,
  text:{type:String,default:'',maxlength:2000},
  image:{type:String,default:''},
  likes:{type:[likeSchema],default:[]},
  comments:{type:[commentSchema],default:[]}
},{timestamps:true,collection:'posts'});
postSchema.index({createdAt:-1,_id:-1});
export const User = model('User',userSchema);
export const Post = model('Post',postSchema);
export function publicUser(user) {
  return {
    id:String(user._id),
    username:user.username,
    bio:user.bio || '',
    profileImage:user.profileImage || '',
    createdAt:user.createdAt
  };
}
