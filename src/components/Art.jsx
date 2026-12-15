/* Original flat illustrations for the auth screens and dashboards (reference picture style: mint and emerald). All decorative. */
const G = '#0B7F57', G2 = '#12966C', M1 = '#DDF3E9', M2 = '#C3E8D7', M3 = '#A6D9C1'

function Scales({ x = 0, y = 0, s = 1, color = G }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={color} strokeLinecap="round" strokeLinejoin="round">
      <path d="M50 8v78" strokeWidth="5" />
      <circle cx="50" cy="8" r="5" fill={color} stroke="none" />
      <path d="M12 20 Q50 12 88 20" strokeWidth="4" fill="none" />
      <path d="M12 20 L2 52 M12 20 L22 52 M88 20 L78 52 M88 20 L98 52" strokeWidth="1.6" />
      <path d="M0 52 h24 a12 9 0 0 1 -24 0Z M76 52 h24 a12 9 0 0 1 -24 0Z" fill={color} stroke="none" />
      <path d="M34 86 h32 l4 8 h-40Z" fill={color} stroke="none" />
    </g>
  )
}
function Books({ x = 0, y = 0, w = 120 }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="0" width={w} height="16" rx="4" fill="#2E6E52" /><rect x="4" y="3" width={w - 14} height="3" rx="1.5" fill="#E9F5EF" />
      <rect x="-6" y="16" width={w + 10} height="16" rx="4" fill="#E7F1EC" stroke="#9CC9B3" /><rect x="-2" y="21" width={w} height="2" rx="1" fill="#9CC9B3" />
      <rect x="2" y="32" width={w + 4} height="16" rx="4" fill={G} /><rect x="6" y="36" width={w - 10} height="3" rx="1.5" fill="#BDE6D3" />
    </g>
  )
}
function Minar({ x = 0, y = 0, s = 1, fill = '#CFE3DA' }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill}>
      <path d="M18 0 L20 0 L21 14 L23 14 L24 30 L27 30 L30 64 L34 64 L38 110 L0 110 L4 64 L8 64 L11 30 L14 30 L15 14 L17 14Z" />
      <path d="M-10 110 h58 v6 h-58Z" />
    </g>
  )
}
function Leaves({ x = 0, y = 0, s = 1, flip = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d="M0 60 C4 40 6 20 2 0" stroke="#2E8A62" strokeWidth="2" fill="none" />
      {[[2, 8, -35], [4, 22, 30], [3, 36, -30], [5, 48, 28]].map(([cx, cy, r], i) => <ellipse key={i} cx={cx + (r > 0 ? 9 : -9)} cy={cy} rx="10" ry="5" transform={`rotate(${r} ${cx + (r > 0 ? 9 : -9)} ${cy})`} fill={i % 2 ? '#5DB58A' : '#3FA071'} />)}
    </g>
  )
}

/* Welcome: scales on law books with Minar-e-Pakistan and leaves */
export function WelcomeArt({ width = 300, height = 250 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 300 250" fill="none" aria-hidden="true">
      <ellipse cx="160" cy="215" rx="150" ry="34" fill={M1} />
      <path d="M0 230 C60 190 120 200 170 214 C220 228 260 200 300 206 L300 250 L0 250Z" fill={M2} opacity=".7" />
      <Minar x={222} y={40} s={1.3} />
      <Leaves x={252} y={150} s={1.1} />
      <Leaves x={88} y={160} s={0.9} flip />
      <Books x={100} y={166} w={120} />
      <Scales x={108} y={72} s={1.04} />
    </svg>
  )
}

/* Login background: faded classical pillars */
export function PillarsArt({ width = 220, height = 420 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 220 420" fill="none" aria-hidden="true">
      <g fill="#DCEFE6">
        <path d="M10 60 L110 20 L210 60Z" /><rect x="10" y="62" width="200" height="12" rx="2" />
        {[24, 74, 124, 174].map(x => <rect key={x} x={x} y="80" width="22" height="300" rx="4" />)}
        <rect x="0" y="384" width="220" height="14" rx="2" /><rect x="-10" y="400" width="240" height="20" rx="2" />
      </g>
    </svg>
  )
}

