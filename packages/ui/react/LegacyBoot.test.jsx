import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { StrictMode } from 'react';
import { LegacyBoot } from './LegacyBoot.jsx';

describe('LegacyBoot', () => {
  it('starts the legacy app (after the commit) and renders nothing', async () => {
    const start = vi.fn();
    const { container } = render(<LegacyBoot start={start} />);
    expect(start).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(start).toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it('leaves idempotency to the legacy start function under StrictMode', async () => {
    let runs = 0;
    let booted = false;
    const start = () => { if (booted) return; booted = true; runs++; };
    render(<StrictMode><LegacyBoot start={start} /></StrictMode>);
    await Promise.resolve();
    expect(runs).toBe(1);
  });
});
