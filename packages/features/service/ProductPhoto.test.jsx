import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { PhotoFallback, ProductPhoto } from './ProductPhoto.jsx';

afterEach(cleanup);

test('a broken .product-photo becomes a placeholder only where the console asks for it', () => {
  const product = { name: 'Bò', imageUrl: 'https://cdn.example/bo.webp' };
  const console = render(<PhotoFallback.Provider value><ProductPhoto product={product} /><ProductPhoto product={product} className="kt-photo" /></PhotoFallback.Provider>);
  const [photo, kitchen] = console.container.querySelectorAll('img');
  expect(photo.getAttribute('referrerpolicy')).toBe('no-referrer');
  fireEvent.error(photo); fireEvent.error(kitchen);
  const placeholder = console.container.querySelector('.product-photo.no-photo');
  expect(placeholder.textContent).toBe('Ảnh không tải được');
  expect(console.container.querySelector('img.kt-photo')).toBeTruthy();
  cleanup();
  const staff = render(<ProductPhoto product={product} />);
  fireEvent.error(staff.container.querySelector('img'));
  expect(staff.container.querySelector('img.product-photo')).toBeTruthy();
  expect(render(<ProductPhoto product={{ name: 'X', imageUrl: 'javascript:1' }} />).container.querySelector('.no-photo').getAttribute('aria-label')).toBe('Chưa có ảnh món');
});
