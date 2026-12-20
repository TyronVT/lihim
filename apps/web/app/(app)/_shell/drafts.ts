/**
 * Text that an admin typed in a form and did not send. It is only in the memory of this tab, so a
 * visit to another screen does not lose it. A reload and a sign-out remove it.
 */
const drafts = new Map<string, unknown>();

export const readDraft = <T>(key: string) => drafts.get(key) as T | undefined;
export const keepDraft = (key: string, value: unknown) => void drafts.set(key, value);
export const dropDraft = (key: string) => void drafts.delete(key);
export const dropAllDrafts = () => drafts.clear();
