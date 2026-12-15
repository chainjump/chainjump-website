---
title: "Chainjump"
description: "How Chainjump swaps ETH for XMR using solver auctions and Monero payment proofs."
sidebar:
  label: Introduction
prev: false
next: false
---

[Chainjump](https://chainjump.org) is an intent-based swap protocol for Ethereum to Monero swaps. Users swap ETH to XMR trustlessly and quickly. It is fully decentralised: one single smart contract.

Summary: user interacts with the Ethereum contract to create an intent. Intent contains information describing their swap: ETH to swap, minimum XMR received, receiving address, etc. Solvers bid in a one-minute auction. The solver willing to give the most XMR for user's ETH wins. Winning solver then pays user with a normal XMR payment. Solver waits for inclusion in a block, and provides a zero-knowledge proof to the Ethereum contract, that they paid user and a Monero block of high enough difficulty secures the transaction. Contract gives user's ETH to solver. If solver fails to pay user, a 5% bond is forfeit to user. If no solver bids, user gets all ETH back.

Readers: you know there are many ways to exchange Monero. Comparison:

<div class="swap-comparison" role="region" aria-label="Swap comparison" tabindex="0">
  <table aria-label="Swap comparison">
    <caption>
      <span id="swap-favorable">Favorable</span>
      <span id="swap-unfavorable">Unfavorable</span>
    </caption>
    <thead>
      <tr>
        <td></td>
        <th scope="col">Chainjump</th>
        <th scope="col">Atomic swap (Eigenwallet etc)</th>
        <th scope="col">Multisig-based P2P exchanges (Haveno/Bisq etc)</th>
        <th scope="col">Centralised swappers (FixedFloat etc)</th>
        <th scope="col">Centralised exchanges (KuCoin etc)</th>
        <th scope="col">Centralised bridges (Wagyu etc)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <th scope="row">Trustless?</th>
        <td aria-describedby="swap-favorable">Yes</td>
        <td aria-describedby="swap-favorable">Yes</td>
        <td aria-describedby="swap-unfavorable">No (arbitrators required)</td>
        <td aria-describedby="swap-unfavorable">No</td>
        <td aria-describedby="swap-unfavorable">No</td>
        <td aria-describedby="swap-unfavorable">No</td>
      </tr>
      <tr>
        <th scope="row">Download required?</th>
        <td aria-describedby="swap-favorable">No</td>
        <td aria-describedby="swap-unfavorable">Yes</td>
        <td aria-describedby="swap-unfavorable">Yes</td>
        <td aria-describedby="swap-favorable">No</td>
        <td aria-describedby="swap-favorable">No</td>
        <td aria-describedby="swap-favorable">No</td>
      </tr>
      <tr>
        <th scope="row">Swap time</th>
        <td aria-describedby="swap-favorable">1-2 minutes</td>
        <td aria-describedby="swap-unfavorable">10-60 minutes</td>
        <td aria-describedby="swap-unfavorable">10+ minutes, worst case hours or days</td>
        <td aria-describedby="swap-unfavorable">5 minutes to hours</td>
        <td aria-describedby="swap-favorable">Instant</td>
        <td aria-describedby="swap-unfavorable">5-20 minutes</td>
      </tr>
      <tr>
        <th scope="row">Protocol fees</th>
        <td aria-describedby="swap-favorable">0</td>
        <td aria-describedby="swap-favorable">0</td>
        <td aria-describedby="swap-unfavorable">0.8%</td>
        <td aria-describedby="swap-unfavorable">0.5%-5%</td>
        <td aria-describedby="swap-favorable">~0.1%</td>
        <td aria-describedby="swap-unfavorable">2%</td>
      </tr>
      <tr>
        <th scope="row">KYC?</th>
        <td aria-describedby="swap-favorable">No</td>
        <td aria-describedby="swap-favorable">No</td>
        <td aria-describedby="swap-unfavorable">Possible</td>
        <td aria-describedby="swap-unfavorable">Yes</td>
        <td aria-describedby="swap-unfavorable">Yes</td>
        <td aria-describedby="swap-favorable">No</td>
      </tr>
      <tr>
        <th scope="row">Safety</th>
        <td aria-describedby="swap-favorable">Good</td>
        <td aria-describedby="swap-favorable">Good</td>
        <td aria-describedby="swap-unfavorable">Bad</td>
        <td aria-describedby="swap-unfavorable">Bad</td>
        <td aria-describedby="swap-unfavorable">Bad</td>
        <td aria-describedby="swap-unfavorable">Bad</td>
      </tr>
      <tr>
        <th scope="row">Free option problem?</th>
        <td aria-describedby="swap-favorable">No</td>
        <td aria-describedby="swap-unfavorable">Yes</td>
        <td aria-describedby="swap-unfavorable">Yes</td>
        <td aria-describedby="swap-unfavorable">Yes</td>
        <td aria-describedby="swap-favorable">No</td>
        <td aria-describedby="swap-favorable">No</td>
      </tr>
    </tbody>
  </table>
</div>

Chainjump delivers CEX-tier experience without KYC, high fees, long waits. Better than all non-CEX options.

### Free option problem?

A central problem to the current protocols of trading Monero: the free option problem.

What does this mean? Because the current protocols take so long, tens of minutes, possibly hours, price can move. (They take a long time as they wait for many Monero or Bitcoin block confirmations.) In current protocols, there are many opportunities for either party to cancel a swap. If the price moves against them, either party can then cancel the swap. There is low/no penalty for a cancel.

Example:
- Alice starts a swap for 1 BTC for 100 XMR. She chooses to swap with Bob.
- Alice stalls as long as possible. No BTC sent.

Now: Alice has waited a long time. Price may have gone up or down.

Price up:
- Market price of 1 BTC increases to 101 XMR.
- If Alice completed the swap, she would lose 1 XMR of value. She would give up 101 XMR of value for 100 XMR.
- Alice cancels the swap.

Price down:
- Market price of 1 BTC decreases to 99 XMR.
- If Alice completed the swap, she would gain 1 XMR of value. She would pay 99 XMR of value for 100 XMR.
- Alice completes the swap.
- Alice immediately buys 1 BTC on CEX for 99 XMR, hedged.
- Alice has 1 BTC plus 1 XMR.
- Bob loses. Alice gains.

Alice never loses. Alice can repeat indefinitely and earn money.

This problem typically exists in both directions: both maker and taker can do this.

Centralised swappers: same problem, slightly different. They advertise a "floating rate", "lower fee". They internally swap your funds instantly on CEX, then hold your funds until the price moves against you, then pay out less and collect the difference. Price moves in your favor? They give you what they swapped at the beginning. They never lose. This is why, on the same website, some swaps will be fast and some swaps will take 30 minutes. You are being scammed. **Centralised swappers are scams.**

Out of all protocols: only Eigenwallet tries to fix this with a taker "anti-spam deposit": https://docs.eigenwallet.org/advanced/anti_spam_deposit. This is not a solution: the maker can induce a problem and rug the taker. The only reason not to: it "reflects badly on their reputation" (docs). We believe in cryptographic guarantees, not "trust me".

Chainjump architecture prevents the problem. Users cannot cancel their swaps. Intent creation locks the ETH onchain, and is only released back to user if no solver bids or a solver fails to deliver. Solvers cannot cancel their swaps without being forced to pay a penalty: 5% of the ETH that user intended to swap, paid to user. 5% bond is locked onchain when solver submits a bid. All locks included with actions in atomic Ethereum transactions.

## Architecture

We will describe details of the architecture. Then, to you, it will be clear why Chainjump has wonderful benefits.

Two main parties: users and solvers. Users create intents and swap ETH to XMR. Solvers fill intents, pay XMR and receive ETH. Naming is for convenience: solvers themselves are "users" in the English meaning/concept of word "user", and anyone who wants to swap XMR for ETH must become solver.

Chainjump is made possible by zero-knowledge proofs: ZKPs. A ZKP proves execution of a program with cryptography. Modern ZKP schemes allow running/proving arbitrary code, which compiles to RISC variants. Very powerful. Chainjump's core idea: solver can send a normal XMR payment to user, then prove on Ethereum they paid user. Simple, minimal process.

How does solver prove they paid user? Two things:

1) the transaction pays user's address correct amount. Solution already exists: Monero supports payment proofs https://www.getmonero.org/resources/user-guides/prove-payment.html. Exact same cryptography is used in Chainjump. There is a problem: this proof is self-contained. It does not prove that the transaction was included in the Monero blockchain. Only proves that the data of the transaction are valid. If this was the only proof, solver could prepare a fake transaction, use it to prove, but not send it on Monero. Must additionally prove:

