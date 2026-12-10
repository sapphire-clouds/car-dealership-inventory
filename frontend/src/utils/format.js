/** "+5" / "−2" with a real minus sign, for stock deltas. */
export function signed(n) {
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`;
}
