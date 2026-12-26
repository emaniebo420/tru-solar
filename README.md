# TruSolar

Marketing site and solar proposal calculator for TruSolar, a residential and
commercial solar design & installation company in the Philippines.

The site is a static, build-free HTML/CSS/JS project — no framework, no
bundler, no backend. It can be served from any static file host (or opened
directly in a browser) with no setup beyond the files in this repo.

## Pages

- **`index.html`**: headline with a monthly bill estimate, company facts,
  systems by property type, installation process, savings comparison (shown
  after a calculator run), completed installations, customer comments, about,
  FAQ and contact form.
- **`calculator.html`**: five-step calculator for property type, electricity
  use, project type and an optional address. The result shows system size,
  cost, savings and payback, and the number of panels and battery size can be
  changed.

## Project structure

```
.
├── index.html              # Landing page markup
├── calculator.html         # Solar Design Studio wizard markup
├── css/
│   ├── base.css            # Design tokens, fonts, reset, buttons, header (all pages)
│   ├── landing.css         # Styles for index.html
│   └── calculator.css      # Styles for calculator.html
├── js/
│   ├── model.js            # Sizing, savings and pricing model (single source of truth)
│   ├── landing.js          # Menu, bill estimate, savings section, contact form
│   └── calculator.js       # Wizard state machine and rendering
├── assets/
│   ├── favicon.svg         # Logo
│   ├── og-image.png        # Link preview, logo and text only (1200x630)
│   ├── LICENSE-tabler-icons.txt
│   └── fonts/              # Self-hosted Inter and Sora (variable woff2)
├── robots.txt
├── sitemap.xml
└── README.md
```

Both pages share `css/base.css` so colours, type and buttons cannot drift apart.
Every number shown on the site (calculator, homepage example card, savings
projection) comes from `js/model.js`. To change pricing, offset or yield
assumptions, edit the `CONFIG` object at the top of that file.

## Electricity rate

`CONFIG.RATE_PER_KWH` and `CONFIG.RATE_PERIOD` in `js/model.js` come from
Meralco's monthly rate advisory. Change both when the rate changes. The
estimate panel in `index.html` also holds fixed fallback values for visitors
without JavaScript; update them at the same time.

## Completed installations

The list in `index.html` (`#projects`) comes from posts on TruSolar's Facebook
page. It gives the location and equipment only. Add a customer's name or words
only with their permission.

## Images and icons

The site has no photos or illustrations. Icons are from
[Tabler Icons](https://tabler.io/icons) 3.62.0 (MIT, see
`assets/LICENSE-tabler-icons.txt`), copied as inline SVG `<symbol>` elements at
the top of each page. To add one, copy its paths from the Tabler package into a
new `<symbol>`.

Add only photos of TruSolar's own installations, with the owner's permission.
Remove location data (EXIF) from each file before committing it.

## Running locally

No build step is required. Serve the directory with any static file server,
for example:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/index.html`.

## Contact form

The contact form on `index.html` opens the visitor's email client via a
`mailto:` link pre-filled with their submitted details, addressed to
`trusolarmanila@gmail.com`. There is no backend — submissions are not stored or
processed server-side.

## Notes

- `robots.txt`, `sitemap.xml`, the canonical links and the Open Graph URLs point
  at the Vercel address (`https://tru-solar.vercel.app/`).
  Update them once a custom domain is connected.
- This is proprietary business content for TruSolar, not an open-source
  project, so the repository has no license of its own. The Tabler Icons
  notice covers the icons only.
