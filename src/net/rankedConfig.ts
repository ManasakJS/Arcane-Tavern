export const spark = import.meta.env.VITE_SPARK === '1';
export const rankedPvpEnabled = spark && import.meta.env.VITE_RANKED_PVP === '1';
export const rankedOrigin = 'https://arcane-tavern-pvp-production.up.railway.app';
