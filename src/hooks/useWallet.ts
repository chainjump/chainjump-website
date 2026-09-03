import { useCallback, useEffect, useState } from "react";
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

export function useWallet() {
  const [state, setState] = useState<WalletState>(EMPTY_WALLET);
  const provider = window.ethereum;
  const isMetaMaskAvailable = Boolean(provider?.isMetaMask);

  const refresh = useCallback(async () => {
    if (!provider) {
      setState(EMPTY_WALLET);
      return;
    }
    try {
      const [account, chainId] = await Promise.all([
        currentWalletAccount(provider),
        walletChainId(provider),
      ]);
      setState({ account, chainId, connecting: false, error: null });
    } catch (error) {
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
      const accounts = parameters[0];
      const account = Array.isArray(accounts) && typeof accounts[0] === "string"
        ? getAddress(accounts[0])
        : null;
      setState((current) => ({ ...current, account, error: null }));
    };
    const handleChain = (...parameters: unknown[]) => {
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
    refresh,
    switchToMainnet,
  };
}
