const F = (n: number) => 'dec13-frost-' + String(n).padStart(3, '0');

export const FROST_AVATAR_RITUAL = F(16);

export const FROST_COMBO_RECIPES: readonly [string, string, string][] = [
  ['ccr-blue-124', 'ccr-blue-133', 'ccr-blue-139'],
  ['ccr-blue-132', 'ccr-blue-125', 'ccr-blue-140'],
  ['ccr-blue-033', 'ccr-blue-034', 'ccr-blue-059'],
  ['ccr-blue-049', 'ccr-blue-050', 'ccr-blue-056'],
  ['ccr-blue-096', 'ccr-blue-097', 'ccr-blue-103'],
  ['gbr-v2-blue-100', 'gbr-v2-blue-101', 'gbr-v2-blue-102'],
  [F(4), F(5), F(6)],
  ['dec12-blue-018', F(10), F(11)],
  ['dec12-blue-019', F(18), F(19)],
  ['dec12-blue-023', F(22), F(23)],
];

export const LEVIATHAN_PIECES = [
  'dec11-blue-039',
  'dec11-blue-040',
  'dec11-blue-041',
  'dec12-blue-leviathan-fin',
] as const;

export const LEVIATHAN_COMBO = 'dec12-blue-leviathan-dance';
