"use client";

import { useState } from "react";
import { Button, Notice, Sheet, notify } from "@/components";
import { useMutation, useQuery } from "@/lib/data/hooks";
import { truncateMiddle } from "@/lib/format";
import { server } from "@/lib/treasury/client";
import { treasuryCopy } from "@/lib/treasury/copy";
import { useWallet } from "@/lib/treasury/wallet";
import { Address } from "./address";

const copy = treasuryCopy.wallet;
const INSTALL_URL = "https://varialwallet.com/";

/** Connect, the connected account, or why there is none. */
export function WalletButton() {
  const { status, address, connect } = useWallet();
  const [connecting, setConnecting] = useState(false);

  const onConnect = async () => {
    setConnecting(true);
    await connect();
    setConnecting(false);
  };

  switch (status) {
    case "loading":
      return <Button variant="secondary" block={false} loading loadingLabel={copy.looking} />;
    case "disconnected":
      return (
        <Button variant="secondary" block={false} onClick={onConnect} loading={connecting} loadingLabel={copy.connecting}>
          {copy.connect}
        </Button>
      );
    case "missing":
      return (
        <Sheet
          title={copy.missingTitle}
          description={copy.missingBody}
          trigger={
            <Button variant="secondary" block={false} icon="info">
              {copy.missingShort}
            </Button>
          }
          footer={
            <>
              <Button asChild icon="external">
                <a href={INSTALL_URL} target="_blank" rel="noopener noreferrer">
                  {copy.install}
                </a>
              </Button>
              <Button variant="secondary" icon="retry" onClick={onConnect} loading={connecting} loadingLabel={copy.looking}>
                {copy.lookAgain}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3 text-body text-text-2">
            <p>{copy.missingReload}</p>
            <p>{copy.missingPhone}</p>
          </div>
        </Sheet>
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
              <Button variant="secondary" block={false} icon="warning" className="text-warning">
                {copy.wrongNetworkTitle}
              </Button>
            }
            footer={<DisconnectButton />}
          />
        </>
      );
    case "connected":
      // A new account starts with its own checks and messages.
      return <Account key={address} address={address!} />;
  }
}

function DisconnectButton() {
  const { disconnect } = useWallet();
  return (
    <Button variant="secondary" onClick={disconnect}>
      {copy.disconnect}
    </Button>
  );
}

async function accountExists(address: string): Promise<boolean> {
  try {
    await server.getAccount(address);
    return true;
  } catch (error) {
    if (/^Account not found/.test((error as Error).message)) return false;
    throw error;
  }
}

function Account({ address }: { address: string }) {
  const exists = useQuery(() => accountExists(address), [address]);
  const unfunded = exists.data === false;
  const fund = useMutation(async () => {
    try {
      await server.fundAddress(address);
    } catch (error) {
      // The faucet also refuses an account that got its XLM in another way.
      if (!(await accountExists(address))) throw error;
    }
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
          <Button variant="secondary" block={false} icon="warning" className="text-warning">
            {copy.unfundedShort}
          </Button>
        ) : (
          <Button variant="secondary" block={false} className="font-mono" aria-label={copy.open(short)}>
            {short}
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
              <Button onClick={() => fund.run().catch(() => {})} loading={fund.pending} loadingLabel={copy.funding}>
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
