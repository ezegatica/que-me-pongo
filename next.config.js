/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'i.ezegatica.com' }]
  }
};

module.exports = nextConfig;
