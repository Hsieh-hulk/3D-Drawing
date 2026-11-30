/**
 * True when the main pointer is a finger (phone, iPad), false for a mouse or trackpad. Used to pick wording
 * ("雙指" vs "滾輪") and which export button leads; it never gates a feature.
 */
export function isTouchPrimary(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}
