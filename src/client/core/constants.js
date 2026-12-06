// Static client constants and the canvas/DOM handles used everywhere.
const TILE = 32; let VIS_T = 8; // VIS_T: how far you see, in tiles (a floor modifier can shrink it)
const CLS = [
  { n: 'Warrior', col: '#ff6b5a', d: 'Tough front-liner. Wide sword sweeps. Ability: Whirlwind — a big spin that hits everything around you. Secondary (Q): Shield Bash — a short, heavy shove with huge knockback and little damage.', w: [22, 5, '#cfd3e6'] },
  { n: 'Rogue', col: '#7ddc6f', d: 'Fast and fragile. Rapid dagger stabs, crits. Ability: Shadowstep — a dash that dodges attacks, then rolls Stealth: pass and you vanish (a hidden Rogue hits for triple damage, and awake monsters lose track of you beyond 3 tiles). Secondary (Q): Dagger Toss — a thrown dagger with an archer\'s reach (it can crit, and out of stealth it is a sneak attack).', w: [15, 3, '#e8f5e0'] },
  { n: 'Cleric', col: '#ffe27a', d: 'The party\'s lifeline. Heavy mace. Ability: Prayer — a timing ring closes on you; press the ability key again as it meets the gold ring. Perfect heals more, farther and recharges faster; mistimed heals less. Secondary (Q): Holy Bolt — a projectile that heals the first hurt ally it touches, and damages enemies.', w: [20, 5, '#d9b86a'] },
  { n: 'Ranger', col: '#5ac8ff', d: 'Ranged damage dealer. Shoots arrows from a safe distance, so stay behind the front line and kite. Ability: Volley — a fan of seven arrows. Your arrows stay lodged in enemies. Secondary (Q): Short Sword — a slash that pulls your arrows out for bonus damage on each.', w: [0, 0, '#fff'] },
  { n: 'Lancer', col: '#ffa24d', d: 'Long-reach spear thrusts that outrange everything. Ability: Lunge — charge through enemies, piercing each one. Every enemy you hit extends the charge, and you can steer it with the mouse. Secondary (Q): Molotov — lobbed ahead, it shatters into a pool of fire that burns anything standing in it.', w: [34, 3, '#c9d4e8'] },
  { n: 'Mage', col: '#b78cff', d: 'Fragile glass cannon. Arcane bolts burst on impact and splash nearby enemies. Ability: Elements — each cast uses the next one: Fireball (explodes, sets enemies alight), Chain Lightning (jumps between enemies and stuns) and Frost Nova (damages and freezes everything around you). Secondary (Q): a blast of the element your staff glows with: Flamethrower, Lightning Blast (a line through everything) or Icicle Spray (three hits freeze). It does not advance the cycle.', w: [22, 3, '#8a5a2b'] },
];
const ECOL = ['#6bd36b', '#d8d8e0', '#9b6bd3', '#4f8f3a', '#c0392b', '#7a4fb0'];
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const mm = document.getElementById('mm'), mctx = mm.getContext('2d');
const $ = (id) => document.getElementById(id);
