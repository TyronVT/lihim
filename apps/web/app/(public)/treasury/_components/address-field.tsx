"use client";

import { useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { TextField } from "@/components";
import type { TextFieldProps } from "@/components/form";
import { cn } from "@/lib/cn";
import { truncateMiddle } from "@/lib/format";
import { MEDIA, useMediaQuery } from "@/lib/media";

const isAddress = (text: string) => StrKey.isValidEd25519PublicKey(text) || StrKey.isValidContract(text);

/**
 * A field for a Stellar address. All 56 characters fit on a desktop. Below that the text stays 16 px,
 * or iOS zooms, so a complete address shows its two ends until the field has the focus.
 */
export function AddressField({ value, className, ...rest }: TextFieldProps & { value: string }) {
  const desktop = useMediaQuery(MEDIA.lg);
  const [focused, setFocused] = useState(false);
  const address = value.trim();
  return (
    <TextField
      {...rest}
      value={!desktop && !focused && isAddress(address) ? truncateMiddle(address, 4, 4) : value}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      className={cn("[&_input]:font-mono lg:[&_input]:text-[0.8125rem]", className)}
    />
  );
}
