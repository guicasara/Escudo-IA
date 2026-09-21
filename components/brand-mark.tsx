export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 48 48" focusable="false">
        <defs>
          <linearGradient id="brand-mark-gradient" x1="8" y1="5" x2="40" y2="43" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#35d4c2" />
            <stop offset="0.56" stopColor="#5baaf2" />
            <stop offset="1" stopColor="#887fe5" />
          </linearGradient>
        </defs>
        <path className="brand-mark-surface" d="M24 4.8 39.2 10.6v11.5c0 9.4-5.9 17.9-15.2 21.2-9.3-3.3-15.2-11.8-15.2-21.2V10.6L24 4.8Z" fill="url(#brand-mark-gradient)" />
        <path className="brand-mark-outline" d="M24 9.7 34.3 13.6v8.4c0 6.6-4.1 12.5-10.3 15.3-6.2-2.8-10.3-8.7-10.3-15.3v-8.4L24 9.7Z" fill="none" />
        <path className="brand-mark-check" d="m17.7 24.4 4.2 4.2 8.6-9.2" fill="none" />
        <path className="brand-mark-spark" d="M36.6 9.2v4.7M34.25 11.55h4.7" fill="none" />
      </svg>
    </span>
  );
}
