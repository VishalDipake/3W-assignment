import React,{useEffect,useRef,useState} from 'react';
import {Link,useMatch} from 'react-router-dom';
import {ArrowDown,ArrowRight,Check,ChevronDown,Heart,ImagePlus,LogIn,LogOut,MessageCircle,MoreVertical,Plus,RefreshCw,Send,Users,X} from 'lucide-react';
import {api} from './api.js';

const FILTERS=[['latest','All posts'],['liked','Most liked'],['commented','Most commented']];
const initials=name=>name?.trim().split(/\s+/).slice(0,2).map(x=>x[0].toUpperCase()).join('')||'?';
function Avatar({name,image='',size='normal'}){
  const colors=['violet','blue','teal','rose','gold'];
  const color=colors[[...(name||'')].reduce((a,c)=>a+c.charCodeAt(0),0)%colors.length];
  return <span className={'avatar '+color+' '+size} aria-hidden="true">{image?<img src={image} alt=""/>:initials(name)}</span>;
}
function relative(date){
  const seconds=Math.max(0,Math.floor((Date.now()-new Date(date))/1000));
  if(seconds<60)return 'Just now';
  if(seconds<3600)return Math.floor(seconds/60)+'m ago';
  if(seconds<86400)return Math.floor(seconds/3600)+'h ago';
  if(seconds<604800)return Math.floor(seconds/86400)+'d ago';
  return new Date(date).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
}
function readImage(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))return Promise.reject(new Error('Select a JPEG, PNG or WebP image.'));
  if(file.size>2*1024*1024)return Promise.reject(new Error('Choose an image under 2 MB.'));
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not read image.'));reader.readAsDataURL(file);});
}
function Composer({user,token,onAuth,onPost,onError}){
  const [text,setText]=useState(''),[image,setImage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const file=useRef(null),compose=useRef(null);
  async function select(e){
    const selected=e.target.files?.[0];e.target.value='';if(!selected)return;
    try{setError('');setImage(await readImage(selected));}catch(err){setError(err.message);}
  }
  async function submit(e){
    e.preventDefault();if(!user){onAuth('login');return;}
    if(!text.trim()&&!image)return;
    try{setBusy(true);setError('');const data=await api('/posts',{method:'POST',token,body:{text,image}});setText('');setImage('');onPost(data.post);}
    catch(err){setError(err.message);onError(err);}finally{setBusy(false);}
  }
  return <form id="compose" className="panel composer" onSubmit={submit}>
    <div className="panel-title"><div><h2>Create post</h2><p>Share something with the community.</p></div><Avatar name={user?.username||'Guest'}/></div>
    <textarea ref={compose} maxLength={2000} value={text} onChange={e=>setText(e.target.value)} placeholder="What's on your mind?" aria-label="Post text" rows={3}/>
    {image&&<div className="image-preview"><img src={image} alt="Selected post attachment"/><button className="icon-button remove" type="button" onClick={()=>setImage('')} aria-label="Remove image"><X size={18}/></button></div>}
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="composer-tools"><div className="composer-left"><input type="file" accept="image/jpeg,image/png,image/webp" ref={file} onChange={select} hidden/><button className="photo-button" type="button" onClick={()=>user?file.current.click():onAuth('login')}><ImagePlus size={21}/> <span>Photo</span></button><span className="counter">{text.length}/2000</span></div>
      <button className="primary" type="submit" disabled={busy||!!user&&(!text.trim()&&!image)}><Send size={17}/>{busy?'Posting…':user?'Post':'Sign in to post'}</button>
    </div>
  </form>;
}
function AuthDialog({mode,setMode,onClose,onSuccess}){
  const [name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const dialog=useRef(null);
  useEffect(()=>{dialog.current?.showModal();const el=dialog.current;return()=>el?.close();},[]);
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');
    try{const data=await api('/auth/'+mode,{method:'POST',body:{username:name,email,password}});onSuccess(data);}
    catch(err){setError(err.message);}finally{setBusy(false);}
  }
  const signup=mode==='signup';
  return <dialog aria-labelledby="auth-title" className="auth-dialog" ref={dialog} onCancel={onClose} onClick={e=>{if(e.target===dialog.current)onClose();}}>
    <div className="dialog-inner"><button type="button" className="icon-button close-dialog" aria-label="Close dialog" onClick={onClose}><X/></button>
      <span className="brand-mark"><Users size={24}/></span><h2 id="auth-title">{signup?'Join Gather':'Welcome back'}</h2><p>{signup?'Create your account and start sharing.':'Sign in to post, like and comment.'}</p>
      <form onSubmit={submit}>
        {signup&&<label>Username<input autoComplete="nickname" value={name} minLength={2} maxLength={40} required onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>}
        <label>Email<input type="email" autoComplete="email" value={email} required onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
        <label>Password<input type="password" autoComplete={signup?'new-password':'current-password'} value={password} minLength={signup?8:1} required onChange={e=>setPassword(e.target.value)} placeholder={signup?'At least 8 characters':'Your password'}/></label>
        {error&&<p className="error" role="alert">{error}</p>}
        <button className="primary full" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Log in'}<ArrowRight size={18}/></button>
      </form>
      <p className="auth-switch">{signup?'Already have an account?':'New here?'} <button onClick={()=>{setError('');setMode(signup?'login':'signup');}}>{signup?'Log in':'Sign up'}</button></p>
    </div>
  </dialog>;
}
function PostCard({post,user,token,onAuth,update,onError,onDeleted}){
  const [open,setOpen]=useState(false),[showLikes,setShowLikes]=useState(false),[comment,setComment]=useState(''),[pending,setPending]=useState(false),[error,setError]=useState(''),[menuOpen,setMenuOpen]=useState(false);
  const likes=post.likes||[],comments=post.comments||[],liked=likes.some(l=>l.userId===user?.id);
  async function toggle(){
    if(!user){onAuth('login');return;}if(pending)return;
    setPending(true);setError('');
    const previous=post;
    update({...post,likes:liked?likes.filter(l=>l.userId!==user.id):[...likes,{userId:user.id,username:user.username}]});
    try{const result=await api('/posts/'+post._id+'/like',{method:'PUT',token});update(result.post);}
    catch(err){update(previous);setError(err.message);onError(err);}finally{setPending(false);}
  }
  async function addComment(e){
    e.preventDefault();if(!user){onAuth('login');return;}const text=comment.trim();if(!text||pending)return;
    setPending(true);setError('');setComment('');const previous=post;
    update({...post,comments:[...comments,{_id:'pending',userId:user.id,username:user.username,text,createdAt:new Date().toISOString()}]});
    try{const result=await api('/posts/'+post._id+'/comment',{method:'POST',token,body:{text}});update(result.post);}
    catch(err){update(previous);setComment(text);setError(err.message);onError(err);}finally{setPending(false);}
  }
  async function deletePost(){
    if(!window.confirm('Permanently delete this post? This cannot be undone.'))return;
    setPending(true);setError('');
    try{await api('/posts/'+post._id,{method:'DELETE',token});onDeleted(post);}
    catch(err){setError(err.message);onError(err);}finally{setPending(false);setMenuOpen(false);}
  }
  return <article className="panel post">
    <header className="post-header"><Link className="profile-link" to={'/users/'+post.userId} aria-label={'View '+post.username+' profile'}><Avatar name={post.username} image={post.profileImage}/></Link><div className="post-author"><Link className="profile-link" to={'/users/'+post.userId}><strong>{post.username}</strong></Link><time dateTime={post.createdAt} title={new Date(post.createdAt).toLocaleString()}>{relative(post.createdAt)}</time></div>{user?.id===post.userId&&<span className="own-post">You</span>}<div className="post-menu"><button className="icon-button" type="button" aria-label="Post options" aria-expanded={menuOpen} onClick={()=>setMenuOpen(value=>!value)}><MoreVertical size={19}/></button>{menuOpen&&<div className="post-menu-popover">{user?.id===post.userId?<button type="button" className="delete-post" disabled={pending} onClick={deletePost}>Delete Post</button>:<span className="menu-empty">Only the author can manage this post.</span>}</div>}</div></header>
    {post.text&&<p className="post-text">{post.text}</p>}
    {post.image&&<img className="post-image" src={post.image} alt={'Photo shared by '+post.username} loading="lazy"/>}
    <div className="post-meta"><button className="plain" disabled={!likes.length} onClick={()=>setShowLikes(!showLikes)} aria-expanded={showLikes}>{likes.length} {likes.length===1?'like':'likes'}</button><button className="plain" onClick={()=>setOpen(!open)}>{comments.length} {comments.length===1?'comment':'comments'}</button></div>
    {showLikes&&<p className="liked-by"><Heart size={15}/> Liked by {likes.map((like,index)=><React.Fragment key={like.userId}><Link to={'/users/'+like.userId}>{like.username}</Link>{index<likes.length-1?', ':''}</React.Fragment>)}</p>}
    <div className="post-actions"><button disabled={pending} className={liked?'active-like':''} onClick={toggle} aria-pressed={liked}><Heart size={21} fill={liked?'currentColor':'none'}/>{liked?'Liked':'Like'}</button><button className={open?'active-comment':''} onClick={()=>setOpen(!open)} aria-expanded={open}><MessageCircle size={21}/>Comment <ChevronDown size={15} className={open?'rotated':''}/></button></div>
    {open&&<section className="comments" aria-label="Comments">
      {comments.length===0&&<p className="muted">No comments yet. Start the conversation.</p>}
      {comments.map(c=><div className="comment" key={c._id}><Link to={'/users/'+c.userId} aria-label={'View '+c.username+' profile'}><Avatar name={c.username} image={c.profileImage} size="small"/></Link><div className="comment-content"><Link className="profile-link" to={'/users/'+c.userId}><strong>{c.username}</strong></Link><span className="comment-time">{relative(c.createdAt)}</span><p>{c.text}</p></div></div>)}
      {user?<form className="comment-form" onSubmit={addComment}><input value={comment} maxLength={500} onChange={e=>setComment(e.target.value)} placeholder="Write a comment…" aria-label="Write a comment"/><button type="submit" className="primary" disabled={!comment.trim()||pending} aria-label="Send comment"><Send size={17}/></button></form>:<button className="outline full" onClick={()=>onAuth('login')}>Log in to comment</button>}
    </section>}
    {error&&<p className="error" role="alert">{error}</p>}
  </article>;
}
function ProfilePage({user,token,onAuth,onError,onUserUpdated,onDeleted,onNotice}){
  const match=useMatch('/users/:id');
  const id=match?.params.id;
  const [profile,setProfile]=useState(null),[stats,setStats]=useState(null),[posts,setPosts]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[editing,setEditing]=useState(false),[saving,setSaving]=useState(false),[notice,setNotice]=useState(''),[refresh,setRefresh]=useState(0);
  const [username,setUsername]=useState(''),[bio,setBio]=useState(''),[profileImage,setProfileImage]=useState(''),[editError,setEditError]=useState('');
  const owner=user?.id===id;
  useEffect(()=>{
    if(!id)return;
    const controller=new AbortController();
    setLoading(true);setError('');
    Promise.all([api('/users/'+id,{signal:controller.signal}),api('/users/'+id+'/posts',{signal:controller.signal})])
      .then(([details,result])=>{
        if(controller.signal.aborted)return;
        setProfile(details.user);setStats(details.stats);setPosts(result.posts);
        setUsername(details.user.username);setBio(details.user.bio||'');setProfileImage(details.user.profileImage||'');
      })
      .catch(err=>{if(err.name!=='AbortError'&&!controller.signal.aborted)setError(err.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[id,refresh]);
  async function saveProfile(e){
    e.preventDefault();setSaving(true);setEditError('');
    try{
      const result=await api('/users/me',{method:'PUT',token,body:{username,bio,profileImage}});
      setProfile(result.user);onUserUpdated(result.user);setEditing(false);setNotice('Profile updated.');
      setPosts(old=>old.map(post=>({
        ...post,
        ...(post.userId===id?{username:result.user.username,profileImage:result.user.profileImage}:{}),
        likes:post.likes.map(like=>like.userId===id?{...like,username:result.user.username,profileImage:result.user.profileImage}:like),
        comments:post.comments.map(comment=>comment.userId===id?{...comment,username:result.user.username,profileImage:result.user.profileImage}:comment)
      })));
      onNotice('Profile updated.');
    }catch(err){setEditError(err.message);onError(err);}finally{setSaving(false);}
  }
  async function selectPicture(e){
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    try{setProfileImage(await readImage(file));setEditError('');}catch(err){setEditError(err.message);}
  }
  function updatePost(updated){
    const previous=posts.find(post=>post._id===updated._id);
    if(previous&&updated.userId===id){
      const likesDelta=(updated.likes?.length||0)-(previous.likes?.length||0);
      const commentsDelta=(updated.comments?.length||0)-(previous.comments?.length||0);
      if(likesDelta||commentsDelta)setStats(old=>old?{
        ...old,
        likes:Math.max(0,old.likes+likesDelta),
        comments:Math.max(0,old.comments+commentsDelta)
      }:old);
    }
    setPosts(old=>old.map(post=>post._id===updated._id?updated:post));
  }
  function deletePost(post){
    setPosts(old=>old.filter(item=>item._id!==post._id));
    setStats(old=>old?{...old,posts:Math.max(0,old.posts-1),likes:Math.max(0,old.likes-post.likes.length),comments:Math.max(0,old.comments-post.comments.length)}:old);
    onDeleted(post);onNotice('Post deleted.');
  }
  if(loading)return <section className="feed-column profile-page"><div className="panel skeleton" aria-label="Loading profile"><div/><div/><div/></div></section>;
  if(error)return <section className="feed-column profile-page"><div className="panel feed-error" role="alert"><strong>Couldn't load this profile</strong><p>{error}</p><button className="outline" onClick={()=>setRefresh(value=>value+1)}>Try again</button></div></section>;
  if(!profile)return null;
  return <section className="feed-column profile-page">
    <div className="page-heading"><div><h1>{owner?'My profile':profile.username}</h1><p>{owner?'Your profile and posts.':'Public profile and posts.'}</p></div>{owner&&<button className="outline" onClick={()=>setEditing(value=>!value)}>{editing?'Cancel':'Edit profile'}</button>}</div>
    {notice&&<p className="success-message" role="status">{notice}</p>}
    <div className="panel profile-card">
      <Avatar name={profile.username} image={profile.profileImage} size="profile-avatar"/>
      <div className="profile-details"><h2>{profile.username}</h2><p className="profile-bio">{profile.bio||'No bio yet.'}</p><p className="profile-joined">Joined {new Date(profile.createdAt).toLocaleDateString(undefined,{month:'long',year:'numeric'})}</p></div>
    </div>
    {editing&&owner&&<form className="panel profile-editor" onSubmit={saveProfile}>
      <h2>Edit profile</h2>
      <label>Username<input value={username} minLength={2} maxLength={40} required onChange={e=>setUsername(e.target.value)}/></label>
      <label>Bio<textarea value={bio} maxLength={500} rows={3} onChange={e=>setBio(e.target.value)} placeholder="Tell people a little about yourself"/></label>
      <div className="profile-picture-control"><Avatar name={username} image={profileImage}/><label>Profile picture<input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPicture}/></label>{profileImage&&<button type="button" className="plain" onClick={()=>setProfileImage('')}>Remove picture</button>}</div>
      {editError&&<p className="error" role="alert">{editError}</p>}
      <button className="primary" disabled={saving}>{saving?'Saving…':'Save changes'}</button>
    </form>}
    <div className="panel profile-stats" aria-label="Profile statistics">
      <div><strong>{stats.posts}</strong><span>Posts</span></div><div><strong>{stats.likes}</strong><span>Likes received</span></div><div><strong>{stats.comments}</strong><span>Comments received</span></div>
    </div>
    <div className="feed-heading profile-post-heading"><h2>Posts</h2></div>
    {posts.length===0?<div className="panel empty"><span className="empty-icon"><MessageCircle size={28}/></span><h3>No posts yet</h3><p>{owner?'Your posts will appear here.':'This user has not shared any posts yet.'}</p></div>:posts.map(post=><PostCard key={post._id} post={post} user={user} token={token} update={updatePost} onAuth={onAuth} onError={onError} onDeleted={deletePost}/>)}
  </section>;
}
export default function App(){
  const [token,setToken]=useState(()=>localStorage.getItem('gather-token')||''),[user,setUser]=useState(null),[mode,setMode]=useState(null),[filter,setFilter]=useState('latest'),[posts,setPosts]=useState([]),[page,setPage]=useState(1),[hasMore,setHasMore]=useState(false),[loading,setLoading]=useState(true),[moreLoading,setMoreLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[refresh,setRefresh]=useState(0);
  const profileMatch=useMatch('/users/:id');
  const version=useRef(0);
  function logout(){localStorage.removeItem('gather-token');setToken('');setUser(null);}
  function handleError(err){if(err.status===401){logout();setMode('login');}}
  useEffect(()=>{if(!token)return;const controller=new AbortController();api('/auth/me',{token,signal:controller.signal}).then(data=>setUser(data.user)).catch(err=>{if(err.status===401)logout();});return()=>controller.abort();},[token]);
  useEffect(()=>{
    const controller=new AbortController();version.current++;setLoading(true);setError('');setPosts([]);setPage(1);setHasMore(false);setMoreLoading(false);
    api('/posts?sort='+filter+'&page=1',{signal:controller.signal}).then(data=>{if(!controller.signal.aborted){setPosts(data.posts);setHasMore(data.hasMore);}}).catch(err=>{if(err.name!=='AbortError')setError(err.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[filter,refresh]);
  useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),3000);return()=>clearTimeout(id);},[notice]);
  function onSuccess(data){localStorage.setItem('gather-token',data.token);setToken(data.token);setUser(data.user);setMode(null);setNotice('Welcome, '+data.user.username+'!');}
  function update(post){setPosts(old=>old.map(item=>item._id===post._id?post:item));}
  function onDeleted(post){setPosts(old=>old.filter(item=>item._id!==post._id));setNotice('Post deleted.');}
  function onProfileUpdated(updated){
    setUser(updated);
    setPosts(old=>old.map(post=>{
      const next={...post};
      if(post.userId===updated.id){next.username=updated.username;next.profileImage=updated.profileImage;}
      next.likes=post.likes.map(like=>like.userId===updated.id?{...like,username:updated.username,profileImage:updated.profileImage}:like);
      next.comments=post.comments.map(comment=>comment.userId===updated.id?{...comment,username:updated.username,profileImage:updated.profileImage}:comment);
      return next;
    }));
  }
  function onPost(post){setNotice('Your post was published.');if(filter==='latest')setPosts(old=>[post,...old.filter(p=>p._id!==post._id)]);else setFilter('latest');}
  async function loadMore(){
    if(moreLoading)return;setMoreLoading(true);const current=version.current;
    try{const data=await api('/posts?sort='+filter+'&page='+(page+1));if(current!==version.current)return;setPosts(old=>[...old,...data.posts.filter(p=>!old.some(x=>x._id===p._id))]);setPage(page+1);setHasMore(data.hasMore);}
    catch(err){if(current===version.current)setError(err.message);}finally{if(current===version.current)setMoreLoading(false);}
  }
  const visible=[...posts];if(filter!=='latest')visible.sort((a,b)=>(filter==='liked'?b.likes.length-a.likes.length:b.comments.length-a.comments.length)||new Date(b.createdAt)-new Date(a.createdAt));
  return <>
    <header className="topbar"><div className="topbar-inner">
      <Link to="/" className="brand" aria-label="Gather home"><span className="brand-mark"><Users size={23}/></span><span>gather<span className="brand-dot">.</span></span></Link>
      <div className="account">{user?<><Link className="account-profile" to={'/users/'+user.id} aria-label="My profile"><Avatar name={user.username} image={user.profileImage} size="small"/><span className="account-name">{user.username}</span></Link><button className="icon-button" onClick={()=>{logout();setNotice('You are logged out.');}} aria-label="Log out" title="Log out"><LogOut size={19}/></button></>:<><button className="login-button" onClick={()=>setMode('login')}><LogIn size={17}/> Log in</button><button className="primary signup-button" onClick={()=>setMode('signup')}>Sign up</button></>}</div>
    </div></header>
    <main className="layout">
      <aside className="sidebar"><div className="side-sticky"><div className="side-profile">{user?<Link to={'/users/'+user.id}><Avatar name={user.username} image={user.profileImage}/></Link>:<Avatar name="Guest"/>}<div><strong>{user?<Link className="profile-link" to={'/users/'+user.id}>{user.username}</Link>:'Guest'}</strong><span>{user?'Your account':'Browsing publicly'}</span></div></div><nav aria-label="Main navigation"><Link to="/" className={!profileMatch?'nav-active':''}><Users size={20}/> Social feed</Link><Link to="/#compose"><Plus size={20}/> Create post</Link>{user&&<Link to={'/users/'+user.id} className={profileMatch?'nav-active':''}><Avatar name={user.username} image={user.profileImage} size="small"/> My Profile</Link>}</nav><div className="side-footer">A place to share and connect.</div></div></aside>
      {profileMatch?<ProfilePage user={user} token={token} onAuth={setMode} onError={handleError} onUserUpdated={onProfileUpdated} onDeleted={onDeleted} onNotice={setNotice}/>:<section className="feed-column">
        <div className="page-heading"><div><h1>Social</h1><p>See what's happening in your community.</p></div><button className="icon-button" title="Refresh feed" aria-label="Refresh feed" onClick={()=>setRefresh(r=>r+1)}><RefreshCw size={20}/></button></div>
        <Composer user={user} token={token} onAuth={setMode} onPost={onPost} onError={handleError}/>
        <div className="feed-heading" id="feed"><h2>Community feed</h2><div className="filters" role="group" aria-label="Sort posts">{FILTERS.map(([key,label])=><button key={key} className={filter===key?'selected':''} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</div></div>
        {error&&<div className="panel feed-error" role="alert"><strong>Couldn't load the feed</strong><p>{error}</p><button className="outline" onClick={()=>setRefresh(r=>r+1)}>Try again</button></div>}
        {loading?<div className="panel skeleton" aria-label="Loading posts"><div/><div/><div/></div>:!error&&visible.length===0?<div className="panel empty"><span className="empty-icon"><MessageCircle size={28}/></span><h3>No posts yet</h3><p>Be the first to share something.</p><button className="outline" onClick={()=>user?document.querySelector('#compose textarea').focus():setMode('signup')}>{user?'Create a post':'Join the community'}</button></div>:visible.map(post=><PostCard key={post._id} post={post} user={user} token={token} update={update} onAuth={setMode} onError={handleError} onDeleted={onDeleted}/>)}
        {hasMore&&<button className="outline load-more" onClick={loadMore} disabled={moreLoading}>{moreLoading?'Loading…':'Load more'}<ArrowDown size={16}/></button>}
      </section>}
      <aside className="rightbar"><div className="panel community-card"><span className="community-icon"><Users size={24}/></span><h2>{user?'Your community':'Everyone is welcome'}</h2><p>{user?'Share a moment, discover new perspectives and join the conversation.':'Explore the public feed. Create an account to share photos, like posts and join the conversation.'}</p>{!user&&<button className="outline full" onClick={()=>setMode('signup')}>Create account <ArrowRight size={16}/></button>}</div></aside>
    </main>
    {notice&&<div className="toast" role="status"><Check size={18}/>{notice}</div>}
    {mode&&<AuthDialog mode={mode} setMode={setMode} onClose={()=>setMode(null)} onSuccess={onSuccess}/>}
  </>;
}
