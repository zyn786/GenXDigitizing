interface GradientOrbProps {
  color?: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Retired decoration. The floating blurred colour blobs behind sections were
 * the most template-looking element on the site and cost a 500px animated
 * layer each. Kept as a no-op so the ~40 call sites need no change; delete the
 * calls and this file when those sections are next edited.
 */
export function GradientOrb(_props: GradientOrbProps) {
  return null;
}
