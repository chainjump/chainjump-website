import { useEffect, useRef, useState } from "react";
import type { Address } from "viem";

import { WalletIcon } from "./Icons";

interface WalletButtonProps {
  account: Address | null;
  chainId: number | null;
  connecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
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
  onDisconnect,
  onSwitchNetwork,
}: WalletButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const controlRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!account) setMenuOpen(false);
  }, [account]);

  useEffect(() => {
    if (!menuOpen) return;

    const closeOutside = (event: PointerEvent) => {
      if (!controlRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  const wrongNetwork = Boolean(account && chainId !== 1);

  return (
    <div className="wallet-control" ref={controlRef}>
      <button
        className={`wallet-button${wrongNetwork ? " wrong-network" : ""}`}
        type="button"
        onClick={() => account ? setMenuOpen((open) => !open) : onConnect()}
        disabled={connecting}
        aria-haspopup={account ? "menu" : undefined}
        aria-expanded={account ? menuOpen : undefined}
        title={account ?? undefined}
      >
        <WalletIcon />
        {connecting ? "Opening wallet…" : account ? shortAddress(account) : "Connect wallet"}
        {account ? <span className={`status-dot${wrongNetwork ? "" : " connected"}`} /> : null}
      </button>

      {account && menuOpen ? (
        <div className="wallet-menu" role="menu" aria-label="Wallet options">
          {wrongNetwork ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onSwitchNetwork();
              }}
            >
              Switch to mainnet
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onDisconnect();
            }}
          >
            Disconnect
          </button>
        </div>
      ) : null}
    </div>
  );
}
