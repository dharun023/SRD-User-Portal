/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['pg', 'bcryptjs', 'exceljs', 'cloudinary'],
};

module.exports = nextConfig;
