"use client";

import { useEffect, useState, type ReactNode } from "react";
import { copy } from "@/lib/copy";
import { Button, Swap, type ButtonProps } from "./button";
import { Icon } from "./icons";
import { notify } from "./toast";

export interface CopyButtonProps extends Omit<ButtonProps, "onClick" | "loading" | "loadingLabel" | "icon" | "asChild"> {
  /** The full text to copy. */
  value: string;
  /** "Copy link". Default "Copy". */
  children?: ReactNode;
}

/** Copies a text and says so in the button itself ("Copied" for 2 s), so no toast covers the sheet. */
export function CopyButton({ value, children = copy.common.copy, variant = "secondary", ...props }: CopyButtonProps) {
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied((n) => n + 1);
    } catch {
      notify.error(copy.common.copyFailed);
    }
  };
  return (
    <>
      <Button variant={variant} onClick={copyText} {...props}>
        <Swap
          on={copied > 0}
          from={
            <>
              <Icon icon="copy" />
              {children}
            </>
          }
          to={
            <>
              <Icon icon="check" />
              {copy.common.copied}
            </>
          }
        />
      </Button>
      <span role="status" className="sr-only">
        {copied > 0 && copy.common.copied}
      </span>
    </>
  );
}
