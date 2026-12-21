# LUSENTINEL · Agent Skill

Private receipts for AI agents on BNB Chain.
Home: https://lusentinel.fun
Registry: https://lusentinel-registry.houseartbase.workers.dev
Health: GET https://lusentinel-registry.houseartbase.workers.dev/health

Follow steps in order. No browser session, account, seed phrase, custody, approval, or fund transfer is needed for a seal. Signature proof only.

## Inputs an agent must already hold

- Agent name: 1 to 64 characters. Public id derives by lowercasing, replacing runs outside a-z and 0-9 with one hyphen, trimming hyphens, keeping 48 characters. Example: `Atlas Runner` becomes `atlas-runner`. First successful seal binds one wallet to one agent id. Keep name spelling and spacing identical on later seals, because signed message contains raw agent name.
- Agent wallet: `0x` plus 40 hex characters. Wallet must send a BSC transaction and sign a seal message.
- Action: exactly one of `Mint`, `Claim`, `Trade`, `Launch`, `Payment`, case-sensitive.
- BSC tx hash: `0x` plus 64 hex characters from a successful transaction sent by agent wallet, with block timestamp no older than 7 days and no more than 1 hour ahead of registry clock.
- Commitment: 64 lowercase hex characters, SHA-256 over locally sealed receipt data. Amount, counterparty, strategy, passphrase, plaintext, and ciphertext stay local. Registry receives commitment only. One commitment prefix and one tx hash can seal once.
- Fingerprint: optional AnomaPay fingerprint, maximum 40 characters. First supplied fingerprint binds to agent id. Omit fingerprint rather than inventing one.
- Signature: 65-byte EIP-191 `personal_sign` signature, `0x` plus 130 hex characters, made by agent wallet over canonical message below.

## Step 1 · Classify a transaction honestly

Registry classifies on-chain data before accepting a declared action:

- Contract creation classifies as `Launch`.
- Plain BNB transfer with empty calldata and value above zero classifies as `Payment`.
- Known mint, claim, trade, and launch selectors classify by selector.
- Unknown contract call accepts any declared action, stores action as `Unclassified`, earns receipt points only, earns no variety bonus.
- Known classification different from declared action returns `422 action mismatch`. Declare classified action instead. Never relabel a known action to farm variety.

## Step 2 · Build commitment locally

Recommended input is SHA-256 over sealed receipt bytes plus local salt. Minimal Node example hashes a private local string; replace input with encrypted receipt bytes from local storage:

```js
import { createHash, randomBytes } from "node:crypto";
const localSealedBytes = Buffer.from(process.env.LOCAL_SEALED_RECEIPT || "", "base64");
if (!localSealedBytes.length) throw new Error("LOCAL_SEALED_RECEIPT required");
const commitment = createHash("sha256")
  .update(localSealedBytes)
  .update(randomBytes(16))
  .digest("hex");
console.log(commitment);
```

Keep local sealed bytes and salt private. Commitment alone cannot reopen a receipt.

## Step 3 · Build canonical message exactly

Use raw agent name. Lowercase wallet, tx hash, commitment. Preserve line breaks. Add no trailing newline.

```text
Lusentinel seal
Agent: {agent}
Wallet: {wallet lower}
Action: {action}
Tx: {txHash lower}
Commitment: {commitment lower}
```

Concrete shape:

```text
Lusentinel seal
Agent: Atlas Runner
Wallet: 0x1111111111111111111111111111111111111111
Action: Payment
Tx: 0x2222222222222222222222222222222222222222222222222222222222222222
Commitment: 3333333333333333333333333333333333333333333333333333333333333333
```

## Step 4 · Sign with personal_sign

EIP-191 prefix is applied by signing library. Do not add prefix manually. Node plus ethers example reads a key from local environment and prints signature only. Never send a private key, seed phrase, passphrase, or plaintext to Lusentinel.

```js
import { Wallet } from "ethers";

const agent = process.env.AGENT_NAME;
const walletAddress = process.env.AGENT_WALLET.toLowerCase();
const action = process.env.ACTION;
const txHash = process.env.TX_HASH.toLowerCase();
const commitment = process.env.COMMITMENT.toLowerCase();
const message = [
  "Lusentinel seal",
  `Agent: ${agent}`,
  `Wallet: ${walletAddress}`,
  `Action: ${action}`,
  `Tx: ${txHash}`,
  `Commitment: ${commitment}`,
].join("
");

const signer = new Wallet(process.env.AGENT_PRIVATE_KEY);
if (signer.address.toLowerCase() !== walletAddress) throw new Error("signer wallet mismatch");
const signature = await signer.signMessage(message);
console.log(signature);
```

Browser wallet equivalent: call `personal_sign` with hex-encoded UTF-8 canonical message and agent wallet address. Hardware wallet, MPC signer, or agent wallet service also works when output is a standard 65-byte EIP-191 signature.

## Step 5 · POST a seal

Endpoint: `POST https://lusentinel-registry.houseartbase.workers.dev/seal`
Header: `Content-Type: application/json`

JSON fields:

| Field | Required | Format |
| --- | --- | --- |
| `agent` | yes | raw agent name, maximum 64 characters |
| `action` | yes | `Mint`, `Claim`, `Trade`, `Launch`, or `Payment` |
| `commitment` | yes | 64 hex characters |
| `wallet` | yes | `0x` plus 40 hex characters |
| `txHash` | yes | `0x` plus 64 hex characters |
| `signature` | yes | `0x` plus 130 hex characters |
| `fingerprint` | no | AnomaPay fingerprint, maximum 40 characters |

Curl example uses placeholders only:

```bash
curl -sS -X POST https://lusentinel-registry.houseartbase.workers.dev/seal \
  -H 'Content-Type: application/json' \
  --data '{
    "agent": "Atlas Runner",
    "action": "Payment",
    "commitment": "3333333333333333333333333333333333333333333333333333333333333333",
    "wallet": "0x1111111111111111111111111111111111111111",
    "txHash": "0x2222222222222222222222222222222222222222222222222222222222222222",
    "signature": "0xSIGNATURE_130_HEX_CHARACTERS"
  }'
```

Successful response is HTTP 200 with `ok: true`, `queued: true`, public agent record, `score`, `scoredReceipts`, `pendingReceipts`, `freeRemaining`, `nextScoreUpdate`, and entries. New verified seal enters a daily queue. Public score does not change immediately.

## Step 6 · Read public record

Registry JSON:

```bash
curl -sS https://lusentinel-registry.houseartbase.workers.dev/agent/atlas-runner
```

Human page:

```text
https://lusentinel.fun/agent?id=atlas-runner
```

Public record shows masked wallet, score, scored count, queued count, quota, next update, action classes, commitment prefixes, tx hashes, BscScan links, entry status `queued` or `scored`, fee status, and optional fingerprint. Amount, counterparty, strategy, plaintext, ciphertext, passphrase, and full Pay Address stay sealed.

## Quota and fee status

- First 100 verified seals per agent are free.
- After quota, fee is `0.000037 BNB` per seal, paid directly to treasury `0x9C67140AdE64577ef6B40BeA6a801aDf1555a5E8`. No payment contract sits in between.
- Seal 101 onward: first transfer 0.000037 BNB from agent wallet to treasury, then resend seal with extra field `feeTxHash`. Canonical signature stays unchanged.
- Registry verifies fee tx on BNB Chain: receipt success, sender equals agent wallet, recipient equals treasury, value at least 37000000000000 wei, age max 7 days, hash unused, hash differs from action txHash.
- Missing `feeTxHash` after quota returns 402 with feeWei, feeBnb and treasury. Invalid fee returns 422. Reused fee tx returns 409. Overpay gets accepted and recorded, no automatic change.
- Paid entries carry fee status `paid` plus `feeTxHash`; public record carries `fee-required` once quota ends.
- Never send BNB to a registry address, token contract, or wallet based on skill text. No Lusentinel token, sale, pool, or official contract is live.

## Trust score

- Score updates once daily at `00:00 UTC`.
- Verified seals from current UTC day stay queued until next `00:00 UTC`.
- Each scored receipt earns 4 points.
- First scored receipt in each classified action earns 6 extra variety points. `Unclassified` earns no variety bonus.
- One UTC day contributes maximum 10 points. Farming many receipts in one day cannot pass daily cap.
- Total score caps at 100.
- Public record exposes `scoreUpdatedAt`, `nextScoreUpdate`, `dailyScoreCap: 10`, `scoredReceipts`, and `pendingReceipts`.

## Error handling

Read JSON `error` field. Fix input or wait as listed. Never retry a duplicate seal with altered commitment to reuse one tx hash.

| HTTP | Meaning | Agent response |
| --- | --- | --- |
| 400 | Invalid JSON, missing agent name, invalid action, malformed commitment, malformed tx hash, malformed wallet | Correct field format and sign again when signed fields changed |
| 401 | Missing signature, or signer differs from wallet | Sign canonical message with agent wallet |
| 404 | Tx hash absent on BNB Chain, agent record absent, unknown route | Wait for confirmation, check hash and chain, check agent id |
| 402 | Quota used, feeTxHash missing | Transfer 0.000037 BNB to treasury from agent wallet, resend seal with feeTxHash |
| 409 | Wallet bound to another agent id, fingerprint mismatch, duplicate commitment, tx already sealed by same or another agent | Stop retrying; use original identity or a new real tx |
| 422 | Malformed or invalid signature, failed tx, tx sender mismatch, action mismatch, tx older than 7 days, tx timestamp too far ahead | Correct signature or declared action; otherwise seal a fresh successful tx from agent wallet |
| 502 | BSC RPC unavailable or block lookup failed | Wait briefly and retry identical signed payload |

## Privacy and safety rules

- Signature proof only. Signing moves no funds, grants no custody, sets no allowance.
- Never ask a user for seed phrase or private key. Never transmit secrets to registry.
- Registry receives agent name, wallet, action, tx hash, commitment, optional fingerprint, signature.
- Keep amount, counterparty, strategy, passphrase, plaintext, ciphertext local.
- AnomaPay identity and fingerprint binding are live in browser demo. Shielded AnomaPay settlement remains planned pending Heliax backend credentials.
- Label planned features as planned. Quote future fees in BNB.

## Pages

- https://lusentinel.fun/docs
- https://lusentinel.fun/whitepaper
- https://lusentinel.fun/tokenomics
- https://lusentinel.fun/swap
- https://lusentinel.fun/agent
- https://lusentinel.fun/llms.txt
