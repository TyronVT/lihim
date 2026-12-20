# apps/web — components, data layer, route map

Source of truth for look and copy: `../../lihim-DESIGN.md`. Product rules: `../../lihim-SPEC.md`.
Visual QA for everything below: **`/dev/components`** (`npm run dev`, then open it; toggle theme there).

## Rules for screen authors

- Import components from `@/components` (barrel), data from `@/lib/data`, strings from `@/lib/copy`.
- **No new packages** — everything needed is installed. No hex, no ink-ramp classes: only the semantic
  utilities below. Only the type scale below exists (`text-sm` etc. are gone on purpose).
- **Every user-facing string goes in `lib/copy.ts`**, following its header rules (no crypto words;
  "Anonymous to the group and the public"; never "you haven't voted"). L9 is the only screen that may use
  `copy.verify.*` ("public record", hashes, Stellar in the footnote).
- Screen shape: `<AppBar … />` → `<Screen withFooter header={<ShellHeader …/>}>` → content → `<PinnedFooter>`
  with at most one primary `<Button>`. Max one hero `<Illustration>` per screen (≥ 48 px). The desktop
  rules (AppBar/PinnedFooter vs ShellHeader, rails, shells) are in **"Desktop shell and UI/UX spec
  components"** at the end of this file — read it before touching a screen.
- Data is fetched **client-side** with `useQuery` (screens that read data are `"use client"`). Anything
  using `Date.now()` (closing times, "closing soon") must render client-side only — `useQuery` data
  arrives after hydration, so formatting it is safe; don't call `Date.now()` in a server component render.
- Next 16: page `params` is a Promise. Server page: `async function Page({ params }: { params: Promise<{ pollId: string }> }) { const { pollId } = await params; }`. Client page: `useParams<{ pollId: string }>()`.
- Status is never colour-only: pair `text-success|warning|danger` with an icon and words (`<Notice>`).

## Tokens (Tailwind utilities)

| Kind | Utilities |
|---|---|
| Colour | `bg-bg` `bg-surface` `bg-surface-raised` `bg-surface-tint` (hover, header bars) `border-border` `border-border-control` `text-text-1/2/3` `bg-primary-bg` `text-primary-fg` `*-accent` `*-success` `*-warning` `*-danger` `bg-bar-track` `bg-bar-fill` `bg-bar-fill-muted` `bg-overlay` |
| Type | `text-number` 48/52 (with `Amount`) · `text-display` 28/34 (32/38 ≥ 768) · `text-title` 28/34 → 24/30 · `text-heading` 20/26 → 18/24 · `text-button` 17/22 → 15/20 · `text-body` 16/24 → 15/22 · `text-label` 14/20 · `text-caption` 13/18 · `text-mono` 13/18 (+ `font-mono`). The second value is from lg. In `rem`. · `tabular` for every count/percent |
| Radius | `rounded-xs` 4 (bars, tiny parts) · `rounded-sm` 6 (inputs, chips, small controls) · `rounded-md` / `rounded-lg` 8 (buttons, option rows / cards, sheets) · `rounded-full` only for dots, radio marks, the switch, step marks |
| Spacing | 4 px base (`p-1`=4 … `p-14`=56) · `px-gutter` 20 · `px-gutter-safe` (the same, clear of a notch) · `p-card` 16 · `gap-card-gap` 12 · `gap-section` 24 → 32 from lg |
| Width | `max-w-app` 480 · `max-w-form` 560 · `max-w-reading` 640 · `max-w-wide` 720 · `max-w-record` 960 · `max-w-desk` 1200 · `w-sidebar` 264 · `w-sidebar-small` 69 · `w-rail` 320 |
| Elevation | `shadow-raised` (dark: lit top edge; light: soft shadow) |
| Motion | `pressable` (buttons, chips: 97 % + dim) · `pressable-row` (rows, links: dim) · `duration-press` 80 · `duration-fast` 120 · `duration-exit` 140 · `duration-appear` 180 · `duration-move` 400 · `ease-appear` `ease-exit` `ease-move` `ease-glide` · `animate-fade-in` (content after a skeleton) `animate-spinner` `animate-progress-indeterminate`. `pressable*` sets the whole transition: do not add `transition-colors`. |
| Layout helpers | `pb-footer` (clears a PinnedFooter, real height) · `pb-safe` · `--footer-height` (set while a PinnedFooter shows) |

Theme: dark default; light via `prefers-color-scheme` or the user override (`<ThemeSelect>`, stored per device).

## Components (`import { … } from "@/components"`)

