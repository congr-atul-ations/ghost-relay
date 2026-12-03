import { useEffect, useRef, useState } from 'react';
import { gameModes } from './game.js';

export async function arcadeRequest(path, body, signal) {
  const response = await fetch(path, {
    signal,
    ...(body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) throw new Error(result?.error ?? 'The arcade is unavailable. Try again.');
  return result;
}

export function Leaderboard({ mode }) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const [board, setBoard] = useState(null);

  useEffect(() => {
    if (!open) return;
    const request = new AbortController();
    arcadeRequest(`/api/leaderboard?mode=${mode}`, undefined, request.signal)
      .then(({ scores }) => setBoard({ scores }))
      .catch(() => {
        if (!request.signal.aborted) setBoard({ error: 'Leaderboard unavailable. Try again.' });
      });
    return () => request.abort();
  }, [open, mode]);

  function show() {
    setBoard(null);
    setOpen(true);
    dialog.current.showModal();
  }

  return (
    <>
      <button className="help" onClick={show}>Leaderboard</button>
      <dialog className="leaderboard" ref={dialog} onClose={() => setOpen(false)} aria-labelledby="leaderboard-title">
        <h2 id="leaderboard-title">{gameModes[mode].label} leaderboard</h2>
        {board?.scores?.length ? (
          <ol className="leaderboard-scores">
            {board.scores.map(({ player, moves }, index) => (
              <li key={index}><span>{player}</span><span>{moves} moves</span></li>
            ))}
          </ol>
        ) : (
          <p role="status">{board?.error ?? (board ? 'No scores yet. Finish a ranked game to set the first one.' : 'Loading scores…')}</p>
        )}
        <form method="dialog"><button className="restart" autoFocus>Close</button></form>
      </dialog>
    </>
  );
}

export function ScoreSubmission({ rankedId, flips }) {
  const [result, setResult] = useState({});

  async function submit(event) {
    event.preventDefault();
    if (result.pending) return;
    const player = new FormData(event.currentTarget).get('player');
    setResult({ pending: true });
    try {
      await arcadeRequest(`/api/rounds/${rankedId}/score`, { player, flips });
      setResult({ saved: true });
    } catch (error) {
      setResult({ error: error.message });
    }
  }

  if (result.saved) return <p className="arcade-note" role="status">Score saved to the leaderboard.</p>;

  return (
    <form className="score-form" onSubmit={submit}>
      <label htmlFor="score-player">Leaderboard name</label>
      <input id="score-player" name="player" required minLength={2} maxLength={20}
        autoComplete="nickname" aria-describedby="score-status" readOnly={result.pending} />
      <button className="help" type="submit" disabled={result.pending}>Save score</button>
      <p id="score-status" className="arcade-note" role="status">
        {result.error ?? (result.pending ? 'Saving score…' : 'Use 2–20 letters, numbers, spaces, hyphens or underscores.')}
      </p>
    </form>
  );
}
