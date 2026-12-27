export function KeeLogo({ title = true }: { title?: boolean }) {
  return (
    <>
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <path fill="currentColor" d="M2 3h6v22H2zm8 12 6-1 10 11h-8z" />
        <path fill="var(--red)" d="M10 12 18 3h8L16 14h-6z" />
      </svg>
      {title ? (
        <>
          <span>KEE</span>
          <em>Console</em>
        </>
      ) : null}
    </>
  );
}
