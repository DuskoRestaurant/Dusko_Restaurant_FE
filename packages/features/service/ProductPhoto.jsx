import { API_BASE } from '@dusko/core/api.js';

/** Same element as productPhoto(): a menu photo, or a "no photo" placeholder. */
export function ProductPhoto({ product, className = 'product-photo' }) {
  const src = product.imageUrl || '';
  if (/^\/dishes\/[a-z0-9-]+\.(?:png|jpg|webp)$/.test(src)) return <img className={className} src={src} alt={product.name} loading="lazy" />;
  if (/^\/api\/uploads\/dishes\/[a-f0-9-]+\.(?:png|jpg|webp)$/.test(src)) return <img className={className} src={API_BASE + src} alt={product.name} loading="lazy" />;
  let url;
  try { url = new URL(src); if (!['https:', 'http:'].includes(url.protocol)) throw new Error(); }
  catch { return <div className={`${className} no-photo`} aria-label="Chưa có ảnh món">Chưa có ảnh</div>; }
  return <img className={className} src={url.href} alt={product.name} loading="lazy" referrerPolicy="no-referrer" />;
}