| Component | File | Props (key) | Notes |
|---|---|---|---|
| `AppBar` | `components/app-bar.tsx` | `title?, backHref?, backLabel?, onBack?, right?, settings?, wide?, keepOnDesktop?` | Sticky 56 px; title is the page `<h1>`, two lines at most. **Hidden at ≥ lg inside a shell** |
| `BackButton` | `components/back-button.tsx` | `href, label?, onBack?` | 44 px arrow on the title row. Name = "Back to {label}". `onBack` runs in place of the link (the page before, or the step before). `AppBar`, `ShellHeader` and `PageHeader` render it for you |
| `Link` | `components/link.tsx` | `href`, next/link props | Use it in place of `next/link` (lint checks this). From the press until the page is there, the link dims and a line runs at the top of the screen |
| `useNavigate` | `components/link.tsx` | `navigate(href, { replace? })` | The same line for a move from code. In place of `router.push` and `router.replace`. `NavigationProvider` in the root layout draws the line |
| `AppBarAction` | `components/app-bar.tsx` | `label, icon: IconName \| Glyph, onClick? \| href?` | 48 px icon button for `right` |
| `Screen` | `components/screen.tsx` | `wide?, width?: "page" \| "form" \| "reading" \| "full", withFooter?, header?, rail?, railPlacement?, railFrom?, railLabel?, …main attrs` | `<main id="main">` (with the header band in it) 480 → 560 (md) → 720/560/640/1200 (lg); `wide` 720 → 960 (lg). `full` + `rail` = two columns from lg, rail 360. See desktop section |
| `Section` | `components/screen.tsx` | `title?, action?, children` | Heading + 12 px stacked children |
| `Panel` | `components/panel.tsx` | `title, action?, children, flush?` | Card with its title in a tinted bar: a part that stands apart. `flush` = no padding (lists, tables) |
| `Card` | `components/screen.tsx` | `tone?: "surface" \| "raised"` | r8, p16, border, `shadow-raised` |
| `PageHeader` | `components/page-header.tsx` | `title, back?: { href, label }, description?, illustration?, illustrationSize?=64, illustrationAlt?, level?=2, display?` | In-content heading (+ hero). `back` puts Back on the title row |
| `PinnedFooter` | `components/pinned-footer.tsx` | `children, wide?` | Fixed bottom, region "Actions"; measures itself into `--footer-height`; pair with `<Screen withFooter>`. **Hidden at ≥ lg inside a shell** |
| `Button` | `components/button.tsx` | `icon, variant?: primary \| secondary \| destructive \| ghost, size?: "default" \| "large", block?=true, asChild?, loading?, loadingLabel?` | **Always give `icon`.** Phone: primary 56, others 48; `size="large"` for the secondary beside a primary; 44 from lg. Busy: press blocked, focus stays, spinner in the place of the icon after 300 ms, same width. `disabled` = off and out of the Tab order; `aria-disabled` + `onClick` = off, but a press gives the reason. Destructive always behind `ConfirmSheet` |
| `CopyButton` | `components/copy-button.tsx` | `value, children?="Copy"`, Button props | Says "Copied" in the button for 2 s. No toast |
| `AddCard` | `components/add-card.tsx` | `children, icon?="plus", href? \| onClick?` | Dashed card at the end of a list |
| `Amount` | `components/amount.tsx` | `value (formatted), unit, size?: "number" \| "heading" \| "body"` | Number with a smaller, greyer unit. `number` gets smaller when it is long |
| `SummaryList` | `components/summary-list.tsx` | `items: { label, value }[]` | Facts before a press. `ConfirmSheet summary` uses it |
| `ChoiceCards` | `components/choice-cards.tsx` | `value: V \| null, onValueChange, options: { value, label, icon, description? }[], label? \| labelledBy?, disabled?` | A choice that matters, two or three options. Real radiogroup |
| `Select` | `components/select.tsx` | `value, onValueChange, options: { value, label, icon?, description? }[], label, hideLabel?, hint?, error?, disabled?, id?` | Our own list (role combobox/listbox). In tests: click the combobox, then the option; `selectOption` does not work |
| `useBusy` | `components/use-busy.ts` | `useBusy(busy) → boolean` | Waits 300 ms, holds 450 ms (`LOADER_WAIT_MS`, `LOADER_HOLD_MS` in `lib/data/hooks`) |
| `useMounted` | `components/use-mounted.ts` | `useMounted(open, panel) → boolean` | Not in the barrel. Keeps a closing panel in the page until its transitions end, so it can open again from where it is (`Sheet`, menus) |
| `useMenuOpen` | `components/use-menu-open.ts` | — | Not in the barrel. Shared by `Select` and `OverflowMenu`: open state, no motion after a key, the focus goes back |
| `OptionGroup` | `components/option-group.tsx` | `options: PollOption[], value: number \| null, onSelect(v), phase?: "idle" \| "proving" \| "done", label? \| labelledBy?, disabled?` | Real radiogroup (P4): tap/Space/arrows/Home/End select; Enter on the selected row bubbles to the screen's "Send answer"; proving = lock + fade others 40 % + silver line |
| `OptionRow` | `components/option-group.tsx` | `label, description?, selected, locked?, faded?, proving?, done?, tabbable?, onSelect?` | Presentational row (inside a `role="radiogroup"`) |
| `RatingRow` | `components/option-group.tsx` | `value: number \| null, onSelect(n), phase?, label? \| labelledBy?, disabled?, minLabel?, maxLabel?` | Five equal boxes, 56 px tall, "3 out of 5", captions "Not good"/"Very good" |
| `ProgressLine` | `components/option-group.tsx` | `className?` | The proving line (used inside rows) |
| `ResultBar` | `components/results.tsx` | `label, count, total, leading?` | Count + % as text, bar aria-hidden |
| `TurnoutMeter` | `components/results.tsx` | `answered, total` | "23 of 31 members answered" + bar |
| `StatusPill` | `components/badges.tsx` | `status: "draft" \| "didnt-open" \| "open" \| "closing-soon" \| "closed"` | A word, no pill. Only `closing-soon` and `didnt-open` have an icon and a tone. Derive with `pollPillStatus(poll)`. "draft" reads **"Opening…"** (P6) |
| `CountBadge` | `components/badges.tsx` | `count, label, words?` | Plain grey number (open polls); `label` is the sr-only words |
| `AnonymityBanner` | `components/notices.tsx` | `children?` (default `copy.anonymity.banner`) | Use `copy.anonymity.bannerVote/bannerJoin/bannerCreatePoll` per screen |
| `SmallGroupWarning` | `components/notices.tsx` | `variant?: "inline" \| "blocking", memberCount?, minMembers?, action?` | inline when `isSmallGroup(frozenSize)`; blocking on L5 below `minMembers` |
| `Notice` | `components/notices.tsx` | `tone?: info \| success \| warning \| danger, title, children?, icon?: IconName \| Glyph, action?` | Icon + words status card; only the icon has the tone (joined late, not open yet, errors) |
| `HashChip` | `components/hash-chip.tsx` | `value, label, head?=6, tail?=4` | Mono, middle-out; tap text → full-value sheet; copy icon → clipboard + toast; its name has the short value. 48 px box (R9) |
| `EmptyState` | `components/empty-state.tsx` | `illustration?, title, body?, action?` | 96 px hero; omit `illustration` (quiet card, dashed when it has an action) when the screen already has its one hero (L3) |
| `OverflowMenu` | `components/overflow-menu.tsx` | `label?, items: ({label, icon?, destructive?} & ({onSelect} \| {href}))[], align?, icon?: "more" \| "menu"` | 48 px trigger + 48 px items (Radix, non-modal); destructive items open a `ConfirmSheet`. `icon="menu"` for the pages of an area |
| `Illustration` | `components/illustration.tsx` | `name: "mark" \| "verified" \| "poll" \| "group", size?=96, alt?="", priority?` | 2×/3× WebP srcSet; `priority` only on L2 success |
| `Wordmark` | `components/wordmark.tsx` | `size?=22` | "Lihim", Geist 600, −1.5 % |
| `Lockup` | `components/wordmark.tsx` | `markSize?=40, tagline?` | Mark (illustration ≥ 48, flat below) + wordmark |
| `ListRow` | `components/list-row.tsx` | `title, meta?, status?, leading?, trailing?, href? \| onClick?, prefetch?` | Card row ≥ 56 px (groups, poll cards, roster). No avatars. `status` = status word in the meta row (R10); `trailing={null}` = no chevron |
| `Sheet` | `components/sheet.tsx` | `open?, onOpenChange?, trigger?, title, hideTitle?, description?, children?, footer?, error?, locked?, onCloseAutoFocus?` | Bottom sheet < 768 (grabber, drag, flick, catch a moving sheet, Android Back), centred 480 dialog ≥ 768. Only a press on the scrim closes it, not one on a toast. A toast goes to the bottom when it closes. Works without `open`. Focus: first field, else title; back to the opener by itself. `error` = words above the footer; `locked` = cannot close |
| `ConfirmSheet` | `components/sheet.tsx` | `title, body?, summary?: { label, value }[], children?, error?, confirmLabel, confirmIcon?, busyLabel?, cancelLabel?, cancelIcon?="close", destructive?, onConfirm (async ok; throw to stay open), trigger? \| open/onOpenChange` | Money and permanent actions. Locks itself while `onConfirm` runs. Destructive: focus starts on Cancel |
| `TextField` / `TextArea` | `components/form.tsx` | `label, hint?, error?, counter?, …input attrs` | 16 px text; error wires aria-invalid/aria-describedby |
| `Field` | `components/form.tsx` | `id, label, hint?, error?, counter?, children` | Shell for custom controls |
| `Switch` | `components/form.tsx` | `checked, onCheckedChange, label, description?, disabled?` | Whole row (≥ 56 px) is a `<label>` hit target (R9). L5 hide results, L10 alerts |
| `SegmentedControl` | `components/form.tsx` | `value, onValueChange, options: {value,label,icon?}[], label, disabled?` | Two to four short options; sliding mark. The icon goes above the word when there is no room. Options that are only values (1 day, 25) have none |
| `Stepper` | `components/form.tsx` | `value, onChange, min?, max?, step?, label, hint?, error?, unit?, disabled?, id?` | The value can be typed; `id` is on the input, so `fill()` works. Out of range goes to the nearest end on blur |
| `ThemeSelect` | `components/theme-select.tsx` | `className?` | System / Dark / Light |
| `Skeleton` / `SkeletonList` | `components/skeleton.tsx` | `className?` / `count?` | Placeholders with the height of the real thing; they show after 300 ms, with a slow shimmer. `useQuery` then holds the first result until they showed for 450 ms |
| `Toaster` / `notify` | `components/toast.tsx` | `notify(msg)`, `notify.success(msg)`, `notify.error(msg)`, `notify.undo(msg, onUndo)` | Mounted in layout; one at a time, 4 s, a tap closes it; errors stay; undo 8 s (do the work first, put it back in `onUndo`). Above the pinned footer, at the top while a sheet is open, bottom right from lg. A toast with the keyboard focus stays |
| `Icon` / `Icons` | `components/icons.tsx` | `icon: IconName \| Glyph, size?=20, label?, strokeWidth?=1.5` | Lihim line icons (`design/ICONS.md`, 68 names; contact sheet `/dev/icons`). Decorative (`aria-hidden`) unless `label`. Sizes: 20 buttons/rows · 24 app bar (`APP_BAR_ICON_SIZE`) · 16 chips, status words, inline links. Concepts: `anonymous` · `members` · `verified` · `poll` · `closing` · `warning` · `copy` · `verify` · `invite`. Actions: `passkey` `createAccount` `signOut` `settings` `alerts` `groups` `createGroup` `join` `send` `newPoll` `openPoll` `retry` `share` `linkOff` `removeMember` `leave` `results` `external`. Treasury: `deposit` `pay` `proposePayment` `review` `seal` `reveal` `cancelVote` `approve` `reject` `settingsChange` `wallet` `disconnect` `switchAccount` `open`. UI: `menu` `edit` `undo` `download` `upload` `spinner` `sun` `moon` `system` `list` `rating` `arrowLeft/Right/Up/Down` `chevronRight/Down` `chevronsUpDown` `plus` `minus` `close` `check` `success` `alert` `info` `more`. **Never a lock.** |
| `createGlyph` / `Glyph` | `components/glyphs/glyph.tsx` | `createGlyph(name, svgChildren)` → `Glyph` (`size?`, SVG props) | Factory for a new icon: 24 viewBox, `currentColor`, stroke 1.5, round caps/joins, no fill. Add the glyph to a `glyphs/*.tsx` file, register its name in `Icons`, follow the drawing rules in `design/ICONS.md`, then check it on `/dev/icons`. `@/components` re-exports the `Glyph` / `GlyphProps` types only; import `createGlyph` from `@/components/glyphs` |

