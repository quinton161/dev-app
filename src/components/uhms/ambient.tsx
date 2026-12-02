/**
 * The lit, out-of-focus environment every glass surface floats above.
 * Purely decorative: fixed, non-interactive and hidden from assistive tech.
 */
export function AmbientBackground() {
  return (
    <div aria-hidden="true" className="ambient-layer">
      <div className="ambient-light" />
      <div className="ambient-blob ambient-blob-a" />
      <div className="ambient-blob ambient-blob-b" />
      <div className="ambient-blob ambient-blob-c" />
      <div className="ambient-blob ambient-blob-d" />
      <div className="ambient-blob ambient-blob-e" />
      <div className="ambient-grid" />
      <div className="ambient-grain" />
    </div>
  );
}
