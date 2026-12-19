import type { Phase } from '../../engine/models/cardiac';

interface Props {
  /** Current ventricular volume, mL */
  volume: number;
  edv: number;
  esv: number;
  phase: Phase;
  pLv: number;
  pAo: number;
  pLa: number;
}

/**
 * A schematic left heart that contracts with the ventricular volume.
 * The valves open and shut, and the open one carries a flow arrow.
 */
export default function HeartDiagram({ volume, edv, esv, phase, pLv, pAo, pLa }: Props) {
  // Map volume onto the drawn chamber radius so the shape visibly empties.
  const span = Math.max(edv - esv, 1);
  const fill = Math.min(1, Math.max(0, (volume - esv) / span));
  const rx = 40 + 16 * fill;
  const ry = 44 + 16 * fill;

  const mitralOpen = phase === 'filling';
  const aorticOpen = phase === 'ejection';

  return (
    <svg
      viewBox="0 0 300 280"
      width="100%"
      role="img"
      aria-label={`Left heart during ${phase}. Ventricular volume ${volume.toFixed(0)} millilitres, ventricular pressure ${pLv.toFixed(0)} millimetres of mercury.`}
    >
      <defs>
        <marker id="flowRed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--red)" />
        </marker>
        <marker id="flowBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--blue)" />
        </marker>
      </defs>

      {/* Aorta, arching up and away to the right */}
      <path d="M186 96 C186 44 244 40 252 86 C258 120 256 150 256 186" fill="none" stroke="var(--red)" strokeWidth="20" strokeLinecap="round" opacity="0.25" />
      <text x="268" y="150" fontSize="11" fill="var(--mute)" textAnchor="middle">aorta</text>
      <text x="268" y="168" fontSize="14" fill="var(--red)" fontWeight="700" textAnchor="middle" fontFamily="var(--display)">{pAo.toFixed(0)}</text>

      {/* Left atrium, feeding in from the upper left */}
      <ellipse cx="64" cy="64" rx="36" ry="27" fill="var(--blue)" opacity="0.2" stroke="var(--blue)" strokeWidth="1.5" />
      <text x="64" y="60" fontSize="11" textAnchor="middle" fill="var(--mute)">atrium</text>
      <text x="64" y="78" fontSize="14" textAnchor="middle" fill="var(--blue)" fontWeight="700" fontFamily="var(--display)">{pLa.toFixed(0)}</text>

      {/* Ventricle, sized by the current volume */}
      <ellipse cx="124" cy="182" rx={rx} ry={ry} fill="var(--red)" opacity="0.18" stroke="var(--red)" strokeWidth="2" />
      <text x="124" y="172" fontSize="11" textAnchor="middle" fill="var(--mute)">ventricle</text>
      <text x="124" y="200" fontSize="26" textAnchor="middle" fill="var(--red)" fontWeight="700" fontFamily="var(--display)">
        {volume.toFixed(0)}
      </text>
      <text x="124" y="216" fontSize="11" textAnchor="middle" fill="var(--mute)">mL · {pLv.toFixed(0)} mmHg</text>

      {/* Mitral valve, between atrium and ventricle */}
      <g transform="translate(88 110)">
        {mitralOpen ? (
          <>
            <path d="M-12 -6 L-8 10" stroke="var(--blue)" strokeWidth="3" strokeLinecap="round" />
            <path d="M12 -6 L8 10" stroke="var(--blue)" strokeWidth="3" strokeLinecap="round" />
            <line x1="0" y1="-18" x2="0" y2="18" stroke="var(--blue)" strokeWidth="2.5" markerEnd="url(#flowBlue)" />
          </>
        ) : (
          <path d="M-12 -4 L0 7 L12 -4" fill="none" stroke="var(--mute)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </g>
      <text x="12" y="116" fontSize="11" fill={mitralOpen ? 'var(--blue)' : 'var(--mute)'}>
        mitral {mitralOpen ? 'open' : 'shut'}
      </text>

      {/* Aortic valve, at the outflow */}
      <g transform="translate(186 112)">
        {aorticOpen ? (
          <>
            <path d="M-11 8 L-7 -8" stroke="var(--red)" strokeWidth="3" strokeLinecap="round" />
            <path d="M11 8 L7 -8" stroke="var(--red)" strokeWidth="3" strokeLinecap="round" />
            <line x1="0" y1="18" x2="0" y2="-18" stroke="var(--red)" strokeWidth="2.5" markerEnd="url(#flowRed)" />
          </>
        ) : (
          <path d="M-11 4 L0 -7 L11 4" fill="none" stroke="var(--mute)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </g>
      <text x="204" y="104" fontSize="11" fill={aorticOpen ? 'var(--red)' : 'var(--mute)'}>
        aortic {aorticOpen ? 'open' : 'shut'}
      </text>

      <text x="150" y="268" fontSize="14" textAnchor="middle" fill="var(--ink)" fontWeight="600" fontFamily="var(--display)">
        {phase}
      </text>
    </svg>
  );
}
