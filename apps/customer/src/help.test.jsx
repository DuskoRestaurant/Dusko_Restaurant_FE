// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { Help } from './Help.jsx';

afterEach(cleanup);

test('suggested questions sit in one row that scrolls sideways and fill the question box', () => {
  const { container } = render(<Help token="t" request={async () => ({ answer: '' })} />);
  fireEvent.click(container.querySelector('.help-toggle'));
  const row = container.querySelector('.help-suggestions');
  const buttons = row.querySelectorAll('button');
  expect(buttons.length).toBe(5);
  fireEvent.click(buttons[1]);
  expect(container.querySelector('#restaurant-question').value).toBe(buttons[1].textContent);
  // jsdom does no layout: check the rule that keeps the row on one line and swipeable.
  const css = readFileSync(resolve(process.cwd(), 'apps/customer/src/customer-help.css'), 'utf8');
  const rule = css.match(/\.help-suggestions\{[^}]*\}/)[0];
  expect(rule).toContain('flex-wrap:nowrap');
  expect(rule).toContain('overflow-x:auto');
  expect(css).toMatch(/\.help-suggestions button\{[^}]*white-space:nowrap/);
});
