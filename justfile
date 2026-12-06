# Crypt development and deployment tasks.
#
# Common use:
#   just                 # list recipes
#   just check           # syntax-check every server and client file
#   just serve           # run the game server locally
#   just build           # build the static client into dist/
#   just deploy          # build + deploy the client to Cloudflare Pages
#   just deploy-render   # trigger a Render deploy for the game server
#
# Cloudflare Pages needs the public game-server URL and Cloudflare credentials:
#   export CRYPT_SERVER_URL=https://crypt.onrender.com
#   export CLOUDFLARE_API_TOKEN=...
#   export CLOUDFLARE_ACCOUNT_ID=...
#   export CLOUDFLARE_PAGES_PROJECT=crypt   # optional, defaults to "crypt"
#
# The game server must allow the Pages origin for its API/WebSocket:
#   ALLOWED_ORIGINS=https://crypt.pages.dev,https://crypt.example.com

set shell := ["bash", "-uc"]

pages_project := env_var_or_default("CLOUDFLARE_PAGES_PROJECT", "crypt")
pages_branch := env_var_or_default("CLOUDFLARE_PAGES_BRANCH", "preview")

default:
    @just --list

# Check Node syntax for the server and every classic client script.
check:
    #!/usr/bin/env bash
    set -euo pipefail
    node --check server.js
    node --check censor.js
    node --check scripts/build-static.mjs
    find src/server -name '*.js' -print0 | xargs -0 -n1 node --check
    find src/client -name '*.js' -print0 | xargs -0 -n1 node --check
    echo "syntax OK"

# Run the game server (HTTP + WebSocket) on port 3000.
serve:
    npm start

# Run the game server with friendly fire disabled.
serve-friendly-off:
    npm run nofriendlyfire

# Build the static client into dist/. Pass a URL if CRYPT_SERVER_URL is not set:
#   just build https://crypt.onrender.com
build server_url="":
    #!/usr/bin/env bash
    set -euo pipefail
    url="{{server_url}}"
    if [[ -z "$url" ]]; then url="${CRYPT_SERVER_URL:-}"; fi
    CRYPT_SERVER_URL="$url" node scripts/build-static.mjs

# Build and preview the static site with Wrangler's local Pages server.
preview-static server_url="": check
    #!/usr/bin/env bash
    set -euo pipefail
    url="{{server_url}}"
    if [[ -z "$url" ]]; then url="${CRYPT_SERVER_URL:-}"; fi
    CRYPT_SERVER_URL="$url" node scripts/build-static.mjs
    if command -v wrangler >/dev/null 2>&1; then wr=(wrangler); else wr=(npx --yes wrangler@latest); fi
    "${wr[@]}" pages dev dist

# Build and deploy the client to Cloudflare Pages.
deploy-cloudflare server_url="":
    #!/usr/bin/env bash
    set -euo pipefail
    url="{{server_url}}"
    if [[ -z "$url" ]]; then url="${CRYPT_SERVER_URL:-}"; fi
    if [[ -z "$url" ]]; then
      echo "Set CRYPT_SERVER_URL to the public game server origin, or run: just deploy-cloudflare https://crypt.onrender.com" >&2
      exit 1
    fi
    just check
    CRYPT_SERVER_URL="$url" node scripts/build-static.mjs
    project="${CLOUDFLARE_PAGES_PROJECT:-{{pages_project}}}"
    if command -v wrangler >/dev/null 2>&1; then wr=(wrangler); else wr=(npx --yes wrangler@latest); fi
    "${wr[@]}" pages deploy dist --project-name "$project"
    echo "Deployed client to Cloudflare Pages project: $project"

# Build and deploy a preview branch to Cloudflare Pages.
deploy-cloudflare-preview server_url="":
    #!/usr/bin/env bash
    set -euo pipefail
    url="{{server_url}}"
    if [[ -z "$url" ]]; then url="${CRYPT_SERVER_URL:-}"; fi
    if [[ -z "$url" ]]; then
      echo "Set CRYPT_SERVER_URL to the public game server origin." >&2
      exit 1
    fi
    just check
    CRYPT_SERVER_URL="$url" node scripts/build-static.mjs
    project="${CLOUDFLARE_PAGES_PROJECT:-{{pages_project}}}"
    branch="${CLOUDFLARE_PAGES_BRANCH:-{{pages_branch}}}"
    if command -v wrangler >/dev/null 2>&1; then wr=(wrangler); else wr=(npx --yes wrangler@latest); fi
    "${wr[@]}" pages deploy dist --project-name "$project" --branch "$branch"
    echo "Deployed preview ($branch) to Cloudflare Pages project: $project"

# Trigger a new deploy of the Node game server on Render.
deploy-render hook="":
    #!/usr/bin/env bash
    set -euo pipefail
    target="{{hook}}"
    if [[ -z "$target" ]]; then target="${RENDER_DEPLOY_HOOK_URL:-}"; fi
    if [[ -z "$target" ]]; then
      echo "Set RENDER_DEPLOY_HOOK_URL (Render Dashboard -> service -> Deploy Hook)." >&2
      exit 1
    fi
    curl -fsS -X POST "$target" >/dev/null
    echo "Render deploy triggered."

# Deploy both halves: the Pages client and the Render game server.
deploy-all: deploy-cloudflare deploy-render

# Short alias for the common static deploy.
deploy server_url="": (deploy-cloudflare server_url)

# Remove build and Wrangler output.
clean:
    rm -rf dist .wrangler