## Library (`lib/`)

| Module | Exports |
|---|---|
| `lib/data` | `repo: LihimRepository` (mock or `lib/data/supabase.ts`), all types (`Group`, `GroupSummary`, `Member`, `Invite`, `ActiveInvite`, `InvitePreview`, `Poll`, `PollOpenState`, `PollOption`, `PollResult`, `PollResultRow`, `AuditRow`, `PollAudit`, `GetMembersOptions`, `Create*Input`), errors (`ForbiddenError`, `NotFoundError`, `InviteError`, `SmallGroupError`, `PasskeyCancelledError`, `PasskeyNotFoundError`, `PasskeyUnsupportedError`, `PollClosingPassedError`) |
| `lib/data/hooks` | `useQuery(fn, deps)` → `{status, data, error, reload}` (a skeleton that shows stays for 450 ms: `skeletonRest`) · `useMutation(fn)` → `{run, pending, error}` |
| `lib/vote` | `castVote(poll, choice, {onPhase, onSlow, signal})` (identity derived from `poll.groupId`, D1) → `recorded \| already_answered \| invalid \| not_sent \| prove_failed{notMember}`; `SLOW_PROVING_MS` |
| `lib/relay` | `submitVote(chainPollId, SerializedProof)` (plain fetch, `credentials: "omit"`, content-type only; 429 busy → `not_sent`; mock when `NEXT_PUBLIC_RELAY_URL` empty) |
| `lib/prover` | `proveVote(req, {mode})` — `mock` (~1.2 s, fake proof) or `sdk` (`createProver()`, Web Worker, main-thread fallback); `activeProverMode()` |
| `lib/identity` | `getPrfOutput()` (dev-only fixed PRF until passkeys), `groupIdentity(groupId)`, `groupAdminKey(groupId)`; lazy `loadSdk()` |
| `lib/answered` | `hasAnswered(pollId)`, `markAnswered(pollId)` — device-local, never stores the choice |
| `lib/poll` | `pollDisplayStatus`, `pollPillStatus`, `isSmallGroup`, `optionLabel`, `CLOSING_SOON_MS`, `SMALL_GROUP_WARNING_THRESHOLD` (15), `DEFAULT_MIN_MEMBERS` (8), `MIN_MIN_MEMBERS` (5), `MAX_POLL_OPTIONS` (8) |
| `lib/format` | `truncateMiddle`, `chunkHex`, `toHex32`, `formatCount`, `groupDigits`, `formatPercent`, `formatAverage`, `formatTime`, `formatDate`, `formatShortDate`, `formatWhen`, `formatClosing`, `formatRelative`, `formatAgo` (en-PH, Asia/Manila) |
| `lib/session` | `useSession()`, `signIn()`, `signUp(name)`, `signOut()`, `updateDisplayName(name)`, `refreshSession()`, `safeNextPath(next)`, `signInHref(next?)` — see desktop section |
| `lib/alerts` | `useAlertsState()`, `getAlertsState()`, `enableAlerts()`, `disableAlerts()`, `markAlertsAsked()`, `wasAlertsAsked()`, `shouldAskForAlerts()` (P2) |
| `lib/media` | `MEDIA.md/lg/xl`, `useMediaQuery(query)` (behaviour only; layout stays in CSS) |
| `lib/last-group` | `rememberLastGroup(id)`, `lastGroupId()`, `forgetLastGroup(id?)` (desktop `/groups`) |
| `lib/passkey` | Supabase passkey ceremony (`passkeySignIn`, `passkeySignUp`, `passkeysAvailable`) — screens use `lib/session`, not this |
| `lib/copy` | `copy.*` — every string |
| `lib/theme` | `useThemePreference`, `applyTheme` |
| `lib/env` | `env.*` public config |

