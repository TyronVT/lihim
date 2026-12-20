"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  AppBar,
  Button,
  CopyButton,
  Illustration,
  InfoLink,
  Notice,
  SHOW_IN_SHELL_LG,
  Screen,
  TextField,
} from "@/components";
import { useNavigate } from "@/components/link";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { PasskeyCancelledError, PasskeyNotFoundError, PasskeyUnsupportedError } from "@/lib/data";
import { DISPLAY_NAME_MAX, cleanDisplayName, displayNameError, safeNextPath, signIn, signUp, useSession } from "@/lib/session";
import { APP_HOME, LANDING } from "@/lib/routes";

type Mode = "signin" | "create";
type Failure = "cancelled" | "no-passkey" | "unsupported" | "failed";

function failureOf(e: unknown): Failure {
  if (e instanceof PasskeyCancelledError) return "cancelled";
  if (e instanceof PasskeyNotFoundError) return "no-passkey";
  if (e instanceof PasskeyUnsupportedError) return "unsupported";
  return "failed";
}

// ?next= is read straight from the URL (no useSearchParams, so the page needs no Suspense
// boundary); "" on the server, so the context line appears after hydration.
const noSubscribe = () => () => {};
function useNextParam(): string | null {
  const search = useSyncExternalStore(noSubscribe, () => window.location.search, () => "");
  return new URLSearchParams(search).get("next");
}

/** "Sign in to open this poll." / "…this group." for a gated link (§4 "→ L0, then back"). */
function nextLine(next: string | null): string | null {
  const path = safeNextPath(next);
  if (path === APP_HOME) return null;
  if (path.startsWith("/p/")) return copy.signin.nextPoll;
  if (path.startsWith("/g/")) return copy.signin.nextGroup;
  return copy.signin.nextOther;
}

/**
 * L0 — Sign in (P1, P5; lihim-UIUX-SPEC.md §5). One passkey prompt signs in and unlocks the
 * group identities. "New here?" switches to the new-account step: the name is asked once, then
 * "Create account" runs the same prompt in create mode (signUp takes the name, so it comes first).
 * Compact: app bar with Back, content on --bg. ≥ lg (focused shell): one centred 440 card.
 * A signed-in visitor is sent on to ?next= (or APP_HOME, /groups).
 */
export function SignInScreen() {
  const navigate = useNavigate();
  const session = useSession();
  const next = useNextParam();
  const [mode, setMode] = useState<Mode>("signin");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const signInRef = useRef<HTMLButtonElement>(null);
  const switched = useRef(false);

  const signedIn = session.status === "signed-in";
  useEffect(() => {
    if (signedIn) navigate(safeNextPath(next), { replace: true });
  }, [signedIn, next, navigate]);

  // Move focus with the step change (not on first render): the name field, or back to the button.
  useEffect(() => {
    if (!switched.current) return;
    if (mode === "create") nameRef.current?.focus();
    else signInRef.current?.focus();
  }, [mode]);

  const switchTo = (m: Mode) => {
    switched.current = true;
    setFailure(null);
    setNameError(null);
    setMode(m);
  };

  const onSignIn = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await signIn();
      // The effect above navigates once the session reads signed-in.
    } catch (e) {
      setFailure(failureOf(e));
      setBusy(false);
    }
  };

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = cleanDisplayName(name);
    const invalid = displayNameError(name);
    if (invalid) {
      setNameError(invalid);
      nameRef.current?.focus();
      return;
    }
    setNameError(null);
    setBusy(true);
    setFailure(null);
    try {
      await signUp(trimmed);
    } catch (err) {
      setFailure(failureOf(err));
      setBusy(false);
    }
  };

  const context = nextLine(next);
  const creating = mode === "create";
  const title = creating ? copy.signin.createTitle : copy.signin.title;

  return (
    <>
      <AppBar
        title={title}
        backHref={LANDING}
        backLabel={creating ? copy.signin.title : copy.brand.name}
        onBack={creating ? () => switchTo("signin") : undefined}
        right={<InfoLink />}
      />
      <Screen width="form" className="lg:pt-16">
        <div className="flex flex-col gap-section lg:mx-auto lg:w-full lg:max-w-[440px] lg:rounded-lg lg:border lg:border-border lg:bg-surface lg:p-8 lg:shadow-raised">
          <div className="flex flex-col gap-4 lg:gap-2">
            {/* From lg the top bar has the mark. */}
            <Illustration name="mark" size={72} className="lg:hidden" />
            <h1 className={cn(SHOW_IN_SHELL_LG, "text-title text-text-1")}>{title}</h1>
            <p className="text-body text-text-2">
              {context && !creating && `${context} `}
              {copy.signin.intro}
            </p>
          </div>

          <div aria-live="polite" className="empty:hidden">
            {failure === "cancelled" && (
              <Notice title={copy.signin.cancelled}>
                {creating ? copy.signin.createCancelledBody : copy.signin.cancelledBody}
              </Notice>
            )}
            {failure === "no-passkey" && (
              <Notice tone="warning" title={copy.signin.noPasskey}>
                {copy.signin.noPasskeyBody}
              </Notice>
            )}
            {failure === "unsupported" && (
              <Notice tone="warning" title={copy.signin.unsupported}>
                {copy.signin.unsupportedBody}
              </Notice>
            )}
            {failure === "failed" && <Notice tone="danger" title={copy.signin.failed} />}
          </div>

          {failure === "unsupported" ? (
            <CopyButton variant="primary" value={window.location.href}>
              {copy.signin.copyLink}
            </CopyButton>
          ) : creating ? (
            <form noValidate onSubmit={onCreate} className="flex flex-col gap-section">
              <TextField
                ref={nameRef}
                label={copy.signin.nameLabel}
                hint={copy.signin.nameHint}
                error={nameError}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                maxLength={DISPLAY_NAME_MAX}
                autoComplete="name"
                autoCapitalize="words"
                enterKeyHint="go"
                disabled={busy}
              />
              <Button type="submit" icon="createAccount" loading={busy} loadingLabel={copy.signin.creating}>
                {copy.signin.createCta}
              </Button>
            </form>
          ) : (
            <Button ref={signInRef} onClick={onSignIn} icon="passkey" loading={busy} loadingLabel={copy.signin.waiting}>
              {copy.signin.cta}
            </Button>
          )}

          {failure !== "unsupported" && (
            <div className="flex flex-col gap-3 border-t border-border pt-5">
              {!creating && <p className="text-center text-label text-text-2">{copy.signin.newHere}</p>}
              <Button
                variant="secondary"
                icon={creating ? "passkey" : "createAccount"}
                onClick={() => switchTo(creating ? "signin" : "create")}
                disabled={busy}
              >
                {creating ? copy.signin.haveAccount : copy.signin.createAccount}
              </Button>
            </div>
          )}
        </div>
      </Screen>
    </>
  );
}
