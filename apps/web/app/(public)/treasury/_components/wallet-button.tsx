"use client";

import { useState, type MouseEvent } from "react";
import { Button, CopyButton, Icon, Notice, Sheet, notify, type ButtonProps } from "@/components";
import { cn } from "@/lib/cn";
import { useMutation, useQuery } from "@/lib/data/hooks";
import { truncateMiddle } from "@/lib/format";
import { MEDIA, useMediaQuery } from "@/lib/media";
import { useSidebarSmall } from "@/lib/sidebar";
import { addressExists } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useWallet } from "@/lib/treasury/wallet";
import { Address } from "./address";

const copy = treasuryCopy.wallet;
const INSTALL_URL = "https://varialwallet.com/";

export interface WalletButtonProps {
  /** In the bar and the sidebar a connected account has no outline. A small sidebar shows only the icon. */
  place?: "page" | "bar" | "sidebar";
  /** On a page, the wallet is usually the one thing that is missing. */
  variant?: ButtonProps["variant"];
}

const LOOK: Partial<Record<NonNullable<WalletButtonProps["place"]>, ButtonProps>> = {
  bar: { variant: "secondary", block: false, className: "min-h-11 px-3 text-label font-semibold max-[359px]:px-2 max-[359px]:[&_svg]:hidden" },
  sidebar: { variant: "secondary", className: "relative px-3 text-label font-semibold in-data-[sidebar=small]:border-transparent" },
};

/** Connect, the connected account, or why there is none. */
export function WalletButton({ place = "page", variant = "primary" }: WalletButtonProps) {
  const { status, address, connect } = useWallet();
  const phone = !useMediaQuery(MEDIA.md);
  const small = useSidebarSmall();
  const [connecting, setConnecting] = useState(false);

  const onConnect = async ({ currentTarget }: MouseEvent) => {
    // The button goes away when the wallet connects, so the focus goes to the part of the page that it is in.
    const around = currentTarget.closest<HTMLElement>("[tabindex='-1']");
    setConnecting(true);
    await connect();
    setConnecting(false);
    around?.focus({ preventScroll: true });
  };

  const look = LOOK[place] ?? { variant, className: "md:w-auto" };
  // With only the icon, the words are still the name of the button.
  const words = (text: string) => (place === "sidebar" ? <span className="in-data-[sidebar=small]:sr-only">{text}</span> : text);
  const label = (text: string) => ({ children: words(text), title: place === "sidebar" && small ? text : undefined });

  switch (status) {
    case "loading":
      return (
        <Button {...look} {...label(copy.connect)} icon="wallet" loading loadingLabel={words(copy.looking)} />
      );
    case "disconnected":
      return (
        <Button {...look} {...label(copy.connect)} icon="wallet" onClick={onConnect} loading={connecting} loadingLabel={words(copy.connecting)} />
      );
    case "missing":
      return (
        <Sheet
          title={copy.missingTitle}
          description={phone ? copy.missingPhone : copy.missingBody}
          trigger={
            <Button {...look} {...label(copy.missingShort)} icon="wallet" data-get-wallet={place === "page" ? "" : undefined} />
          }
          footer={phone ? (
            // No extension can come here, so the link goes to a computer.
            <CopyButton variant="primary" value={window.location.href}>
              {treasuryCopy.start.copyLink}
            </CopyButton>
          ) : (
            <>
              <Button asChild icon="external">
                <a href={INSTALL_URL} target="_blank" rel="noopener noreferrer">
                  {copy.install}
                </a>
              </Button>
              <Button variant="secondary" size="large" icon="retry" onClick={onConnect} loading={connecting} loadingLabel={copy.looking}>
                {copy.lookAgain}
              </Button>
            </>
          )}
        />
      );
    case "wrong-network":
      return (
        <>
          <p role="status" className="sr-only">
            {copy.wrongNetworkBody}
          </p>
          <Sheet
            title={copy.wrongNetworkTitle}
            description={copy.wrongNetworkBody}
            trigger={
              <Button {...look} {...label(copy.wrongNetworkShort)} icon="warning" />
            }
            footer={
              <>
                <Button icon="retry" onClick={onConnect} loading={connecting} loadingLabel={copy.looking}>
                  {copy.checkAgain}
                </Button>
                <DisconnectButton />
              </>
            }
          />
        </>
      );
    case "connected":
      // A new account starts with its own checks and messages.
      return <Account key={address} address={address!} look={look} place={place} label={label} />;
  }
}

function DisconnectButton() {
  const { disconnect } = useWallet();
  return (
    <Button variant="secondary" icon="disconnect" onClick={disconnect}>
      {copy.disconnect}
    </Button>
  );
}

interface AccountProps {
  address: string;
  look: ButtonProps;
  place: NonNullable<WalletButtonProps["place"]>;
  label: (text: string) => Pick<ButtonProps, "children" | "title">;
}

function Account({ address, look, place, label }: AccountProps) {
  const wallet = useWallet();
  const exists = useQuery(() => addressExists(address), [address]);
  const unfunded = exists.data === false;
  const fund = useMutation(async () => {
    await wallet.fund();
    exists.reload();
    notify.success(copy.funded);
  });
  const short = truncateMiddle(address, 4, 4);

  return (
    <Sheet
      title={copy.title}
      description={copy.publicNote}
      trigger={
        unfunded ? (
          <Button {...look} {...label(copy.unfundedShort)} icon="plus" />
        ) : (
          <Button
            {...look}
            variant={place === "page" ? "secondary" : "ghost"}
            icon="wallet"
            className={cn(
              look.className,
              place !== "page" && "hover:bg-surface-raised",
              place === "bar" && "-mr-3",
              place === "sidebar" && "justify-start gap-3",
            )}
            aria-label={copy.open(short)}
            title={label(short).title}
          >
            <span className={cn("font-mono text-mono font-normal", place === "sidebar" && "in-data-[sidebar=small]:hidden")}>{short}</span>
            <Icon icon="chevronDown" size={16} className={cn(place === "sidebar" && "ml-auto in-data-[sidebar=small]:hidden")} />
          </Button>
        )
      }
      footer={<DisconnectButton />}
    >
      <div className="flex flex-col gap-4">
        <Address value={address} />
        {unfunded && (
          <Notice
            tone="warning"
            title={copy.unfundedTitle}
            action={
              <Button icon="plus" onClick={() => fund.run().catch(() => {})} loading={fund.pending} loadingLabel={copy.funding}>
                {copy.fund}
              </Button>
            }
          >
            {fund.error ? copy.fundFailed : copy.unfundedBody}
          </Notice>
        )}
      </div>
    </Sheet>
  );
}
