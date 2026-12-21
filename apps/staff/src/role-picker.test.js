import { expect, test } from 'vitest';
import { canCook, canTakePayment } from '@dusko/core/permissions.js';
import { staffShellsFor } from './role-picker.js';

test('each role only gets the areas it may work in', () => {
  expect(staffShellsFor({ role: 'CHEF' })).toEqual(['kitchen']);
  expect(staffShellsFor({ role: 'WAITER' })).toEqual(['service']);
  expect(staffShellsFor({ role: 'CASHIER' })).toEqual(['cashier', 'service']);
  expect(staffShellsFor({ role: 'MANAGER' })).toEqual(['kitchen', 'cashier', 'service']);
  // A person with two roles gets both areas.
  expect(staffShellsFor({ role: 'WAITER', roles: ['CHEF'] })).toEqual(['kitchen', 'service']);
  expect(staffShellsFor({ role: 'CUSTOMER' })).toEqual([]);
});

test('only cashiers and managers take money; only the kitchen and managers move batches', () => {
  expect(['ADMIN', 'MANAGER', 'CASHIER', 'WAITER', 'CHEF'].filter(role => canTakePayment({ role }))).toEqual(['ADMIN', 'MANAGER', 'CASHIER']);
  expect(['ADMIN', 'MANAGER', 'CASHIER', 'WAITER', 'CHEF'].filter(role => canCook({ role }))).toEqual(['ADMIN', 'MANAGER', 'CHEF']);
});