2) the transaction is included in Monero. Truly proving it requires proving that the chain with the maximum work includes the transaction. That is not all, it must be proven that all transactions of all blocks in this maximum work chain followed Monero rules. This is a lot of computation. It seems infeasible. What does Monero security itself rest on? Proof of work. There is a solution: prove the transaction is secured by a Monero block with RandomX hash of correct difficulty. Difficulty is chosen by user, allows user to customise security requirements. Example: user can choose difficulty as Monero block difficulty times 2, then the security of the payment is equal to 2 Monero blocks. Proof can be satisfied by downstream blocks, which all depend on the transaction. If solver transaction confirms in block X, and block X plus 2 has a hash satisfying the difficulty, the proof proves that X plus 2's hash depends on solver transaction. Honest solvers generate proof using Monero blocks. Dishonest solvers trying to fake proof must perform extremely difficult proof of work, equal to mining several Monero blocks. This secures user swaps.

When it is said that solver "proves payment", it refers to a program, with execution proven by ZKP, covering both things.

The Chainjump protocol lives as a single Ethereum contract. It takes intents, holds user/solver funds, does auction bookkeeping, verifies ZKP, pays out. Short bookkeeping, only 300 lines. Understanding best satisfied by flow description:

1) User creates intent on Chainjump contract. User's ETH is sent to the contract and locked. Auction begins. All done in one Ethereum transaction.

