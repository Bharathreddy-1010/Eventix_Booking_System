import { useReducedMotion } from '../hooks/useReducedMotion';

interface FullScreenBackgroundVideoProps {
  src: string;
  objectPositionClass?: string;
}

/**
 * Renders a crisp, full-viewport background video behind page content.
 * Slight top-left-biased overscan keeps full video quality while cropping
 * out the bottom-right corner watermark across aspect ratios.
 */
export function FullScreenBackgroundVideo({
  src,
  objectPositionClass = 'object-center',
}: FullScreenBackgroundVideoProps) {
  const reducedMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--color-bg)]"
    >
      <video
        src={src}
        autoPlay={!reducedMotion}
        loop
        muted
        playsInline
        preload="auto"
        className={`h-full w-full origin-[25%_0%] scale-[1.14] object-cover ${objectPositionClass}`}
      />
    </div>
  );
}
