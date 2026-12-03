import { gameModes } from './game.js';

export function ModePicker({ mode, onChange }) {
  return (
    <fieldset className="mode-picker" aria-describedby="mode-hint">
      <legend>Grid size</legend>
      <div className="mode-options">
        {Object.entries(gameModes).map(([id, { label, pairs }]) => (
          <label className="mode-option" key={id}>
            <input type="radio" name="mode" value={id} checked={mode === id}
              onChange={() => onChange(id)} />
            <span>{label}<small>{pairs} pairs</small></span>
          </label>
        ))}
      </div>
      <p id="mode-hint">Changing the grid starts a new game.</p>
    </fieldset>
  );
}

export function Scoreboard({ moves, foundSignals, pairCount }) {
  return (
    <section className="scoreboard" aria-label="Score">
      <div className="stats">
        <div className="stat"><span>Moves</span><strong>{moves}</strong></div>
        <div className="stat">
          <span>Pairs found</span><strong>{foundSignals.length}<small> / {pairCount}</small></strong>
        </div>
      </div>
      <div className="signal-rack" aria-hidden="true" style={{ '--slots': pairCount }}>
        {Array.from({ length: pairCount }, (_, index) => (
          <span className="signal-slot" key={index}>
            {foundSignals[index] && <span className={`signal ${foundSignals[index]}`} />}
          </span>
        ))}
      </div>
    </section>
  );
}