2) Solvers bid on auction. Bidding is one transaction. Bidding locks 5% ETH bond in the contract.\
2a) If another solver is outbid, that solver's bond is refunded.\
2b) If no one bids, user can reclaim ETH from the contract.

3) Honest winning solver pays user with normal Monero transaction.

4) Solver proves payment. Contract give user's ETH plus solver bond to solver. All done in one Ethereum transaction.\
4a) If solver does not prove payment in settlement window set by user, user can reclaim ETH plus solver bond from the contract.

See its simplicity. User only sends one Ethereum transaction to receive XMR. All else happens without interaction.

(Many auxiliary implementation things are not described. The contract handles nullifiers to prevent duplicate payments, output keys etc. Intents contain min payment block height, difficulty, settlement window etc. Proofs have message data to prevent reuse in other payments etc. The core idea is here though.)

Now that you understand, we can see the benefits:

### Trustless?

**Yes.** As you can see from the architectural description, there is no trusted third party.

Multisig-based exchanges like Haveno/RetoSwap/Bisq, are not trustless: they require a human arbitrator to resolve disputes. Arbitrator can work with the other party to scam you. https://docs.haveno.exchange/overview/dispute-resolution/

Centralised swappers will often steal your funds and ask for KYC. They advertise as not requiring KYC, but will randomly "freeze" deposits and ask for it, then point to an obscure line in their Terms of Service. Most people using these swappers do not want to KYC, will not KYC, and the swappers steal the funds. Even users who agree are sent down endless "compliance" loops, told it is not enough documentation. Some even pretend they are decentralised in their false marketing. They are not trustless. Centralised exchanges will do the same, but more rarely, even though they already require KYC. They are not trustless either. Chainjump solves this problem.

### Download required?

**No.** Chainjump users can use the browser frontend with normal Ethereum wallets. Frontend not required: they can interact with the contract directly onchain. Solvers can use reference solver implementation for convenience, or they can write their own. Advanced solvers will likely write their own. Downloading custom software: never required.

Atomic swaps and multisig-based exchanges require downloading heavy software binaries. They require users to perform complex cryptographic operations and partake in interactive steps with the other party. This requires a software download to handle the protocol: terrible user experience, and comes with additional risk of malware or backdoors. Do you trust that the developer's machine isn't compromised? Maybe, it has malware that embeds itself into every build. Maybe, a supply chain attack hit one of the dependencies. Maybe, the developer decided to give you a binary that exports all your keys. Most importantly: downloading custom software and learning to use it sucks. Chainjump solves this problem.

(As an alternative, some protocols offer websites with JS to handle the client behaviors, instead of an app or special extension. This adds convenience, but removes trustlessness. Website must be trusted not to serve malicious JS. The option is (trustless, download required) or (not trustless, no download) for the existing protocols. For Chainjump: (trustless, no download).)

### Swap time

Honest solvers will pay XMR to users in **1-2 minutes**: roughly the minimum amount of time to pay. Solvers can only get paid ETH after they send the XMR. They need to provide the payment proof to the smart contract. Solvers are incentivised to pay instantly due to the Monero 10 block lock. The longer the Monero is locked, or frozen while being dedicated to a current swap, the fewer future swaps they can complete, meaning they will make less money.

A bad solver could withhold funds for a time, up to the user specified timeout, but they will still have to pay out eventually or pay the 5% penalty, so there is no incentive to do that. Likelihood of a greater than 5% move is too low to make waiting feasible. Paying late could mean they fail to generate the payment proof in time, losing all ETH. Therefore solvers will pay quickly, unless a bug or other unforeseen problem arises.

Atomic swaps and multisig-based exchanges often take 10 plus minutes, sometimes 30 minutes or even hours, because they wait for confirmations on Bitcoin or Monero. One Bitcoin block averages 10 minutes, but can be longer. They often require interactive steps, performing key exchanges etc. Extremely slow. As mentioned in the free option problem section, centralised swappers are also extremely slow. Have you felt the anxiety, waiting hours for a swap? Chainjump solves this problem.