`PollOption.value` is the Semaphore message: single 0-based index, yes/no 0 = Yes / 1 = No, rating 1–5.

## Mock data (`lib/data/mock.ts`)

Viewer "Ana Reyes". Group ids are fixed uuids (`MOCK_GROUP_IDS`, `5a1e0000-0000-4000-8000-00000000000N`),
because like `groups.id` they seed the identity HKDF (D1). Groups: `…0001` Art Guild (31, admin; polls
`poll_retreat` open single hidden tally, `poll_ga_rating` open rating live tally closing soon, `poll_finance`
closed yes/no, `poll_exhibit` closed single, `poll_draft` draft **failed** ("Didn't open"), `poll_opening` draft
**pending** ("Opening…", stays pending); 3 queued joins for L4's "Adding members"; 2 removed members; invite
`art-2026` 12 of 50) · `…0002` Phase 2 HOA (54, member;
`poll_dues` open yes/no hidden) · `…0003` BS Psych 3-B (6 members, min 8, admin → blocked L5, no polls) ·
`…0004` choir (joinable). Invites: `art-2026` (already member), `hoa-phase2` (already member),
`choir-fatima` (joinable, 18 members), `expired-demo` (invalid).

## Prover and data modes

| Env | Values | Notes |
|---|---|---|
| `NEXT_PUBLIC_PROVER` | `mock` (default) · `sdk` | `sdk` = real Semaphore proof via `@lihim/sdk/prover` in a Web Worker. Dev builds: `?prover=sdk` on `/p/<poll>` |
| `NEXT_PUBLIC_DATA` | `mock` (default) · `supabase` | `supabase` = `lib/data/supabase.ts` skeleton (needs `@supabase/supabase-js`) |

