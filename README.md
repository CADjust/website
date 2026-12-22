# cadjust.org

Source of the CADjust website, <https://cadjust.org>.

CADjust connects AutoCAD with JAG3D: import field data, adjust the geodetic
network by least squares and see the result in the drawing. It is free and
open source.

## How the site is published

Cloudflare publishes the `public` folder on every push to the `main` branch,
as static files of a Worker named `cadjust`. There is no build step: what is
in `public` is the site. The settings are in `wrangler.jsonc`.

| Setting in the Cloudflare dashboard | Value                 |
| ----------------------------------- | --------------------- |
| Project name                        | `cadjust`             |
| Build command                       | (empty)               |
| Deploy command                      | `npx wrangler deploy` |

## Files

- `wrangler.jsonc` — which folder Cloudflare serves, and under which name
- `public/index.html` — the page, with its styles inside; for now a
  work-in-progress notice
- `public/404.html` — shown for an address that does not exist
- `public/favicon.svg` — the mark: a crosshair inside a confidence ellipse
