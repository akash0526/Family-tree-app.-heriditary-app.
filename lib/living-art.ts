// Original decorative scenery. The litter, leaves and bark are not graph edges.
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const rounded = (value: number) => Number(value.toFixed(3));
const next = random(4493);
const colors = ['#173c38', '#235448', '#306857', '#46785e', '#5b8965', '#7b9f73', '#a5ad70'];
const crowns = [
  [120, 149, 244, 107], [308, 66, 206, 95], [595, 44, 220, 102], [870, 42, 190, 109],
  [1140, 86, 233, 129], [1450, 122, 211, 111], [1509, 390, 124, 147], [-23, 474, 120, 218],
  [420, 230, 145, 56], [1148, 236, 140, 52], [360, 737, 141, 56], [1270, 727, 128, 68],
];

export const leaves = crowns.flatMap(([cx, cy, rx, ry], group) => Array.from({ length: 130 }, (_, i) => {
  const angle = next() * 2 * Math.PI;
  const spread = Math.sqrt(next());
  return { id: `${group}-${i}`, x: rounded(cx + Math.cos(angle) * spread * rx), y: rounded(cy + Math.sin(angle) * spread * ry),
    r: rounded(3 + next() * 16), ratio: rounded(.35 + next() * .45), rotate: rounded(next() * 180), color: colors[Math.floor(next() * colors.length)], opacity: rounded(.35 + next() * .6) };
}));

export const motes = Array.from({ length: 102 }, (_, id) => ({ id, x: next() * 1580, y: 60 + next() * 740, r: 0.8 + next() * 2.3, opacity: .2 + next() * .53 }));