With `sdk` + mock data, `repo.getFrozenCommitments(pollId)` returns synthetic leaves plus the viewer's
real commitment derived from `lib/identity.ts`'s **dev-only, public** PRF bytes (passkeys aren't built), so
the browser generates a genuine proof; the dev console logs `[lihim/prover] proof generated (worker)` and
the mock relay logs the exact `/vote` body. The proof's root differs from the mock's decorative
`frozenRoot` (warned, not blocked, in mock mode). First proof downloads the depth-N circuit
(`snark-artifacts.pse.dev`) — TODO(M0): self-host the artifacts.

## Route map (screen agents implement these)

Files live under route groups (URLs unchanged): `app/(app)/…` = signed-in screens behind the auth gate in the
AppShell (`/groups`, `/groups/new`, `/g/**`, `/p/**`, `/info/**`, `/settings`); `app/(public)/…` = FocusedShell, never
gated (`/signin`, `/join/[token]`, `/verify/[pollId]`); `app/(marketing)/` = the `/` landing page, no shell,
never gated (`/welcome` redirects to it). Route constants: `LANDING` and `APP_HOME` in `lib/routes.ts`. `app/dev`, `not-found`, `layout.tsx`, icons and manifest
stay at `app/`.

| ID | Route | Notes |
|---|---|---|
| — | `/` | Landing page (`app/(marketing)`): hero, proof demo, stack. "Open Lihim" → `/groups` |
| — | `/groups` | Home: lockup, group list, "Create group". ≥ lg: opens the last group (`groups/_home/desktop-home.tsx`) |
| L0 | `/signin` | **New** (`app/(public)/signin`, placeholder now). Sign in / create account, `?next=` |
| L10 | `/settings` | **New** (`app/(app)/settings`, placeholder now). Name, alerts, theme, privacy, sign out |
| L1 | `/groups/new` | Name / description / `Stepper` min size (8, ≥ 5) + why-hint; primary "Create group" |
| L2 | `/join/[token]` | `getInvitePreview` card → "Join with passkey" → Verified + `copy.join.joined` |
| L3 | `/g/[groupId]` | Open polls (`ListRow`: closing time + turnout), polls not open yet (`StatusRow` + `StatusPill`), past results; `Panel` "About this group": members, invite, smallest size, leave. Primary: "New poll", or "Invite members" below the minimum |
| L4 | `/g/[groupId]/members` | Admin only; `copy.members.rosterNote`; plain list, `OverflowMenu` (always visible) → `ConfirmSheet` remove (off-chain deactivation only, D5) |
| L5 | `/g/[groupId]/polls/new` | `SegmentedControl` kind, question, options (≤ 8), closing time, `Switch` hide results; `SmallGroupWarning` blocking below min |
| L6 | `/p/[pollId]` | Question `title`, `PrivacyBanner`, `OptionGroup`/`RatingRow`, `castVote`, the status words above the button; already answered → neutral `Notice`, joined late → `Notice tone="warning"`, and the focus goes to it |
| L7 | `/p/[pollId]/results` | Question `title`, headline, `ResultBar`s, `TurnoutMeter`, verified line + "Check the count" when closed (R15), small-group line when small; hidden → `copy.results.hiddenUntil` + turnout |
| – | `/info` | What the "i" opens: `InfoList`, the list of the pages that only explain. Each one uses `InfoPage` (Back, title, intro). Put a new one here, and not in a bar |
| L8 | `/info/privacy` | Who-sees-what table, small-group warning, limits, the treasury. `/privacy` redirects here |
| – | `/info/limits` | Limits of the treasury. `/treasury/limits` redirects here |
| L9 | `/verify/[pollId]` | Public, `<Screen wide>`; summary, recount, table # · `HashChip` · answer, 50 at a time; one footer line (`copy.verify.footer` + `footnote` + the Stellar link) |
| — | `/dev/components` | Visual QA (dev only, or `NEXT_PUBLIC_ENABLE_DEV_ROUTES=1`) |

## Desktop shell and UI/UX spec components

Source: `../../lihim-UIUX-SPEC.md` (§3 responsive system, §4 routes, §5 screens, §6 components). P1–P6 are
accepted as written. Breakpoints are Tailwind's: **compact** < 768 (today's mobile layout, source of truth for
content order) · **medium** `md` 768–1023 (same as compact, 560 column, sheets become dialogs) · **expanded**
`lg` ≥ 1024 (shells) · **wide** `xl` ≥ 1280 (right rail). Layout decisions stay in CSS (`md:`/`lg:`/`xl:`
classes); `useMediaQuery` is only for behaviour (what to fetch, where a toast goes).

### How the shells work

