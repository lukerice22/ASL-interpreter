/**
 * learningData.ts
 *
 * Word lists for each game level and scoring constants.
 * All words deliberately avoid J and Z, which require motion to sign.
 */

export interface Level {
  id: number;
  name: string;
  emoji: string;
  description: string;
  words: string[];
}

export const LEVELS: Level[] = [
  {
    id: 0,
    name: 'Starter',
    emoji: '🌱',
    description: '3-letter words · common, easy-to-hold signs',
    words: ['CAT', 'DOG', 'SUN', 'HAT', 'BAT', 'CAN', 'WIN', 'BUS', 'CUP', 'OWL'],
  },
  {
    id: 1,
    name: 'Beginner',
    emoji: '🌿',
    description: '4-letter words · building fluency',
    words: ['BALL', 'CAKE', 'FISH', 'HAND', 'TALK', 'KITE', 'TREE', 'SWIM', 'BIRD', 'MOON'],
  },
  {
    id: 2,
    name: 'Intermediate',
    emoji: '🌳',
    description: '5-letter words · multi-syllable challenge',
    words: ['APPLE', 'WATER', 'HOUSE', 'TABLE', 'CHAIR', 'BREAD', 'THINK', 'PLANT', 'SMILE', 'MUSIC'],
  },
  {
    id: 3,
    name: 'Advanced',
    emoji: '🔥',
    description: '6+ letter words · test your stamina',
    words: ['FINGER', 'FAMILY', 'FLOWER', 'SCHOOL', 'FRIEND', 'BUTTER', 'SILVER', 'MOTHER', 'WINTER', 'CAMERA'],
  },
  {
    id: 4,
    name: 'Expert',
    emoji: '⚡',
    description: 'Long words · ultimate finger-spelling workout',
    words: ['ALPHABET', 'PRACTICE', 'PICTURE', 'WELCOME', 'PROBLEM', 'SURFACE', 'COUNTRY'],
  },
];

/** Alphabet practice "word" — the full ASL finger-spelling sequence (no J or Z). */
export const ALPHABET_WORD = 'ABCDEFGHIKLMNOPQRSTUVWXY';

// ─── Scoring ──────────────────────────────────────────────────────────────

/** Base points awarded for each correctly signed letter. */
export const LETTER_SCORE = 100;

/** Additional points per streak level (multiplied by current streak count). */
export const STREAK_BONUS = 10;

/** Flat bonus awarded when an entire word is completed. */
export const WORD_BONUS_PER_LETTER = 20;
