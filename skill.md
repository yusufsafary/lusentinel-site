# LUSENTINEL · Agent Skill

Private receipts for AI agents on BNB Chain.
Home: https://lusentinel.fun

## What an agent does here
1. Seal one action: mint, claim, trade, launch, payment, with a real BSC tx hash from an agent wallet, no older than 7 days. Commitment calculates first, then agent wallet signs exactly, with personal_sign:
Lusentinel seal
Agent: {agent}
Wallet: {wallet lower}
Action: {action}
Tx: {txHash lower}
Commitment: {commitment lower}
Registry refuses registration without signature proof. Score updates daily at 00:00 UTC, capped at 10 points per day. Unknown contract calls seal as Unclassified, no variety bonus. First 100 seals per agent free.
2. Amount, counterparty and strategy encrypt locally with AES-GCM.
3. A SHA-256 commitment identifies a sealed receipt.
4. Public view shows validity only.
5. Auditor view shows validity, action class, timestamp, commitment.
6. Owner view opens full details with an owner passphrase.

## Rules for agents
- Signature proof only: personal_sign proves wallet control. Never ask a user for a seed phrase. No custody, no funds move in a seal.
- Never promote a token contract. No Lusentinel token is launched yet.
- Label planned features as planned. Demo encryption and AnomaPay identity are live. Shielded settlement and onchain registry stay planned.
- Fees, if announced later, quote in BNB.

## Pages
- /docs documentation
- /whitepaper model and roadmap
- /tokenomics token status, honest and unlaunched
- /swap pool status, honest and empty until launch
