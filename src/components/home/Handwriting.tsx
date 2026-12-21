import { useId } from 'react';
import glyphs from './kapakana.json';

// Kapakana outlines in font units (SIL OFL, public/Kapakana-OFL.txt).
// The pen follows the main stroke before returning for dots and crossbars.
const pen = {
  A: 'M-45 60 Q-40 -85 185 80 C405 285 630 530 730 530 L295 0 M320 50 C440 375 10 405 80 210 S520 20 605 260',
  p: 'M190 375 L-275 -264 Q80 240 252 254 C380 230 -145 -170 335 150',
  r: 'M0 150 L140 280 Q80 195 225 235 Q-40 -160 265 145',
  e: 'M-15 145 C330 185 265 355 80 190 C-80 10 85 -95 265 145',
  c: 'M202 158 Q325 355 75 185 Q-100 -165 275 145',
  i: 'M157 250 Q-160 -190 176 145 M195 364 L210 390',
  a: 'M255 205 C200 410 -180 -40 95 25 L310 245 Q-20 -160 350 150',
  t: 'M264 425 Q-230 -185 165 150 M20 260 L290 260',
  L: 'M185 240 C270 630 925 610 550 365 Q280 210 -55 30 Q-50 130 210 55 Q420 -70 550 140',
  u: 'M150 250 Q-200 -230 310 240 Q-40 -175 350 150',
  '?': 'M160 355 Q480 660 355 310 L165 135 M100 40 L85 20',
};

let width = 0;
let duration = 0;
const letters = Array.from('Appreciate Literature?', character => {
  if (character === ' ') {
    width += 230;
    duration += 120;
    return null;
  }
  const key = character as keyof typeof glyphs;
  const glyph = glyphs[key];
  const length = glyph.width + (key === 'p' ? 210 : key === 'A' || key === 'L' ? 290 : 100);
  const letter = { ...glyph, pen: pen[key], x: width, start: duration, length };
  width += glyph.width;
  duration += length;
  return letter;
});

export function Handwriting({ ready, reduce }: { ready: boolean; reduce: boolean }) {
  const id = useId();
  const ms = 1780 / duration;
  return (
    <svg aria-hidden="true" viewBox={`-100 -590 ${width + 215} 915`} className="w-[min(86vw,44rem)]" fill="currentColor">
      <g transform="scale(1 -1)">
        {letters.map(letter => {
          if (!letter) return null;
          const maskId = id + letter.x;
          const delay = letter.start * ms;
          return (
            <g key={letter.x} transform={`translate(${letter.x} 0)`}>
              {!reduce && (
                <mask id={maskId} maskUnits="userSpaceOnUse" x="-350" y="-350" width="1250" height="1200">
                  <path d={letter.pen} fill="none" stroke="white" strokeWidth="200" strokeLinecap="round"
                    pathLength="1" strokeDasharray="1 2" strokeDashoffset="1.01"
                    style={ready ? {
                      strokeDashoffset: 0,
                      transition: `stroke-dashoffset ${letter.length * ms + 28}ms cubic-bezier(.32,.26,.64,.82) ${delay}ms`,
                    } : undefined}
                  />
                  <rect x="-350" y="-350" width="1250" height="1200" fill="white" opacity="0"
                    style={ready ? { opacity: 1, transition: `opacity 55ms ease-out ${delay + letter.length * ms - 12}ms` } : undefined} />
                </mask>
              )}
              <path d={letter.path} stroke="currentColor" strokeWidth="5" strokeLinejoin="round" mask={reduce ? undefined : `url(#${maskId})`} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}
