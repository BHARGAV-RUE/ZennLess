import type { SaintRankId } from '../game/types';

interface RishiIllustrationProps {
  rankId: SaintRankId | 'ultimate';
  size?: number;
  className?: string;
}

export function RishiIllustration({
  rankId,
  size = 84,
  className = '',
}: RishiIllustrationProps) {
  const isUltimate =
    rankId === 'ultimate' || rankId === 'ultimate-zen-master';
  const hasCosmicAura =
    isUltimate || rankId === 'cosmic-ascetic';
  const hasHalo =
    rankId !== 'beginner-saint';
  const hasLotusCrown =
    isUltimate ||
    rankId === 'cosmic-ascetic' ||
    rankId === 'supreme-yogi';
  const hasThirdEye =
    rankId !== 'beginner-saint';
  const hasOrbitOrbs =
    isUltimate ||
    rankId === 'master-of-karma' ||
    rankId === 'supreme-yogi' ||
    rankId === 'cosmic-ascetic';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="rishiAura" cx="50%" cy="46%" r="50%">
          <stop
            offset="0%"
            stopColor={isUltimate ? '#FFE694' : '#FBE4A8'}
            stopOpacity="0.95"
          />
          <stop
            offset="65%"
            stopColor={hasCosmicAura ? '#F3B65B' : '#E8C587'}
            stopOpacity="0.32"
          />
          <stop offset="100%" stopColor="#F3B65B" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Radiant aura */}
      <circle cx="60" cy="56" r="54" fill="url(#rishiAura)" />

      {/* Cosmic / Ultimate mandala halo ring */}
      {hasHalo && (
        <circle
          cx="60"
          cy="43"
          r={isUltimate ? 27 : 22}
          fill="none"
          stroke={isUltimate ? '#D99124' : '#C88D3B'}
          strokeWidth={isUltimate ? '2.4' : '1.6'}
          strokeDasharray={hasCosmicAura ? '4 3' : undefined}
          opacity="0.85"
        />
      )}

      {/* Cosmic twinkling stars */}
      {hasCosmicAura && (
        <g fill="#D98E24" opacity="0.85">
          <circle cx="24" cy="28" r="2.2" />
          <circle cx="96" cy="28" r="2.2" />
          <circle cx="18" cy="64" r="1.8" />
          <circle cx="102" cy="64" r="1.8" />
        </g>
      )}

      {/* Orbiting karma/lotus beads */}
      {hasOrbitOrbs && (
        <g fill="#E4A33A" stroke="#FFF8E6" strokeWidth="1.2">
          <circle cx="26" cy="48" r="3.6" />
          <circle cx="94" cy="48" r="3.6" />
          {isUltimate && (
            <>
              <circle cx="38" cy="20" r="3.2" />
              <circle cx="82" cy="20" r="3.2" />
            </>
          )}
        </g>
      )}

      {/* Seated lotus cushion */}
      <ellipse cx="60" cy="101" rx="34" ry="8" fill="#DFC397" opacity="0.55" />

      {/* Cross-legged saffron robe body */}
      <path
        d="M27 98 C27 81, 41 69, 60 69 C79 69, 93 81, 93 98 C83 103, 37 103, 27 98 Z"
        fill={isUltimate ? '#E29338' : '#D98C46'}
      />
      {/* Ivory shawl drape */}
      <path
        d="M42 71 C49 82, 65 89, 82 88 C78 76, 68 69, 57 69 Z"
        fill="#FAF2DF"
        opacity="0.9"
      />

      {/* Peaceful hands in dhyana mudra */}
      <ellipse cx="60" cy="89" rx="11" ry="5" fill="#F2D1B3" />

      {/* Flowing serene beard */}
      <path
        d="M47 49 C46 66, 53 76, 60 79 C67 76, 74 66, 73 49 Z"
        fill="#FBF8F0"
      />

      {/* Head */}
      <circle cx="60" cy="43" r="14.5" fill="#F3D2B3" />

      {/* Topknot / Jata */}
      <circle cx="60" cy="25" r="7.5" fill="#EDE4D2" />
      <path
        d="M53 28 Q60 32 67 28"
        fill="none"
        stroke="#C58B34"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Lotus crown petals for higher ranks */}
      {hasLotusCrown && (
        <g fill="#F4C752" stroke="#C58524" strokeWidth="1">
          <path d="M60 11 C63 17, 63 22, 60 25 C57 22, 57 17, 60 11 Z" />
          <path d="M51 16 C55 19, 57 23, 56 26 C52 24, 50 20, 51 16 Z" />
          <path d="M69 16 C65 19, 63 23, 64 26 C68 24, 70 20, 69 16 Z" />
        </g>
      )}

      {/* Closed tranquil eyes & serene smile */}
      <g
        fill="none"
        stroke="#3A2919"
        strokeWidth="1.7"
        strokeLinecap="round"
      >
        <path d="M51 42 Q54 44.5 57 42" />
        <path d="M63 42 Q66 44.5 69 42" />
        <path d="M56.5 49 Q60 51.5 63.5 49" />
      </g>

      {/* Third-eye tilak / golden bindu */}
      {hasThirdEye && (
        <circle
          cx="60"
          cy="36.5"
          r={isUltimate ? 2 : 1.5}
          fill="#C97028"
        />
      )}
    </svg>
  );
}
