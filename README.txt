FAITH - static site for GitHub Pages (no admin panel, no reviews)

1. Create a free GitHub account and a new PUBLIC repository (e.g. "faith").
2. Upload EVERYTHING in this folder (including the hidden .nojekyll file) to the repo root.
   Tip: drag the folder contents into github.com > Add file > Upload files (upload in batches if it asks).
3. Repo Settings > Pages > Source: "Deploy from a branch", Branch: main, folder: / (root). Save.
4. Custom domain: in Settings > Pages type your domain and tick "Enforce HTTPS".
   Also create a file named CNAME in the repo containing only your domain, e.g.  www.yourdomain.com
   DNS at your registrar:
     www  ->  CNAME  ->  YOUR-USERNAME.github.io
     apex (yourdomain.com) -> A records: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
5. Replace  https://YOUR-DOMAIN.com  with your real domain in: index.html, robots.txt, sitemap.xml.

EDITING PRODUCTS / PRICES / STOCK: edit store-data.json, then upload it again. Images live in /catalog.
Orders still go through WhatsApp.
