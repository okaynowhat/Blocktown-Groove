/**
 * Colours every district shares. Each district's building colours, grass and sky are in its
 * DistrictLook (game/districts.ts), from the 2D DIST entries.
 */
/** Placed blocks and the crown confetti keep Downtown's six building colours everywhere. */
export const BLOCK_COLORS = ['#e4572e', '#4f86c6', '#f2c14e', '#8f6ac4', '#3fa796', '#d96c9f'] as const;

export const COLORS = {
  road: '#4a4e5a',
  roadLine: '#e9e4d0',
  pavement: '#b9bcc6',
  water: '#3a86c8',
  stageA: '#5b3f8c',
  stageB: '#7a4f9e',
  stageEdge: '#ffd43b',
  trunk: '#7a5230',
  leaves: ['#3f9a4a', '#4caf50', '#57b65e'],
  window: '#2f3a52',
  windowLit: '#ffe8a3',
  roof: '#5a5f6e',
  speaker: '#22252e',
  speakerCone: '#3a3d4d',
  cloud: '#ffffff',
} as const;
