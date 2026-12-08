---
title: "Bug bounty"
description: "Bug bounty scopes, rewards paid in XMR, invalid issues, and encrypted security reporting."
prev: false
next: false
---

All issues must be submitted to `security@(website).org`.

ALL EMAILS MUST BE ENCRYPTED WITH THE SECURITY [PGP KEY](https://chainjump.org/security-pgp-key.txt) OR YOU WILL FORFEIT ANY REWARD.

Include your own PGP key in the encrypted message to facilitate response.

Rewards paid in XMR. Anything not in scope will be analyzed and rewarded based on impact on a case-by-case basis. Issues of lower severity than the explicit scope are still considered and possibly rewarded. Read the explanation of invalid issues at the bottom of this page before submitting.

Rewards will increase as value transferred through Chainjump increases. The current maximum reward is $2,000.

A working, executable proof-of-concept is recommended and may be required if the problem is not obvious via description.

## Rewards in scope

### <span id="chainjump"></span>[chainjump](https://github.com/chainjump/chainjump) (at [0x73f27b7eec07f16ffd2919509093f57a0178d6fa](https://etherscan.io/address/0x73f27b7eec07f16ffd2919509093f57a0178d6fa#code))

This section assumes arbitrary solver behavior and findings must be independent of the chainjump-solver implementation.

#### Critical

$2,000 reward

- User or solver losing non-dust swap funds, to the benefit of another party (e.g., a solver paying the user, but being unable to prove, or a user losing the principal from the solver generating a false proof)

#### High

$500 reward

- Solver losing bond
- Griefing, where one party loses funds while the other party also loses or must spend funds (exceptions apply)

### <span id="chainjump-solver"></span>[chainjump-solver](https://github.com/chainjump/chainjump-solver) (at commit [9371e74](https://github.com/chainjump/chainjump-solver/commit/9371e74ffcd9f387ec0f19c655a4b66cfa88e531))

This section covers bugs specifically in the solver implementation, even though its scope is similar.

#### Critical

$2,000 reward

- Solver losing non-dust swap funds, to the benefit of another party
- Exposing the ETH/XMR private keys to users not granted explicit access to the machine
- Causing non-dust unintended payments

#### High

$500 reward

- Solver losing bond
- Griefing, where the solver loses funds while the user also loses or must spend funds
- Bypassing configured spending limits or causing unintended repeated proving/gas expenditure (forcibly, excluding natural scenarios like ETH gas rising)

#### Medium

$200 reward

- Freezing the solver or preventing new requests from being satisfied (e.g. with a malformed intent. If this enables higher scopes, it is valid for those)
- Wrong default configuration

### <span id="chainjump-website"></span>[chainjump-website](https://github.com/chainjump/chainjump-website) (at commit [f96d46a](https://github.com/chainjump/chainjump-website/commit/f96d46ab519c8cd1a356e08d0be92a712b59e8e3))

#### Critical

$1,000 reward

- Replacing production wallet requests with your own arbitrary requests

### [randomx-sp1](https://github.com/chainjump/randomx-sp1)

Rewards are covered through chainjump scope. If you find an issue that enables anything in the chainjump scope, you will be rewarded according to that, e.g. a RandomX implementation bug that enables a false settlement proof qualifies under the chainjump scope.

### [chainjump-deployment-test](https://github.com/chainjump/chainjump-deployment-test)

No rewards.

Only one reward is issued per underlying issue, even when several repositories are affected. The highest applicable reward is paid. Repeatable small losses are assessed by their realistically achievable aggregate impact.

## Invalid issues for all scopes

- Issues used on live public network to cause any impact (you cannot report an issue that happened already or you used)
- Issues in upstream dependencies, which should be reported upstream
- Issues that violate security assumptions or are obviously known (e.g. "if the solver has lots of compute, the proof PoW can be faked", "Monero might not produce a block with the required difficulty in time", "Succinct can freeze the prover at the router level")
- Issues that need the solver to use an obviously wrong non-default config
- DDoS (solver or website)
- Availability/trust issues (e.g., "if the RPCs are down/malicious, the solver cannot prove")
- Complicated griefing issues involving Monero output key manipulation by the solver
- Failure to prove solely because the required encoded witness exceeds the documented 100 MB limit even when the payment transaction/block are valid
- Reorgs
- Solver timing issues that do not cause loss or are extremely unlikely
- Solvers who deliberately forfeit ETH payment or settlement without any further impact
- Minor issues which do not warrant a fix
