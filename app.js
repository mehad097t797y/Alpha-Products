// Storefront: layout, cards, slider, product page, WhatsApp order, auth UI — all backed by Supabase.
const page=document.body.dataset.page,Q=new URLSearchParams(location.search);
let PRODS=[],STATS={},applied=null;const busy=new Set();
const prod=id=>PRODS.find(p=>p.id===id);
const stars=n=>'<span class="stars">'+'★'.repeat(Math.round(n))+'☆'.repeat(5-Math.round(n))+'</span>';
const avg=id=>STATS[id]?.avg||0,rcnt=id=>STATS[id]?.count||0;
const cur=()=>(location.pathname.split('/').pop()||'index.html')+location.search;
const empty=(t,s)=>`<div class="empty"><b>${esc(t)}</b>${s?`<span>${esc(s)}</span>`:''}</div>`;
const errBox=(e,retry)=>`<div class="empty err"><b>Could not load data</b><span>${esc(errMsg(e))}</span>${retry?'<button class="btn sm" onclick="location.reload()">Retry</button>':''}</div>`;
const cats=()=>{const m={};PRODS.forEach(p=>{if(p.category)m[p.category]=(m[p.category]||0)+1});return Object.keys(m).sort().map(c=>({name:c,n:m[c]}))};
const maxDisc=()=>PRODS.reduce((m,p)=>p.old_price>p.price?Math.max(m,Math.round(100-p.price/p.old_price*100)):m,0);
function layout(){const nav=[['index.html','Home'],['shop.html','Shop'],['shop.html#cats','Categories'],['shop.html?sort=new','New Arrivals'],['shop.html?deals=1','Deals'],['index.html#about','About Us']],md=maxDisc();
 document.body.insertAdjacentHTML('afterbegin',`<div class="top"><span>✦ ${md?`Special offers live — up to ${md}% OFF`:'Welcome to our store'}</span>${md?'<a href="shop.html?deals=1">Shop Now →</a>':'<span></span>'}<span>💬 Order directly on WhatsApp</span></div>
 <header class="nav"><div class="wrap"><button class="ib burger" aria-label="Menu" onclick="$('.links').classList.toggle('open')">☰</button><a class="logo" href="index.html">LOGO<small>STORE</small></a>
 <nav class="links">${nav.map(([h,t])=>`<a href="${h}">${t}</a>`).join('')}</nav>
 <form class="search" onsubmit="event.preventDefault();location.href='shop.html?q='+encodeURIComponent(this.q.value)"><input name="q" placeholder="Search products" maxlength="80" value="${esc(Q.get('q')||'')}"></form>
 <div class="icons"><a class="ib" href="${S.user?'profile.html':'login.html'}" title="${S.user?esc(S.profile?.full_name||'Account'):'Login'}">👤</a><a class="ib" href="wishlist.html" title="Wishlist">♡<b id="wc">${S.wish.size}</b></a></div></div></header>`);
 document.body.insertAdjacentHTML('beforeend',`<footer><div class="wrap"><div class="fg"><div><div class="logo">LOGO</div><p style="color:var(--mut);margin-top:8px">Curated premium goods, ordered directly through WhatsApp.</p></div>
 <div><h4>Shop</h4><a href="shop.html">All products</a><a href="shop.html?sort=new">New arrivals</a><a href="shop.html?deals=1">Deals</a></div>
 <div><h4>Categories</h4>${cats().map(c=>`<a href="shop.html?cat=${encodeURIComponent(c.name)}">${esc(c.name)}</a>`).join('')||'<a>—</a>'}</div>
 <div><h4>Support</h4><a href="profile.html">My account</a><a href="wishlist.html">Wishlist</a><a href="#" data-act="info" data-id="Privacy Policy">Privacy Policy</a><a href="#" data-act="info" data-id="Terms and Conditions">Terms and Conditions</a></div></div>
 <p style="color:var(--mut);margin-top:28px;font-size:.85rem">© ${new Date().getFullYear()} Your Store. All rights reserved.</p><div class="soc socbar" id="soc"></div></div></footer><div class="modal" id="modal"><div class="box" id="mbox"></div></div>`);
 $('#modal').onclick=e=>{if(e.target.id==='modal')closeM()};$$('.links a').forEach(a=>{if(a.getAttribute('href')===cur())a.classList.add('on')});
 D.social().then(m=>{const L={facebook:'Facebook',tiktok:'TikTok',youtube:'YouTube'};$('#soc').innerHTML=Object.keys(L).filter(k=>m[k]).map(k=>`<a href="${esc(m[k])}" target="_blank" rel="noopener noreferrer">${L[k]}</a>`).join('')}).catch(e=>console.warn('social',e))}
