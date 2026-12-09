// Supabase data layer. ALL business data (auth, roles, products, coupons, orders…) comes from Supabase.
// Security is enforced by Supabase RLS / SECURITY DEFINER functions — UI checks below are UX only.
// localStorage/sessionStorage are NOT used for business data (only a short-lived "pending order" UI hint).
const CFG={URL:'https://gnhskcsznpzgowjquovb.supabase.co',KEY:'sb_publishable_MHaOzMi47HaKffqrLCbVbg_QDMybWI7',BUCKET:'store-media',
 BANNER_DESC:false, // set true AFTER running the optional banners.description migration
 MAX_IMG:5*1024*1024,MIME:{'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'}};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtNum=n=>{n=Number(n)||0;return Number.isInteger(n)?String(n):n.toFixed(2).replace(/\.?0+$/,'')};
const tk=n=>'৳'+Number(n||0).toLocaleString('en-US');
const ROOT=location.pathname.includes('/admin/')?'../':'';
const NOIMG='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#0b1412"/><text x="300" y="310" text-anchor="middle" font-size="28" fill="#86a39a" font-family="sans-serif">No image</text></svg>');
function toast(m,kind){const t=document.createElement('div');t.className='toast'+(kind==='err'?' err':'');t.setAttribute('role','status');t.textContent=m;document.body.append(t);setTimeout(()=>t.remove(),kind==='err'?4500:2400)}
// ---- safe URLs: http(s) only; relative only when rel=true (plain *.html paths, no scheme) ----
function safeUrl(u,rel){u=String(u||'').trim();if(!u)return '';
 if(/^https?:\/\//i.test(u)){try{const x=new URL(u);return /^https?:$/.test(x.protocol)?x.href:''}catch{return ''}}
 return rel&&/^(?!\/)[\w\-./]+\.html?(\?[\w\-=&%.]*)?(#[\w\-]*)?$/.test(u)&&!u.includes('..')?u:''}
const img=u=>{const s=safeUrl(u);return s&&s.startsWith('https:')?s:NOIMG};
function normWA(n){let d=String(n||'').replace(/\D/g,'');if(d.startsWith('00'))d=d.slice(2);if(/^01\d{9}$/.test(d))d='88'+d;return d}
const waUrl=(num,msg)=>'https://wa.me/'+normWA(num)+'?text='+encodeURIComponent(msg);
// ---- error messages ----
function errMsg(e){const m=String(e?.message||e||''),c=e?.code||'';
 if(/Invalid login credentials/i.test(m))return 'Incorrect email or password.';
 if(/Email not confirmed/i.test(m))return 'Please verify your email first — check your inbox.';
 if(/already registered|already been registered/i.test(m))return 'This email is already registered. Try logging in.';
 if(/Password should be|weak/i.test(m))return 'Password is too weak. Use at least 8 characters.';
 if(/rate limit|too many/i.test(m))return 'Too many attempts. Please wait a minute and try again.';
 if(/Failed to fetch|NetworkError|Load failed/i.test(m))return 'Network problem. Check your connection and try again.';
 if(c==='PGRST202'||c==='42883'||/Could not find the function/i.test(m))return 'A backend function is missing. The owner must run supabase_additional_migrations.sql once.';
 if(c==='42501'||/row-level security|permission denied|not allowed/i.test(m))return 'You do not have permission to do that.';
 if(c==='PGRST116')return 'Not found, or you do not have permission to change it.';
 if(c==='23505')return 'That already exists.';
 if(c==='23503')return 'This item is still referenced by other records.';
 if(c==='23514')return 'A value is not accepted by the database rules.';
 return m||'Something went wrong. Please try again.'}
const run=async p=>{const {data,error}=await p;if(error)throw error;return data};
const rpc=(fn,args)=>run(sb.rpc(fn,args||{}));
const first=r=>Array.isArray(r)?r[0]:r;
let sb;
try{sb=window.supabase.createClient(CFG.URL,CFG.KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})}
catch(e){document.addEventListener('DOMContentLoaded',()=>toast('Could not load Supabase library. Check your connection.','err'))}
// ---- Auth / session state (single source: Supabase session + profiles row) ----
const S={user:null,profile:null,blocked:false,wish:new Set(),likes:new Set(),
 get role(){return S.profile?.role||null},get isStaff(){return ['owner','admin'].includes(S.role)},get isOwner(){return S.role==='owner'},
 can(p){return S.isOwner||(S.role==='admin'&&!!S.user&&p.created_by===S.user.id)}, // UX only; RLS enforces
 async load(session){S.user=session?.user||null;S.profile=null;S.wish=new Set();S.likes=new Set();if(!S.user)return;
  const {data,error}=await sb.from('profiles').select('*').eq('id',S.user.id).maybeSingle();
  if(error||!data){console.error('profile load',error);S.profileError=true;return}
  if(data.is_blocked){await sb.auth.signOut();S.user=null;S.blocked=true;return}
  S.profile=data;
  const md=S.user.user_metadata||{},patch={};
  if(!data.whatsapp_number&&md.whatsapp_number)patch.whatsapp_number=String(md.whatsapp_number);
  if(!data.full_name&&md.full_name)patch.full_name=String(md.full_name);
  if(Object.keys(patch).length){const r=await sb.from('profiles').update(patch).eq('id',S.user.id).select().maybeSingle();if(r.data)S.profile=r.data}
  const [w,l]=await Promise.all([sb.from('wishlist').select('product_id').eq('user_id',S.user.id),sb.from('product_likes').select('product_id').eq('user_id',S.user.id)]);
  S.wish=new Set((w.data||[]).map(x=>String(x.product_id)));S.likes=new Set((l.data||[]).map(x=>String(x.product_id)))},
 async init(){if(!sb)return;const {data:{session}}=await sb.auth.getSession();await S.load(session);
  sb.auth.onAuthStateChange((ev,s)=>{ // keep synchronous: no supabase calls here
   if(ev==='SIGNED_OUT'){S.user=null;S.profile=null}else if(s?.user&&S.user&&s.user.id!==S.user.id){setTimeout(()=>location.reload(),0)}});
  document.addEventListener('visibilitychange',async()=>{if(document.visibilityState==='visible'&&S.user){ // catch blocks / role changes
   const {data}=await sb.from('profiles').select('role,is_blocked').eq('id',S.user.id).maybeSingle();
   if(data&&data.is_blocked){await sb.auth.signOut();location.href=ROOT+'login.html?blocked=1'}else if(data&&S.profile&&data.role!==S.profile.role)location.reload()}})},
 goLogin(next){location.href=ROOT+'login.html?next='+encodeURIComponent(next||(location.pathname.split('/').pop()||'index.html')+location.search)},
 async logout(){try{await sb.auth.signOut()}catch{}location.href=ROOT+'index.html'}};
const PEND={set(v){try{sessionStorage.setItem('ps_pending',JSON.stringify(v))}catch{}},take(){try{const v=JSON.parse(sessionStorage.getItem('ps_pending'));sessionStorage.removeItem('ps_pending');return v}catch{return null}}};
// ---- Data access ----
const D={
 norm(r){const im=[...(r.product_images||[])].sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
  return {id:String(r.id),name:r.name,description:r.description||'',category:r.category||'',price:Number(r.price)||0,old_price:Number(r.old_price)||0,
   available:r.availability==='available',availability:r.availability,video_url:r.review_video_url||'',is_active:r.is_active,created_by:r.created_by?String(r.created_by):null,
   created_at:r.created_at,imgRows:im,images:im.map(x=>x.image_url)}},
 async products(){return (await run(sb.from('products').select('*,product_images(id,image_url,sort_order)').eq('is_active',true).order('created_at',{ascending:false}))).map(D.norm)},
 async allProducts(){return (await run(sb.from('products').select('*,product_images(id,image_url,sort_order)').order('created_at',{ascending:false}))).map(D.norm)},
 async similarIds(id){return (await run(sb.from('similar_products').select('similar_product_id').eq('product_id',id))).map(x=>String(x.similar_product_id))},
 async stats(){try{const m={};(await rpc('get_product_stats')).forEach(r=>m[r.product_id]={avg:Number(r.avg_rating)||0,count:r.review_count||0,likes:r.like_count||0});return m}catch(e){console.warn('stats',e);return {}}},
 async best(n){try{return (await rpc('get_best_sellers',{p_limit:n||6})).map(r=>r.product_id)}catch(e){console.warn('best',e);return []}},
 reviews(pid,n){return rpc('get_public_reviews',{p_product_id:pid||null,p_limit:n||50})},
 async banners(){return (await run(sb.from('banners').select('*').eq('is_active',true).order('sort_order',{ascending:true}))).filter(b=>safeUrl(b.image_url))},
 async social(){const m={};(await run(sb.from('social_links').select('*'))).forEach(r=>{const u=safeUrl(r.url);if(u)m[r.platform]=u});return m},
 async contacts(){return (await rpc('get_public_contacts')).sort((a,b)=>(b.is_owner-a.is_owner)||(a.sort_order-b.sort_order))}};
// ---- Storage (bucket is public; we never list objects) ----
function checkImage(f){if(!f)throw new Error('No file selected.');if(!CFG.MIME[f.type])throw new Error('Only JPG, PNG, WEBP or GIF images are allowed.');if(f.size>CFG.MAX_IMG)throw new Error('Image is larger than 5 MB.');return true}
async function uploadImage(f,kind,ownerId){checkImage(f);const uid=ownerId||S.user.id,path=`${kind}/${uid}/${Date.now()}-${Math.random().toString(36).slice(2,10)}.${CFG.MIME[f.type]}`;
 const {error}=await sb.storage.from(CFG.BUCKET).upload(path,f,{cacheControl:'31536000',upsert:false,contentType:f.type});if(error)throw error;
 return {path,url:sb.storage.from(CFG.BUCKET).getPublicUrl(path).data.publicUrl}}
const pathFromUrl=u=>{const k=`/object/public/${CFG.BUCKET}/`,i=String(u||'').indexOf(k);return i<0?null:decodeURIComponent(String(u).slice(i+k.length).split('?')[0])};
async function removeFiles(urls){const p=(urls||[]).map(pathFromUrl).filter(Boolean);if(!p.length)return;try{await sb.storage.from(CFG.BUCKET).remove(p)}catch(e){console.warn('cleanup',e)}}
