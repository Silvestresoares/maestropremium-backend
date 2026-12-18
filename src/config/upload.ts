import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryStorage } from 'multer-storage-cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: async (req, file) => {
    // Para aceitar arquivos de áudio e pdf, definimos o resource_type como 'auto'
    const extension = file.originalname.split('.').pop();
    const nameWithoutExt = file.originalname.replace(/\s/g, '_').split('.')[0];
    return {
      folder: 'maestro_cifras_uploads',
      resource_type: 'auto',
      public_id: `${Date.now()}-${nameWithoutExt}`,
    };
  },
});

export const uploadConfig = {
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
  },
};
