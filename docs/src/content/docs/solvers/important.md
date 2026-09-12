---
title: "IMPORTANT"
description: "Human-generated requirements for solver operators."
tableOfContents: false
---

1. The solver must not expose its IP or other means of access to the public; otherwise, it can be DDoSed to force it to fail to prove and settle a paid intent.
2. The solver RPC must include reverting transactions in blocks and must be MEV-protected.
3. The solver Monero RPC must not be in restricted mode.

**Failure to adhere could result in total loss.**
