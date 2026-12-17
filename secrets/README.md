# secrets/

Local credentials. Git ignores everything in this folder except this README.

## cloudflare.env — deploying to Cloudflare Pages

The GitHub Pages workflow publishes every push to main. A repository that can't use it (a private one on GitHub's free plan has no Pages), or whose pushes shouldn't all go out, publishes from the maintainer's computer instead: `npm run deploy` in `src/`, to Cloudflare Pages (the free plan is enough). Nothing runs it but a person, so the site changes when someone decides it should; a forgotten deploy leaves the previous version up.

It refuses while this file is incomplete or `src/` or the trail folder has uncommitted changes, so what goes out is a commit. Then it runs `npm run check`, creates the Pages project on first use (production branch `main`), runs `npm run build` with the project's address, which the page needs whole for a shared link's preview picture, and deploys `src/dist/` to it as production. It touches no other project. A project created beforehand in the dashboard with another production branch would get preview deployments instead.

The file, to be filled in:

    CLOUDFLARE_ACCOUNT_ID= CLOUDFLARE_API_TOKEN= CLOUDFLARE_PAGES_PROJECT=
    # THEMENWEG_TRAIL=
    # THEMENWEG_UNLISTED=1

- `CLOUDFLARE_ACCOUNT_ID` — the 32-character account ID. In the Cloudflare dashboard, Workers & Pages → Overview, right-hand column; or in the URL after `dash.cloudflare.com/`.
- `CLOUDFLARE_API_TOKEN` — an API token (My Profile → API Tokens → Create Token → Custom token), limited to that one account, with these permissions:
  - Account · Cloudflare Pages · Edit — the project and its deployments
  - Account · Account Settings · Read — wrangler looks up the account

  No zone permissions are needed while the site uses its `pages.dev` address. An expiry date (TTL) on the token is a good idea.
- `CLOUDFLARE_PAGES_PROJECT` — the Pages project's name. The site's address becomes `<name>.pages.dev`; where another account holds that name, Cloudflare gives the project another address, which the deploy prints.
- `THEMENWEG_TRAIL` — the folder under `trails/` to publish, needed where there are several (docs/design/trail-content.md, Building and checking).
- `THEMENWEG_UNLISTED` — `1` for a site whose address is given only to the people it is for (a preview for a publisher, a demo): its pages ask search engines not to list them or follow their links, by a robots meta tag and, on Cloudflare Pages, an `X-Robots-Tag` header on every file. It doesn't hide the site from anyone who has or guesses the address. The setting also marks the site as a demo to whoever the link reaches: "Demo" across the map and on every card, a note on the overview, in the page's title and in a shared link's preview, and no word that the publisher published it or checked its translations (src/app/style.css, .demo-mark).

The deploy takes these names from this file only and ignores them in the shell, so the file alone says which trail goes to which project.

## cloudflare.&lt;target&gt;.env — a further site from the same repository

Where one repository publishes more than one site (several trails, or one trail at a second address), each further site has a file of its own, `cloudflare.<target>.env` (lower-case letters, digits and hyphens), and `npm run deploy -- <target>` publishes it:

    CLOUDFLARE_PAGES_PROJECT=
    # THEMENWEG_TRAIL=
    # THEMENWEG_UNLISTED=1

It holds no credentials: the account and the token are `cloudflare.env`'s, so rolling the token touches one file. It inherits nothing else from `cloudflare.env` either: a target's file without a project is refused rather than sent to the default's, and one without a trail takes the only folder under `trails/`, not the default's trail. `npm run deploy` without a target publishes what `cloudflare.env` names. The first line the deploy prints names the trail, the project and the file it read.

## folder.&lt;target&gt;.env — a site beside a publisher's own website

A publisher whose website runs on a CMS (Drupal, TYPO3) can have the site as a folder beside it, at an address of its domain. `npm run deploy -- <target>` then builds it for that address into `src/dist-<target>/`, for whoever has access to the server to put there; it needs no account. Like a deploy to Cloudflare it refuses uncommitted work and runs the check first.

    THEMENWEG_SITE_URL=https://example.org/trail/
    # THEMENWEG_TRAIL=
    # THEMENWEG_UNLISTED=1

- `THEMENWEG_SITE_URL` — the address the folder will answer at, on https, where location works: a shared link's preview picture, the pages' canonical addresses and `sitemap.xml` need it whole.
- `THEMENWEG_TRAIL`, `THEMENWEG_UNLISTED` — as in `cloudflare.env`.

The server has to serve the folder's files as they are, and a folder's `index.html` at the folder's address (a station's page, `…/trail/7/`, is `7/index.html`). The Apache under a CMS does by the CMS's own `.htaccess`: what exists as a file or a folder is served, every other address goes to the CMS. An nginx set up for the CMS alone may not serve a folder's `index.html`; there the site stays on Cloudflare, under a name of the publisher's domain pointed at it (a CNAME). The domain's `robots.txt` is the CMS's; the site's `sitemap.xml` is for whoever holds the domain in a search engine's console.

Such servers often let browsers keep static files for long, up to a year, the pages included, and a browser that kept an older page asks for that build's files. So `src/dist-<target>/` keeps the `assets/` of every earlier build (the rest is replaced each time): whether it replaces the folder on the server or is copied over it, nothing a kept page asks for is missing. The folder's `.htaccess` asks Apache to have pages checked on every visit; a server that reads a folder's `.htaccess` but doesn't let it set headers answers the folder with error 500 because of it, and then the file goes (it says so itself).

If the token leaks, roll it in the dashboard (API Tokens → ⋯ → Roll) and put the new value here.

## .env — speech by ElevenLabs

    ELEVENLABS_API_KEY=

Read by `src/build/make-audio.py`, where a trail names an ElevenLabs voice (docs/design/trail-content.md, Making the speech); the environment's value goes before it. `npx -y @elevenlabs/cli@latest onboard init`, run in this folder, signs in and writes the file. The key spends the account's credits.
