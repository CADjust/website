# cadjust.org

Source of the CADjust website, <https://cadjust.org>.

CADjust connects AutoCAD with JAG3D: import field data, adjust the geodetic
network by least squares and see the result in the drawing. It is free and
open source.

## How the site is published

Cloudflare Pages publishes the `public` folder of the `main` branch. There is
no build step: what is in `public` is the site.

| Setting                | Value    |
| ---------------------- | -------- |
| Framework preset       | None     |
| Build command          | (empty)  |
| Build output directory | `public` |

## Files

- `public/index.html` — the page, with its styles inside; for now a
  work-in-progress notice
- `public/404.html` — shown for an address that does not exist
- `public/favicon.svg` — the mark: a crosshair inside a confidence ellipse
