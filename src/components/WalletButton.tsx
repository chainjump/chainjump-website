import type { Address } from "viem";

import { WalletIcon } from "./Icons";

interface WalletButtonProps {
  account: Address | null;
  chainId: number | null;
  connecting: boolean;
  onConnect: () => void;
  onSwitchNetwork: () => void;
}
function shortAddress(address: Address): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function WalletButton({
  account,
  chainId,
  connecting,
  onConnect,
  onSwitchNetwork,
}: WalletButtonProps) {
  if (account && chainId !== 1) {
    return (
      <button className="wallet-button wrong-network" type="button" onClick={onSwitchNetwork} disabled={connecting}>
        <span className="status-dot" />
        Switch to mainnet
      </button>
    );
  }
  return (
    <button className="wallet-button" type="button" onClick={onConnect} disabled={connecting || Boolean(account)}>
      <WalletIcon />
      {connecting ? "Opening MetaMask…" : account ? shortAddress(account) : "Connect wallet"}
      {account ? <span className="status-dot connected" /> : null}
    </button>
  );
}
