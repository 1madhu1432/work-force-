# HydroSense Workforce: deploy guide

A static site with no build step. Upload this whole folder as it is.

## Before you deploy (5 minutes)

1. **Domain.** In `js/site-config.js`, replace `https://workforce.hydrosense.store` in
   `productionOrigins` with the real address the page will live on. Lead saving,
   Clarity and the Meta Pixel only switch on when the page is served from a listed address.
2. **Lead backend.** `js/site-config.js` sets `"industry": "workforce"`. Confirm your
   Supabase `fit-submit` function accepts that value (or set it to one it already accepts).
3. **Booking link.** The page uses your firefighter Calendly event. To use a separate
   workforce event, change the link in two places:
   - `js/site-config.js` → `bookingUrl`
   - `js/sections/s08.js` → `const CAL = '...'`
   Note: the Calendly event is 30 minutes but the page says "Book a 10-minute call".
4. **Privacy page.** `privacy.html` is adapted from the firefighter site. Have whoever owns
   your privacy policy review it before launch.

## Option A: Vercel (same host as the firefighter site)

**Drag and drop:** vercel.com → Add New → Project → deploy this folder
(Framework preset: "Other", no build command, output directory: `.`).

**Command line:**
```bash
npm i -g vercel
cd HydroSense-Workforce-Site
vercel            # first deploy, answer the prompts
vercel --prod     # production deploy
```
Then in the project: Settings → Domains → add `workforce.hydrosense.store`
and add the DNS record Vercel shows you at your domain provider.

## Option B: Netlify

app.netlify.com/drop → drag this folder in. Then Domain settings → add custom domain.

## Option C: Any web host / cPanel

Upload everything in this folder to the web root (or a sub-folder such as `/workforce/`).
Keep the folder structure exactly as it is.

## Check after deploying

- Open the page on desktop and phone; sections should fade in as you scroll.
- Submit the form with a Gmail address: it should be refused.
- Submit with a company email, a leadership role and 10+ workers: it should save and
  offer "Open the scheduler" (Calendly).
- Confirm the lead appears in your backend.

## What's in the folder

```
index.html          the page
privacy.html        privacy policy (review before launch)
css/site.css        styles
js/                 page runtime, form client, config
js/sections/        one script per section (s01 hero … s10 FAQ/footer; s05 = awards)
assets/             logos, awards and product images from the firefighter site
stock/              Unsplash photos (free for commercial use)
```