const openM=h=>{$('#mbox').innerHTML=h;$('#modal').classList.add('on')},closeM=()=>$('#modal').classList.remove('on');
const info=t=>openM(`<h3>${esc(t)}</h3><p style="margin:12px 0;color:var(--mut)">Placeholder text — replace with your own ${esc(t.toLowerCase())}.</p><button class="btn" data-act="close">Close</button>`);
function card(p){const d=p.old_price>p.price?Math.round(100-p.price/p.old_price*100):0,w=S.wish.has(p.id),n=rcnt(p.id);
 return `<article class="card"><div class="ph">${d?`<span class="badge">-${d}%</span>`:''}<button class="wl ${w?'on':''}" aria-label="Wishlist" data-act="wish" data-id="${esc(p.id)}">${w?'♥':'♡'}</button><a href="product.html?id=${encodeURIComponent(p.id)}"><img src="${esc(img(p.images[0]))}" alt="${esc(p.name)}" loading="lazy"></a></div><div class="in"><h3>${esc(p.name)}</h3>
 <div class="meta"><span class="stars">★</span> ${n?avg(p.id).toFixed(1)+' <small>('+n+')</small>':'<small>New</small>'} <span class="st ${p.available?'ok':'no'}">${p.available?'In stock':'Out of stock'}</span></div>
 <div class="pr"><div class="price">${tk(p.price)}${d?`<s>${tk(p.old_price)}</s>`:''}</div><a class="add" title="Order" aria-label="Order" href="product.html?id=${encodeURIComponent(p.id)}">🛒</a></div>
 <div class="act"><button data-act="quick" data-id="${esc(p.id)}">Quick View</button><a href="product.html?id=${encodeURIComponent(p.id)}">View Details</a></div></div></article>`}
const grid=(el,ps,msg)=>{if(el)el.innerHTML=ps.length?ps.map(card).join(''):empty(msg||'No products found','Try another search or category.')};
async function wish(id,btn){if(!S.user)return S.goLogin();if(busy.has('w'+id))return;busy.add('w'+id);
 try{if(S.wish.has(id)){await run(sb.from('wishlist').delete().eq('user_id',S.user.id).eq('product_id',id));S.wish.delete(id)}else{await run(sb.from('wishlist').insert({user_id:S.user.id,product_id:id}));S.wish.add(id)}
  const on=S.wish.has(id);$$(`[data-act=wish][data-id="${CSS.escape(id)}"]`).forEach(b=>{b.classList.toggle('on',on);b.textContent=b.classList.contains('wl')?(on?'♥':'♡'):(on?'♥ Wishlist':'♡ Wishlist')});
  const c=$('#wc');if(c)c.textContent=S.wish.size;toast(on?'Added to wishlist':'Removed from wishlist');if(page==='wishlist')renderWish()}
 catch(e){toast(errMsg(e),'err')}finally{busy.delete('w'+id)}}
