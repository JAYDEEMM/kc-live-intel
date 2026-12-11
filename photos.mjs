// Venue photos from Wikimedia Commons, credited as their licenses require. Venues not listed show no photo.
export const PHOTOS = {
  'GEHA Field at Arrowhead Stadium': ['Arrowhead Stadium (Kansas City).jpg', 'Quintin Soloviev', 'CC BY 4.0'],
  'Kauffman Stadium': ['Kauffman2017.jpg', 'Chibears85', 'CC BY-SA 4.0'],
  'Allen Fieldhouse': ['Ian Balinger Kansas Jayhawks Allen Fieldhouse March 2026.jpg', 'Ian Ballinger', 'CC BY-SA 4.0'],
  'Crown Center': ['Crown Center 3 Kansas City MO.jpg', 'Charvex', 'public domain'],
  'T-Mobile Center': ['Kansas City June 2022 14 (T-Mobile Center).jpg', 'Michael Barera', 'CC BY-SA 4.0'],
  'Kauffman Center for the Performing Arts': ['Kauffman Center for Performing Arts 2.jpg', 'Rex Hughes', 'CC BY-SA 4.0'],
  'Starlight Theatre': ['Starlight Theatre Stage.jpg', 'Duedate2010', 'CC BY-SA 4.0'],
  'The Granada': ['Granada Theater Lawrence Kansas.jpg', 'Catboy69', 'CC0'],
  'Folly Theater': ['Folly Theater burlesk.jpg', 'unknown photographer', 'public domain'],
  'Knuckleheads': ['KnuckleHeads Saloon-East Bottoms.jpg', 'Joe Smith', 'CC BY-SA 2.0'],
  'Swinney Center': ['UMKC Nima 03.jpg', 'Nightryder84', 'CC BY-SA 4.0'],
  'Kansas City Symphony': ['Kansas City Symphony in Helzberg Hall.jpg', 'Brit By Birth', 'CC BY-SA 4.0'],
  'Nelson-Atkins Museum of Art': ['Exterior of Nelson-Atkins Museum of Art.jpg', 'Yungryan07', 'CC BY-SA 4.0'],
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// HTML for a venue's photo and credit, or '' when there is none.
export function venuePhoto(venue) {
  const p = PHOTOS[venue];
  if (!p) return '';
  const [file, by, license] = p;
  const name = encodeURIComponent(file.replaceAll(' ', '_'));
  const page = `https://commons.wikimedia.org/wiki/File:${name}`;
  return `<figure class="photo"><a href="${page}" target="_blank" rel="noopener"><img src="https://commons.wikimedia.org/wiki/Special:FilePath/${name}?width=480" alt="${esc(venue)}" loading="lazy"></a>` +
    `<figcaption>Photo: <a href="${page}" target="_blank" rel="noopener">${esc(by)}, ${esc(license)}</a></figcaption></figure>`;
}
