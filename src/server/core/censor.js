// ---------- optional censoring (censor.js) ----------
// CENSOR=on filters names (a flagged name becomes Hero42), room names (refused) and chat (masked with *) for everyone.
// With it off, each player can still choose "Hide bad language in chat" in the lobby, which masks the chat they see.
let censor = null;
try {
  const { makeFilter } = await import('../../../censor.js');
  censor = makeFilter({
    extra: String(process.env.CENSOR_WORDS || '').split(','),
    allow: String(process.env.CENSOR_ALLOW || '').split(','),
  });
} catch (e) {
  if (/^(on|1|true|yes)$/i.test(process.env.CENSOR || '')) console.log(`CENSOR is on, but censor.js could not be loaded (${e.message}), so nothing is filtered`);
}
export { censor };
export const CENSOR_ON = /^(on|1|true|yes)$/i.test(process.env.CENSOR || '') && !!censor;
export const isBad = (t) => !!censor && censor.test(String(t == null ? '' : t));
export const maskBad = (t) => (censor ? censor.mask(String(t)) : String(t));
