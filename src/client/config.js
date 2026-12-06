// Runtime configuration. An empty serverUrl means "use the same origin" (the
// normal Node-hosted game). scripts/build-static.mjs replaces this file in dist/
// with the public game-server URL when deploying the client to Cloudflare Pages.
window.CRYPT_CONFIG = Object.assign({ serverUrl: '' }, window.CRYPT_CONFIG || {});
