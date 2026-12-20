"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AppBar,
  Button,
  Card,
  CopyButton,
  HIDE_IN_SHELL_LG,
  Icon,
  Notice,
  Screen,
  Section,
  SegmentedControl,
  ShellHeader,
  Stepper,
  TextArea,
  TextField,
  useShell,
} from "@/components";
import { Link } from "@/components/link";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { APP_HOME } from "@/lib/routes";
import { repo, type Group, type Invite } from "@/lib/data";
import { useMutation } from "@/lib/data/hooks";
import { formatWhen } from "@/lib/format";
import { DEFAULT_MIN_MEMBERS, MIN_MIN_MEMBERS } from "@/lib/poll";
import { dropDraft, keepDraft, readDraft } from "../../../_shell/drafts";
import { ActionNote, PageActions } from "../../../_shell/page-actions";
import { LinkField } from "../../../g/[groupId]/_components/invite-sheet";

const FORM_ID = "create-group-form";
const NAME_ID = "group-name";
const DRAFT = "group";
const NAME_MAX = 60;
const DESCRIPTION_MAX = 200;
/** Upper bound for the stepper; a bigger floor would just block polls in most orgs. */
const MAX_MIN_MEMBERS = 100;

const BACK = { href: APP_HOME, label: copy.home.title };

type Expiry = "24" | "168" | "720";
const EXPIRY_OPTIONS: { value: Expiry; label: string }[] = [
  { value: "24", label: copy.createGroup.expiry1d },
  { value: "168", label: copy.createGroup.expiry7d },
  { value: "720", label: copy.createGroup.expiry30d },
];

type MaxUses = "25" | "50" | "100" | "none";
const MAX_USES_OPTIONS: { value: MaxUses; label: string }[] = [
  { value: "25", label: "25" },
  { value: "50", label: "50" },
  { value: "100", label: "100" },
  { value: "none", label: copy.createGroup.maxUsesNone },
];

interface GroupDraft {
  name: string;
  description: string;
  minMembers: number;
  expiry: Expiry;
  maxUses: MaxUses;
}
const EMPTY: GroupDraft = { name: "", description: "", minMembers: DEFAULT_MIN_MEMBERS, expiry: "168", maxUses: "50" };

interface Created {
  group: Group;
  invite: Invite | null;
}

/** L1 — create group, then hand the admin an invite link on the same screen. */
export function CreateGroupScreen() {
  const [created, setCreated] = useState<Created | null>(null);
  return created ? <Ready created={created} /> : <CreateForm onCreated={setCreated} />;
}

/** Two columns from lg, the group and its invite link, so the whole form fits on one screen. */
function CreateForm({ onCreated }: { onCreated: (c: Created) => void }) {
  const { refreshGroups } = useShell();
  const [draft, setDraft] = useState<GroupDraft>(() => readDraft<GroupDraft>(DRAFT) ?? EMPTY);
  const { name, description, minMembers, expiry, maxUses } = draft;
  const set = (part: Partial<GroupDraft>) => setDraft((d) => ({ ...d, ...part }));
  const [showErrors, setShowErrors] = useState(false);
  useEffect(() => keepDraft(DRAFT, draft), [draft]);

  const create = useMutation(async () => {
    // With NEXT_PUBLIC_DATA=supabase this picks groups.id in the browser, signs `create_group`
    // with the per-group admin key over the predicted next_group_id (re-signing on 409
    // stale_signature) and queues the admin's own commitment (lib/data/supabase.ts).
    const group = await repo.createGroup({ name: name.trim(), description: description.trim(), minMembers });
    // The group exists even if the link fails; the admin can mint one from L3.
    const invite = await repo
      .createInvite(group.id, {
        expiresInHours: Number(expiry),
        maxUses: maxUses === "none" ? null : Number(maxUses),
      })
      .catch(() => null);
    return { group, invite };
  });

  const nameError = name.trim() ? null : copy.createGroup.nameRequired;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (create.pending) return; // Enter in a field, while the group is on its way.
    if (nameError) {
      setShowErrors(true);
      const field = document.getElementById(NAME_ID);
      field?.focus();
      field?.scrollIntoView({ block: "center" });
      return;
    }
    try {
      const result = await create.run();
      dropDraft(DRAFT);
      // The sidebar lists the new group straight away (≥ lg).
      refreshGroups();
      onCreated(result);
    } catch {
      // create.error drives the line above the button, which is the way to try again.
    }
  };

  return (
    <>
      <AppBar title={copy.createGroup.title} backHref={BACK.href} backLabel={BACK.label} settings />
      <Screen withFooter header={<ShellHeader back={BACK} title={copy.createGroup.title} context={copy.createGroup.intro} />}>
        <p className={cn("text-body text-text-2", HIDE_IN_SHELL_LG)}>{copy.createGroup.intro}</p>

        <form id={FORM_ID} noValidate onSubmit={onSubmit}>
          <fieldset disabled={create.pending} className="grid min-w-0 gap-x-10 gap-y-section lg:grid-cols-2">
            <legend className="sr-only">{copy.createGroup.title}</legend>
            <div className="flex min-w-0 flex-col gap-6">
              <TextField
                id={NAME_ID}
                label={copy.createGroup.name}
                placeholder={copy.createGroup.namePlaceholder}
                autoComplete="off"
                maxLength={NAME_MAX}
                counter={`${name.length}/${NAME_MAX}`}
                value={name}
                onChange={(e) => set({ name: e.target.value })}
                error={showErrors ? nameError : undefined}
                required
              />
              <TextArea
                label={copy.createGroup.description}
                placeholder={copy.createGroup.descriptionPlaceholder}
                hint={copy.createGroup.descriptionHint}
                maxLength={DESCRIPTION_MAX}
                counter={`${description.length}/${DESCRIPTION_MAX}`}
                value={description}
                onChange={(e) => set({ description: e.target.value })}
              />
              <Stepper
                label={copy.createGroup.minSize}
                unit={copy.createGroup.minSizeUnit}
                value={minMembers}
                onChange={(n) => set({ minMembers: n })}
                min={MIN_MIN_MEMBERS}
                max={MAX_MIN_MEMBERS}
                hint={copy.smallGroup.minSizeHelp}
                disabled={create.pending}
              />
            </div>

            <Section title={copy.createGroup.inviteSettings} className="min-w-0 gap-4 lg:gap-6">
              <div className="flex flex-col gap-2">
                <span aria-hidden className="text-label text-text-2">
                  {copy.createGroup.expiry}
                </span>
                <SegmentedControl
                  label={copy.createGroup.expiry}
                  value={expiry}
                  onValueChange={(v) => set({ expiry: v })}
                  options={EXPIRY_OPTIONS}
                  disabled={create.pending}
                />
              </div>
              <div className="flex flex-col gap-2">
                <span aria-hidden className="text-label text-text-2">
                  {copy.createGroup.maxUses}
                </span>
                <SegmentedControl
                  label={copy.createGroup.maxUses}
                  value={maxUses}
                  onValueChange={(v) => set({ maxUses: v })}
                  options={MAX_USES_OPTIONS}
                  disabled={create.pending}
                />
                <p className="text-caption text-text-3">{copy.createGroup.maxUsesHint}</p>
              </div>
            </Section>
          </fieldset>
        </form>

        <PageActions>
          {create.error !== undefined && (
            <ActionNote alert icon={<Icon icon="alert" className="text-danger" />}>
              {copy.createGroup.failed}
            </ActionNote>
          )}
          <Button icon="createGroup" type="submit" form={FORM_ID} loading={create.pending} loadingLabel={copy.createGroup.creating}>
            {copy.group.create}
          </Button>
        </PageActions>
      </Screen>
    </>
  );
}

