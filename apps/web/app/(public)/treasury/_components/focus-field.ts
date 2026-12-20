/**
 * Puts the focus on a field that has an error, and its message in view. The message is below the
 * field, so without this the pinned button can cover it.
 */
export function focusField(id: string) {
  document.getElementById(id)?.focus();
  // The message shows with the next render.
  requestAnimationFrame(() => document.getElementById(`${id}-error`)?.scrollIntoView({ block: "nearest" }));
}