function quick(id){const p=prod(id);if(!p)return;openM(`<img src="${esc(img(p.images[0]))}" style="border-radius:12px;margin-bottom:12px" alt=""><h3>${esc(p.name)}</h3><div class="price">${tk(p.price)}</div><p style="color:var(--mut);margin:8px 0">${esc(p.description)}</p><div class="row"><a class="btn" href="product.html?id=${encodeURIComponent(id)}">View Details</a><button class="btn o" data-act="close">Close</button></div>`)}
const hs=h=>{const w=String(h||'').split(' '),m=Math.ceil(w.length/2);return esc(w.slice(0,m).join(' '))+'<br><em>'+esc(w.slice(m).join(' '))+'</em>'};
function slider(el,bs){if(!bs.length){el.remove();return}let i=0,t;
 el.innerHTML=bs.map((b,k)=>`<div class="slide ${k?'':'on'}"><div class="tx"><small class="pill">New Collection</small><h1>${hs(b.title)}</h1>${CFG.BANNER_DESC&&b.description?`<p>${esc(b.description)}</p>`:''}<div class="row">${safeUrl(b.target_url,true)?`<a class="btn" href="${esc(safeUrl(b.target_url,true))}">Shop Now →</a>`:''}<a class="btn o hide-s" href="shop.html">Explore Collection</a></div></div><div class="stage"><img src="${esc(img(b.image_url))}" alt="${esc(b.title)}"></div></div>`).join('')+`<button class="sl-btn p" aria-label="Previous">‹</button><button class="sl-btn n" aria-label="Next">›</button><div class="dots">${bs.map(()=>'<i></i>').join('')}</div>`;
 const go=n=>{i=(n+bs.length)%bs.length;$$('.slide',el).forEach((s,k)=>s.classList.toggle('on',k===i));$$('.dots i',el).forEach((d,k)=>d.classList.toggle('on',k===i))},run2=()=>{clearInterval(t);if(bs.length>1)t=setInterval(()=>go(i+1),2000)};
 $('.p',el).onclick=()=>{go(i-1);run2()};$('.n',el).onclick=()=>{go(i+1);run2()};$$('.dots i',el).forEach((d,k)=>d.onclick=()=>{go(k);run2()});if(bs.length<2){$('.p',el).hidden=$('.n',el).hidden=true}go(0);run2()}
function renderWish(){if(!S.user)return;grid($('#wl'),[...S.wish].map(prod).filter(Boolean),'Your wishlist is empty')}
// ---------- Coupons + WhatsApp ordering (prices are verified server-side) ----------
async function applyCoupon(p){const code=($('#cc').value||'').trim(),m=$('#cm');
 if(!code){applied=null;m.textContent='';$('#fp').textContent=tk(p.price);return}
 if(!S.user){PEND.set({id:p.id,code});return S.goLogin('product.html?id='+encodeURIComponent(p.id))}
 if(busy.has('cp'))return;busy.add('cp');
 try{const r=first(await rpc('quote_order',{p_product_id:p.id,p_coupon_code:code,p_quantity:1}));
  if(!r.ok){applied=null;m.textContent=r.message;$('#fp').textContent=tk(p.price)}else{applied={code:r.coupon_code||code.toUpperCase(),final:Number(r.final_total)};m.textContent=r.coupon_code?'Coupon applied — you save '+tk(r.discount):'';$('#fp').textContent=tk(r.final_total)}}
 catch(e){applied=null;m.textContent=errMsg(e)}finally{busy.delete('cp')}}
async function orderNow(id){const p=prod(id);if(!p)return;if(!p.available)return toast('This product is out of stock','err');
 if(!S.user){PEND.set({id,code:applied?.code||($('#cc')?.value||'').trim()});return S.goLogin('product.html?id='+encodeURIComponent(id))}
 openM('<h3>Choose who to chat with</h3><p style="color:var(--mut)">Loading contacts…</p>');
 try{const cs=await D.contacts();
  if(!cs.length)return openM('<h3>No contacts available</h3><p style="color:var(--mut);margin:10px 0">No WhatsApp contact is active right now. Please try again later.</p><button class="btn" data-act="close">Close</button>');
  openM(`<h3>Choose who to chat with</h3><p style="color:var(--mut)">We record your order request, then WhatsApp opens with your message ready — <b>press Send yourself</b> to place the order.</p><div id="wl2">${cs.map(a=>`<button class="wa" data-act="wa" data-id="${esc(id)}" data-c="${esc(a.id)}">${a.avatar_url?`<img class="av" src="${esc(img(a.avatar_url))}" alt="">`:`<span class="av avt">${esc((a.display_name||'?')[0])}</span>`}<div><b>${esc(a.display_name)}</b>${a.is_owner?' <span class="badge" style="position:static">Owner</span>':''}<br><small style="color:var(--mut)">${esc(a.whatsapp_number)}</small></div></button>`).join('')}</div><div class="row"><button class="btn o sm" data-act="close">Cancel</button></div>`)}
 catch(e){openM(`<h3>Could not load contacts</h3><p style="color:var(--mut);margin:10px 0">${esc(errMsg(e))}</p><button class="btn" data-act="close">Close</button>`)}}
