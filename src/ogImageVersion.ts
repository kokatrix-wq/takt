import { createHash } from 'node:crypto';

const OG_IMAGE_URL = /(\/og-image\.png)(?:\?v=[^"]*)?(?=")/g;

/**
 * Les réseaux sociaux gardent l'image de partage en cache par adresse : à adresse
 * constante, une nouvelle image peut rester invisible. L'empreinte du contenu
 * dans l'adresse la change à chaque nouvelle image, sans geste manuel.
 */
export function versionOgImage(html: string, image: Uint8Array): string {
  const version = createHash('sha256').update(image).digest('hex').slice(0, 10);
  const count = html.match(OG_IMAGE_URL)?.length ?? 0;
  if (count !== 2) {
    throw new Error(`index.html : 2 adresses og-image.png attendues (og:image, twitter:image), ${count} trouvée(s).`);
  }
  return html.replace(OG_IMAGE_URL, `$1?v=${version}`);
}
