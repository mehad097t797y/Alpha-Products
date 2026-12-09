# Premium Store — Supabase edition (HTML + CSS + Vanilla JS, GitHub Pages ready)

Same design as the original demo; the localStorage data layer is replaced by your existing Supabase project.
No build step. Files: `index/shop/product/wishlist/profile/login/register/reset.html`, `admin/index.html`, `assets/js/{store,app,admin}.js`, `assets/css/style.css`.

## One-time setup (in this order)
1. **Run `supabase_additional_migrations.sql` once** (SQL Editor). It is additive + idempotent; it does not touch existing tables' data, policies, Owner records or Storage policies. Without it: WhatsApp contacts, coupons/price verification, reviews list, like counts, Admin Product Records and Owner admin-tools will show a "backend function is missing" message.
2. (Optional) `supabase_inspect_readonly.sql` — read-only; use it to compare your real columns/policies/constraints with what the frontend expects.
3. **Supabase → Authentication → URL Configuration**: set *Site URL* to your GitHub Pages URL and add these *Redirect URLs*:
   `https://<user>.github.io/<repo>/login.html` and `https://<user>.github.io/<repo>/reset.html` (add `http://localhost:8000/...` for local tests).
4. Optional banner description: the migration adds `banners.description`; then set `BANNER_DESC:true` in `assets/js/store.js` (CFG).

## Deploy to GitHub Pages
Push the contents of this folder to a repo (root of `main`) → Settings → Pages → Deploy from branch `main` / `(root)`. Local test: `python3 -m http.server 8000`.

## Security notes
Only the publishable key is in the code. All permissions are enforced by RLS / SECURITY DEFINER functions; hidden buttons are UX only. Prices and coupons for WhatsApp orders are recomputed on the server (`quote_order` / `place_whatsapp_order`); orders are stored as `requested`.
