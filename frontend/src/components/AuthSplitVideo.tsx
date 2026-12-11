import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';

interface AuthSplitVideoProps {
  src: string;
  startSeconds?: number;
  ariaLabel: string;
  headlineTop: string;
  headlineItalic: string;
  subcopy: string;
}

/**
 * Full-bleed split-panel video that begins cleanly at `startSeconds`
 * without flashing earlier frames, with reference editorial typography.
 */
export function AuthSplitVideo({
  src,
  startSeconds = 11,
  ariaLabel,
  headlineTop,
  headlineItalic,
  subcopy,
}: AuthSplitVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reducedMotion = useReducedMotion();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setReady(false);

    const seekToStart = () => {
      if (video.duration && video.duration > startSeconds) {
        video.currentTime = startSeconds;
      } else {
        setReady(true);
      }
    };

    const handleLoadedMetadata = () => {
      seekToStart();
    };

    const handleSeeked = () => {
      setReady(true);
      if (!reducedMotion && video.paused) {
        video.play().catch(() => {});
      }
    };

    const handleTimeUpdate = () => {
      if (video.currentTime < startSeconds - 0.25 && video.duration > startSeconds) {
        video.currentTime = startSeconds;
      }
    };

    const handleEnded = () => {
      if (video.duration && video.duration > startSeconds) {
        video.currentTime = startSeconds;
      } else {
        video.currentTime = 0;
      }
      if (!reducedMotion) {
        video.play().catch(() => {});
      }
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('seeked', handleSeeked);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('ended', handleEnded);

    if (video.readyState >= 1) {
      seekToStart();
    }

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('seeked', handleSeeked);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('ended', handleEnded);
    };
  }, [src, startSeconds, reducedMotion]);

  return (
    <div className="relative flex h-full min-h-[380px] w-full flex-col justify-between overflow-hidden bg-[var(--color-bg)] p-6 sm:p-10 lg:min-h-[calc(100vh-65px)] lg:p-14">
      <video
        ref={videoRef}
        src={src}
        muted
        playsInline
        preload="auto"
        aria-label={ariaLabel}
        className={`pointer-events-none absolute inset-0 h-full w-full origin-[25%_0%] scale-[1.14] object-cover object-center transition-opacity duration-200 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div className="relative z-10">
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--color-accent-eyebrow)]">
          Eventix Box Office
        </p>
      </div>

      <div className="relative z-10 max-w-lg py-12">
        <h2 className="text-[36px] font-medium leading-[1.08] tracking-tight text-[var(--color-ink)] sm:text-[46px]">
          {headlineTop} <br />
          <span className="italic text-[var(--color-accent-italic)]">{headlineItalic}</span>
        </h2>
        <p className="mt-4 text-[16px] leading-relaxed text-[#E4E1DB]">{subcopy}</p>
      </div>

      <div className="relative z-10 grid max-w-md grid-cols-3 gap-6 border-t border-white/25 pt-5">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-ink-secondary)]">
            Categories
          </div>
          <div
            className="mt-1 text-[22px] font-medium text-[var(--color-ink)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            4 Live
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-ink-secondary)]">
            Seat Lock
          </div>
          <div
            className="mt-1 text-[22px] font-medium text-[var(--color-ink)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Instant
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-ink-secondary)]">
            Cancellation
          </div>
          <div
            className="mt-1 text-[22px] font-medium text-[var(--color-ink)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Pre-Show
          </div>
        </div>
      </div>
    </div>
  );
}
