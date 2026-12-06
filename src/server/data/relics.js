import { BOMB_CAP } from '../config.js';

// ---------- relics ----------
// Permanent, run-long passives (like Isaac's items). Each relic is unique in the party: only one copy exists at a time, whoever holds it
// can hand it to a friend with T, and the drop logic never offers one that someone already owns or that is already lying on the floor.
// ic/col are for the client.
export const RELICS = [
  { id: 'jack', name: 'Jack of All Trades', ic: 'J', col: '#ffd34d', desc: '+1 to every ability modifier, improving all of your checks.' },
  { id: 'mushroom', name: 'Magic Mushroom', ic: 'M', col: '#ff6b6b', desc: 'All stats up: +15% damage, +20 max HP and +8% move speed.' },
  { id: 'wafer', name: 'The Wafer', ic: 'W', col: '#e8d8a8', desc: 'You take 25% less damage from everything.' },
  { id: 'fangs', name: 'Vampire Fangs', ic: 'V', col: '#d01c48', desc: 'Heal 3 HP every time you land a killing blow.' },
  { id: 'bag', name: 'Bomb Bag', ic: 'B', col: '#ffb15a', desc: 'Carry 4 more bombs, and get 2 right now.' },
  { id: 'midas', name: 'Midas Touch', ic: '$', col: '#ffe066', desc: 'Gold you pick up is worth 50% more.', locked: 'shop' },
  { id: 'hanger', name: 'Wire Coat Hanger', ic: 'H', col: '#b8c4d8', desc: 'Your attacks are 15% faster.' },
  { id: 'cat', name: 'Dead Cat', ic: 'C', col: '#9a8cff', desc: 'Survive one killing blow with half your health. Then the cat is gone.' },
  { id: 'dice', name: 'Loaded Dice', ic: 'D', col: '#ffffff', desc: 'A natural 1 on a check is rerolled once.' },
  { id: 'sale', name: 'Steam Sale', ic: '%', col: '#5be37d', desc: 'Everything in the shop costs 25% less for you.', locked: 'shop' },
  { id: 'thorns', name: 'Spiked Collar', ic: 'T', col: '#c9ccd8', desc: 'Enemies that hurt you in melee take 60% of that damage back.' },
  { id: 'cannon', name: 'Glass Cannon', ic: 'G', col: '#8be9ff', desc: '+45% damage, but 30 less max HP.' },
  { id: 'clover', name: 'Four-Leaf Clover', ic: 'L', col: '#6ee77a', desc: 'Every check rolls twice and keeps the better roll.' },
  { id: 'magnet', name: 'Lodestone', ic: 'U', col: '#ff7a7a', desc: 'Gold, hearts and bombs are pulled to you from three times as far.' },
  { id: 'boots', name: 'Winged Boots', ic: 'F', col: '#bfe3ff', desc: '+18% move speed.' },
  { id: 'ring', name: 'Ring of Regeneration', ic: 'R', col: '#7dffa0', desc: 'Heal 1 HP per second once you have gone 4 seconds without being hit.' },
  { id: 'fuse', name: 'Short Fuse', ic: 'S', col: '#ff9b3d', desc: 'Your bombs go off in 0.9 seconds and deal double damage.' },
  { id: 'scav', name: 'Scavenger', ic: 'K', col: '#c4a46b', desc: 'Enemies you kill drop hearts and bombs about twice as often.' },
  { id: 'frost', name: 'Frostbite', ic: 'Q', col: '#9be9ff', desc: 'Your hits have a 12% chance to freeze an enemy solid for 1.5 seconds.' },
  { id: 'adren', name: 'Adrenaline', ic: 'A', col: '#ff5d73', desc: 'Below 35% HP you deal 40% more damage and move 15% faster.' },
  { id: 'mantle', name: 'Holy Mantle', ic: 'O', col: '#fff4b0', desc: 'Blocks the first hit you take on every floor.' },
  { id: 'hourglass', name: 'Hourglass', ic: 'Z', col: '#e8c27a', desc: 'Your class ability recharges 30% faster.' },
  { id: 'compass', name: 'Compass', ic: 'N', col: '#5ac8ff', desc: 'Marks the stairs and the shop on your map at the start of every floor.' },
];
export const hasRelic = (p, id) => p.relics.includes(id);
export const bombCap = (p) => BOMB_CAP + (hasRelic(p, 'bag') ? 4 : 0);
