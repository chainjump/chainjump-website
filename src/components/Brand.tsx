export function Brand({ onSwap }: { onSwap: () => void }) {
  return (
    <a
      className="brand"
      href="#swap"
      aria-label="Chainjump home"
      onClick={(event) => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onSwap();
      }}
    >
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 28 28">
          <path d="M5.25 22.75 11.75 16.25M16.25 11.75l6.5-6.5M16.75 5.25h6v6" />
          <path d="m8.65 13.15 6.2 6.2m-1.7-10.7 6.2 6.2" />
        </svg>
      </span>
      <span>chainjump</span>
    </a>
  );
}