| Shell | Mounted by | ≥ lg | Below lg |
|---|---|---|---|
| `AppShell` | `app/(app)/layout.tsx` → `_shell/app-gate.tsx` when signed in; `app/(public)/treasury/layout.tsx` for everyone | Fixed `Sidebar`, 264 px or 69 px with only the icons, page beside it; the window scrolls the page | Nothing extra (the treasury has its `TreasuryBar`) |
| `FocusedShell` | `app/(public)/layout.tsx`; the gate for `/info/**` when signed out | `FocusedTopBar` (Lockup · "Treasury" · "Sign in"/"Your groups" · "i") | Nothing extra |

Both put `data-shell` on their root and a "Skip to content" link (→ `#main`) first in tab order. Inside a
shell **at ≥ lg**, `AppBar`, `PinnedFooter` and `FooterLinks` hide themselves (`HIDE_IN_SHELL_LG`), and a
Screen's `header` band (`ShellHeader`) appears (`SHOW_IN_SHELL_LG`). Outside a shell (`/dev`, not-found)
nothing changes. Nothing is rendered twice in the accessibility tree: the hidden copy is `display: none`.

**Auth gate (P1).** `app/(app)/_shell/app-gate.tsx`: while the session loads, gated routes show only a
spinner with "Loading…" (no sidebar, no data); signed out → `router.replace("/signin?next=<path+query>")`; `/info/**` renders in
the FocusedShell when signed out and the AppShell when signed in. `(public)` routes are never gated.

### The pattern every screen follows

```tsx
const primary = (
  <Button icon="invite" onClick={invite} loading={busy} loadingLabel={copy.invite.making}>{copy.group.invite}</Button>
);
return (
  <>
    <AppBar title={copy.roster.title} backHref={`/g/${id}`} />            {/* compact/medium */}
    <Screen
      withFooter                                                         // drops its padding at ≥ lg
      header={
        <ShellHeader                                                     // ≥ lg only; holds the h1 there
          back={{ href: `/g/${id}`, label: group.name }}
          title={copy.roster.title}
          context={`${copy.members.count(n)} · ${copy.members.rosterNote}`}
          actions={primary}                                              // THE primary, same element
        />
      }
      rail={<GroupRail … />}                                             // optional: 320 px at ≥ xl
    >
      …content in compact order…
    </Screen>
    <PinnedFooter>{primary}</PinnedFooter>                               {/* compact/medium */}
  </>
);
```

- One primary per screen: build it once as a JSX value and render it in both `PinnedFooter` and `ShellHeader
  actions` (only one is ever displayed). Same handler, same state. A submit button can use `form="<form id>"`.
- **Until a screen passes `header`, it has no visible h1 and no primary at ≥ lg** (AppBar and PinnedFooter
  are hidden there). Every screen in a shell must pass `header`, or render its own visible h1 for ≥ lg.
- L6 is the exception the spec makes: "Send answer" sits under the options on desktop (not in the header);
  keep the PinnedFooter for compact and render an inline button with `hidden lg:flex` for expanded.
- Focused-shell screens (L0, L2, L9, L8 signed out) may also pass `header` (L9: question + intro line), or
  render an in-content h1 for ≥ lg (L0/L2 cards). L9 compact wants the top bar too (R8): render
  `<FocusedTopBar className="lg:hidden" />` instead of an `AppBar`.
- `/p/[pollId]/**` doesn't name its group: call `useCurrentGroup(poll?.groupId)` so the sidebar marks it (and
  desktop `/groups` can reopen it). `/g/[groupId]/**` is detected from the URL.
- After `createGroup`, `redeemInvite` or `leaveGroup`, call `useShell().refreshGroups()` so the sidebar
  list updates (and `forgetLastGroup(id)` after leaving).

### New components (`import { … } from "@/components"`)