async function placeOrder(pid,cid,btn){if(busy.has('o'))return;busy.add('o');if(btn)btn.disabled=true;
 const w=window.open('','_blank'); // opened synchronously so mobile browsers don't block it
 try{const r=first(await rpc('place_whatsapp_order',{p_product_id:pid,p_contact_id:cid,p_coupon_code:applied?.code||null,p_quantity:1}));
  const msg=`আমি আপনাদের ${r.product_name} টা অর্ডার করতে চাই। এটার দাম ${fmtNum(r.final_total)} টাকা।`,url=waUrl(r.whatsapp_number,msg);
  if(w){w.opener=null;w.location.href=url}
  openM(`<h3>Order request recorded</h3><p style="color:var(--mut);margin:10px 0">Status: <b>requested</b> (not yet confirmed). Final price ${esc(tk(r.final_total))}. WhatsApp ${w?'should have opened':'did not open automatically'} with your message — <b>you must press Send</b> in WhatsApp to place the order.</p><div class="row"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open WhatsApp</a><button class="btn o" data-act="close">Close</button></div>`)}
 catch(e){if(w)w.close();toast(errMsg(e),'err')}finally{busy.delete('o');if(btn)btn.disabled=false}}
// ---------- Product page ----------
async function product(){const el=$('#pd'),p=prod(Q.get('id'));
 if(!p){el.innerHTML='<p>Product not found. <a href="shop.html" class="btn sm">Back to shop</a></p>';$('#rv').closest('section').hidden=true;$('#sim').closest('section').hidden=true;return}
 document.title=p.name+' — Premium Store';const d=p.old_price>p.price,w=S.wish.has(p.id),lk=S.likes.has(p.id),ims=p.images.length?p.images:[NOIMG];
 el.innerHTML=`<div class="gal"><img class="big" id="big" src="${esc(img(ims[0]))}" alt="${esc(p.name)}"><div class="thumbs">${ims.map((m,i)=>`<img class="${i?'':'on'}" src="${esc(img(m))}" alt="" data-act="thumb">`).join('')}</div></div>
 <div><h1>${esc(p.name)}</h1>${stars(avg(p.id))} <small style="color:var(--mut)">${rcnt(p.id)?'('+rcnt(p.id)+')':''}</small><div class="price">${tk(p.price)}${d?`<s>${tk(p.old_price)}</s>`:''}</div><div class="st ${p.available?'ok':'no'}">${p.available?'Available':'Out of Stock'}</div>
 <p style="margin:14px 0;color:var(--mut);white-space:pre-line">${esc(p.description)}</p><p><small>Category: ${esc(p.category)}</small></p>
 <div class="row"><input id="cc" placeholder="Coupon code" maxlength="32" style="width:160px"><button class="btn o sm" data-act="coupon" data-id="${esc(p.id)}">Apply</button></div><small id="cm" class="note"></small>
 <p style="margin:12px 0">Final price: <span class="price" id="fp">${tk(p.price)}</span></p>
 <div class="row"><button class="btn" data-act="order" data-id="${esc(p.id)}" ${p.available?'':'disabled style="opacity:.5"'}>Order Now</button>
 <button class="btn o" data-act="video" data-id="${esc(p.id)}">Review Video</button>
 <button class="btn o" data-act="wish" data-id="${esc(p.id)}">${w?'♥':'♡'} Wishlist</button><button class="btn o" id="lk" data-act="like" data-id="${esc(p.id)}">${lk?'👍 Liked':'👍 Like'} (${STATS[p.id]?.likes||0})</button></div></div>`;
 const sim=(await D.similarIds(p.id).catch(()=>[])).map(prod).filter(Boolean);grid($('#sim'),sim,'No similar products selected for this item.');
 reviews(p.id);
 const pend=PEND.take();if(pend&&pend.id===p.id&&S.user){if(pend.code){$('#cc').value=pend.code;await applyCoupon(p)}setTimeout(()=>orderNow(p.id),100)}}
