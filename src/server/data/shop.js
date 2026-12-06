// ---------- shop ----------
// Personal upgrades bought with the gold each player picks up. The shopkeeper sets up in a different room on every floor.
export const POTION_MAX = 2, POTION_HEAL = 0.5, POTION_CD = 0.8; // potions are stocked, not drunk on the spot: up to POTION_MAX per person, used with R
export const SHOP_ITEMS = [
  { id: 'potion', name: 'Health Potion', desc: 'Stocks a potion (up to 2). Press R to drink: restores half of your max HP.', max: POTION_MAX },
  { id: 'dmg', name: 'Whetstone', desc: '+10% damage per level.', base: 40, max: 5 },
  { id: 'hp', name: 'Iron Heart', desc: '+20 max HP per level.', base: 50, max: 5 },
  { id: 'spd', name: 'Swift Boots', desc: '+6% move speed per level.', base: 40, max: 4 },
  { id: 'atk', name: 'Quick Grip', desc: '8% faster attacks per level.', base: 60, max: 4 },
  { id: 'ab', name: 'Focus Charm', desc: '12% faster ability recharge per level.', base: 50, max: 4 },
  { id: 'bombs', name: 'Bomb Bundle', desc: '+3 bombs. Break rocks and cracked walls (B).', max: 0 },
];
export const SHOP_RANGE = 72;
export const newUps = () => ({ dmg: 0, hp: 0, spd: 0, atk: 0, ab: 0 });

// Bosses (and the shopkeeper when he turns on you) are tougher than ordinary monsters and scale much harder with party size: one player's damage
// is worth a lot more than 18% of a boss's health, and a bigger party should not melt him.
export const BOSS_HP_MULT = 1.5, BOSS_NP_SCALE = 0.5;
export const bossNpMul = (np) => 1 + BOSS_NP_SCALE * (Math.max(1, np) - 1);

// The Stone Shrine: found behind some cracked walls, it cannot be broken. It holds the party's shared bank and sells things the shopkeeper does not.
// kind 'lvl': levels you keep (max); 'held': one you carry until it is used up; 'floor': a party-wide boon, once per floor, paid from the bank first.
export const SHRINE_ITEMS = [
  { id: 'skin', name: 'Stoneskin', desc: 'Take 8% less damage per level.', kind: 'lvl', max: 4 },
  { id: 'luck', name: "Gambler's Coin", desc: '+15% gold from pickups per level.', kind: 'lvl', max: 3 },
  { id: 'phoenix', name: 'Phoenix Feather', desc: 'When a blow would knock you down, you rise at 40% health instead. One use; buy another to restock.', kind: 'held', max: 1 },
  { id: 'rubbing', name: "Cartographer's Rubbing", desc: 'Reveals the whole floor for the party. Paid from the group bank first. Once per floor.', kind: 'floor', max: 1 },
  { id: 'bless', name: "Shrine's Blessing", desc: 'The whole party deals +25% damage until the next floor. Paid from the group bank first. Once per floor.', kind: 'floor', max: 1 },
  { id: 'spring', name: 'Mending Spring', desc: 'Heals every living party member to full. Paid from the group bank first. Once per floor.', kind: 'floor', max: 1 },
];
export const newSh = () => ({ skin: 0, luck: 0, phoenix: 0 });