### Fees

There are **no protocol fees**. Even if there were, someone could fork the contract and delete the fees.

Solvers compete against each other when bidding XMR for the user's ETH. This means user will likely receive less than the market rate: serious solvers will intend to make money. This could be interpreted as a "fee". This loss is minimised because solvers are competing to win. Only the winning solver profits. Winning requires providing the best rate out of all the bidders. The user will therefore likely get a good rate.

Frontends might charge their own fees. Users can interact onchain and bypass frontend fees.

### KYC?

There is **no KYC or blacklisting**. There never will be. Even if there was, someone could fork the contract and delete it.

### Safety

Safety: "how unlikely are you to lose your money unexpectedly?" The architecture is simple, even nontechnical users can understand. There is no interactivity. Only unmodified dependency components are used, especially for the ZKP, which will use the Succinct SP1 implementation. There is no custom cryptography. Provisionally, it is **good**. This does not mean it is impossible for unforeseen problems to occur, especially in the early stages. Losing funds is always possible in crypto. Architecturally, the risk is minimised.

Atomic swaps and multisig-based exchanges are, again, very complicated. See the Download required section. The complex cryptographic operations and interactive steps often cause problems. RetoSwap had users lose funds to external actors two times. One time was due to a problem in determining the arbitrator of a trade (remember: arbitrator means not trustless!). Bisq also had users lose funds to external actors. (Atomic swaps like Eigenwallet have fortunately not had losses yet, so they are marked Good in the table.)

As mentioned earlier, centralised swappers and exchanges often steal users' funds. They are not safe at all. They routinely lose both their users' and their own funds to external actors.

### No extra altcoins

Upcoming Monero swap protocols not working yet include Thorchain/Serai. They were not added to comparison, as they are not live. These protocols require a separate blockchain of their own, custodying funds with multisig or threshold/MPC wallets. In short: big multisig, holders of keys based on ownership of separate blockchain altcoin. Security depends on altcoin owners. If altcoin price drops, security is lower. Altcoin investments are highly risky. Chainjump **does not have its own altcoin**.

### Upgrades

After a time, the protocol may need an upgrade. Possible reasons: Monero hard fork, changing bond %, ZKP upgrade. To upgrade, a new contract is deployed. The old contract remains valid, and can be used for new swaps. Users voluntarily begin using the new contract (e.g. because it is better, or because the old contract does not function with the Monero fork). If the upgrade is considered bad, users will not switch to the new contract.

No proxy contracts or centralised authority involved. If some users want to make their own changes, they can deploy their own contract, and convince other users to use it.

This process is wholly decentralised: same as Monero upgrades.

## Further

If you identify a significant problem in protocol or code (not known assumptions, already solved in implementation, or complicated output key griefing), there is a [bug bounty](https://docs.chainjump.org/bug-bounty/) with up to $2,000 reward.

The implementation is live at https://chainjump.org. The source code: https://github.com/chainjump/.

If you understand the protocol, you realise: nothing is specific to Monero. Any proof of work coin can be substituted, the security only relies on proof of work.

This enables the same simplicity for ETH to BTC swaps, ETH to LTC, ZEC etc.

```
-----BEGIN PGP PUBLIC KEY BLOCK-----

mDMEaqZBdxYJKwYBBAHaRw8BAQdAQCPYhNh6u3uhNf81QFW4C8JUenNGSh3o0wqb
gjoejxu0FnNlY3VyaXR5QGNoYWluanVtcC5vcmeIlgQTFgoAPhYhBMnsTkbw60Dq
ow3EyF/Z8zkjIRi3BQJqpkF3AhsDBQkFo5qABQsJCAcDBRUKCQgLBRYCAwEAAh4B
AheAAAoJEF/Z8zkjIRi3xgABAJPqQ88kRhuMjaaA6lnzZ+j3gByQZVo9Mh5RcaNT
mMRdAP0bHtDc6CGNi8kTAbJnPyM8ZLDngFDzaX193Ydir6tCB7g4BGqmQXcSCisG
AQQBl1UBBQEBB0BMiqDwgXBh2eF1QajAMdfgbHezClBSuIvOy0sweRyFagMBCAeI
fgQYFgoAJhYhBMnsTkbw60Dqow3EyF/Z8zkjIRi3BQJqpkF3AhsMBQkFo5qAAAoJ
EF/Z8zkjIRi3OOcBAJnjzFOpuqIe7xhVBnpzhDddnKQWSTyc/YNlL/0BpojpAP9x
n+MXEK6FeaO2Cr7kU2K3Ajg+xCZwE4DMlgAxYOAsAw==
=oBv+
-----END PGP PUBLIC KEY BLOCK-----
```
