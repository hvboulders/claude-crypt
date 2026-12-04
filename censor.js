'use strict';
// A small, dependency-free profanity filter for Crypt (names, room names and chat).
// It is a heuristic, not a guarantee: it catches the common words, simple letter swaps (sh1t, $hit, f.u.c.k) and stretched letters
// (fuuuck), and it matches whole words so that innocent words that merely contain a bad one ("class", "Scunthorpe") are left alone.
// Add your own words with the CENSOR_WORDS setting and exempt words with CENSOR_ALLOW (both comma separated); no need to edit this file.

// ROOTS: words matched as a whole word, with common endings (s, ed, er, ing, y ...) allowed.
const ROOTS = [
  'fuck', 'shit', 'bitch', 'bastard', 'asshole', 'arsehole', 'ass', 'arse', 'dick', 'dickhead', 'cocksucker', 'pussy', 'cunt', 'twat',
  'wank', 'wanker', 'bollocks', 'whore', 'slut', 'slutty', 'piss', 'jizz', 'dildo', 'blowjob', 'handjob', 'porno',
  'bullshit', 'horseshit', 'dumbass', 'jackass', 'motherfucker', 'shithead', 'dipshit', 'douche', 'douchebag', 'scumbag', 'rapist',
  'nigger', 'nigga', 'faggot', 'fag', 'retard', 'retarded', 'tranny',
];
// EXACT: words matched only as themselves (or plural), because adding an ending would catch innocent words (spicy, cocker, cumin, cocking ...).
const EXACT = ['cock', 'prick', 'porn', 'anal', 'cum', 'tit', 'tits', 'boob', 'boobs', 'kike', 'spic', 'chink', 'gook', 'wetback', 'coon', 'paki'];
// SUBSTRING: so rarely part of an innocent word that they are also caught inside other words (motherfucker, fuckface, shitlord ...).
const SUBSTRING = ['fuck', 'shit', 'bitch', 'whore', 'faggot', 'asshole', 'arsehole', 'cocksucker', 'dickhead', 'bullshit', 'jackass', 'dumbass'];
const ENDINGS = '(?:s|es|ed|er|ers|ing|ings|in|y|ie|ies|z|a|ah|head|heads|face|lord|stain)?';
const LEET = { '@': 'a', '4': 'a', '3': 'e', '1': 'i', '!': 'i', '|': 'i', '0': 'o', '$': 's', '5': 's', '7': 't', '+': 't', '€': 'e', '£': 'l', '¡': 'i' };
const HOMO = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ɡ: 'g', ο: 'o', α: 'a', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ρ: 'p', τ: 't' };
const IGNORE = /[­​-‏⁠﻿‪-‮]/;

// normalise: one array entry per kept character, with where it came from in the original text
const ALNUM = /[0-9a-zÀ-ɏͰ-ӿ]/i;
function normalise(text) {
  const out = [], idx = [], chars = [...String(text)];
  let i = 0;
  for (let k = 0; k < chars.length; k++) {
    const ch = chars[k], at = i; i += ch.length;
    if (IGNORE.test(ch)) continue;
    const prevAl = k > 0 && ALNUM.test(chars[k - 1]), nextAl = k + 1 < chars.length && ALNUM.test(chars[k + 1]);
    const d = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
    for (const c of d) {
      let m = HOMO[c] || c;
      if (LEET[c]) { // a trailing ! or + is punctuation, not a letter ("ass!"); symbols like $ and @ count when they touch a letter
        const sym = /[!|+¡]/.test(c); if (/[0-9]/.test(c) || (sym ? nextAl : prevAl || nextAl)) m = LEET[c];
      }
      out.push(/[a-z]/.test(m) ? m : (/\s/.test(m) ? ' ' : '.')); idx.push(at);
    }
  }
  return { s: out.join(''), idx, end: i };
}
const rx = (w) => w.replace(/[^a-z]/g, '').split('').map((c) => c + '+').join('');

function makeFilter(opts) {
  const o = opts || {};
  const clean = (l) => (l || []).map((w) => String(w).toLowerCase().replace(/[^a-z]/g, '')).filter((w) => w.length >= 2);
  const extra = clean(o.extra), allow = new Set(clean(o.allow).concat(['shiitake', 'shiitakes', 'shitake', 'shitakes']));
  const roots = [...new Set(ROOTS.concat(extra))].filter((w) => !allow.has(w));
  const whole = new RegExp('^(?:' + roots.map(rx).join('|') + ')' + ENDINGS + '$');
  const exact = new RegExp('^(?:' + [...new Set(EXACT.concat([]))].filter((w) => !allow.has(w)).map(rx).join('|') + ')s?$');
  const subs = SUBSTRING.filter((w) => !allow.has(w));
  const inner = subs.length ? new RegExp(subs.map(rx).join('|')) : null;
  const letterOnly = (t) => t.replace(/[^a-z]/g, '');
  const squash = (t) => t.replace(/(.)\1+/g, '$1');
  const bad = (t) => { // is this single word bad?
    if (t.length < 2 || allow.has(t) || allow.has(squash(t))) return false;
    if (whole.test(t) || exact.test(t)) return true;
    if (inner && t.length >= 4 && inner.test(t)) return true;
    return false;
  };
  // every [start, end) range (in the normalised text) that is a bad word
  function find(text) {
    const n = normalise(text), s = n.s, hits = [];
    const re = /[a-z]+/g; let m;
    const toks = [];
    while ((m = re.exec(s))) { toks.push({ t: m[0], a: m.index, b: m.index + m[0].length }); if (bad(m[0])) hits.push([m.index, m.index + m[0].length]); }
    // letters spread out one by one: "f u c k", "f.u.c.k", "s-h-i-t"
    for (let i = 0; i < toks.length; i++) {
      if (toks[i].t.length !== 1) continue;
      let j = i, run = '';
      while (j < toks.length && toks[j].t.length === 1 && (j === i || toks[j].a - toks[j - 1].b <= 2)) { run += toks[j].t; j++; }
      if (run.length >= 3) {
        for (let a = i; a < j; a++) for (let b = a + 3; b <= j && b - a <= 14; b++) { if (bad(toks.slice(a, b).map((x) => x.t).join(''))) hits.push([toks[a].a, toks[b - 1].b]); }
      }
      i = j - 1;
    }
    return { n, hits };
  }
  const test = (text) => find(text).hits.length > 0;
  function mask(text, ch) {
    const src = String(text), { n, hits } = find(src); if (!hits.length) return src;
    const star = ch || '*', cover = new Array(src.length).fill(false);
    for (const [a, b] of hits) { const from = n.idx[a], to = b < n.idx.length ? n.idx[b] : n.end; for (let k = from; k < to; k++) cover[k] = true; }
    let out = ''; for (let k = 0; k < src.length; k++) out += cover[k] && !/\s/.test(src[k]) && !/[.\-_,]/.test(src[k]) ? star : src[k];
    return out;
  }
  return { test, mask };
}
module.exports = { makeFilter };
