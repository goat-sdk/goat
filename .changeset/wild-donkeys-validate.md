---
"@goat-sdk/wallet-sui": patch
---

fix(sui): validate recipient address (0x + 64 hex) and amount (integer, positive, MIST unit documented) in sendSUI tool — prevents irreversible LLM-parameterized fund loss from hallucinated addresses and MIST/SUI unit ambiguity (9 orders of magnitude)