async function like(id){if(!S.user)return S.goLogin();if(busy.has('l'))return;busy.add('l');
 try{const on=!S.likes.has(id);if(on)await run(sb.from('product_likes').insert({user_id:S.user.id,product_id:id}));else await run(sb.from('product_likes').delete().eq('user_id',S.user.id).eq('product_id',id));
  on?S.likes.add(id):S.likes.delete(id);STATS[id]=STATS[id]||{avg:0,count:0,likes:0};STATS[id].likes=Math.max(0,(STATS[id].likes||0)+(on?1:-1));$('#lk').textContent=(on?'👍 Liked':'👍 Like')+` (${STATS[id].likes})`}
 catch(e){toast(errMsg(e),'err')}finally{busy.delete('l')}}
async function reviews(pid){const box=$('#rv');let list=[],mine=null,err=null;
 try{list=await D.reviews(pid,50)}catch(e){err=e}
 if(S.user){const r=await sb.from('reviews').select('id,rating,review_text,is_visible').eq('user_id',S.user.id).eq('product_id',pid).maybeSingle();mine=r.data||null}
 const form=S.user?`<form id="rf" data-id="${esc(pid)}"><select name="s" style="width:120px">${[5,4,3,2,1].map(n=>`<option value="${n}" ${mine&&mine.rating===n?'selected':''}>${n} stars</option>`).join('')}</select><textarea name="t" rows="2" maxlength="1000" placeholder="Write your review" required style="margin-top:8px">${esc(mine?.review_text||'')}</textarea><div class="row"><button class="btn sm">${mine?'Update my review':'Submit review'}</button>${mine?'<button type="button" class="btn d sm" data-act="delrev">Delete my review</button>':''}</div>${mine&&!mine.is_visible?'<small class="note">Your review is currently hidden by a moderator.</small>':''}</form>`:`<p style="color:var(--mut)"><a href="login.html?next=${encodeURIComponent(cur())}" style="color:var(--gold)">Log in</a> to write a review.</p>`;
 box.innerHTML=form+(err?errBox(err):list.length?list.map(x=>`<div class="rev">${stars(x.rating)} <b>${esc(x.reviewer_name)}</b><p>${esc(x.review_text)}</p></div>`).join(''):'<p style="color:var(--mut);margin-top:12px">No reviews yet. Be the first.</p>');
 const f=$('#rf');if(f)f.onsubmit=async e=>{e.preventDefault();if(busy.has('r'))return;busy.add('r');const b=$('button',f);b.disabled=true;
  try{const rating=+f.s.value,text=f.t.value.trim();if(!(rating>=1&&rating<=5)||!text)throw new Error('Choose a rating and write a review.');
   if(mine)await run(sb.from('reviews').update({rating,review_text:text}).eq('id',mine.id));else await run(sb.from('reviews').insert({user_id:S.user.id,product_id:pid,rating,review_text:text}));
   toast('Review saved');STATS[pid]=(await D.stats())[pid]||STATS[pid];await reviews(pid)}catch(er){toast(errMsg(er),'err')}finally{busy.delete('r');b.disabled=false}};
 window._mine=mine}
