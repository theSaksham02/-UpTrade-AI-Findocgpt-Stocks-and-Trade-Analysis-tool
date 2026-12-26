// Canonical origin for metadata, sitemap and robots. Set NEXT_PUBLIC_SITE_URL once a custom domain exists.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://uptrade-ai.vercel.app'
).replace(/\/$/, '')
