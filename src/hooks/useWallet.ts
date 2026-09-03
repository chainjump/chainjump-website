import { useCallback, useEffect, useRef, useState } from "react";
import { getAddress, type Address } from "viem";

import {
  currentWalletAccount,
  readableWalletError,
  requestWalletAccount,
  switchWalletToMainnet,
  walletChainId,
} from "../lib/ethereum";

interface WalletState {
  account: Address | null;
  chainId: number | null;
  connecting: boolean;
  error: string | null;
}
const EMPTY_WALLET: WalletState = {
  account: null,
  chainId: null,
  connecting: false,
  error: null,
};
const LOCALLY_DISCONNECTED_KEY = "chainjump.wallet.disconnected";

function wasLocallyDisconnected(): boolean {
  try {
    return window.localStorage.getItem(LOCALLY_DISCONNECTED_KEY) === "true";
  } catch {
    return false;
  }
}

function rememberLocalDisconnect(disconnected: boolean): void {
  try {
    if (disconnected) {
      window.localStorage.setItem(LOCALLY_DISCONNECTED_KEY, "true");
    } else {
      window.localStorage.removeItem(LOCALLY_DISCONNECTED_KEY);
    }
  } catch {
    // Wallet connectivity still works when browser storage is unavailable.
  }
}

export function useWallet() {
  const [state, setState] = useState<WalletState>(EMPTY_WALLET);
  const locallyDisconnected = useRef(wasLocallyDisconnected());
  const provider = window.ethereum;
  const isMetaMaskAvailable = Boolean(provider?.isMetaMask);

  const refresh = useCallback(async () => {
    if (!provider || locallyDisconnected.current) {
      setState(EMPTY_WALLET);
      return;
    }
    try {
      const [account, chainId] = await Promise.all([
        currentWalletAccount(provider),
        walletChainId(provider),
      ]);
      if (locallyDisconnected.current) {
        setState(EMPTY_WALLET);
        return;
      }
      setState({ account, chainId, connecting: false, error: null });
    } catch (error) {
      if (locallyDisconnected.current) return;
      setState((current) => ({
        ...current,
        connecting: false,
        error: readableWalletError(error),
      }));
    }
  }, [provider]);

  useEffect(() => {
    void refresh();
    if (!provider?.on) return;

    const handleAccounts = (...parameters: unknown[]) => {
      if (locallyDisconnected.current) return;
      const accounts = parameters[0];
      const account = Array.isArray(accounts) && typeof accounts[0] === "string"
        ? getAddress(accounts[0])
        : null;
      setState((current) => ({ ...current, account, error: null }));
    };
    const handleChain = (...parameters: unknown[]) => {
      if (locallyDisconnected.current) return;
      const chain = parameters[0];
      const chainId = typeof chain === "string" ? Number.parseInt(chain, 16) : null;
      setState((current) => ({ ...current, chainId, error: null }));
    };

    provider.on("accountsChanged", handleAccounts);
    provider.on("chainChanged", handleChain);
    return () => {
      provider.removeListener?.("accountsChanged", handleAccounts);
      provider.removeListener?.("chainChanged", handleChain);
    };
  }, [provider, refresh]);

  const connect = useCallback(async (): Promise<Address | null> => {
    if (!provider) {
      window.open("https://metamask.io/download/", "_blank", "noopener,noreferrer");
      return null;
    }
    setState((current) => ({ ...current, connecting: true, error: null }));
    try {
      const account = await requestWalletAccount(provider);
      locallyDisconnected.current = false;
      rememberLocalDisconnect(false);
      let chainId = await walletChainId(provider);
      if (chainId !== 1) {
        await switchWalletToMainnet(provider);
        chainId = await walletChainId(provider);
      }
      setState({ account, chainId, connecting: false, error: null });
      return account;
    } catch (error) {
      setState((current) => ({
        ...current,
        connecting: false,
        error: readableWalletError(error),
      }));
      return null;
    }
  }, [provider]);

  const disconnect = useCallback(async (): Promise<void> => {
    locallyDisconnected.current = true;
    rememberLocalDisconnect(true);
    setState(EMPTY_WALLET);

    if (!provider) return;
    try {
      await provider.request({
        method: "wallet_revokePermissions",
        params: [{ eth_accounts: {} }],
      });
    } catch {
      // Permission revocation is not universal; the local disconnect still applies.
    }
  }, [provider]);

  const switchToMainnet = useCallback(async (): Promise<boolean> => {
    if (!provider) return false;
    setState((current) => ({ ...current, connecting: true, error: null }));
    try {
      await switchWalletToMainnet(provider);
      await refresh();
      return true;
    } catch (error) {
      setState((current) => ({
        ...current,
        connecting: false,
        error: readableWalletError(error),
      }));
      return false;
    }
  }, [provider, refresh]);

  return {
    ...state,
    provider,
    isMetaMaskAvailable,
    connect,
    disconnect,
    refresh,
    switchToMainnet,
  };
}
