export class RpcRateLimitError extends Error {
  readonly shortMessage: string;

  constructor(readonly retryAt: number) {
    const message = `Request limit reached. Try again after ${new Date(retryAt).toLocaleString()}.`;
    super(message);
    this.shortMessage = message;
  }
}

/** viem may wrap transport errors while preparing contract calls. */
export function rpcRetryAt(error: unknown): number {
  const seen = new Set<unknown>();
  while (error && typeof error === "object" && !seen.has(error)) {
    if (error instanceof RpcRateLimitError) return error.retryAt;
    seen.add(error);
    error = "cause" in error ? error.cause : undefined;
  }
  return 0;
}
