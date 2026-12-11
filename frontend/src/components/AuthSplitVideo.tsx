import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';

interface AuthSplitVideoProps {
  src: string;
  startSeconds?: number;
  ariaLabel: string;
}

/**
 * Full-bleed split-panel video that begins playback cleanly at `startSeconds`
 * without flashing earlier frames, and loops strictly from `startSeconds` onward.
 */
export function AuthSplitVideo({
  src,
  startSeconds = 11,
  ariaLabel,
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
    <div className="relative h-full min-h-[260px] w-full overflow-hidden bg-[#141414]">
      <video
        ref={videoRef}
        src={src}
        muted
        playsInline
        preload="auto"
        aria-label={ariaLabel}
        className={`h-full w-full object-cover object-center transition-opacity duration-200 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
