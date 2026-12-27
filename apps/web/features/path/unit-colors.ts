// One colour per topic ("unit"), cycling. Full class names so Tailwind finds them.
export const UNIT_COLORS = [
  {
    banner: 'bg-green-subtle text-text-green border-green-ring',
    node: 'bg-green-vivid',
    ring: 'ring-green-ring',
  },
  {
    banner: 'bg-blue-subtle text-text-blue border-blue-ring',
    node: 'bg-blue-vivid',
    ring: 'ring-blue-ring',
  },
  {
    banner: 'bg-purple-subtle text-text-purple border-purple-ring',
    node: 'bg-purple-vivid',
    ring: 'ring-purple-ring',
  },
  {
    banner: 'bg-orange-subtle text-text-orange border-orange-ring',
    node: 'bg-orange-vivid',
    ring: 'ring-orange-ring',
  },
  {
    banner: 'bg-teal-subtle text-text-teal border-teal-ring',
    node: 'bg-teal-vivid',
    ring: 'ring-teal-ring',
  },
  {
    banner: 'bg-pink-subtle text-text-pink border-pink-ring',
    node: 'bg-pink-vivid',
    ring: 'ring-pink-ring',
  },
] as const;

export const unitColor = (topicIndex: number) => UNIT_COLORS[topicIndex % UNIT_COLORS.length]!;

/** Horizontal offsets (in px) that make the road wind left and right. */
const WAVE = [0, 44, 72, 44, 0, -44, -72, -44] as const;
export const waveOffset = (index: number) => WAVE[index % WAVE.length]!;