/* Forgot password: envelope with a lock and a paper plane */
export function MailLockArt({ size = 150 }) {
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 190 150" fill="none" aria-hidden="true">
      <ellipse cx="95" cy="120" rx="80" ry="22" fill={M1} />
      <rect x="22" y="40" width="110" height="80" rx="10" fill="#6CC59C" />
      <path d="M22 50 L77 88 L132 50" stroke="#fff" strokeWidth="4" fill="none" />
      <rect x="38" y="26" width="78" height="44" rx="5" fill="#fff" stroke={M3} /><path d="M48 38h50M48 48h40" stroke={M3} strokeWidth="4" strokeLinecap="round" />
      <path d="M22 120 L72 82 M132 120 L82 82" stroke="#4FB386" strokeWidth="3" />
      <circle cx="122" cy="104" r="26" fill={G} /><rect x="110" y="100" width="24" height="18" rx="3" fill="#fff" />
      <path d="M115 100 v-6 a7 7 0 0 1 14 0 v6" stroke="#fff" strokeWidth="3.5" fill="none" /><circle cx="122" cy="108" r="2.6" fill={G} />
      <path d="M150 22 L184 8 L170 40 L162 30Z" fill="#8FD3B2" /><path d="M162 30 L184 8" stroke="#fff" strokeWidth="1.5" />
      <path d="M140 46 q8 -10 16 -12" stroke={M3} strokeDasharray="3 4" strokeWidth="2" fill="none" />
    </svg>
  )
}

