import React from 'react';

/**
 * The brand wordmark with a colour that travels along the letters.
 *
 * Inspired by the coolors.co headline: each character drifts through a palette
 * on its own offset, so the colour appears to flow across the word instead of
 * the whole thing blinking together.
 *
 * Colours are the two brand tones — orange and green — plus a lighter shade of
 * each, so the effect stays on-brand instead of turning into a rainbow.
 *
 * No canvas, no JavaScript loop: one CSS animation per letter, staggered with a
 * plain negative delay. (Writing the delay into the `animation` shorthand with
 * var() gets silently dropped by some browsers — that bug cost a blank reel
 * once, so the delay is set as its own property.)
 */

const PALETTE = ['#FF8A3D', '#00E585', '#FFB067', '#3DFFB0'];

export default function BrandWordmark({
  text = 'VyomAcre',
  className = '',
  letterSpacing = '-0.03em',
}) {
  const letters = [...text];

  return (
    <div className={'vy-wm-wrap ' + className} aria-label={text} role="img">
      <style>{`
        .vy-wm-wrap { display: block; }
        .vy-wm {
          display: inline-flex;
          flex-wrap: nowrap;
          justify-content: center;
          font-family: 'Space Grotesk', 'Inter', system-ui, sans-serif;
          font-weight: 700;
          line-height: 0.95;
        }
        .vy-wm-letter {
          display: inline-block;
          will-change: color, transform;
          animation-name: vy-wm-shift;
          animation-duration: 10s;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .vy-wm-wrap:hover .vy-wm-letter { transform: translateY(-0.06em); }

        @keyframes vy-wm-shift {
          0%   { color: #FF8A3D; }
          25%  { color: #00E585; }
          50%  { color: #FFB067; }
          75%  { color: #3DFFB0; }
          100% { color: #FF8A3D; }
        }

        @media (prefers-reduced-motion: reduce) {
          .vy-wm-letter { animation: none; color: #00E585; }
        }
      `}</style>

      <span className="vy-wm" style={{ letterSpacing }}>
        {letters.map((char, i) => (
          <span
            key={`${char}-${i}`}
            className="vy-wm-letter"
            style={{
              // stagger: each letter starts further along the cycle
              animationDelay: `${(-i * 0.42).toFixed(2)}s`,
              color: PALETTE[i % PALETTE.length],
            }}
            aria-hidden="true"
          >
            {char}
          </span>
        ))}
      </span>
    </div>
  );
}
