"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Section, TextField } from "@/components";
import { useMutation } from "@/lib/data/hooks";
import { loadTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { contractIdFrom } from "@/lib/treasury/saved";

const c = treasuryCopy.start;

/** Opens a treasury from its contract ID or a link to it, after a check that it is one. */
export function OpenTreasuryForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const check = useMutation(loadTreasury);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const id = contractIdFrom(text);
    try {
      await check.run(id);
      router.push(treasuryRoutes.home(id));
    } catch {
      input.current?.focus(); // `check.error` is the field's message
    }
  };

  return (
    <Section title={c.openTitle}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField
          ref={input}
          label={c.openLabel}
          hint={c.openHint}
          error={check.error ? errorMessage(check.error) : undefined}
          value={text}
          onChange={(event) => setText(event.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        <Button type="submit" variant="secondary" loading={check.pending} loadingLabel={c.opening}>
          {c.open}
        </Button>
      </form>
    </Section>
  );
}
