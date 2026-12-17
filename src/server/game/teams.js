import { PARTY_CLASSES } from '../config.js';
import { game } from '../core/state.js';

// ---------- teams (skirmish) ----------
// In a skirmish room every fighter lives in `players`, hero or raider class alike, and carries p.sk (the team number). Outside a skirmish game.sk is null, so everyone in `players` is one side and nothing below changes a thing.
export const isRaiderClass = (c) => c >= PARTY_CLASSES;
export const sameSide = (a, b) => !game.sk || a.sk === b.sk; // allies: heals, songs, wards and revives only reach these
export const hostile = (a, b) => !!game.sk && a.sk !== b.sk;
export const hostileProxy = (e, owner) => !e.px || !game.sk || e.px.sk !== owner.sk; // may this attacker's blow land on this stand-in?