// ---------- Auth UI (Supabase Auth) ----------
const nextUrl=()=>safeUrl(Q.get('next'),true)||'';
async function authInit(){const next=nextUrl(),f=$('#af');let mode=document.body.dataset.start||'login';
 if(Q.get('blocked'))toast('This account is blocked.','err');if(S.blocked)toast('This account is blocked.','err');
 if(S.user){location.replace(ROOT+(next||'profile.html'));return}
 const msg=h=>{let n=$('#am');if(!n){f.insertAdjacentHTML('afterend','<p class="note" id="am" role="alert"></p>');n=$('#am')}n.innerHTML=h};
 const draw=()=>{f.innerHTML=(mode==='register'?'<label>Full name</label><input name="name" required maxlength="80" autocomplete="name"><label>WhatsApp number (with country code)</label><input name="wa" required inputmode="tel" placeholder="+8801XXXXXXXXX" autocomplete="tel">':'')+'<label>Email</label><input name="email" type="email" required autocomplete="email">'+(mode==='forgot'?'':`<label>Password</label><input name="pw" type="password" required minlength="8" autocomplete="${mode==='login'?'current-password':'new-password'}">`)+`<button class="btn" style="margin-top:16px;width:100%">${{login:'Log in',register:'Create account',forgot:'Send reset link'}[mode]}</button>`;$$('.tabs button').forEach(b=>b.classList.toggle('o',b.dataset.m!==mode));const n=$('#am');if(n)n.textContent=''};
 $$('.tabs button').forEach(b=>b.onclick=()=>{mode=b.dataset.m;draw()});draw();
 const back=new URL('login.html',location.href).href;
 f.onsubmit=async e=>{e.preventDefault();if(busy.has('auth'))return;const btn=$('button',f);const email=f.email.value.trim().toLowerCase();
  try{if(mode==='register'){const name=f.name.value.trim(),wa=f.wa.value.replace(/[\s\-()]/g,'');
    if(name.length<2)throw new Error('Please enter your full name.');if(!/^\+?\d{8,15}$/.test(wa))throw new Error('Enter a valid WhatsApp number, e.g. +8801XXXXXXXXX.');if(f.pw.value.length<8)throw new Error('Password must be at least 8 characters.')}
   busy.add('auth');btn.disabled=true;
   if(mode==='forgot'){await run(sb.auth.resetPasswordForEmail(email,{redirectTo:new URL('reset.html',location.href).href}));msg('If an account exists for that email, a reset link has been sent.');return}
   if(mode==='register'){const name=f.name.value.trim(),wa=f.wa.value.replace(/[\s\-()]/g,'');
    const {data,error}=await sb.auth.signUp({email,password:f.pw.value,options:{emailRedirectTo:back+(next?'?next='+encodeURIComponent(next):''),data:{full_name:name,whatsapp_number:wa}}});if(error)throw error;
    if(data.session){await sb.from('profiles').update({full_name:name,whatsapp_number:wa}).eq('id',data.user.id);location.href=ROOT+(next||'profile.html')}
    else msg('Almost done! We sent a verification link to <b>'+esc(email)+'</b>. Open it, then log in. (If this email already had an account, no new email is sent.)');return}
   const {error}=await sb.auth.signInWithPassword({email,password:f.pw.value});if(error)throw error;
   await S.load((await sb.auth.getSession()).data.session);
   if(S.blocked){msg('This account is blocked.');return}if(!S.profile)throw new Error('Your profile could not be loaded. Please try again.');
   location.href=ROOT+(next||'profile.html')}
  catch(er){msg(esc(errMsg(er)));if(/verify your email/i.test(errMsg(er))&&email)msg(esc(errMsg(er))+' <a href="#" id="rs" style="text-decoration:underline">Resend verification email</a>'),$('#rs').onclick=async ev=>{ev.preventDefault();try{await run(sb.auth.resend({type:'signup',email,options:{emailRedirectTo:back}}));msg('Verification email sent.')}catch(x){msg(esc(errMsg(x)))}}}
  finally{busy.delete('auth');btn.disabled=false}}}
