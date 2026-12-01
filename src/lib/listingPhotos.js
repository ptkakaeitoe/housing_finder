export const MAX_LISTING_PHOTOS = 10;
export function listingPhotos(listing) {
  return listing?.image_paths?.length ? listing.image_paths : listing?.image_path ? [listing.image_path] : [];
}
export function validateListingPhotos(files, existingCount = 0) {
  if (files.length + existingCount > MAX_LISTING_PHOTOS) return 'Add up to 10 photos per listing.';
  for (const file of files) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
      return `${file.name}: choose a JPG, PNG or WebP image, up to 5 MB.`;
    }
  }
  return '';
}

// Deletes a listing and then its photos from storage. Photo cleanup is best effort:
// the listing is already gone, so a storage error must not be reported as a failed delete.
export async function deleteListingWithPhotos(client, listingId) {
  const { data, error } = await client.from('listings').delete().eq('id', listingId).select('image_path,image_paths');
  if (error) throw error;
  const paths = [...new Set((data ?? []).flatMap(listingPhotos))];
  if (paths.length) {
    const { error: storageError } = await client.storage.from('listing-images').remove(paths);
    if (storageError) console.warn('Listing photos were not removed:', storageError.message);
  }
}
