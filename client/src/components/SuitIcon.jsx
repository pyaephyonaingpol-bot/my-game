/** Classic French-suited playing-card glyphs (24×24 viewBox). */
const SUIT_PATHS = {
  // Spade — pointed tip, curved lobes, stem + base
  '♠':
    'M12 2C9.2 6.2 5 9.2 5 13.2c0 2.4 1.9 4.3 4.2 4.3 1.1 0 2.1-.5 2.8-1.2v.1c-.2 1.4-.9 2.6-1.9 3.6-.2.2-.1.5.2.5h5.4c.3 0 .4-.3.2-.5-1-1-1.7-2.2-1.9-3.6v-.1c.7.7 1.7 1.2 2.8 1.2 2.3 0 4.2-1.9 4.2-4.3C19 9.2 14.8 6.2 12 2z',
  // Heart — classic card heart
  '♥':
    'M12 21.2S3.8 15.1 2.4 10.2C1.4 6.8 3.7 4 6.9 4c1.7 0 3.2.9 4.1 2.2C12 4.9 13.5 4 15.1 4c3.2 0 5.5 2.8 4.5 6.2C18.2 15.1 12 21.2 12 21.2z',
  // Diamond — sharp rhombus
  '♦': 'M12 1.8l8.2 10.2L12 22.2 3.8 12 12 1.8z',
  // Club — three lobes + stem
  '♣':
    'M12 2.2c-2.4 0-4.3 1.9-4.3 4.2 0 1.3.6 2.5 1.6 3.2-1.3.6-2.2 1.9-2.2 3.4 0 2.1 1.7 3.8 3.9 3.8.7 0 1.3-.1 1.9-.4-.7.9-1.5 1.7-2.3 2.4-.2.2-.1.5.2.5h5.4c.3 0 .4-.3.2-.5-.8-.7-1.6-1.5-2.3-2.4.6.3 1.2.4 1.9.4 2.2 0 3.9-1.7 3.9-3.8 0-1.5-.9-2.8-2.2-3.4 1-.7 1.6-1.9 1.6-3.2 0-2.3-1.9-4.2-4.3-4.2z',
};

export function SuitIcon({ suit, className = '', size = 16 }) {
  const path = SUIT_PATHS[suit];
  if (!path) return null;

  return (
    <svg
      className={`suit-icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}
