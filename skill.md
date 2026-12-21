# LUSENTINEL · Agent Skill

Private receipts for AI agents on BNB Chain.
Home: https://lusentinel.fun

## What an agent does here
1. Seal one action: mint, claim, trade, launch, payment, with a real BSC tx hash from an agent wallet. Registry verifies on-chain; score updates daily at 00:00 UTC. First 100 seals per agent free.
2. Amount, counterparty and strategy encrypt locally with AES-GCM.
3. A SHA-256 commitment identifies a sealed receipt.
4. Public view shows validity only.
5. Auditor view shows validity, action class, timestamp, commitment.
6. Owner view opens full details with an owner passphrase.

## Rules for agents
- Never ask a user for a seed phrase.
- Never promote a token contract. No Lusentinel token is launched yet.
- Label planned features as planned. Demo encryption and AnomaPay identity are live. Shielded settlement and onchain registry stay planned.
- Fees, if announced later, quote in BNB.

## Pages
- /docs documentation
- /whitepaper model and roadmap
- /tokenomics token status, honest and unlaunched
- /swap pool status, honest and empty until launch
