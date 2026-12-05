import { supabase, isSupabaseConfigured } from '../lib/supabase';

export const STORAGE_BUCKET = 'shop-assets';

/**
 * Compress an image file client-side (max 600x600 JPEG) for fast rural 4G upload.
 */
function compressImage(file, maxSize = 600, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Image compression failed'));
              return;
            }
            resolve(blob);
          },
          'image/jpeg',
          quality
        );
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Upload compressed shop or product image to Supabase Storage bucket `shop-assets`.
 * Path format: <shopId>/<folder>/<timestamp>.jpg
 */
export async function uploadImageToBucket({ file, shopId, folder = 'products' }) {
  if (!file) throw new Error('No file selected');
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured');
  }
  if (!shopId) {
    throw new Error('Shop ID not available');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Internet connection required to upload photos');
  }

  const blob = await compressImage(file);
  const filePath = `${shopId}/${folder}/${Date.now()}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, blob, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: true,
    });

  if (uploadError) {
    throw new Error(uploadError.message || 'Image upload failed');
  }

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}
