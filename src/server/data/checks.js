// ---------- checks ----------
// d20 + ability modifier (+ proficiency bonus if your class is trained) against a difficulty class. A natural 20 always
// succeeds spectacularly and a natural 1 always goes wrong, whatever the numbers say.
export const CHECKS = [
  { id: 'insight', name: 'Insight', ab: ['wis'], dc: 12, cd: 40, desc: 'Study the dungeon around you. Reveals nearby map and may point out a secret room. A natural 20 reveals far more.' },
  { id: 'stealth', name: 'Stealth', ab: ['dex'], dc: 13, cd: 45, desc: 'Slip out of sight: sleeping monsters do not notice you and awake ones lose track unless you get close. Your first attack from the shadows hits much harder. (The Rogue does this with every Shadowstep.)' },
  { id: 'haggle', name: 'Persuasion', ab: ['cha'], dc: 12, once: true, ctx: 'shop', desc: 'Haggle with the shopkeeper, once per floor. A good roll gets you a deal. A disaster makes him attack.' },
  { id: 'intimidate', name: 'Intimidation', ab: ['str', 'cha'], dc: 15, once: true, ctx: 'shop', desc: 'Shake the shopkeeper down for gold, once per floor. If he is not scared, he fights you.' },
];
