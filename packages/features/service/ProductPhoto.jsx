import { createContext, useContext, useState } from 'react';
import { API_BASE } from '@dusko/core/api.js';

/** When true (management console), a .product-photo that fails to load is replaced by a placeholder. */
export const PhotoFallback = createContext(false);

function Photo({ className, ...props }) {
  const fallback = useContext(PhotoFallback) && className.split(' ').includes('product-photo');
  const [failed, setFailed] = useState(false);
  if (failed) return <div className={`${className} no-photo`}>Ảnh không tải được</div>;
  return <img className={className} loading="lazy" onError={fallback ? () => setFailed(true) : undefined} {...props} />;
}

/** A menu photo, or a "no photo" placeholder. */
export function ProductPhoto({ product, className = 'product-photo' }) {
  const src = product.imageUrl || '';
  if (/^\/dishes\/[a-z0-9-]+\.(?:png|jpg|webp)$/.test(src)) return <Photo key={src} className={className} src={src} alt={product.name} />;
  if (/^\/api\/uploads\/dishes\/[a-f0-9-]+\.(?:png|jpg|webp)$/.test(src)) return <Photo key={src} className={className} src={API_BASE + src} alt={product.name} />;
  let url;
  try { url = new URL(src); if (!['https:', 'http:'].includes(url.protocol)) throw new Error(); }
  catch { return <div className={`${className} no-photo`} aria-label="Chưa có ảnh món">Chưa có ảnh</div>; }
  return <Photo key={url.href} className={className} src={url.href} alt={product.name} referrerPolicy="no-referrer" />;
}
