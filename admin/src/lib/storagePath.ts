const PUBLIC_PREFIX = "/object/public/wallpapers/";

// getPublicUrl() turns a storage path into a full URL under this prefix;
// this is the inverse, so a stored image_url/compressed_url can be turned
// back into the path storage.remove() needs to actually delete the file.
export function storagePathFromPublicUrl(url: string): string | null {
  const index = url.indexOf(PUBLIC_PREFIX);
  if (index === -1) return null;
  const path = url.slice(index + PUBLIC_PREFIX.length);
  return path || null;
}