async function resetInit(){const f=$('#rf2'),m=$('#rm');await new Promise(r=>setTimeout(r,600));
 if(!S.user){m.textContent='This reset link is invalid or has expired. Request a new one from the login page.';f.hidden=true;return}
 f.onsubmit=async e=>{e.preventDefault();if(f.pw.value.length<8)return m.textContent='Password must be at least 8 characters.';if(f.pw.value!==f.pw2.value)return m.textContent='Passwords do not match.';
  const b=$('button',f);b.disabled=true;try{await run(sb.auth.updateUser({password:f.pw.value}));m.textContent='Password updated. Redirecting…';setTimeout(()=>location.href='profile.html',1200)}catch(er){m.textContent=errMsg(er);b.disabled=false}}}
async function profile(){const el=$('#pf');if(!S.user)return S.goLogin('profile.html');if(!S.profile){el.innerHTML=errBox(new Error('Your profile could not be loaded.'),true);return}
 const p=S.profile;let orders=[];try{orders=await run(sb.from('orders').select('id,quantity,final_total,status,created_at,products(name)').eq('customer_id',S.user.id).order('created_at',{ascending:false}).limit(20))}catch(e){console.warn(e)}
 el.innerHTML=`<h2>My account</h2><p>Email: <b>${esc(S.user.email)}</b> • Role: <b>${esc(p.role)}</b></p><form id="pff" style="max-width:360px;margin:16px 0"><label>Full name</label><input name="n" required maxlength="80" value="${esc(p.full_name)}"><label>WhatsApp number</label><input name="w" required value="${esc(p.whatsapp_number)}"><button class="btn sm" style="margin-top:10px">Save settings</button></form>
 <form id="pwf" style="max-width:360px;margin:16px 0"><label>New password</label><input name="p" type="password" minlength="8" required autocomplete="new-password"><button class="btn o sm" style="margin-top:10px">Change password</button></form>
 <div class="row">${S.isStaff?'<a class="btn" href="admin/index.html">Admin dashboard</a>':''}<a class="btn o" href="wishlist.html">My wishlist</a><button class="btn d" data-act="logout">Log out</button></div>
 <h3 style="margin:28px 0 8px;font-family:'Hanken Grotesk',sans-serif">My order requests</h3>${orders.length?`<div class="tw"><table><tr><th>Product</th><th>Total</th><th>Status</th><th>Date</th></tr>${orders.map(o=>`<tr><td>${esc(o.products?.name||'—')}</td><td>${tk(o.final_total)}</td><td>${esc(o.status)}</td><td>${new Date(o.created_at).toLocaleDateString()}</td></tr>`).join('')}</table></div>`:'<p style="color:var(--mut)">No order requests yet.</p>'}`;
 $('#pff').onsubmit=async e=>{e.preventDefault();const f=e.target,wa=f.w.value.replace(/[\s\-()]/g,'');if(!/^\+?\d{8,15}$/.test(wa))return toast('Enter a valid WhatsApp number','err');
  try{S.profile=await run(sb.from('profiles').update({full_name:f.n.value.trim(),whatsapp_number:wa}).eq('id',S.user.id).select().single());toast('Saved')}catch(er){toast(errMsg(er),'err')}};
 $('#pwf').onsubmit=async e=>{e.preventDefault();try{await run(sb.auth.updateUser({password:e.target.p.value}));e.target.reset();toast('Password changed')}catch(er){toast(errMsg(er),'err')}}}
// ---------- global click delegation ----------
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=b.dataset.id;
 if(a==='wish'){e.preventDefault();wish(id,b)}else if(a==='quick')quick(id);else if(a==='close')closeM();else if(a==='info'){e.preventDefault();info(id)}
 else if(a==='order')orderNow(id);else if(a==='coupon')applyCoupon(prod(id));else if(a==='like')like(id);else if(a==='logout')S.logout();
 else if(a==='wa')placeOrder(id,b.dataset.c,b);
 else if(a==='video'){const p=prod(id),u=safeUrl(p?.video_url);u?window.open(u,'_blank','noopener,noreferrer'):toast('No review video added yet')}
 else if(a==='thumb'){$('#big').src=b.src;$$('.thumbs img').forEach(x=>x.classList.toggle('on',x===b))}
 else if(a==='delrev'){if(confirm('Delete your review?'))run(sb.from('reviews').delete().eq('id',window._mine.id)).then(async()=>{const pid=Q.get('id');STATS[pid]=(await D.stats())[pid]||STATS[pid];reviews(pid)}).catch(er=>toast(errMsg(er),'err'))}});
