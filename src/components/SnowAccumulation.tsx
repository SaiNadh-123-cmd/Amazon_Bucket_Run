"use client";

/**
 * Realistic static snow accumulation layers rendered purely in SVG
 * with pointer-events: none so they never obstruct interactions.
 * Adjusted for light blue theme visibility.
 */
export function ViewportSnowTop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-20 h-14 select-none overflow-hidden"
    >
      <svg
        viewBox="0 0 1440 56"
        preserveAspectRatio="none"
        className="h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="vp-snow-main" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f1f5f9" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#cbd5e1" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#94a3b8" stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id="vp-snow-shadow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0f172a" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0.25" />
          </linearGradient>
        </defs>

        {/* Soft ambient shadow under viewport snow banks */}
        <path
          d="M0 0 H1440 V26 C1385 38, 1320 42, 1255 24 C1190 8, 1110 18, 1040 28 C960 39, 895 16, 820 19 C745 22, 680 35, 600 22 C520 9, 445 24, 365 30 C285 36, 215 10, 145 28 C95 40, 42 44, 0 34 Z"
          fill="url(#vp-snow-shadow)"
          transform="translate(0, 4)"
        />
        {/* Primary draped snow drift along upper viewport edge */}
        <path
          d="M0 0 H1440 V18 C1392 31, 1332 36, 1265 20 C1198 5, 1122 14, 1048 22 C968 31, 902 12, 826 14 C752 16, 682 28, 604 16 C524 4, 448 18, 368 24 C290 30, 218 8, 148 22 C98 33, 44 38, 0 28 Z"
          fill="url(#vp-snow-main)"
        />
        {/* Crisp frosty rim highlight */}
        <path
          d="M0 2 C90 2, 170 9, 250 5 C330 2, 410 11, 510 6 C610 1, 700 8, 810 4 C920 1, 1020 9, 1120 4 C1220 1, 1330 10, 1440 3"
          fill="none"
          stroke="#94a3b8"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}

export function CardSnowCap() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-[15px] left-2 right-2 z-30 h-[32px] select-none"
    >
      <svg
        viewBox="0 0 460 32"
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible drop-shadow-[0_6px_10px_rgba(15,23,42,0.12)]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="card-snow-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
            <stop offset="58%" stopColor="#f8fafc" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#e2e8f0" stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id="card-snow-back" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#cbd5e1" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#94a3b8" stopOpacity="0.4" />
          </linearGradient>
        </defs>

        {/* Soft lower shadow cast onto glass border */}
        <path
          d="M4 17 C28 19, 60 28, 84 22 C110 16, 138 25, 174 18 C208 12, 232 24, 268 19 C304 14, 336 27, 368 20 C402 13, 428 24, 456 17 L456 14 L4 14 Z"
          fill="rgba(15, 23, 42, 0.08)"
          transform="translate(0, 3)"
        />
        {/* Back depth ridge */}
        <path
          d="M12 16 C30 5, 62 3, 94 11 C124 4, 158 5, 188 12 C222 3, 258 3, 290 10 C322 2, 360 3, 392 11 C416 5, 438 7, 448 16 Z"
          fill="url(#card-snow-back)"
        />
        {/* Main sculpted snow bank draping gently over top edge of card */}
        <path
          d="M2 16 C8 8, 28 3, 52 7 C72 1, 98 2, 118 9 C140 5, 166 7, 184 12 C202 3, 234 1, 258 8 C280 4, 304 6, 322 11 C342 3, 374 2, 396 8 C420 2, 444 6, 458 16 C450 20, 434 18, 418 22 C402 26, 386 18, 368 21 C350 24, 334 27, 316 19 C298 15, 280 22, 260 19 C236 15, 214 23, 192 19 C170 15, 150 24, 128 19 C104 14, 86 27, 66 21 C44 15, 20 23, 2 16 Z"
          fill="url(#card-snow-top)"
        />
        {/* Subtle specular crest */}
        <path
          d="M16 12 C38 6, 62 6, 86 9 M194 10 C216 4, 240 4, 260 9 M342 9 C366 4, 394 4, 422 9"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeOpacity="0.95"
        />
      </svg>
    </div>
  );
}

export function PillSnowCap() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-[6px] left-2 right-2 z-10 h-[12px] select-none"
    >
      <svg
        viewBox="0 0 120 12"
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M2 8 C12 2, 28 2, 42 5 C56 1, 74 2, 86 5 C98 2, 110 3, 118 8 C104 10, 90 8, 76 10 C60 12, 46 8, 30 10 C18 11, 8 10, 2 8 Z"
          fill="#f8fafc"
          fillOpacity="0.96"
        />
      </svg>
    </div>
  );
}
