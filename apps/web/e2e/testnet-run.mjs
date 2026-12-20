/**
 * A full run of the treasury on Stellar Testnet through the screens of the web app: three members and
 * one account that is not a member, each in their own browser context, with fake-wallet.mjs in place of
 * the wallet extension. It stops at the first result that is not the expected one, and it checks each
 * result against the contract with the SDK, not only the text on the screen.
 *
 *   npm run build -w @lihim/treasury      (from the root of the repo; the run also uses the CLI)
 *   BASE_URL=http://localhost:3000 npm run e2e -w @lihim/web
 *
 * It takes about six minutes, most of it waiting for votes to close and for the delay.
 */
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { LihimTreasury, TESTNET, parseAmount, resultOf, revealVote } from "@lihim/treasury";
import { Keypair, rpc } from "@stellar/stellar-sdk";
import { chromium } from "playwright";
// Node takes the types off. With the app's own text, a change of words does not break the run.
import { treasuryCopy as t } from "../lib/treasury/copy.ts";
import { installFakeWallet } from "./fake-wallet.mjs";

const BASE = (process.env.BASE_URL || "http://localhost:3977").replace(/\/+$/, "");
const CLI = join(import.meta.dirname, "../../../packages/treasury/dist/cli.js");
const WASM_HASH = /WASM_HASH = "([0-9a-f]{64})"/.exec(await readFile(join(import.meta.dirname, "../lib/treasury/client.ts"), "utf8"))[1];
const EXPLORER = "https://stellar.expert/explorer/testnet";
const server = new rpc.Server(TESTNET.rpcUrl);
/** Longer than any window of the treasury. */
const STEP = 200_000;

const started = Date.now();
const log = (line) => console.log(`${String(Math.round((Date.now() - started) / 1000)).padStart(4)}s  ${line}`);

function check(ok, what) {
  if (!ok) throw new Error(`not as expected: ${what}`);
  log(`ok  ${what}`);
}

