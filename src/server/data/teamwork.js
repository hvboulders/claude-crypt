export const MARK_SECS = 8, MARK_BONUS = 1.25, MARK_GAP = 1000;     // focus marks: ping an enemy and everyone deals 25% more to it for a while
export const GIVE_RANGE = 96, GIVE_GAP = 300;                       // gifting to a teammate who is standing close
export const PLATE_R = 20, TWIN_HOLD = 1.2, GATE_GRACE = 0.3;        // co-op puzzles: pressure plates and the vault gate
export const RITE_NEED = 14, RITE_MIN = 2, RITE_WAVES = 3;           // ritual circle: seconds with two people inside, waves that come while it runs
export const newStat = () => ({ taken: 0, bombs: 0, gifts: 0, marks: 0, banked: 0, bosses: 0, puzzles: 0, goals: 0, healed: 0, buffed: 0, built: 0 }); // what the end-of-run awards are made from
export const SHRINE_BOON = 1.25, SKIN_PER = 0.92;
