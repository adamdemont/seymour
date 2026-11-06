// The Images module's words (English, US).

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'feedType.Images': 'Images',
  'images.reason.flickr': 'Flickr’s photos',
  'images.reason.pixelfed': 'A Pixelfed account’s photos',
  'images.reason.pictures': { one: 'A picture and few words in {n} of {total} items', other: 'Pictures and few words in {n} of {total} items' },

  'images.module.name': 'Images',
  'images.module.about': 'Pixelfed, Flickr, photo blogs, webcomics and art: a gallery grid, and a full-screen viewer with captions and image descriptions.',

  'images.gallery': 'Pictures',
  'images.open': 'Picture {n} of {total}, full screen',
  'images.viewer': 'Picture viewer',
  'images.previous': 'Previous picture',
  'images.next': 'Next picture',
  'images.close': 'Close the viewer',
  'images.count': 'Picture {n} of {total}',
  'images.alt': 'Description',

  'settings.section.images': 'Images',
  'settings.section.images.intro': 'How picture feeds look in lists, and how their pictures open.',
  'settings.images_layout': 'Layout for image feeds',
  'settings.images_layout.help': 'Until you pick a layout for Images from the list’s own menu.',
  'settings.images_layout.gallery': 'Gallery grid',
  'settings.images_layout.list': 'List',
  'settings.images_tile': 'Thumbnail size',
  'settings.images_tile.help': 'The gallery’s squares.',
  'settings.images_tile.small': 'Small',
  'settings.images_tile.medium': 'Medium',
  'settings.images_tile.large': 'Large',
  'settings.images_full': 'Full-size images',
  'settings.images_full.help': 'When the full pictures download, rather than their thumbnails.',
  'settings.images_full.opened': 'Load when opened',
  'settings.images_full.list': 'Load with the list',
  'settings.images_full.wifi': 'Load with the list on Wi-Fi only',
  'settings.images_captions': 'Captions and image descriptions below the image',
  'settings.images_captions.help': 'In the reader and the full-screen viewer. Screen readers always hear the descriptions.',
  'settings.images_read_full': 'Mark read when viewed full screen',
  'settings.images_read_full.help': 'Opening the viewer marks the item read, whatever the Reading settings say.',
};
