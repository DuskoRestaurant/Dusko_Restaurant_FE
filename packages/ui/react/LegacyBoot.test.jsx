import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { StrictMode } from 'react';
import { LegacyBoot } from './LegacyBoot.jsx';

describe('LegacyBoot', () => {
  it('starts the legacy app and renders nothing', () => {
    const start = vi.fn();
    const { container } = render(<LegacyBoot start={start} />);
    expect(start).toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it('leaves idempotency to the legacy start function under StrictMode', () => {
    let runs = 0;
    let booted = false;
    const start = () => { if (booted) return; booted = true; runs++; };
    render(<StrictMode><LegacyBoot start={start} /></StrictMode>);
    expect(runs).toBe(1);
  });
});
