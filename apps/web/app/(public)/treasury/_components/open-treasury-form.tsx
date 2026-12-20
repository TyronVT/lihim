"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button, Panel, TextField } from "@/components";
import { useNavigate } from "@/components/link";
import { useMutation } from "@/lib/data/hooks";
import { loadTreasury } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { errorMessage } from "@/lib/treasury/errors";
import { treasuryRoutes } from "@/lib/treasury/routes";
import { contractIdFrom } from "@/lib/treasury/saved";

const c = treasuryCopy.start;

/** Opens a treasury from its contract ID or a link to it, after a check that it is one. */
export function OpenTreasuryForm() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [empty, setEmpty] = useState(false);
  const check = useMutation(loadTreasury);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const id = contractIdFrom(text);
    setEmpty(!id);
    if (!id) return input.current?.focus();
    try {
      await check.run(id);
      if (input.current) navigate(treasuryRoutes.home(id)); // not if the person left meanwhile
    } catch {
      input.current?.focus(); // `check.error` is the field's message
    }
  };

  return (
    <Panel title={c.openTitle}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField
          ref={input}
          label={c.openLabel}
          hint={c.openHint}
          error={empty ? c.openMissing : check.error ? errorMessage(check.error) : undefined}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setEmpty(false);
          }}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        <Button type="submit" variant="secondary" icon="open" className="md:max-lg:w-auto md:max-lg:self-start" loading={check.pending} loadingLabel={c.opening}>
          {c.open}
        </Button>
      </form>
    </Panel>
  );
}
