import './controls.css';

interface Props {
  playing: boolean;
  speed: number;
  onToggle: () => void;
  onReset: () => void;
  onSpeed: (s: number) => void;
  children?: React.ReactNode;
}

/** Play / pause / reset / speed, shared by every simulator. */
export default function PlayControls({ playing, speed, onToggle, onReset, onSpeed, children }: Props) {
  return (
    <div className="playbar">
      <button className="primary" onClick={onToggle} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? '❚❚ Pause' : '▶ Play'}
      </button>
      <button onClick={onReset}>Reset</button>
      <label>
        Speed
        <select value={speed} onChange={(e) => onSpeed(Number(e.target.value))} aria-label="Playback speed">
          {[0.5, 1, 2, 4].map((s) => (
            <option key={s} value={s}>{s}×</option>
          ))}
        </select>
      </label>
      <span className="spacer" />
      {children}
    </div>
  );
}
