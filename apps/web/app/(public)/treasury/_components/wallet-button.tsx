"use client";

import { useState, type MouseEvent } from "react";
import { Button, CopyButton, Icon, Notice, Sheet, notify, type ButtonProps } from "@/components";
import { cn } from "@/lib/cn";
import { useMutation, useQuery } from "@/lib/data/hooks";
import { truncateMiddle } from "@/lib/format";
import { MEDIA, useMediaQuery } from "@/lib/media";
import { addressExists } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useWallet } from "@/lib/treasury/wallet";
import { Address } from "./address";

const copy = treasuryCopy.wallet;
const INSTALL_URL = "https://varialwallet.com/";

export interface WalletButtonProps {
  /** In the bar: smaller, and a connected account has no outline. */
  bar?: boolean;
  /** On a page, the wallet is usually the one thing that is missing. */
  variant?: ButtonProps["variant"];
}

/** Connect, the connected account, or why there is none. */
export function WalletButton({ bar = false, variant = "primary" }: WalletButtonProps) {
  const { status, address, connect } = useWallet();
  const phone = !useMediaQuery(MEDIA.md);
  const [connecting, setConnecting] = useState(false);

  const onConnect = async ({ currentTarget }: MouseEvent) => {
    // The button goes away when the wallet connects, so the focus goes to the part of the page that it is in.
    const around = currentTarget.closest<HTMLElement>("[tabindex='-1']");
    setConnecting(true);
    await connect();
    setConnecting(false);
    around?.focus({ preventScroll: true });
  };

  const look: ButtonProps = bar
    ? { variant: "secondary", block: false, className: "min-h-11 px-3 text-label font-semibold lg:min-w-40 max-[359px]:px-2 max-[359px]:[&_svg]:hidden" }
    : { variant, className: "md:w-auto" };

  switch (status) {
    case "loading":
      return (
        <Button {...look} icon="wallet" loading loadingLabel={copy.looking}>
          {copy.connect}
        </Button>
      );
    case "disconnected":
      return (
        <Button {...look} icon="wallet" onClick={onConnect} loading={connecting} loadingLabel={copy.connecting}>
          {copy.connect}
        </Button>
      );
    case "missing":
      return (
        <Sheet
          title={copy.missingTitle}
          description={phone ? copy.missingPhone : copy.missingBody}
          trigger={
            <Button {...look} icon="wallet" data-get-wallet={bar ? undefined : ""}>
              {copy.missingShort}
            </Button>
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
              <Button {...look} icon="warning">
                {copy.wrongNetworkShort}
              </Button>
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
      return <Account key={address} address={address!} look={look} bar={bar} />;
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

function Account({ address, look, bar }: { address: string; look: ButtonProps; bar: boolean }) {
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
          <Button {...look} icon="warning">
            {copy.unfundedShort}
          </Button>
        ) : (
          <Button
            {...look}
            variant={bar ? "ghost" : "secondary"}
            icon="wallet"
            className={cn(look.className, bar && "-mr-3 hover:bg-surface-raised")}
            aria-label={copy.open(short)}
          >
            <span className="font-mono text-mono font-normal">{short}</span>
            <Icon icon="chevronDown" size={16} />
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
