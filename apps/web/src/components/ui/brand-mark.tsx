export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <>
      <img
        src="/ltc-logo.svg"
        alt=""
        aria-hidden="true"
        className={`${className} shrink-0 object-contain dark:hidden`}
      />
      <img
        src="/dtc-logo.svg"
        alt=""
        aria-hidden="true"
        className={`hidden ${className} shrink-0 object-contain dark:block`}
      />
    </>
  );
}
