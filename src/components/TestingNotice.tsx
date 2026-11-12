import { useEffect, useRef } from "react";
import { formatUnits } from "viem";
import { MAXIMUM_INTENT_XMR } from "../lib/quote";
import { DOCS_ORIGIN } from "../lib/site";

export function TestingNotice({ onContinue, onHistory }: {
  onContinue: () => void;
  onHistory: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    continueRef.current?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="testing-dialog"
      aria-labelledby="testing-title"
      aria-describedby="testing-warning testing-description testing-docs"
      onCancel={(event) => event.preventDefault()}
    >
      <h2 id="testing-title">Mainnet testing</h2>
      <p id="testing-warning" className="testing-warning">
        <strong>New swaps are paused while the production solver is unavailable.</strong>
      </p>
      <p id="testing-description">
        Chainjump is experimental and uses real ETH and XMR. Bugs may cause loss of
        funds. You can view history and request eligible refunds while new swaps are paused.
        {" "}The testing limit is {formatUnits(MAXIMUM_INTENT_XMR, 12)} XMR per swap at market price.
      </p>
      <p id="testing-docs">
        Please <a href={`${DOCS_ORIGIN}/guides/create-swap/`} target="_blank" rel="noreferrer">read the docs</a> before continuing.
      </p>
      <button ref={continueRef} className="primary-button" type="button" onClick={onContinue}>Continue</button>
      <p className="testing-history">
        Already have a swap? <a href="#history" onClick={(event) => {
          event.preventDefault();
          onHistory();
        }}>View history and refunds</a>.
      </p>
    </dialog>
  );
}
