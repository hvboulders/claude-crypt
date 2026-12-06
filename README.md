Co-op multiplayer dungeon crawler with melee and ranged classes, bombs, secret rooms, DnD-style skill checks and optional friendly fire.\
No dependencies.

To use this game, run the link listed underneath the description, and a run will begin.
Up to 8 people can play at one time in the server.
Otherwise, to run your own games you can download all files and run it locally:

```sh
just serve
# or: npm start
```

Then open <http://localhost:3000>. `just serve-friendly-off` (or
`npm run nofriendlyfire`) starts a server with friendly fire disabled, and the
optional environment variables are documented in `render.yaml`.

Run `just` to list all development and deployment recipes.

Crypt is currently in development by Claude. I do not consider it my own game, and it is simply an experiment.

Have fun!

## Deployment

The game has two halves:

- the **game server** (`node server.js`), which owns rooms, WebSockets and state
- the **static client** (`index.html` + `src/client/`), which can be hosted anywhere

You can host both together on Render (the default), or host the client on
Cloudflare Pages and point it at a Render game server.

### Node hosting (Render)

`render.yaml` deploys the Node server and serves the client itself. Automatic
deploys from Git work normally; to trigger one from the CLI, create a Render
deploy hook and run:

```sh
export RENDER_DEPLOY_HOOK_URL='https://api.render.com/deploy/srv-...'
just deploy-render
```

### Cloudflare Pages (static client)

The static build goes into `dist/`. It rewrites `src/client/config.js` with the
public game-server URL, so the Pages frontend knows where to send API requests
and the WebSocket:

```sh
export CRYPT_SERVER_URL='https://crypt.onrender.com'   # your game server
export CLOUDFLARE_API_TOKEN='...'                     # Pages edit token
export CLOUDFLARE_ACCOUNT_ID='...'
export CLOUDFLARE_PAGES_PROJECT='crypt'               # optional

just deploy
```

Useful related recipes:

```sh
just build https://crypt.onrender.com   # build dist/ only
just preview-static                     # build + wrangler pages dev dist
just deploy-cloudflare-preview          # deploy a preview branch
```

The first time, create the Pages project if it does not exist yet:

```sh
npx wrangler pages project create crypt --production-branch main
```

Finally, allow the Pages origin on the game server. Set this environment variable
on Render, then redeploy the server:

```sh
ALLOWED_ORIGINS=https://crypt.pages.dev,https://crypt.example.com
```

Without that, browsers will block the cross-origin `/party` and `/leaderboard`
requests and the WebSocket upgrade. Same-origin requests are always allowed, so
local development and the all-in-one Node deployment need no extra setting.
List every origin you use (`https://crypt.pages.dev`, preview URLs, a custom
domain, and the `www` variant if it is enabled).

For Cloudflare's Git integration instead of the CLI, use build command
`npm run build` (or `just build` if `just` is available in the build image),
output directory `dist`, and add `CRYPT_SERVER_URL` as a Pages environment
variable.

## Source layout

`server.js` is a small entry point and `index.html` is the page shell; the
implementation lives under `src/`:

```
server.js                 server entry point
index.html                page shell (loads the client scripts in order)
censor.js                 optional profanity filter used by the server and clients
CENSORING.md              how the optional language filter works
justfile                  development, build and deploy tasks
wrangler.toml             Cloudflare Pages project config (dist/ output)
scripts/build-static.mjs  builds dist/ for Cloudflare Pages or another static host
src/
  server/
    config.js             environment switches and shared tuning values
    data/                 classes, enemies, relics, checks, shop, modifiers and biome data
    core/                 shared game state, rooms, language filter, math and collision
    world/                dungeon generation, secrets, puzzles, hazards and floor setup
    game/                 combat, abilities, enemies, loot, shops, runs and tick loop
    net/                  WebSocket framing, snapshots, sessions and invites
    social/               leaderboard, version lookup, vote kick and housekeeping
    http/                 HTTP routes, static files and the WebSocket upgrade
    main.js               boots the rooms and starts the tick/listener
  client/
    config.js             runtime server URL (replaced in the static build)
    core/                 constants and shared mutable client state
    net/                  server protocol handling and API/WebSocket URL helpers
    social/               chat/filter, emotes, pins, invites, run-end and vote-kick UI
    ui/                   room picker, shop, shrine, gifting and skill-check panels
    input/                keyboard/mouse, touch controls and input packets
    render/               fog, biomes, hazards, sprites, minimap, HUD and frame loop
    styles.css            all client styling
    boot.js               starts timers and the render loop after every script loads
```

Client files are classic scripts rather than ES modules, so they intentionally
share one global lexical scope and must be loaded in dependency order. Add a new
`<script src="/src/client/...">` tag to `index.html` (before `boot.js`) when you
add a client file. Server files are native ES modules and can be imported normally.
