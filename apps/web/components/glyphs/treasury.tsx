import { createGlyph } from "./glyph";

// Lihim line icons, treasury group. Inventory and drawing rules: design/ICONS.md.
// Money shares one ring (r 9, gap at half past one): in points down, out points up.

export const Deposit = createGlyph(
  "deposit",
  <>
    <path d="M19.5 7A9 9 0 1 1 17 4.5" />
    <path d="M12 7.5V16.5M9 13.5L12 16.5L15 13.5" />
  </>,
);
export const Pay = createGlyph(
  "pay",
  <>
    <path d="M19.5 7A9 9 0 1 1 17 4.5" />
    <path d="M12 16.5V7.5M9 10.5L12 7.5L15 10.5" />
  </>,
);
// The pay ring, open at the lower right for the plus of createGroup and createAccount.
export const ProposePayment = createGlyph(
  "proposePayment",
  <>
    <path d="M13.5 18.7A8 8 0 1 1 18.5 10.5" />
    <path d="M10.5 15V7M7.5 10L10.5 7L13.5 10" />
    <path d="M19 14.5V20.5M16 17.5H22" />
  </>,
);
// A tall slip (14 × 17, rx 3). review and cancelVote share it.
export const Review = createGlyph(
  "review",
  <>
    <path d="M14.5 3.5H8A3 3 0 0 0 5 6.5V17.5A3 3 0 0 0 8 20.5H16A3 3 0 0 0 19 17.5V7.5" />
    <path d="M9 8.5H13.5" />
    <path d="M8.5 14L11 16.5L15.5 11.5" />
  </>,
);
export const CancelVote = createGlyph(
  "cancelVote",
  <>
    <path d="M14.5 3.5H8A3 3 0 0 0 5 6.5V17.5A3 3 0 0 0 8 20.5H16A3 3 0 0 0 19 17.5V7.5" />
    <path d="M9 9L15 15M15 9L9 15" />
  </>,
);
// A closed envelope with a wax seal: a vote that nobody can read yet. Never a lock.
export const Seal = createGlyph(
  "seal",
  <>
    <path d="M16 5.5H6A3 3 0 0 0 3 8.5V15.5A3 3 0 0 0 6 18.5H18A3 3 0 0 0 21 15.5V8.5A3 3 0 0 0 19.5 5.9" />
    <path d="M3.5 8L9.6 11.6M20.5 8L14.4 11.6" />
    <circle cx="12" cy="13" r="2.75" />
  </>,
);
// The eye of `anonymous`, open and without the slash.
export const Reveal = createGlyph(
  "reveal",
  <>
    <path d="M16.1 6.2C14.8 5.4 13.4 5 12 5C8.5 5 5 7.5 2.5 12C5 16.5 8.5 19 12 19C15.5 19 19 16.5 21.5 12C20.6 10.3 19.5 8.9 18.3 7.8" />
    <circle cx="12" cy="12" r="3.5" />
  </>,
);
export const Reject = createGlyph(
  "reject",
  <>
    <path d="M19.5 7A9 9 0 1 1 17 4.5" />
    <path d="M9 9L15 15M15 9L9 15" />
  </>,
);
// Two sliders: the rules of the treasury, moved.
export const SettingsChange = createGlyph(
  "settingsChange",
  <>
    <path d="M3.5 7.5H12.5M18.5 7.5H20.5" />
    <circle cx="15.5" cy="7.5" r="3" />
    <path d="M3.5 16.5H5.5M11.5 16.5H20.5" />
    <circle cx="8.5" cy="16.5" r="3" />
  </>,
);
export const Wallet = createGlyph(
  "wallet",
  <>
    <path d="M15.5 7.5H6A3 3 0 0 0 3 10.5V17A3 3 0 0 0 6 20H17A3 3 0 0 0 20 17V16.5M18.3 7.8A3 3 0 0 1 20 10.5V11" />
    <path d="M21.5 11H16.5A2.75 2.75 0 0 0 16.5 16.5H21.5Z" />
    <path d="M6 4H14.5" />
  </>,
);
// A plug out of its socket.
export const Disconnect = createGlyph(
  "disconnect",
  <>
    <path d="M7.5 9H16.5V11.5A4.5 4.5 0 0 1 7.5 11.5Z" />
    <path d="M9.5 9V5.5M14.5 9V5.5" />
    <path d="M12 16V18A3 3 0 0 0 15 21H16" />
    <path d="M8 2.5H16" />
  </>,
);
export const SwitchAccount = createGlyph(
  "switchAccount",
  <>
    <path d="M4 8H19.5M16.5 5L19.5 8L16.5 11" />
    <path d="M20 16H4.5M7.5 13L4.5 16L7.5 19" />
  </>,
);
