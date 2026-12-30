/**
 * Two-colour garment icons drawn for this site: a solid shape with the logo
 * position picked out in thread, joined by a running stitch. Decorative, so
 * always hidden from screen readers; the text beside them carries the meaning.
 */
const FILL = "#DCE6FB";
const INK = "#0F2647";
const THREAD = "#F97316";
const stitch = { stroke: THREAD, strokeWidth: 2.4, strokeDasharray: "4 3", strokeLinecap: "round" as const };

const ART = {
  digitizing: (
    <>
      <path d="M18 10h28v7H18zM18 47h28v7H18z" fill={INK} />
      <path d="M22 17h20v30H22z" fill={THREAD} />
      <path d="M22 23l20 4M22 30l20 4M22 37l20 4" stroke="#fff" strokeOpacity=".65" strokeWidth="2" />
      <path d="M42 42c10 0 13 5 9 10" {...stitch} />
    </>
  ),
  cap: (
    <>
      <path d="M10 40c0-15 9-24 21-24s20 9 20 22v4H10z" fill={FILL} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M36 42h18c4 0 5 3 2 5-6 3-14 3-20 1z" fill={INK} />
      <circle cx="30" cy="15" r="2.6" fill={INK} />
      <path d="M22 36l5-9 5 9 4-6 4 6" {...stitch} fill="none" />
    </>
  ),
  jacket: (
    <>
      <path d="M24 10l8 4 8-4 13 8-3 20-6-2v20H20V36l-6 2-3-20z" fill={FILL} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M20 51h24" stroke={INK} strokeWidth="2.4" />
      <circle cx="32" cy="32" r="8" fill="none" {...stitch} />
      <path d="M32 27.5l1.5 3 3.2.4-2.4 2.2.7 3.2-3-1.6-3 1.6.7-3.2-2.4-2.2 3.2-.4z" fill={THREAD} />
    </>
  ),
  chest: (
    <>
      <path d="M23 11c2 5 16 5 18 0l13 7-5 12-6-3v27H21V27l-6 3-5-12z" fill={FILL} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M36 26h6v6h-6z" fill={THREAD} />
      <path d="M33.5 23.5h11v11h-11z" fill="none" {...stitch} strokeWidth="1.8" strokeDasharray="2.6 2.4" />
    </>
  ),
  vector: (
    <>
      <path d="M12 46C16 20 40 14 52 18" fill="none" {...stitch} />
      <path d="M8 42h8v8H8zM48 14h8v8h-8z" fill="#fff" stroke={INK} strokeWidth="2.4" />
      <path d="M36 30l14 14-6 10-12-8-4-12z" fill={FILL} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="39" cy="42" r="2.6" fill={INK} />
      <path d="M28 34l9 7" stroke={INK} strokeWidth="2" />
    </>
  ),
  patch: (
    <>
      <path d="M32 8l20 7v16c0 13-9 21-20 25-11-4-20-12-20-25V15z" fill={INK} />
      <path d="M32 14l14.5 5v12c0 9.500-6.500 15.500-14.500 18.800C24 46.500 17.500 40.500 17.500 31V19z" fill={FILL} />
      <path d="M32 14l14.500 5v12c0 9.500-6.500 15.500-14.500 18.800C24 46.500 17.500 40.500 17.500 31V19z" fill="none" {...stitch} strokeWidth="2" />
      <path d="M32 22l2.900 5.900 6.500.900-4.700 4.600 1.100 6.500-5.800-3.100-5.800 3.100 1.100-6.500-4.700-4.600 6.500-.900z" fill={THREAD} />
    </>
  ),
};
export type StitchIconName = keyof typeof ART;

export function StitchIcon({ name, size = 56, className }: { name: StitchIconName; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} fill="none" aria-hidden="true" className={className}>
      {ART[name]}
    </svg>
  );
}
