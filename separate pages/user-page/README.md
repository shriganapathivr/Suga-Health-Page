# Suga.health

Front-end demo of the Suga.health website: medical weight loss, hair growth and sexual health.

Plain HTML, CSS and JavaScript. There is no backend yet.

## Run locally

```bash
npx http-server . -p 5173 -c-1
```

Then open http://localhost:5173

## What is in here

- `index.html`, `weight-loss.html`, `hair-growth.html`, `sexual-health.html`: the main pages
- `semaglutide.html`, `tirzepatide.html`, `minoxidil.html`, `minoxidil-finasteride.html`, `oral-minoxidil.html`, `sildenafil.html`, `tadalafil.html`, `dapoxetine.html`: one page per medicine
- `consult.html`: the single-page consultation form
- `dashboard.html`: the account area (profile, cart, chat, settings)
- `app.js`, `consult.js`, `dashboard.js`, `idle.js`, `med-page.js`: scripts
- `styles.css`, `mobile.css`, `pc-layout.css`, `glass-buttons.css`, `consult.css`, `dashboard.css`, `med-page.css`, `ro-style.css`, `hair-growth.css`: styles
- `assets/`: images and videos

## Demo limits

- Sign-in is a demo: the OTP step sends no SMS and any 6 digits are accepted. Accounts, carts, chats and consultations are stored only in the visitor's own browser (localStorage).
- The idle sign-out is front-end only. Real session expiry must be enforced by a server.
- The medical text (medicine pages, consultation questions, safety information) is general information written for this demo and needs clinician review before real use.
- Review images and sample reviews are placeholders.
