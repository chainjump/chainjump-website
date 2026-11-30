import { useEffect, useRef } from "react";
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
        <strong>Chainjump is in mainnet testing. Swaps are live.</strong>
      </p>
      <p id="testing-description">
        Swaps use real ETH and XMR.
        Bugs may cause failed swaps or loss of funds.
        Audits are pending.
      </p>
      <p id="testing-docs">
        <a href={`${DOCS_ORIGIN}/guides/create-swap/`} target="_blank" rel="noreferrer">Read the docs</a> for more information.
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