function Ready({ created }: { created: Created }) {
  const { group, invite } = created;
  const [canShare] = useState(() => typeof navigator !== "undefined" && typeof navigator.share === "function");
  // Ready only ever renders after a client-side submit, so window is always defined here.
  const url = invite ? new URL(invite.url, window.location.origin).toString() : "";

  // Move focus to the new heading so screen readers land on the result, not a stale field. The app
  // bar and the page header each have an h1, and only one of them is displayed.
  useEffect(() => {
    window.scrollTo(0, 0);
    const h1 = Array.from(document.querySelectorAll("h1")).find((el) => el.checkVisibility());
    if (!h1) return;
    h1.tabIndex = -1;
    h1.focus();
  }, []);

  const share = async () => {
    try {
      await navigator.share({ title: group.name, text: copy.createGroup.shareText(group.name), url });
    } catch {
      // Dismissed share sheet.
    }
  };

  const title = copy.createGroup.readyTitle(group.name);

  return (
    <>
      <AppBar title={title} backHref={BACK.href} backLabel={BACK.label} settings />
      <Screen
        withFooter
        width="form"
        header={<ShellHeader back={BACK} title={title} context={invite ? copy.createGroup.readyBody : undefined} />}
      >
        {invite ? (
          <>
            <p className={cn("text-body text-text-2", HIDE_IN_SHELL_LG)}>{copy.createGroup.readyBody}</p>
            <Card className="flex flex-col gap-4">
              <LinkField url={url} />
              {invite.expiresAt && (
                <p className="flex items-start gap-2 text-caption text-text-2">
                  <Icon icon="closing" size={16} className="mt-px shrink-0" />
                  <span>{copy.createGroup.linkExpires(formatWhen(invite.expiresAt))}</span>
                </p>
              )}
              <div className="flex gap-2">
                <CopyButton value={url}>{copy.createGroup.copyLink}</CopyButton>
                {canShare && (
                  <Button variant="secondary" icon="share" onClick={share}>
                    {copy.createGroup.share}
                  </Button>
                )}
              </div>
            </Card>
          </>
        ) : (
          <Notice tone="warning" title={copy.createGroup.inviteFailed} />
        )}

        <p className="flex items-start gap-2 text-label text-text-2">
          <Icon icon="members" className="shrink-0" />
          <span className="tabular">{copy.createGroup.readyMin(group.minMembers)}</span>
        </p>

        <PageActions>
          <Button icon="arrowRight" asChild>
            <Link href={`/g/${encodeURIComponent(group.id)}`}>{copy.createGroup.goToGroup}</Link>
          </Button>
        </PageActions>
      </Screen>
    </>
  );
}