| Component | File | Props | Notes |
|---|---|---|---|
| `AppShell` | `components/shell.tsx` | `wallet?, children` | Mounted by the gate and by the treasury layout. Sidebar ≥ lg; context for `useShell` / `useCurrentGroup` |
| `Sidebar` | `components/sidebar.tsx` | `currentGroupId?, groupsVersion?, wallet?` | One sidebar, one section for each product. "Polls": the groups (`CountBadge` of open polls) and "Create group", or "Sign in". "Treasury": "Your treasuries", the 6 newest saved ones by name, "Create a treasury". Every item of a section starts below its name. The area of the page starts open; after a press on a header both stay as they are until a reload. Current item: surface, 2 px `--accent` bar, `aria-current` (`"page"`, or `"true"` on a child page); a closed section has the mark on its header. Below: "Settings", the signed-in name, and in the treasury "Test network" and the wallet in place of the name. The groups are read only when "Polls" is open at ≥ lg |
| `lib/sidebar.ts` | — | `setSidebarSmall`, `useSidebarSmall`, `setSidebarSections`, `useSidebarSections` | The menu button makes the sidebar small. This device remembers it as `data-sidebar="small"` on `<html>`, set before first paint. Style it with `in-data-[sidebar=small]:`, not with the hook, so that nothing flashes |
| `FocusedShell` | `components/shell.tsx` | `children` | `FocusedTopBar` at ≥ lg + content. Not in `/treasury`: its layout has the `AppShell` |
| `FocusedTopBar` | `components/shell.tsx` | `className?` | Sticky bar, 56 px (64 from lg); below md its links are in a menu. "Treasury"; "Sign in" → `/signin?next=<this page>`, hidden on `/signin`; "Your groups" when signed in, hidden when the page has its own (`data-home-action`) |
| `useShell()` | `components/shell.tsx` | — | `{ inAppShell, currentGroupId, refreshGroups() }` (no-ops outside a shell) |
| `useCurrentGroup(groupId)` | `components/shell.tsx` | `string \| null \| undefined` | Marks the sidebar's current group while mounted; remembers it as the last group |
| `ShellHeader` | `components/shell-header.tsx` | `title, context?, back?: { href, label?, onBack? }, actions?, titleId?` | Desktop page header: `BackButton` and h1 on one row, context line under the h1, actions right (buttons render at natural width). Pass to `Screen header` |
| `DataTable<T>` | `components/data-table.tsx` | `columns: DataTableColumn<T>[], rows, rowKey, caption, captionVisible?, sort? + onSortChange? \| defaultSort?, limit?, empty?, mono?` | Column = `{ key, header, cell(row,i), sortValue?, align?: "start"\|"end", width?, headerHidden?, className? }`. Sortable headers are buttons, `aria-sort` on the `<th>`; sticky header; `limit` shows only the first rows, after the sort (for "Show more"); 56 px rows; `--surface-raised` row hover; rows are `group/row` |
| `StatusRow` | `components/status-row.tsx` | `state: "running" \| "done" \| "failed", title, statusInBody?, body?, action?, trailing?` | running = indeterminate silver line (pulses under reduced motion), `role="status"`; done = success check; failed = `--danger` icon, title in `--text-1`, `role="alert"`, `action` button(s); `trailing` for an `OverflowMenu` (Discard). `statusInBody` = the words of the failure, with their icon, are in `body` |
| `FooterLinks` | `components/footer-links.tsx` | – | Home only. 48 px rows: "Treasury", "Settings", "Information". Hidden ≥ lg in a shell |
| `InfoLink` | `components/info-link.tsx` | `className?` | The "i" of a bar, 44 px, to `/info`. On a phone, a screen with the Settings button has no "i": Settings lists the pages |
| `CountBadge` | `components/badges.tsx` | `count, label` | See table above |
| `HIDE_IN_SHELL_LG` / `SHOW_IN_SHELL_LG` | `components/shell-classes.ts` | class strings | Show a part only below lg, or only from lg, in a shell |

### Changed components

- **`Screen`** — `width?: "page" | "form" | "reading" | "full"` caps the main column at ≥ lg (720 / 560 / 640 / 1200); all
  screens are 480 compact and 560 medium; `wide` (L9) is 720, then 960 at ≥ lg. `header?: ReactNode` renders a
  full-width band (bottom border) at the top of `<main>` at ≥ lg in a shell, aligned to the column. `rail?: ReactNode`
  is a 320 px `<aside aria-label={railLabel}>` beside the column at ≥ xl (sticky), and stacks
  `railPlacement="after"` (default) or `"before"` the content below xl (DOM order = compact order).
  Padding: 20 gutter → 32 at ≥ lg; `withFooter` clearance is dropped at ≥ lg in a shell.
- **`AppBar`** — hidden at ≥ lg in a shell (`keepOnDesktop` to opt out); inner width 560 at md.
- **`PinnedFooter`** — hidden at ≥ lg in a shell; 560 at md.
- **`Sheet` / `ConfirmSheet`** — centred 480 dialog at ≥ md (fade from 96 %), bottom sheet below. Every
  existing sheet gets it.
- **`Switch`** (R9) — the whole row is a `<label>` for the switch, min-height 56.
- **`HashChip`** (R9) — 48 px outer box; both buttons get a real 48 px target.
- **`ListRow`** (R10) — `status` puts the status word at the start of the meta row so the title gets the full width;
  `trailing={null}` removes the default chevron.
- **`StatusPill`** — `"draft"` now reads "Opening…"; `"didnt-open"` ("Did not open", danger + icon). Use
  `pollPillStatus(poll)`.
- **`Toaster`** — bottom right (400) at ≥ lg, bottom centre (400) at md, full width − 32 and above the pinned footer on compact.
- **`OptionGroup` / `OptionRow` / `RatingRow`** — tap/Space/arrows select (P4); Enter on the selected row
  bubbles to the screen's send. `OptionRow` has an optional `value`. L5's preview still uses `OptionGroup`
  read-only (`disabled`).
- **`ShellHeader`** — `context` renders in a `<div>`, so it can hold pills and blocks.
- **`Screen`** — `railFrom?: "lg" | "xl"` hides the rail below that breakpoint instead of stacking it (L1's
  "How groups work" at xl only; L5's live preview from lg).
- **`TextField`** — `end?` decoration inside the input's right edge (L4's "/" key hint), aria-hidden.
- **`CountBadge`** — `words?` shows the label itself ("2 open polls", Home rows) instead of the number.

### Session (P1, P5) — `lib/session.ts`

```ts
const session = useSession(); // { status: "loading" | "signed-in" | "signed-out", user: CurrentUser | null }
await signIn();               // L0. Rejects PasskeyCancelledError | PasskeyNotFoundError | PasskeyUnsupportedError
await signUp(displayName);    // L0 new account / L2 signed-out join (name asked once)
await signOut();              // L10, then router.replace("/signin")
await updateDisplayName(name);// L10 "Your name" (also renames the user on every admin roster)
safeNextPath(searchParams.get("next")); // same-site path or APP_HOME (open-redirect guard)
signInHref(path);             // "/signin?next=…"
```

Always use these wrappers (not `repo.signIn` & co): they update the gate, sidebar and top bar together.
Error → copy: cancelled → `copy.signin.cancelled`, not found → `copy.signin.noPasskey`, unsupported →
`copy.signin.unsupported`, anything else → `copy.signin.failed`.

