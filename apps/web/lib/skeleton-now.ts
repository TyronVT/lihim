/**
 * For what holds the skeletons of a page that opens: they show at once, not after 300 ms. They also
 * follow each other (loading.tsx, then the screen that reads its data), and must not blink between.
 */
export const SKELETON_NOW = "[&_.skeleton]:animate-none [&_.skeleton]:after:[animation-delay:0s]";
