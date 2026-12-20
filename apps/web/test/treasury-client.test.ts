import { LihimTreasury, NATIVE_TOKEN, type TreasuryStatus } from "@lihim/treasury";
import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, expect, test, vi } from "vitest";
import { WASM_HASH, addressExists, loadTreasury, server } from "@/lib/treasury/client";

const TREASURY = "CBUGS6X7F2XR7KFQJA4RZS5DT234PC6P6BTQUB4KP6VDIW56FY4D2FQ4";
const OTHER = "CABD2AWWJISILJN3L4X5LRKNHOI32GTQSNGUFAJQ2LCVKM4VRRKKQ5KJ";

/** A treasury with the released wasm, and a token contract that runs `tokenExecutable`. */
function network(token: string, tokenExecutable: string) {
  vi.spyOn(LihimTreasury.prototype, "getTreasuryStatus").mockResolvedValue({ config: { token } } as TreasuryStatus);
  vi.spyOn(server, "getContractInstance").mockImplementation((async (id: string) => ({
    executable: id === TREASURY ? { type: "contractExecutableWasm", wasmHash: WASM_HASH } : { type: tokenExecutable },
  })) as never);
}

afterEach(() => vi.restoreAllMocks());

test("opens a treasury that holds XLM", async () => {
  network(NATIVE_TOKEN, "");
  expect((await loadTreasury(TREASURY)).token).toEqual({ id: NATIVE_TOKEN, code: "XLM", issuer: null });
});

test("refuses a treasury with the released code but with a token that runs its own code", async () => {
  network(OTHER, "contractExecutableWasm");
  await expect(loadTreasury(TREASURY)).rejects.toMatchObject({ reason: "otherToken" });
});

test("a failed connection does not mean that an account does not exist", async () => {
  const read = vi.spyOn(server, "getLedgerEntries").mockRejectedValue(new TypeError("Failed to fetch"));
  const address = Keypair.random().publicKey();
  await expect(addressExists(address)).rejects.toThrow("Failed to fetch");
  read.mockResolvedValue({ entries: [], latestLedger: 1 });
  expect(await addressExists(address)).toBe(false);
});
