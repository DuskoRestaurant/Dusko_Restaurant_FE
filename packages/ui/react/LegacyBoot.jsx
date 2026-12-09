import { useEffect } from 'react';

/**
 * Starts a vanilla (pre-React) module exactly once.
 *
 * Bridge used during the migration: the legacy code keeps owning its DOM while
 * React owns the entry point. Renders nothing.
 */
export function LegacyBoot({ start }) {
  useEffect(() => { start(); }, [start]);
  return null;
}