/** Asks the contract until it answers as expected, because an RPC node can be some ledgers behind. */
async function onChain(what, read) {
  let failure;
  for (let tries = 0; tries < 15; tries++) {
    try {
      if (await read()) return log(`ok  contract: ${what}`);
      failure = undefined;
    } catch (error) {
      failure = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  throw new Error(`the contract does not say: ${what}`, { cause: failure });
}

/** The code with which the contract refuses a call, or undefined if it does not. */
async function refusal(call) {
  try {
    resultOf(await call());
  } catch (error) {
    return error.code;
  }
}

class Person {
  sent = [];

  static async open(browser, name) {
    const person = new Person();
    person.name = name;
    person.keypair = Keypair.random();
    person.address = person.keypair.publicKey();
    await server.fundAddress(person.address);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    person.page = await context.newPage();
    person.page.setDefaultTimeout(60_000);
    person.page.on("pageerror", (error) => (person.crashed = error));
    person.page.on("response", async (response) => {
      if (!response.request().postData()?.includes('"sendTransaction"')) return;
      const { result } = await response.json().catch(() => ({}));
      if (result?.hash) person.sent.push(result.hash);
    });
    await installFakeWallet(person.page, { secret: person.keypair.secret() });
    return person;
  }

  button = (name) => this.page.getByRole("button", { name, exact: true });
  see = (text, timeout) => this.page.getByText(text, { exact: true }).first().waitFor({ timeout });
  goto = (path) => this.page.goto(BASE + path);
  /** The button of the last question before a transaction. */
  confirm = (name) => this.page.getByRole("dialog").getByRole("button", { name, exact: true }).click();

  async connect() {
    await this.page.getByRole("region", { name: t.area.barLabel }).getByRole("button", { name: t.wallet.connect }).click();
    await this.see(t.wallet.connected);
  }

  /** Does something on the screen that must send exactly one transaction, and waits until the network has it. */
  async sends(what, act) {
    const before = this.sent.length;
    await act();
    if (this.crashed) throw this.crashed;
    const [hash, ...more] = this.sent.slice(before);
    if (!hash || more.length) throw new Error(`${this.name}: ${what} sent ${more.length + (hash ? 1 : 0)} transactions, not 1`);
    const { status } = await server.pollTransaction(hash, { attempts: 20 });
    if (status !== "SUCCESS") throw new Error(`${this.name}: ${what}: transaction ${hash} is ${status}`);
    log(`tx  ${this.name}: ${what}: ${EXPLORER}/tx/${hash}`);
  }

  async sendsNothing(what, act) {
    const before = this.sent.length;
    await act();
    check(this.sent.length === before, `${this.name}: ${what}`);
  }
}

const browser = await chromium.launch();
const people = [];
try {
  log(`the web app is at ${BASE}`);
  people.push(...(await Promise.all(["Alice", "Bob", "Carol", "Dave"].map((name) => Person.open(browser, name)))));
  const [alice, bob, carol, dave] = people;
  const members = [alice, bob, carol];
  const payee = Keypair.random().publicKey();
  await server.fundAddress(payee);
  const holds = async (address) => (await server.getAccountEntry(address)).balance;
  const payeeBefore = await holds(payee);
  for (const { name, address } of people) log(`${name}${name === "Dave" ? " (not a member)" : ""}: ${address}`);
  log(`Payee: ${payee}`);

  const cli = async (args, secret) => {
    const env = { ...process.env, ...(secret && { LIHIM_SECRET: secret }) };
    const { stdout } = await promisify(execFile)(process.execPath, [CLI, ...args], { env });
    return stdout;
  };

  // ——— Create ———
  const create = async () => {
    const { page } = alice;
    await alice.goto("/treasury/new");
    await alice.connect();
    for (const [i, { address }] of members.entries()) await page.locator(`#settings-member-${i}`).fill(address);
    await page.locator("#settings-threshold").fill("2");
    await page.locator("#settings-cancel_quorum").fill("2");
    await page.locator("#settings-spend_cap").fill("10");
    for (const [key, label, count, unit] of [
      ["voting_window", t.settings.rows.voting, "2", "m"],
      ["reveal_window", t.settings.rows.reveal, "2", "m"],
      ["execution_delay", t.settings.rows.delay, "90", "s"],
      ["expiry", t.settings.rows.expiry, "1", "h"],
    ]) {
      await page.locator(`#settings-${key}`).fill(count);
      await page.getByRole("combobox", { name: t.settings.unitOf(label) }).click();
      const list = page.getByRole("listbox", { name: t.settings.unitOf(label) }); // the last one can still be closing
      await list.getByRole("option", { name: t.settings.units[unit], exact: true }).click();
    }
    await alice.button(t.create.review).click();
    await alice.sends("creates the treasury", async () => {
      await alice.button(t.create.submit).click();
      await page.waitForURL(/\/treasury\/C[A-Z2-7]{55}$/);
    });
    return page.url().split("/").pop();
  };
  const createWithCli = async () => {
    const flags = "--threshold 2 --cancel-quorum 1 --cap 3 --period 1d --voting 1h --reveal 1h --delay 1h --expiry 1d".split(" ");
    const out = await cli(["create", "--members", members.map(({ address }) => address).join(), ...flags], dave.keypair.secret());
    return /\bC[A-Z2-7]{55}\b/.exec(out)[0];
  };
  const [id, cliId] = await Promise.all([create(), createWithCli()]);
  const home = `/treasury/${id}`;
  log(`treasury made in the web app: ${EXPLORER}/contract/${id}`);
  log(`treasury made with the CLI: ${EXPLORER}/contract/${cliId}`);

  const treasury = new LihimTreasury({ ...TESTNET, contractId: id });
  const as = (person) => new LihimTreasury({ ...TESTNET, contractId: id, publicKey: person.address });
  const xlm = parseAmount;
  const balance = async () => resultOf(await treasury.balance());
  const proposal = (n) => treasury.getProposalStatus(n);
  const vote = async (person, n) => resultOf(await treasury.vote({ proposal_id: n, member: person.address }));
  const { executable } = await server.getContractInstance(id);
  check(String(executable.wasmHash) === WASM_HASH, "the new treasury runs the released wasm");
  await onChain("3 members, 2 approvals, 2 cancel votes, a cap of 10 XLM", async () => {
    const { config, members: list } = await treasury.getTreasuryStatus();
    const same = members.every(({ address }) => list.includes(address)) && list.length === 3;
    return same && config.threshold === 2 && config.cancel_quorum === 2 && config.spend_cap === xlm("10");
  });

  // ——— The CLI and the web app read each other's treasuries. Dave deposits, and cannot propose. ———
  const outsider = async () => {
    const { page } = dave;
    await dave.goto(`/treasury/${cliId}`);
    await dave.see(t.settings.rows.capValue("3", "XLM", "1 day"));
    await dave.see(t.home.membersTitle(3));
    check(true, "a treasury made with the CLI opens in the web app");
    const status = await cli(["status", "--treasury", id]);
    check(status.includes(id) && members.every(({ address }) => status.includes(address)), "the CLI's status reads the treasury made in the web app");

    await dave.goto(home);
    await dave.connect();
    await dave.see(t.home.notMemberTitle);
    check((await page.getByRole("link", { name: t.home.proposePayment }).count()) === 0, "Dave sees no “Propose a payment” on the home page");
    await dave.goto(`${home}/propose`);
    await dave.see(t.payment.notMember);
    check((await page.locator("#payment-amount").count()) === 0, "Dave gets no form on the page for a payment");
    const memo_hash = new Uint8Array(32);
    const code = await refusal(async () => as(dave).propose({ member: dave.address, recipient: payee, amount: 1n, memo_hash }));
    check(code === 306, "contract: a proposal by Dave is refused (NotMember)");

    await dave.goto(`${home}/deposit`);
    await page.locator("#deposit-amount").fill("20");
    await dave.sends("deposits 20 XLM", async () => {
      await dave.button(t.deposit.review).click();
      await dave.confirm(t.deposit.confirm("20 XLM"));
      await dave.see(t.deposit.done);
    });
    await onChain("the balance is 20 XLM", async () => (await balance()) === xlm("20"));
    await dave.see("20 XLM");
  };

  // ——— Propose ———
  const proposePayment = async (person, amount, memo, overCap = false) => {
    const { page } = person;
    await person.goto(`${home}/propose`);
    await page.locator("#payment-recipient").fill(payee);
    await page.locator("#payment-amount").fill(amount);
    await page.locator("#payment-memo").fill(memo);
    await person.button(t.payment.review).click();
    await person.button(t.payment.submit).waitFor();
    const warned = await page.getByText(t.payment.warnings.overCap.title).count();
    check(warned === (overCap ? 1 : 0), `${amount} XLM: the review ${overCap ? "warns" : "does not warn"} about the cap`);
    return submitProposal(person, t.payment.submit, `proposes to pay ${amount} XLM`, memo);
  };
  // One at a time: each proposal gets the next number, so of two at the same moment the network refuses one.
  let queue = Promise.resolve();
  const submitProposal = async (person, label, what, memo) => {
    const submit = () =>
      person.sends(what, async () => {
        await person.button(label).click();
        await person.page.waitForURL(/\/treasury\/C\w{55}\/\d+#memo=/);
      });
    await (queue = queue.then(submit));
    await person.see(t.proposal.memo.matches);
    const n = BigInt(new URL(person.page.url()).pathname.split("/").pop());
    log(`${memo}: proposal ${n}`);
    return n;
  };
  const proposeSettings = async () => {
    const { page } = carol;
    await carol.goto(`${home}/propose-settings`);
    await page.locator("#settings-spend_cap").fill("50");
    await page.locator("#settings-memo").fill("A higher cap");
    await carol.button(t.proposeSettings.review).click();
    return submitProposal(carol, t.proposeSettings.submit, "proposes a cap of 50 XLM", "A higher cap");
  };
  const [[rent, tooMuch], unplanned, higherCap] = await Promise.all([
    (async () => [await proposePayment(alice, "5", "Venue rent"), await proposePayment(alice, "12", "Sound system", true)])(),
    (async () => (await bob.goto(home), await bob.connect(), proposePayment(bob, "3", "Unplanned purchase")))(),
    (async () => (await carol.goto(home), await carol.connect(), proposeSettings()))(),
    outsider(),
  ]);
  await onChain("4 proposals, with the amounts and the recipient from the forms", async () => {
    const [a, b, c, d] = await Promise.all([rent, tooMuch, unplanned, higherCap].map(proposal));
    const pays = ({ kind }, amount) => kind.tag === "Payment" && kind.values[0].recipient === payee && kind.values[0].amount === xlm(amount);
    return pays(a, "5") && pays(b, "12") && pays(c, "3") && d.kind.tag === "ConfigChange" && d.kind.values[0].config.spend_cap === xlm("50");
  });

  // ——— Vote ———
  const seal = async (person, n, approve) => {
    const { page } = person;
    await person.goto(`${home}/${n}`);
    await page.getByRole("radio", { name: approve ? t.proposal.memberVote.approve : t.proposal.memberVote.reject }).click();
    await person.sends(`seals a vote on proposal ${n}`, async () => {
      await person.button(approve ? t.vote.sealAs.approve : t.vote.sealAs.reject).click();
      await person.see(t.vote.sealed);
    });
    await onChain(`the vote of ${person.name} on proposal ${n} is sealed`, async () => (await vote(person, n))?.tag === "Committed");
  };
  const download = async (person) => {
    const [file] = await Promise.all([person.page.waitForEvent("download"), person.button(t.vote.backup.download).click()]);
    return file.path();
  };
  const sealAll = async (person) => {
    for (const n of [unplanned, rent, higherCap, tooMuch]) await seal(person, n, true);
  };
  const sealCarol = async () => {
    await seal(carol, rent, false);
    const right = await download(carol);
    await carol.sendsNothing("gets no way to reveal while voting is open", async () => {
      await carol.page.getByText(/^Come back to reveal your vote after /).waitFor();
      check((await carol.button(t.reveal.submit).count()) === 0, "the proposal page has no “Reveal my vote” while voting is open");
    });
    const unused = { add: async () => {}, list: async () => [] }; // refused before the secret is read
    const code = await revealVote(as(carol), unused, { member: carol.address, proposalId: rent }).then(() => 0, (error) => error.code);
    check(code === 312, "SDK: a reveal before voting closes is refused (RevealNotOpen)");
    await seal(carol, higherCap, true);
    const wrong = await download(carol);
    // The browser loses its data.
    await carol.page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const request = indexedDB.deleteDatabase("lihim:treasury-votes");
          request.onsuccess = resolve;
          request.onerror = request.onblocked = () => reject(new Error("the saved votes were not deleted"));
        }),
    );
    return { right, wrong };
  };
  const [backup] = await Promise.all([sealCarol(), sealAll(alice), sealAll(bob)]);

  // ——— Reveal ———
  const reveal = async (person, n, approve) => {
    await person.button(t.reveal.submit).waitFor({ timeout: STEP });
    await person.sends(`reveals a vote on proposal ${n}`, async () => {
      await person.button(t.reveal.submit).click();
      await person.page.getByText(/^Your vote is now public/).waitFor();
    });
    await onChain(`the vote of ${person.name} on proposal ${n} is ${approve ? "approve" : "reject"}`, async () => {
      const now = await vote(person, n);
      return now?.tag === "Revealed" && now.values[0] === approve;
    });
  };
  const revealAll = async (person, ids) => {
    for (const n of ids) {
      await person.goto(`${home}/${n}`);
      await reveal(person, n, true);
    }
  };
  const revealFromBackup = async () => {
    await carol.goto(`${home}/${rent}`);
    await carol.see(t.reveal.lostTitle, STEP);
    check((await carol.button(t.reveal.submit).count()) === 0, "with a lost secret, the page explains it and offers no reveal");
    const input = carol.page.locator('input[type="file"]');
    await carol.sendsNothing("a backup of another proposal is refused", async () => {
      await input.setInputFiles(backup.wrong);
      await carol.see(t.reveal.refused.otherProposal);
    });
    await input.setInputFiles(backup.right);
    await carol.see(t.reveal.loaded);
    await reveal(carol, rent, false);
  };

  // ——— Cancel one payment in its delay ———
  const cancel = async (person, result) => {
    await person.goto(`${home}/${unplanned}`);
    await person.button(t.proposal.actionLabels.cancel).click({ timeout: STEP });
    await person.sends(`votes to cancel proposal ${unplanned}`, async () => {
      await person.confirm(t.proposal.actionLabels.cancel);
      await person.see(result);
    });
  };
  let bobCancelled;
  const firstCancel = new Promise((resolve) => (bobCancelled = resolve));
  await Promise.all([
    revealAll(alice, [unplanned, rent, higherCap, tooMuch]),
    (async () => {
      await revealAll(bob, [unplanned]);
      await cancel(bob, t.cancel.recorded); // he approved it, and can cancel it too
      bobCancelled();
      await revealAll(bob, [rent, higherCap, tooMuch]);
    })(),
    (async () => {
      await revealFromBackup();
      await firstCancel;
      await cancel(carol, t.cancel.cancelled);
      await onChain(`proposal ${unplanned} is cancelled`, async () => (await proposal(unplanned)).phase === "Cancelled");
      check((await carol.button(t.proposal.actionLabels.execute).count()) === 0, "a cancelled proposal has no “Pay now”");
      const code = await refusal(async () => as(dave).execute({ proposal_id: unplanned }));
      check(code === 319, "contract: it can never be paid (ProposalCancelled)");
    })(),
  ]);

  // ——— Execute ———
  const open = async (person, n, label) => {
    await person.goto(`${home}/${n}`);
    await person.button(label).waitFor({ timeout: STEP });
  };
  const early = await refusal(async () => as(dave).execute({ proposal_id: tooMuch })); // approved last
  check(early === 317, "contract: a payment before the end of the delay is refused (InDelay)");
  await Promise.all([
    (async () => {
      const before = await balance();
      await open(dave, rent, t.proposal.actionLabels.execute);
      await dave.sends(`pays proposal ${rent}`, async () => {
        await dave.button(t.proposal.actionLabels.execute).click();
        await dave.confirm(t.execute.payment.confirm("5 XLM"));
        await dave.see(t.execute.newBalance);
        await dave.see("15 XLM");
      });
      await onChain("5 XLM left the treasury, and the proposal is executed", async () => {
        return before - (await balance()) === xlm("5") && (await proposal(rent)).phase === "Executed";
      });
    })(),
    open(alice, tooMuch, t.proposal.actionLabels.execute),
    open(bob, higherCap, t.proposal.actionLabels.executeChange),
  ]);
  await alice.sendsNothing("a payment over the whole cap has its reason and no way to send it", async () => {
    await alice.see(t.execute.overWholeCap.title);
    const pay = alice.button(t.proposal.actionLabels.execute);
    check((await pay.getAttribute("aria-disabled")) === "true", "“Pay now” is off");
    await pay.click({ force: true });
    check((await alice.page.getByRole("dialog").count()) === 0, "a click on it does not ask to pay");
  });
  const overCap = await refusal(async () => as(alice).execute({ proposal_id: tooMuch }));
  check(overCap === 318, "contract: a payment over the cap is refused (OverCap)");
  await onChain(`proposal ${tooMuch} is not paid`, async () => (await proposal(tooMuch)).phase === "Executable" && (await balance()) === xlm("15"));
  await bob.sends(`applies the settings of proposal ${higherCap}`, async () => {
    await bob.button(t.proposal.actionLabels.executeChange).click();
    await bob.confirm(t.proposal.actionLabels.executeChange);
    await bob.see(t.execute.newSettings);
  });
  await onChain("the cap is 50 XLM", async () => resultOf(await treasury.config()).spend_cap === xlm("50"));
  await bob.goto(home);
  await bob.see(t.settings.rows.capValue("50", "XLM", "7 days"));
  check(true, "the home page shows the new cap");

  // ——— The end ———
  await onChain("the payee received 5 XLM in all, and the treasury has 15 XLM", async () => {
    return (await holds(payee)) - payeeBefore === xlm("5") && (await balance()) === xlm("15");
  });
  for (const person of people) if (person.crashed) throw person.crashed;
  log(`done: ${people.reduce((sum, { sent }) => sum + sent.length, 0)} transactions from the web app, all successful`);
} catch (error) {
  console.error(error);
  for (const { name, page } of people) {
    const path = join(tmpdir(), `lihim-e2e-${name}.png`);
    await page.screenshot({ path, fullPage: true }).then(() => console.error(`${name}: ${page.url()} ${path}`), () => {});
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
