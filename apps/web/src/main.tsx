import { useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/noto-sans/700.css';
import '@fontsource/noto-sans-kannada/700.css';
import '@fontsource/noto-sans-devanagari/700.css';
import './style.css';
import { startGame, type Game } from './game/game';
import { store, type Quality } from './store';
import layout from './content/station.json';
import assets from '../asset-register.json';
import characters from '../asset-register.characters.json';

const register = [...assets, ...characters];

let game: Game | undefined;

function StationMap({ at }: { at: [number, number] }) {
  return (
    <svg className="station-map" viewBox="-32 -16 64 56" role="img" aria-label="Station map">
      <rect x="-32" y="-16" width="64" height="56" fill="#10151ce6" />
      {layout.areas.map((a) => (
        <g key={a.name}>
          <rect x={a.x[0]} y={a.z[0]} width={a.x[1] - a.x[0]} height={a.z[1] - a.z[0]} fill="#3a5a7a55" stroke="#8fb6dd" strokeWidth="0.15" />
          <text x={(a.x[0] + a.x[1]) / 2} y={(a.z[0] + a.z[1]) / 2} fontSize="1.3" fill="#fff" textAnchor="middle">{a.name}</text>
        </g>
      ))}
      <text x="0" y="35.6" fontSize="1.5" fill="#ffd23f" textAnchor="middle">Exit to city</text>
      <circle cx={at[0]} cy={at[1]} r="0.9" fill="#4dff9a" />
    </svg>
  );
}

function Credits() {
  return (
    <details>
      <summary>About and credits</summary>
      <p><strong>BhashaVerse</strong><br />Built by Satyam Tiwari</p>
      <p>Third-party work (authored by others):</p>
      <ul>
        <li>"Railway Station Platforms" by <a href="https://vinish.dev/free-3d-models/" target="_blank" rel="noreferrer">vinish.dev</a>, CC BY 4.0. Modified: building replaced, retextured, one train animated.</li>
        <li>Textures and props: Poly Haven, CC0.</li>
        <li>Characters and animations: Microsoft Rocketbox, MIT License, Copyright (c) Microsoft Corporation.</li>
        <li>Fonts: Noto, SIL Open Font License.</li>
        <li>Three.js (MIT), Rapier (Apache-2.0), React (MIT).</li>
      </ul>
      <p>{register.length} assets recorded in asset-register.json. Sounds are synthesised in the browser.</p>
    </details>
  );
}

function Hud() {
  const s = useSyncExternalStore(store.subscribe, store.get);
  const [used, setUsed] = useState(false);
  if (s.status !== 'ready') return <div className="screen" role="status">{s.message}</div>;
  return (
    <>
      <header>
        <strong>{layout.names.kn}</strong> · {layout.names.en}
        <div aria-live="polite">{s.area}</div>
        <div className="objective" role="status"><small>REHEARSAL (mock)</small> {s.objective}</div>
      </header>
      <button className="camera" onClick={() => game?.toggleCamera()}>Camera: {s.thirdPerson ? 'third' : 'first'} person (V)</button>
      {!s.paused && <div className="help">WASD move · mouse look · Shift run · Space jump · C crouch · E interact · M map · V camera · R reset · Esc pause</div>}
      {s.map && <StationMap at={s.at} />}
      <div className="prompt" aria-live="polite">{!s.dialogue && s.prompt}</div>
      {s.dialogue && (
        <div className="dialogue" role="dialog" aria-label={s.dialogue.speaker}>
          <small>{s.dialogue.speaker} · MOCK dialogue, no AI</small>
          <p lang="kn">{s.dialogue.kn}</p>
          <p lang="hi">{s.dialogue.hi}</p>
          <p lang="en">{s.dialogue.en}</p>
        </div>
      )}
      {s.paused && (
        <div className="screen menu">
          <h1>{used ? 'Paused' : 'BhashaVerse'}</h1>
          <p>Part 01 · Environment demonstration</p>
          <button autoFocus onClick={() => { setUsed(true); game?.resume(); }}>{used ? 'Resume' : 'Enter the concourse'}</button>
          <button onClick={() => game?.leave()}>Exit to Mallige Circle</button>
          <button onClick={() => game?.reset()}>Reset to spawn</button>
          <label>Graphics
            <select value={s.quality} onChange={(e) => game?.setQuality(e.target.value as Quality)}>
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
            </select>
          </label>
          <label>Mouse sensitivity
            <input type="range" min="0.3" max="2.5" step="0.1" value={s.sensitivity} onChange={(e) => store.set({ sensitivity: +e.target.value })} />
          </label>
          <label>Master volume
            <input type="range" min="0" max="1" step="0.05" value={s.master} onChange={(e) => game?.setVolume(+e.target.value, s.ambient)} />
          </label>
          <label>Ambient volume
            <input type="range" min="0" max="1" step="0.05" value={s.ambient} onChange={(e) => game?.setVolume(s.master, +e.target.value)} />
          </label>
          <Credits />
          <small>Renderer: {s.backend}. Fictional station. Kannada, Hindi and Marathi text awaits native review.</small>
        </div>
      )}
    </>
  );
}

createRoot(document.getElementById('hud')!).render(<Hud />);
startGame(document.getElementById('scene')!).then(
  (g) => { game = g; },
  (error: unknown) => {
    console.error(error);
    store.set({ status: 'error', message: 'The station could not start. Use a current desktop Chrome or Edge, run "npm run assets", then reload.' });
  },
);