// ---------- Pages ----------
(async()=>{
 try{await S.init()}catch(e){console.error(e)}
 let loadErr=null;
 if(['home','shop','product','wishlist'].includes(page)){try{[PRODS,STATS]=await Promise.all([D.products(),D.stats()])}catch(e){loadErr=e}}
 layout();
 if(S.blocked)toast('This account is blocked.','err');
 if(loadErr){$('main').insertAdjacentHTML('afterbegin',errBox(loadErr,true));if(page!=='login')return}
 if(page==='home')await home();
 if(page==='shop')shop();
 if(page==='product')product();
 if(page==='wishlist'){if(!S.user)S.goLogin('wishlist.html');else renderWish()}
 if(page==='login')authInit();if(page==='reset')resetInit();if(page==='profile')profile()})();
async function home(){
 if(!PRODS.length){['sec-cats','sec-best','sec-sale','sec-new','sec-deals'].forEach(i=>$('#'+i).hidden=true);$('#sec-new').insertAdjacentHTML('beforebegin',empty('No products yet','Our catalogue is being prepared — please check back soon.'))}
 D.banners().then(b=>slider($('#slider'),b)).catch(e=>{console.warn(e);$('#slider').remove()});
 const cs=cats();if(cs.length)$('#cats').innerHTML=cs.map(c=>{const p=PRODS.find(x=>x.category===c.name&&x.images[0]);return `<a class="cat2" href="shop.html?cat=${encodeURIComponent(c.name)}"><img src="${esc(img(p?.images[0]))}" alt=""><span class="lb"><span><b>${esc(c.name)}</b><small>${c.n} Products</small></span><i>→</i></span></a>`}).join('');else $('#sec-cats').hidden=true;
 const sorted=[...PRODS].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));if(PRODS.length)grid($('#new'),sorted.slice(0,6));
 const deals=PRODS.filter(p=>p.old_price>p.price);if(deals.length){grid($('#deals'),deals.slice(0,6));$('#sale-t').innerHTML=`Special Offers<br>Up to ${maxDisc()}% OFF`;const im=deals[0].images[0];if(im)$('#saleimg').src=img(im);else $('#saleimg').remove()}else{$('#sec-deals').hidden=true;$('#sec-sale').hidden=true}
 D.best(6).then(ids=>{const ps=ids.map(prod).filter(Boolean);if(ps.length)grid($('#best'),ps);else $('#sec-best').hidden=true});
 D.reviews(null,6).then(rs=>{if(!rs.length)return $('#sec-rev').hidden=true;$('#rvs').innerHTML=rs.map(r=>`<div class="tc"><span class="q">❝</span><p>${esc(r.review_text)}</p><div class="who"><span class="avt">${esc((r.reviewer_name||'C')[0])}</span><div><b>${esc(r.reviewer_name)}</b><small>Customer</small></div>${stars(r.rating)}</div></div>`).join('')}).catch(()=>$('#sec-rev').hidden=true)}
function shop(){const cs=cats();$('#cats').innerHTML=['All',...cs.map(c=>c.name)].map(c=>`<a class="btn ${(Q.get('cat')||'All')===c?'':'o'} sm" href="shop.html${c==='All'?'':'?cat='+encodeURIComponent(c)}">${esc(c)}</a>`).join(' ');
 let ps=[...PRODS];const q=(Q.get('q')||'').toLowerCase();if(q)ps=ps.filter(p=>(p.name+' '+p.category).toLowerCase().includes(q));if(Q.get('cat'))ps=ps.filter(p=>p.category===Q.get('cat'));if(Q.get('deals'))ps=ps.filter(p=>p.old_price>p.price);
 if(Q.get('sort')==='new')ps.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));grid($('#shop'),ps,PRODS.length?'No products found':'No products yet')}
