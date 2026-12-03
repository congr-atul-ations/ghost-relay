import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/vt323/latin-400.css';
import { createGame, flipTile, gameModes, hideMismatch, maxRankedFlips, signals } from './game.js';
import { ModePicker, Scoreboard } from './round-settings.jsx';
import { arcadeRequest, Leaderboard, ScoreSubmission } from './leaderboard.jsx';
import './styles.css';
import './themes.css';

function bestKey(mode) {
  return mode === 'classic' ? 'signal-match-best' : `signal-match-best-${mode}`;
}

function readBest(mode) {
  try {
    const best = Number(window.localStorage.getItem(bestKey(mode)));
    return Number.isSafeInteger(best) && best >= gameModes[mode].pairs ? best : null;
  } catch {
    return null;
  }
}

function App() {
  const [game, setGame] = useState(() => createGame());
  const [best, setBest] = useState(() => readBest('classic'));
  const [ranking, setRanking] = useState({});
  const rules = useRef(null);
  const firstTile = useRef(null);
  const rankRequest = useRef(null);
  const pairCount = gameModes[game.mode].pairs;
  const foundSignals = game.matched.filter((_, index) => index % 2 === 0)
    .map((index) => signals[game.deck[index]]);
  const won = foundSignals.length === pairCount;
  const rankedLimit = game.rankedId && game.flips.length > maxRankedFlips;

  useEffect(() => {
    if (game.open.length !== 2) return;

    const timeout = setTimeout(() => {
      setGame((current) => current === game ? hideMismatch(current) : current);
    }, 1000);

    return () => clearTimeout(timeout);
  }, [game]);

  useEffect(() => {
    if (!won || (best !== null && best <= game.moves)) return;

    setBest(game.moves);
    try {
      window.localStorage.setItem(bestKey(game.mode), String(game.moves));
    } catch {
      // The current game and score are still available in memory.
    }
  }, [won, best, game.mode, game.moves]);

  function changeMode(mode) {
    resetRanking();
    setBest(readBest(mode));
    setGame(createGame(Math.random, mode));
  }

  function restart() {
    resetRanking();
    setGame(createGame(Math.random, game.mode));
    firstTile.current.focus();
  }

  function resetRanking() {
    rankRequest.current?.abort();
    rankRequest.current = null;
    setRanking({});
  }

  async function startRanked() {
    if (rankRequest.current) return;
    const request = new AbortController();
    rankRequest.current = request;
    setRanking({ pending: true });
    try {
      const round = await arcadeRequest('/api/rounds', { mode: game.mode }, request.signal);
      if (request.signal.aborted) return;
      setGame({ mode: round.mode, deck: round.deck, open: [], matched: [], moves: 0, rankedId: round.id, flips: [] });
      setRanking({});
      firstTile.current.focus();
    } catch {
      if (!request.signal.aborted) setRanking({ error: 'Ranked play is unavailable. You can still play locally.' });
    } finally {
      if (rankRequest.current === request) rankRequest.current = null;
    }
  }

  function playTile(index) {
    setGame((current) => {
      const next = flipTile(current, index);
      if (next === current || !current.rankedId || current.flips.length > maxRankedFlips) return next;
      return { ...next, flips: [...current.flips, index] };
    });
  }

  let status = foundSignals.length > 0
    ? `${foundSignals.length} of ${pairCount} pairs found. Keep going.` : 'Flip a tile to begin.';
  if (game.open.length === 1) status = 'Find the matching signal.';
  if (game.open.length === 2) status = 'No match. Try again.';
  if (won) status = game.moves === pairCount
    ? `Perfect relay! ${pairCount} pairs in ${game.moves} moves.`
    : `Relay complete! All pairs found in ${game.moves} moves.`;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark" aria-hidden="true" /> Arcade</div>
        <div className="top-actions">
          <Leaderboard mode={game.mode} />
          <button className="help" onClick={() => rules.current.showModal()}>
            <span className="help-mark" aria-hidden="true">?</span> How to play
          </button>
        </div>
      </header>

      <main className="layout">
        <div className="intro">
          <h1 aria-label="Ghost Relay"><span>Ghost</span>{' '}<span>Relay</span></h1>
          <p>Flip the tiles to match every signal. Try to finish in as few moves as possible.</p>
        </div>

        <div className="round-settings">
          <ModePicker mode={game.mode} onChange={changeMode} />
          <Scoreboard moves={game.moves} foundSignals={foundSignals} pairCount={pairCount} />
        </div>

        <section className="console" aria-label="Game board" data-complete={won}>
          <div className="console-header">
            <h2><span className="activity" aria-hidden="true" /> Signal grid</h2>
            <span>4 × {pairCount / 2}</span>
          </div>
          <div className="board">
            {game.deck.map((name, index) => {
              const matched = game.matched.includes(index);
              const open = game.open.includes(index);
              const revealed = open || matched;
              const label = revealed ? `Tile ${index + 1}, ${name}${matched ? ', matched' : ''}` : `Tile ${index + 1}, hidden`;
              return (
                <button
                  className="tile"
                  key={index}
                  ref={index === 0 ? firstTile : null}
                  data-face={matched ? 'matched' : open ? 'open' : 'hidden'}
                  aria-label={label}
                  aria-disabled={revealed || game.open.length === 2}
                  onClick={() => playTile(index)}
                >
                  {revealed
                    ? <span className={`signal ${signals[name]}`} aria-hidden="true" />
                    : <span className="tile-mark" aria-hidden="true">?</span>}
                </button>
              );
            })}
          </div>
          <p className="board-status" role="status" aria-atomic="true">
            <span aria-hidden="true">{won ? '✓' : '↳'}</span> {status}
          </p>
        </section>

        <div className="controls">
          <button className="restart" onClick={restart}>
            <span aria-hidden="true">↻</span> New game
          </button>
          <p className="best"><span aria-hidden="true">◇</span> {gameModes[game.mode].label} best <strong>{best === null ? '—' : `${best} moves`}</strong></p>
          {game.rankedId && !ranking.pending && !ranking.error && (
            rankedLimit ? <p className="arcade-note">Ranked move limit reached. You can finish for practice.</p>
              : won ? <ScoreSubmission key={game.rankedId} rankedId={game.rankedId} flips={game.flips} />
              : <p className="arcade-note">Ranked round in progress.</p>
          )}
          {(!game.rankedId || won || ranking.pending || ranking.error) && (
            <button className="help ranked" onClick={startRanked} disabled={ranking.pending}>Start ranked game</button>
          )}
          {(ranking.pending || ranking.error) && (
            <p className="arcade-note" role="status">{ranking.error ?? 'Starting ranked game…'}</p>
          )}
        </div>
      </main>

      <dialog ref={rules} aria-labelledby="rules-title">
        <h2 id="rules-title">How to play</h2>
        <ol>
          <li>Flip any two tiles. Each pair of flips counts as one move.</li>
          <li>Matching signals stay visible. Other tiles turn back over.</li>
          <li>Find all the pairs to finish. Each grid size has its own best score in this browser.</li>
          <li>Start a ranked game to submit a finished round to the shared leaderboard.</li>
        </ol>
        <form method="dialog"><button className="restart" autoFocus>Got it</button></form>
      </dialog>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
