// Each module group's icon (layout pass, December 20): shown in the panel's group headings, on the
// Modules screen's group cards and in Go anywhere, tinted with the group's color (var(--g), which
// the theme gives each group). Names are app/Icon.jsx's (its own drawings or app/icons-lucide.js).

/** @type {Record<import('./registry.js').Group, string>} */
export const GROUP_ICON = {
  core: 'modules',
  business: 'store',
  career: 'briefcase',
  education: 'grad-cap',
  entertainment: 'clapperboard',
  family: 'users',
  finances: 'wallet',
  food: 'utensils',
  government: 'civic',
  health: 'heart-pulse',
  hobbies: 'scissors',
  home: 'house',
  legal: 'scale',
  local: 'pin',
  nature: 'leaf',
  personal: 'target',
  safety: 'shield',
  social: 'chat',
  technology: 'laptop',
};
