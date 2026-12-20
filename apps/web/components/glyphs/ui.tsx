import { createGlyph } from "./glyph";

// Lihim line icons, ui group. Inventory and drawing rules: design/ICONS.md.
// Arrow heads step 3 units each way (arms ≈ 4 at 45°, shared by every arrow in
// the set); chevron arms run 4. Status circles keep the withheld gap at half past one.

export const ArrowLeft = createGlyph(
  "arrowLeft",
  <>
    <path d="M19.5 12h-15" />
    <path d="M7.5 9l-3 3 3 3" />
  </>,
);
export const ArrowRight = createGlyph(
  "arrowRight",
  <>
    <path d="M4.5 12h15" />
    <path d="M16.5 9l3 3-3 3" />
  </>,
);
export const ArrowUp = createGlyph(
  "arrowUp",
  <>
    <path d="M12 19.5v-15" />
    <path d="M9 7.5l3-3 3 3" />
  </>,
);
export const ArrowDown = createGlyph(
  "arrowDown",
  <>
    <path d="M12 4.5v15" />
    <path d="M9 16.5l3 3 3-3" />
  </>,
);
export const ChevronRight = createGlyph("chevronRight", <path d="M10 8l4 4-4 4" />);
export const ChevronDown = createGlyph("chevronDown", <path d="M8 10l4 4 4-4" />);
export const ChevronsUpDown = createGlyph(
  "chevronsUpDown",
  <>
    <path d="M8 9.5l4-4 4 4" />
    <path d="M8 14.5l4 4 4-4" />
  </>,
);
export const Plus = createGlyph(
  "plus",
  <>
    <path d="M12 5.5v13" />
    <path d="M5.5 12h13" />
  </>,
);
export const Minus = createGlyph("minus", <path d="M5.5 12h13" />);
export const Close = createGlyph(
  "close",
  <>
    <path d="M7 7l10 10" />
    <path d="M17 7L7 17" />
  </>,
);
// Short arm 4.5, long arm 9.5: the tick leans right of centre, like a mark on a slip.
export const Check = createGlyph("check", <path d="M5 12.5l4.5 4.5L19 7.5" />);
export const Success = createGlyph(
  "success",
  <>
    <path d="M19.5 7A9 9 0 1 1 17 4.5" />
    <path d="M8.5 12l2.5 2.5 4.5-5" />
  </>,
);
export const Alert = createGlyph(
  "alert",
  <>
    <path d="M19.5 7A9 9 0 1 1 17 4.5" />
    <path d="M12 7.5v5" />
    <circle cx="12" cy="16" r="1" fill="currentColor" stroke="none" />
  </>,
);
export const Info = createGlyph(
  "info",
  <>
    <path d="M19.5 7A9 9 0 1 1 17 4.5" />
    <circle cx="12" cy="8" r="1" fill="currentColor" stroke="none" />
    <path d="M12 11v5" />
  </>,
);
export const More = createGlyph(
  "more",
  <>
    <circle cx="6" cy="12" r="1.25" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
    <circle cx="18" cy="12" r="1.25" fill="currentColor" stroke="none" />
  </>,
);
// The last line is short: something is held back.
export const Menu = createGlyph("menu", <path d="M4 7H20M4 12H20M4 17H14" />);
export const Edit = createGlyph(
  "edit",
  <>
    <path d="M4 20L5 15.5L15.5 5A2.12 2.12 0 0 1 18.5 8L8 18.5Z" />
    <path d="M13 7.5L16 10.5" />
  </>,
);
export const Undo = createGlyph(
  "undo",
  <>
    <path d="M4.5 9H14A5.5 5.5 0 0 1 14 20H9.5" />
    <path d="M8.5 5L4.5 9L8.5 13" />
  </>,
);
// One tray, for files that leave this device or come back to it.
export const Download = createGlyph(
  "download",
  <>
    <path d="M4 15V17A3 3 0 0 0 7 20H17A3 3 0 0 0 20 17V15" />
    <path d="M12 4V14.5M9 11.5L12 14.5L15 11.5" />
  </>,
);
export const Upload = createGlyph(
  "upload",
  <>
    <path d="M4 15V17A3 3 0 0 0 7 20H17A3 3 0 0 0 20 17V15" />
    <path d="M12 14.5V4M9 7L12 4L15 7" />
  </>,
);
// Three quarters of a ring. Button turns it.
export const Spinner = createGlyph("spinner", <path d="M12 3.5A8.5 8.5 0 1 1 3.5 12" />);
export const Sun = createGlyph(
  "sun",
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5V4.5M12 19.5V21.5M2.5 12H4.5M19.5 12H21.5" />
    <path d="M5.5 5.5L6.5 6.5M17.5 17.5L18.5 18.5M5.5 18.5L6.5 17.5M17.5 6.5L18.5 5.5" />
  </>,
);
export const Moon = createGlyph("moon", <path d="M20.5 14A9 9 0 1 1 10 3.5A7 7 0 0 0 20.5 14Z" />);
export const System = createGlyph(
  "system",
  <>
    <path d="M16.5 4H6A3 3 0 0 0 3 7V13A3 3 0 0 0 6 16H18A3 3 0 0 0 21 13V7A3 3 0 0 0 19.5 4.4" />
    <path d="M12 16V20M8 20H16" />
  </>,
);
export const List = createGlyph(
  "list",
  <>
    <circle cx="5.5" cy="6.5" r="2" />
    <circle cx="5.5" cy="17.5" r="2" />
    <path d="M11 6.5H20.5M11 17.5H20.5" />
  </>,
);
// Five steps from low to high. No stars (lihim-DESIGN.md → Rating row).
export const Rating = createGlyph("rating", <path d="M4 20V17M8 20V14M12 20V11M16 20V7.5M20 20V4" />);
