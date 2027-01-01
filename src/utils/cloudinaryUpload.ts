import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary.js";
import { AppError } from "./http.js";

export const uploadImageBuffer = async (
  buffer: Buffer,
  folder: string,
  filename?: string
): Promise<{ url: string; publicId: string }> => {
  if (!isCloudinaryConfigured) {
    throw new AppError(
      500,
      "Image upload is not configured. Please set Cloudinary environment variables."
    );
  }

  const result = await new Promise<any>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        public_id: filename,
        overwrite: true,
        transformation: [{ width: 1200, height: 1200, crop: "limit", quality: "auto" }],
      },
      (error, uploadResult) => {
        if (error) return reject(error);
        resolve(uploadResult);
      }
    );

    stream.end(buffer);
  });

  return {
    url: result.secure_url as string,
    publicId: result.public_id as string,
  };
};
