// Default account picture: a small illustrated person drawn in SVG. The look (skin tone,
// hair, shirt and background colour) is picked from `seed`, usually the account id, so the
// same person always gets the same avatar on every page, and different people differ.

const BACKGROUNDS = ["#cfe5ff", "#ffd9c7", "#d4f0dc", "#e7dcff", "#ffe8a8", "#ffd3e2"];
const SHIRTS = ["#3a6ff7", "#ef6a3a", "#1f9d6b", "#7b4fe0", "#d99a00", "#e0457b"];
const SKIN = [["#f6d3b3", "#e8b994"], ["#eec19b", "#dca57d"], ["#d9a07a", "#c4875f"], ["#b9805a", "#a26a46"], ["#8d5a3b", "#774a2f"], ["#f3c9a5", "#e2ae86"]];
const HAIR_COLORS = ["#2b211c", "#4a3326", "#6b4a2f", "#1d1d22", "#8a5a35", "#3b2a4a"];
const HAIR_STYLES = ["short", "long", "bun", "curly", "side", "buzz"];

function hash(value) {
  let h = 2166136261;
  for (const char of String(value)) { h ^= char.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function Hair({ style, color }) {
  switch (style) {
    // Hair behind the head; the fringe is drawn over the face separately.
    case "long": return <path d="M19 28c0-10 6-16 13-16s13 6 13 16v13c0 2-2 3-4 3H23c-2 0-4-1-4-3Z" fill={color} />;
    case "bun": return <>
      <circle cx="32" cy="11.5" r="5" fill={color} />
      <path d="M20.5 26c0-8 5-12.5 11.5-12.5S43.5 18 43.5 26c-3-4-7-6-11.5-6s-8.5 2-11.5 6Z" fill={color} />
    </>;
    case "curly": return <g fill={color}>
      {[[22, 22], [25, 17.5], [29.5, 15], [34.5, 15], [39, 17.5], [42, 22], [20.5, 27], [43.5, 27]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.2" />)}
    </g>;
    case "side": return <path d="M20.5 27c0-9 5-13.5 11.5-13.5 7 0 11.5 4.5 11.5 12-5-1-10-3.5-13-7-2 4-5.5 7-10 8.5Z" fill={color} />;
    case "buzz": return <path d="M21 24.5c1-6.5 5.5-10 11-10s10 3.5 11 10c-3-2.5-6.5-3.5-11-3.5s-8 1-11 3.5Z" fill={color} opacity=".85" />;
    default: return <path d="M20.5 26c0-8.5 5-13 11.5-13s11.5 4.5 11.5 13c-2.5-4.5-6.5-6.5-11.5-6.5S23 21.5 20.5 26Z" fill={color} />;
  }
}

export default function Avatar({ seed = "housingfinder", className = "size-11" }) {
  const h = hash(seed);
  const pick = (list, shift) => list[(h >>> shift) % list.length];
  const background = pick(BACKGROUNDS, 0);
  const shirt = pick(SHIRTS, 3);
  const [skin, shade] = pick(SKIN, 6);
  const hairColor = pick(HAIR_COLORS, 9);
  const hairStyle = pick(HAIR_STYLES, 12);
  const clipId = `avatar-clip-${h}`;
  return <svg viewBox="0 0 64 64" role="img" aria-hidden="true" className={`shrink-0 rounded-full ${className}`}>
    <defs><clipPath id={clipId}><circle cx="32" cy="32" r="32" /></clipPath></defs>
    <g clipPath={`url(#${clipId})`}>
      <rect width="64" height="64" fill={background} />
      {hairStyle === "long" && <Hair style="long" color={hairColor} />}
      <path d="M8 66c0-13 10.5-21 24-21s24 8 24 21Z" fill={shirt} />
      <path d="M26.5 45.5c1.5 3 3.4 4.5 5.5 4.5s4-1.5 5.5-4.5" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="27.5" y="35" width="9" height="11" rx="4" fill={shade} />
      <circle cx="20.8" cy="28.5" r="2.6" fill={shade} />
      <circle cx="43.2" cy="28.5" r="2.6" fill={shade} />
      <ellipse cx="32" cy="27.5" rx="11.2" ry="12.6" fill={skin} />
      {hairStyle !== "long" && <Hair style={hairStyle} color={hairColor} />}
      {hairStyle === "long" && <path d="M21 26c1-7 5-11 11-11s10 4 11 11c-4-3-7-6-11-7-3 3-7 6-11 7Z" fill={hairColor} />}
      <circle cx="27.6" cy="28.6" r="1.35" fill="#2a2320" />
      <circle cx="36.4" cy="28.6" r="1.35" fill="#2a2320" />
      <circle cx="25.4" cy="32.3" r="1.9" fill="#ff7a7a" opacity=".22" />
      <circle cx="38.6" cy="32.3" r="1.9" fill="#ff7a7a" opacity=".22" />
      <path d="M29 33.4q3 2.6 6 0" fill="none" stroke="#2a2320" strokeWidth="1.3" strokeLinecap="round" />
    </g>
  </svg>;
}
