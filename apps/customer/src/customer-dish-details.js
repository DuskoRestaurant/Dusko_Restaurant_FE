const definitions=[['BEST_SELLER','Bán chạy','popular'],['SPICY','Món cay','spicy'],['VEGETARIAN','Món chay','vegetarian']];
export function customerDishBadges(product) {
  const tags=new Set(Array.isArray(product.tags)?product.tags:[]);
  return definitions.filter(([key])=>tags.has(key)).map(([key,label,tone])=>({key,label,tone}));
}
export function nextDishQuantity(quantity,delta,max) {
  return Math.max(1,Math.min(Math.max(1,max),quantity+delta));
}
export function dishNotePlaceholder(product={}) {
  const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d');
  const name=normalize(product.name),category=normalize(product.category?.name);
  const drink=/^(bia|nuoc|tra|ca phe|cafe|sinh to|ep|ruou|soda|cocktail|mocktail)\b/;
  const food=/^(canh|com|goi|lau|rau|thit|ca|tom|muc|ga|bo|heo|bun|mi|pho|khoai|sup|banh)\b/;
  if(drink.test(name)||(!food.test(name)&&/(do uong|giai khat|bia|ruou|ca phe)/.test(category)))return 'Ví dụ: ít đá, dùng lạnh…';
  if(name.startsWith('lau ')||category.includes('lau'))return 'Ví dụ: ít cay, nước lẩu để riêng…';
  if(/trang mieng|kem|banh ngot/.test(category))return 'Ví dụ: ít ngọt, sốt để riêng…';
  return 'Ví dụ: ít cay, không hành…';
}
export function customerDishImages(product={}) {
  return [...new Set([product.imageUrl,...(Array.isArray(product.imageUrls)?product.imageUrls:[]),...(Array.isArray(product.images)?product.images.map(image=>typeof image==='string'?image:image?.url):[])].filter(url=>typeof url==='string'&&url.trim()))];
}