**Mock:** Ana is signed in by default. `signOut` persists `localStorage["lihim:mock:signed-out:v1"] = "1"`
(try/catch), so `/signin` and the gate can be exercised; `signIn`/`signUp` clear it after a ~0.9 s fake
prompt. `signUp(name)` keeps Ana's demo groups and renames her. Failure states on demand: add
`?mockFail=cancelled|no-passkey|unsupported` (sign in / sign up), `?mockFail=poll` (createPoll / retryPoll
leave a "Didn't open" draft and reject with `PollNotOpenedError`), `?mockFail=vote-network` / `vote-late` (L6:
relay unreachable / joined after it opened) or `?mockFail=mismatch` (L9 recount disagrees) to the page URL.
`getInvitePreview` reports `alreadyMember: false` while signed out.

**Supabase:** `lib/passkey.ts` runs the `auth-passkey` Edge Function ceremony with the PRF extension in the
same prompt (sign-up may need a second prompt on authenticators that only report `prf.enabled` at
creation), then `supabase.auth.setSession` and `setPrfOutput`. PRF results are never sent to the server.
TODO(passkey): after a full reload the session survives but `prf_out` (memory only) doesn't, so
`lib/identity.ts` still needs to re-prompt for the passkey in production.

### Alerts (P2) — `lib/alerts.ts`

`useAlertsState()` → `"unsupported" | "blocked" | "off" | "on"` · `await enableAlerts()` (asks for permission;
call from a click; resolves to the new state) · `disableAlerts()` · `shouldAskForAlerts()` (L2 success card:
true only once per device, when the browser can alert and they're off) · `markAlertsAsked()` (call on
"Turn on alerts" **and** "Not now") · `wasAlertsAsked()`. Storage is try/catch'd. TODO(push): the Web Push
subscription (`push_subscriptions`, sent by `supabase/functions/notify`) isn't wired yet; `enable()` only
asks for permission.

### Repository additions (`repo` from `@/lib/data`)

| Method | Notes |
|---|---|
| `signIn()`, `signUp(displayName)`, `signOut()`, `updateDisplayName(name)` → `CurrentUser` / `void` | Use via `lib/session.ts` |
| `getMembers(groupId, { includeRemoved: true })` | Active (admin first), then `status: "removed"` rows for L4's collapsed "Removed (n)" |
| `countPendingMembers(groupId): Promise<number>` | Admin. Joins waiting for `addPendingMembers` → "Adding 3 new members…" (mock: 3 in Art Guild; `addPendingMembers` then takes ~2.5 s and returns 3, then 0) |
| `leaveGroup(groupId): Promise<void>` | Member only (admin → `ForbiddenError`). Off-chain like `removeMember` (D5): the leaf stays, answers stay counted; rejoin needs a new invite |
| `getActiveInvite(groupId): Promise<ActiveInvite \| null>` | Admin. Newest working link: `{ id, groupId, token \| null, url \| null, maxUses \| null, uses, expiresAt }`. **`token`/`url` are null when the link was made on another device** (Supabase stores only a hash) → show `copy.invite.madeElsewhere` + "Turn off" / "Make a new link" |
| `revokeInvite(inviteId): Promise<void>` | Admin, "Turn off this link" (sets `expires_at = now()`) |
| `retryPoll(pollId): Promise<Poll>` | Admin, failed draft → re-signs and resends under the same id; returns the poll (`openState: "pending"` or open). `PollClosingPassedError` when its closing time passed (offer Discard) |
| `discardPoll(pollId): Promise<void>` | Admin, failed draft only (`ForbiddenError` while still opening) |
| `createPoll` (changed) | Now resolves with a **draft, `openState: "pending"`**; it turns `open` when the tx lands (mock: ~4 s). L3 should re-fetch while any draft is pending (e.g. every 5 s) |

Type changes: `Poll.openState: "pending" | "failed" | null` (drafts only, admins only); `PollResult.updatedAt`
(L7 "Updated …": `copy.results.updated(formatAgo(result.updatedAt))`, hide when null); `ActiveInvite`;
`GetMembersOptions`. Supabase side: migration `supabase/migrations/20261023000000_lifecycle.sql` adds
`poll_open_states`, `discard_draft_poll`, `leave_group`, `update_display_name` (tests in
`supabase/tests/db.test.mjs`).

### Copy namespaces added (`lib/copy.ts`)

`signin` (L0) · `settings` (L10) · `alerts` (L2 card) · `shell` (sidebar, top bar, skip link, footer row,
rail label) · `pollOpening` (P6 rows, retry/discard) · `leaveGroup` (P3) · `addingMembers` (R6) · additions to
`invite` (`joined(uses, max)`, `turnOff*`, `turnedOff`, `makeNew`, `madeElsewhere`, `none`), `roster`
(`removedSection(n)`, `activeCount(n)`, `colName/colJoined/colRole/colActions`, `roleMember`), `newPoll`
(`review*`, `previewTitle`, `openingToast`), `vote` (`send`, `sending`, `pickThenSend`, `backToGroup`,
`keyboardHint(max)`), `results` (`verifyAfterClose`, `verifyRailBody`, `updated(ago)`), `group`
(`adminContext`, `manageMembers`, `about`, `minSize(n)`), `join.whatIsLihim`, `verify` (`intro`,
`recounting`, `mismatchTitle/Shown/Recount`, `stillOpen(when)`, `notFound`, `unreachable`, `retry`),
`status.didntOpen`. Changed values: `status.draft` → "Opening…", `home.emptyBody` (spec text). Strings the spec didn't fix are marked
`// (draft copy)`.
