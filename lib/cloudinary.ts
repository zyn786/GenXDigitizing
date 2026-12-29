import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export { cloudinary };

// Generate blur placeholder URL (tiny, blurred)
export function getBlurUrl(publicId: string): string {
  return cloudinary.url(publicId, {
    transformation: [{ width: 40, effect: "blur:500", quality: 10, fetch_format: "auto" }],
    secure: true,
  });
}

// Generate thumbnail URL
export function getThumbnailUrl(publicId: string): string {
  return cloudinary.url(publicId, {
    transformation: [{ width: 600, crop: "limit", fetch_format: "auto", quality: "auto" }],
    secure: true,
  });
}
