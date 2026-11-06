// The Images section of Settings (2.3.1), with the Requirements' defaults. Keep gallery
// images offline comes with keeping a gallery's pictures, after this slice.

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  { key: 'images_layout', section: 'images', type: 'choice', fallback: 'gallery', options: ['gallery', 'list'] },
  { key: 'images_tile', section: 'images', type: 'choice', fallback: 'medium', options: ['small', 'medium', 'large'] },
  { key: 'images_full', section: 'images', type: 'choice', fallback: 'opened', options: ['opened', 'list', 'wifi'] },
  { key: 'images_captions', section: 'images', type: 'switch', fallback: true },
  { key: 'images_read_full', section: 'images', type: 'switch', fallback: true },
];