/* Verify: shield with tick and a chat bubble */
export function ShieldChatArt({ size = 120 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <path d="M50 8 L88 22 V54 C88 80 70 98 50 106 C30 98 12 80 12 54 V22Z" fill="#fff" stroke={G2} strokeWidth="7" strokeLinejoin="round" />
      <path d="M33 56 L46 69 L69 44" stroke={G2} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="72" y="70" width="42" height="28" rx="6" fill="#4FB386" /><path d="M80 98 L80 108 L90 98Z" fill="#4FB386" />
      <path d="M80 80 h26 M80 88 h18" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/* Set new password: padlock with a check badge */
export function LockCheckArt({ size = 110 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 110 110" fill="none" aria-hidden="true">
      <path d="M28 46 V30 a24 24 0 0 1 48 0 V46" stroke={G} strokeWidth="9" fill="none" />
      <rect x="14" y="44" width="76" height="58" rx="10" fill={G2} />
      <circle cx="52" cy="68" r="7" fill="#fff" /><rect x="49" y="70" width="6" height="16" rx="3" fill="#fff" />
      <circle cx="86" cy="86" r="18" fill="#4FB386" stroke="#fff" strokeWidth="4" />
      <path d="M78 86 l6 6 l11 -12" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/* Success: big green tick with small rays */
export function SuccessArt({ size = 150 }) {
  const rays = [[-60, 18], [-20, 8], [20, 8], [60, 18], [200, 14], [160, 14]]
  return (
    <svg width={size} height={size} viewBox="0 0 150 150" fill="none" aria-hidden="true">
      {rays.map(([a, l], i) => { const r = (a - 90) * Math.PI / 180; const x1 = 75 + Math.cos(r) * 62, y1 = 75 + Math.sin(r) * 62; return <path key={i} d={`M${x1} ${y1} L${75 + Math.cos(r) * (62 + l)} ${75 + Math.sin(r) * (62 + l)}`} stroke={G} strokeWidth="5" strokeLinecap="round" /> })}
      <circle cx="75" cy="75" r="48" fill={G} />
      <path d="M53 76 L69 92 L99 60" stroke="#fff" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/* Bottom skyline: trees, a domed building and Minar-e-Pakistan */
export function SkylineArt({ width = 520, height = 110 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 520 110" fill="none" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path d="M0 96 C120 80 260 86 520 78 V110 H0Z" fill={M1} />
      <g fill="#CFE6DA"><rect x="180" y="56" width="110" height="40" /><path d="M200 56 a35 30 0 0 1 70 0Z" /><rect x="232" y="16" width="6" height="12" />
        {[188, 206, 224, 242, 260, 278].map(x => <rect key={x} x={x} y="64" width="8" height="32" fill="#E6F3EC" />)}</g>
      <Minar x={420} y={0} s={0.8} fill="#B9D9C9" />
      {[[30, 80, 16], [58, 84, 12], [120, 82, 15], [150, 86, 10], [330, 82, 14], [360, 86, 11], [480, 80, 15]].map(([x, y, r], i) => <g key={i}><rect x={x - 2} y={y} width="4" height="16" fill="#5E9C7E" /><circle cx={x} cy={y - r / 2} r={r} fill={i % 2 ? '#79BE9A' : '#5DAE86'} /></g>)}
    </svg>
  )
}

/* Dashboard heroes */
export function HeroScalesArt({ width = 260, height = 170 }) {   // citizen: scales on a green hill
  return (
    <svg width={width} height={height} viewBox="0 0 260 170" fill="none" aria-hidden="true">
      <path d="M0 150 C60 110 140 108 260 128 V170 H0Z" fill={M2} /><path d="M40 170 C100 130 180 130 260 150 V170Z" fill={M3} opacity=".7" />
      {[[30, 120, 14], [210, 112, 16], [236, 120, 11]].map(([x, y, r], i) => <g key={i}><rect x={x - 2} y={y} width="4" height="16" fill="#5E9C7E" /><circle cx={x} cy={y - r / 2} r={r} fill="#6DBB94" /></g>)}
      <Scales x={78} y={22} s={1.05} />
    </svg>
  )
}
export function HeroBookArt({ width = 280, height = 170 }) {   // lawyer: scales on a book, court building behind
  return (
    <svg width={width} height={height} viewBox="0 0 280 170" fill="none" aria-hidden="true">
      <g fill="#D3EBDF"><path d="M20 70 L80 46 L140 70Z" /><rect x="22" y="72" width="116" height="8" />{[30, 54, 78, 102, 122].map(x => <rect key={x} x={x} y="82" width="10" height="62" />)}<rect x="16" y="144" width="128" height="10" /></g>
      <path d="M0 160 C80 140 200 140 280 150 V170 H0Z" fill={M2} />
      <Leaves x={250} y={96} s={0.9} />
      <Books x={150} y={110} w={100} />
      <Scales x={150} y={14} s={0.96} />
    </svg>
  )
}
export function HeroShieldArt({ width = 280, height = 170 }) {   // admin: shield with tick and a leaf, buildings behind
  return (
    <svg width={width} height={height} viewBox="0 0 280 170" fill="none" aria-hidden="true">
      <g fill="#D3EBDF"><rect x="10" y="90" width="90" height="60" /><path d="M24 90 a31 26 0 0 1 62 0Z" />{[18, 36, 54, 72].map(x => <rect key={x} x={x} y="100" width="8" height="40" fill="#E6F3EC" />)}<Minar x={110} y={40} s={0.95} fill="#D3EBDF" /></g>
      <path d="M0 160 C80 140 200 140 280 150 V170 H0Z" fill={M2} />
      <path d="M196 16 L240 30 V66 C240 96 220 116 196 126 C172 116 152 96 152 66 V30Z" fill={G2} />
      <path d="M176 68 L192 84 L218 56" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <Leaves x={244} y={78} s={1} />
    </svg>
  )
}

/* AI chat: friendly robot with a headset */
export function RobotArt({ size = 150 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 150 150" fill="none" aria-hidden="true">
      <ellipse cx="75" cy="140" rx="46" ry="7" fill={M1} />
      <rect x="44" y="92" width="62" height="44" rx="20" fill="#fff" stroke="#DCE9E3" strokeWidth="2" /><circle cx="75" cy="112" r="8" fill={M2} />
      <path d="M106 104 q18 -6 22 -28" stroke="#fff" strokeWidth="12" strokeLinecap="round" /><path d="M106 104 q18 -6 22 -28" stroke="#DCE9E3" strokeWidth="2" fill="none" />
      <circle cx="129" cy="72" r="9" fill="#fff" stroke="#DCE9E3" strokeWidth="2" />
      <path d="M44 104 q-14 6 -16 22" stroke="#fff" strokeWidth="12" strokeLinecap="round" />
      <rect x="30" y="20" width="90" height="74" rx="30" fill="#fff" stroke="#DCE9E3" strokeWidth="2" />
      <rect x="42" y="36" width="66" height="42" rx="20" fill="#16342A" />
      <ellipse cx="62" cy="57" rx="8" ry="9" fill="#34D399" /><ellipse cx="88" cy="57" rx="8" ry="9" fill="#34D399" />
      <path d="M24 56 a51 51 0 0 1 102 0" stroke={G} strokeWidth="6" fill="none" />
      <rect x="16" y="46" width="14" height="26" rx="6" fill={G2} /><rect x="120" y="46" width="14" height="26" rx="6" fill={G2} />
      <path d="M24 72 q2 18 22 18" stroke={G} strokeWidth="3" fill="none" /><circle cx="48" cy="90" r="4" fill={G} />
    </svg>
  )
}
