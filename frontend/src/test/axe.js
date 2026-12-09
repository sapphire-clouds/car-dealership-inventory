import axe from 'axe-core';

/** Run axe on the whole document. Contrast is skipped: jsdom does not compute styles. */
export async function axeViolations() {
  const results = await axe.run(document.body, {
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`);
}
