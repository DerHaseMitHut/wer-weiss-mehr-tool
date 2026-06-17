
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { Camera, Check, Clipboard, Crown, Eye, ListChecks, Lock, MonitorPlay, Plus, RotateCcw, Save, Settings, Sparkles, Timer, Trash2, Upload, Users, X } from 'lucide-react';
import './styles.css';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://xfsirzvqpypbxxymznct.supabase.co';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_SjLbqIxvkHwNKKWeCgZKYQ_yzhe-sAm';
const supabase = (SUPABASE_URL && SUPABASE_KEY) ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const MAX_ANSWERS = 15;
const TIMER_SECONDS = 120;
const CANDIDATE_COLORS = ['#ef4444', '#38bdf8', '#a78bfa'];

const DEFAULT_SOUND_SETTINGS = {
  sounds: true,
  volume: 55,
  events: {
    correct: true,
    wrong: true,
    scoreAward: true
  }
};

function soundSettings(settings = {}) {
  return {
    ...DEFAULT_SOUND_SETTINGS,
    ...(settings?.sounds || {}),
    events: { ...DEFAULT_SOUND_SETTINGS.events, ...(settings?.sounds?.events || {}) }
  };
}

function volumePercent(value, fallback = 55) {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.max(0, Math.min(200, value <= 1 ? Math.round(value * 100) : value));
}

function volumeToGain(value, fallback = 55) {
  const pct = volumePercent(value, fallback);
  if (pct <= 0) return 0;
  return Math.min(1, Math.pow(pct / 200, 2));
}

function randomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

function personDefaults(slot) {
  return {
    id: `p${slot}`,
    slot,
    name: '',
    connected: false,
    points: 0,
    vdoUrl: '',
    icon: '',
    color: CANDIDATE_COLORS[slot - 1]
  };
}

function createRound() {
  return {
    id: crypto.randomUUID(),
    title: 'Neue Runde',
    task: 'Nenne möglichst viele passende Antworten.'
  };
}

function createRoom(code = randomCode()) {
  return {
    appType: 'wer-weiss-mehr',
    code,
    createdAt: Date.now(),
    phase: 'lobby',
    activeRoundId: null,
    host: { name: 'Host', vdoUrl: '', icon: '', color: '#f8fafc' },
    settings: { sounds: DEFAULT_SOUND_SETTINGS },
    candidates: [1,2,3].map(personDefaults),
    rounds: [
      { id: crypto.randomUUID(), title: 'Beispielrunde', task: 'Nenne Pokémon vom Typ Wasser.' }
    ],
    current: {
      title: '',
      task: '',
      answers: { p1: [], p2: [], p3: [] },
      revealed: false,
      inputLocked: false,
      awarded: false,
      manualBonus: {},
      timerDuration: TIMER_SECONDS,
      timerStartedAt: null,
      timerRunning: false,
      timerRemaining: TIMER_SECONDS,
      events: []
    }
  };
}

function storageKey(code) { return `wwm-room-${code}`; }
function listKey() { return 'wwm-room-list'; }

function pushEvent(events, type, payload = {}) {
  return [...(events || []).slice(-40), { id: crypto.randomUUID(), type, payload, at: Date.now() }];
}

function saveRoom(room) {
  localStorage.setItem(storageKey(room.code), JSON.stringify(room));
  const list = JSON.parse(localStorage.getItem(listKey()) || '[]');
  if (!list.includes(room.code)) localStorage.setItem(listKey(), JSON.stringify([room.code, ...list].slice(0, 20)));
  window.dispatchEvent(new CustomEvent('wwm-room-updated', { detail: room }));
  try { new BroadcastChannel(`wwm-${room.code}`).postMessage(room); } catch {}
  saveRoomRemote(room);
}

function loadRoom(code) {
  const raw = localStorage.getItem(storageKey(code));
  return raw ? JSON.parse(raw) : null;
}

async function fetchRoomRemote(code) {
  if (!supabase || !code) return null;
  try {
    const { data, error } = await supabase.from('quiz_rooms').select('state').eq('code', `WWM-${code}`).maybeSingle();
    if (error) { console.warn(error.message); return null; }
    return data?.state || null;
  } catch (e) { console.warn(e); return null; }
}

async function saveRoomRemote(room) {
  if (!supabase || !room?.code) return;
  try {
    const { error } = await supabase.from('quiz_rooms').upsert({ code: `WWM-${room.code}`, state: room }, { onConflict: 'code' });
    if (error) console.warn(error.message);
  } catch (e) { console.warn(e); }
}

function useRoom(code) {
  const [room, setRoom] = useState(() => code ? loadRoom(code) : null);
  const roomRef = useRef(room);
  useEffect(() => { roomRef.current = room; }, [room]);

  useEffect(() => {
    if (!code) return;
    let mounted = true;
    fetchRoomRemote(code).then(remote => {
      if (remote && mounted) {
        localStorage.setItem(storageKey(code), JSON.stringify(remote));
        setRoom(remote);
      }
    });

    const update = () => {
      const local = loadRoom(code);
      if (local) setRoom(local);
    };
    const onCustom = e => { if (e.detail?.code === code) setRoom(e.detail); };
    window.addEventListener('storage', update);
    window.addEventListener('wwm-room-updated', onCustom);
    let bc;
    try { bc = new BroadcastChannel(`wwm-${code}`); bc.onmessage = e => setRoom(e.data); } catch {}

    let channel;
    if (supabase) {
      channel = supabase
        .channel(`wwm-room-${code}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'quiz_rooms', filter: `code=eq.WWM-${code}` }, payload => {
          const next = payload.new?.state;
          if (next?.code === code) {
            localStorage.setItem(storageKey(code), JSON.stringify(next));
            setRoom(next);
          }
        })
        .subscribe();
    }

    return () => {
      mounted = false;
      window.removeEventListener('storage', update);
      window.removeEventListener('wwm-room-updated', onCustom);
      if (bc) bc.close();
      if (channel) supabase.removeChannel(channel);
    };
  }, [code]);

  const patch = fn => {
    const fresh = loadRoom(code) || roomRef.current || room;
    if (!fresh) return;
    const next = typeof fn === 'function' ? fn(structuredClone(fresh)) : { ...fresh, ...fn };
    saveRoom(next);
    setRoom(next);
  };
  return [room, patch];
}

function normalizeVdoUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    if (u.hostname.includes('vdo.ninja') && !u.searchParams.has('view') && u.searchParams.has('push')) {
      return `https://vdo.ninja/?view=${encodeURIComponent(u.searchParams.get('push'))}&cleanoutput&transparent&autoplay`;
    }
    return url;
  } catch { return url; }
}

function getTimerRemaining(current) {
  const duration = current?.timerDuration ?? TIMER_SECONDS;
  if (!current?.timerRunning) return typeof current?.timerRemaining === 'number' ? Math.max(0, current.timerRemaining) : duration;
  if (!current?.timerStartedAt) return duration;
  const elapsed = Math.floor((Date.now() - current.timerStartedAt) / 1000);
  return Math.max(0, duration - elapsed);
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function capitalizeFirst(text = '') {
  const value = String(text).trim();
  if (!value) return '';
  return value.charAt(0).toLocaleUpperCase('de-DE') + value.slice(1);
}

function calcRoundScores(room) {
  const base = {};
  const wrong = {};
  const correctCounts = {};
  for (const c of room.candidates) {
    const list = room.current.answers[c.id] || [];
    const correct = list.filter(a => a.status === 'correct').length;
    const incorrect = list.filter(a => a.status === 'wrong').length;
    base[c.id] = correct;
    wrong[c.id] = incorrect;
    correctCounts[c.id] = correct;
  }
  const perfect = room.candidates
    .filter(c => wrong[c.id] === 0 && (room.current.answers[c.id] || []).length > 0)
    .map(c => ({ id: c.id, correct: correctCounts[c.id] }))
    .sort((a,b) => b.correct - a.correct);
  const distinct = [...new Set(perfect.map(p => p.correct))];
  const rankBonus = [5, 3, 1];
  const autoBonus = {};
  for (const p of perfect) {
    const rankIndex = distinct.indexOf(p.correct);
    autoBonus[p.id] = rankBonus[rankIndex] || 0;
  }
  const bonus = {};
  for (const c of room.candidates) {
    bonus[c.id] = Number(room.current.manualBonus?.[c.id] ?? autoBonus[c.id] ?? 0);
  }
  const total = {};
  for (const c of room.candidates) total[c.id] = base[c.id] + bonus[c.id];
  return { base, bonus, total, wrong, correctCounts, autoBonus };
}

function App() {
  const path = window.location.pathname.split('/').filter(Boolean);
  if (path[0] === 'host' && path[1]) return <HostPage code={path[1].toUpperCase()} />;
  if (path[0] === 'player' && path[1]) return <PlayerPage code={path[1].toUpperCase()} />;
  if (path[0] === 'player-obs' && path[1] && path[2]) return <PlayerObsPage code={path[1].toUpperCase()} playerId={path[2]} />;
  if (path[0] === 'obs' && path[1]) return <ObsPage code={path[1].toUpperCase()} />;
  return <Home />;
}

function Home() {
  const [join, setJoin] = useState('');
  const recent = JSON.parse(localStorage.getItem(listKey()) || '[]');
  function startRoom() {
    let code = randomCode();
    while (loadRoom(code)) code = randomCode();
    const room = createRoom(code);
    saveRoom(room);
    window.location.href = `/host/${code}`;
  }
  return <main className="home shell">
    <section className="hero-card">
      <div className="brand"><Sparkles /> Wer weiß mehr?</div>
      <h1>10 Runden. 3 Kandidaten. Bis zu 15 Antworten.</h1>
      <p>Live-Aufzählspiel mit Host-, Kandidaten-, OBS- und Kandidaten-OBS-Ansicht.</p>
      <div className="home-actions">
        <button className="primary big" onClick={startRoom}><Plus /> Neuen Raum starten</button>
        <div className="join-box"><input placeholder="Raumcode" value={join} onChange={e => setJoin(e.target.value.toUpperCase())} /><button onClick={() => join && (window.location.href = `/player/${join}`)}>Beitreten</button></div>
      </div>
      {recent.length > 0 && <div className="recent"><span>Zuletzt:</span>{recent.map(c => <a key={c} href={`/host/${c}`}>{c}</a>)}</div>}
    </section>
  </main>;
}


function useElementStageFit(ref, baseWidth = 1920, baseHeight = 1080) {
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    function update() {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const next = Math.min(rect.width / baseWidth, rect.height / baseHeight);
      setScale(Math.max(0.1, next));
    }
    update();
    const ro = new ResizeObserver(update);
    if (ref.current) ro.observe(ref.current);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [ref, baseWidth, baseHeight]);

  return scale;
}

function HostPage({ code }) {
  const [room, patch] = useRoom(code);
  const [copyHint, setCopyHint] = useState('');
  const [draftRound, setDraftRound] = useState(createRound());
  const [editingRoundId, setEditingRoundId] = useState(null);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [roundTab, setRoundTab] = useState('saved');
  const [soundOpen, setSoundOpen] = useState(false);
  const [hostViewMode, setHostViewMode] = useState(localStorage.getItem(`wwm-host-view-${code}`) || 'fullhd');
  const previewRef = useRef(null);
  const previewScale = useElementStageFit(previewRef, 1920, 1080);
  function toggleHostViewMode() {
    const next = hostViewMode === 'fullhd' ? '4k' : 'fullhd';
    setHostViewMode(next);
    localStorage.setItem(`wwm-host-view-${code}`, next);
  }

  if (!room) return <Loading />;

  const obsUrl = `${window.location.origin}/obs/${code}`;
  const playerUrl = `${window.location.origin}/player/${code}`;

  async function copy(text, label) {
    await navigator.clipboard.writeText(text);
    setCopyHint(`${label} kopiert`);
    setTimeout(() => setCopyHint(''), 1500);
  }

  function updatePerson(kind, id, updates) {
    patch(r => {
      if (kind === 'host') r.host = { ...r.host, ...updates };
      else r.candidates = r.candidates.map(c => c.id === id ? { ...c, ...updates } : c);
      return r;
    });
  }

  function updateSoundSettings(partial) {
    patch(r => {
      const current = soundSettings(r.settings);
      r.settings = {
        ...(r.settings || {}),
        sounds: {
          ...current,
          ...partial,
          events: { ...current.events, ...(partial.events || {}) }
        }
      };
      return r;
    });
  }

  function fillTestAnswers() {
    const sample = {
      p1: ['Bisasam', 'Schiggy', 'Glumanda', 'Pikachu', 'Enton', 'Karpador', 'Lapras', 'Mewtu'],
      p2: ['Aquana', 'Garados', 'Quapsel', 'Sterndu', 'Tentacha', 'Jugong', 'Seeper', 'Lahmus', 'Kingler'],
      p3: ['Marill', 'Wailmer', 'Milotic', 'Plinfa', 'Ottaro', 'Froxy']
    };
    patch(r => {
      r.phase = 'review';
      r.current.revealed = true;
      r.current.inputLocked = true;
      r.current.timerRunning = false;
      r.current.answers = {
        p1: sample.p1.map((text, i) => ({ id: crypto.randomUUID(), text, status: i === 2 || i === 5 ? 'wrong' : 'correct' })),
        p2: sample.p2.map(text => ({ id: crypto.randomUUID(), text, status: 'correct' })),
        p3: sample.p3.map(text => ({ id: crypto.randomUUID(), text, status: 'correct' }))
      };
      r.current.manualBonus = {};
      r.current.awarded = false;
      r.current.events = pushEvent(r.current.events, 'test-answers');
      return r;
    });
  }

  function savePreparedRound() {
    patch(r => {
      if (editingRoundId) r.rounds = r.rounds.map(round => round.id === editingRoundId ? { ...draftRound, id: editingRoundId } : round);
      else r.rounds = [{ ...draftRound, id: crypto.randomUUID() }, ...r.rounds];
      return r;
    });
    setDraftRound(createRound());
    setEditingRoundId(null);
  }

  function editRound(round) {
    setEditingRoundId(round.id);
    setDraftRound({ ...round });
  }

  function deleteRound(id) {
    patch(r => ({ ...r, rounds: r.rounds.filter(round => round.id !== id) }));
  }

  function startRound(round) {
    patch(r => {
      r.phase = 'ready';
      r.activeRoundId = round.id;
      r.current = {
        title: round.title,
        task: round.task,
        answers: { p1: [], p2: [], p3: [] },
        revealed: false,
        inputLocked: true,
        awarded: false,
        manualBonus: {},
        timerDuration: TIMER_SECONDS,
        timerStartedAt: null,
        timerRunning: false,
        timerRemaining: TIMER_SECONDS,
        events: pushEvent(r.current.events, 'round-load', { roundId: round.id })
      };
      return r;
    });
  }

  function startTimer() {
    patch(r => {
      r.phase = 'running';
      r.current.inputLocked = false;
      r.current.timerDuration = TIMER_SECONDS;
      r.current.timerStartedAt = Date.now();
      r.current.timerRunning = true;
      r.current.timerRemaining = TIMER_SECONDS;
      r.current.events = pushEvent(r.current.events, 'timer-start');
      return r;
    });
  }

  function stopTimer() {
    patch(r => {
      r.current.timerRemaining = getTimerRemaining(r.current);
      r.current.timerRunning = false;
      r.current.events = pushEvent(r.current.events, 'timer-stop');
      return r;
    });
  }

  function resetTimer() {
    patch(r => {
      r.current.timerRunning = false;
      r.current.timerStartedAt = null;
      r.current.timerRemaining = TIMER_SECONDS;
      return r;
    });
  }

  function lockInput(lock = true) {
    patch(r => {
      r.current.inputLocked = lock;
      if (lock && r.current.timerRunning) {
        r.current.timerRemaining = getTimerRemaining(r.current);
        r.current.timerRunning = false;
      }
      r.current.events = pushEvent(r.current.events, lock ? 'input-lock' : 'input-unlock');
      return r;
    });
  }

  function revealAll() {
    patch(r => {
      r.phase = 'review';
      r.current.revealed = true;
      r.current.inputLocked = true;
      r.current.timerRemaining = getTimerRemaining(r.current);
      r.current.timerRunning = false;
      r.current.events = pushEvent(r.current.events, 'reveal');
      return r;
    });
  }

  function setAnswerStatus(candidateId, answerId, status) {
    patch(r => {
      r.current.answers[candidateId] = (r.current.answers[candidateId] || []).map(a => a.id === answerId ? { ...a, status } : a);
      r.current.manualBonus = {};
      r.current.events = pushEvent(r.current.events, 'grade', { candidateId, answerId, status });
      return r;
    });
  }

  function setManualBonus(candidateId, value) {
    patch(r => {
      r.current.manualBonus = { ...(r.current.manualBonus || {}), [candidateId]: Number(value) };
      return r;
    });
  }

  function awardPoints() {
    patch(r => {
      const scores = calcRoundScores(r);
      r.candidates = r.candidates.map(c => ({ ...c, points: Number(c.points || 0) + (scores.total[c.id] || 0) }));
      r.phase = 'result';
      r.current.awarded = true;
      r.current.events = pushEvent(r.current.events, 'score-award', { totals: scores.total });
      return r;
    });
  }

  function endRound() {
    patch(r => {
      r.phase = 'lobby';
      r.activeRoundId = null;
      r.current = { ...createRoom(r.code).current, inputLocked: true, events: pushEvent(r.current.events, 'round-end') };
      return r;
    });
  }

  function resetRoom() {
    if (!confirm('Spielstand wirklich zurücksetzen?')) return;
    patch(r => ({ ...createRoom(r.code), rounds: r.rounds }));
  }

  return <main className={`admin-page host-res-${hostViewMode}`}>
    <aside className="admin-sidebar">
      <h1>Wer weiß mehr?</h1>
      <div className="code-box">Raum <b>{code}</b></div>
      <button onClick={() => copy(playerUrl, 'Spieler-Link')}><Clipboard /> Spieler-Link kopieren</button>
      <button onClick={() => copy(obsUrl, 'OBS-Link')}><MonitorPlay /> OBS-Link kopieren</button>
      <button onClick={toggleHostViewMode}><Settings /> Ansicht: {hostViewMode === 'fullhd' ? 'FullHD' : '4K'}</button>
      <button onClick={() => setSoundOpen(v => !v)}><Settings /> Sound-Menü</button>
      {soundOpen && <SoundSettingsCard room={room} onChange={updateSoundSettings} />}
      {copyHint && <div className="copy-hint">{copyHint}</div>}

      <div className={`sidebar-section people-section ${peopleOpen ? 'open' : 'closed'}`}>
        <button className="section-toggle" onClick={() => setPeopleOpen(v => !v)}><Users /> Personen/Kameras {peopleOpen ? 'zuklappen' : 'aufklappen'}</button>
        {peopleOpen && <div className="people-editor-list">
          <PersonEditor label="Host" person={room.host} isHost onChange={u => updatePerson('host', 'host', u)} />
          {room.candidates.map(c => <PersonEditor key={c.id} label={`Kandidat ${c.slot}`} person={c} onChange={u => updatePerson('candidate', c.id, u)} />)}
        </div>}
      </div>
      <button className="danger" onClick={resetRoom}><RotateCcw /> Reset</button>
    </aside>

    <section className="host-main">
      <div className="host-preview" ref={previewRef} style={{ '--preview-scale': previewScale }}>
        <ShowLayout room={room} mode="host" onGrade={setAnswerStatus} onBonus={setManualBonus} />
      </div>
      <div className="host-controls">
        <section className="control-card round-tabs-card">
          <div className="round-tabs">
            <button className={roundTab === 'saved' ? 'active' : ''} onClick={() => setRoundTab('saved')}>Gespeicherte Runden</button>
            <button className={roundTab === 'prepare' ? 'active' : ''} onClick={() => setRoundTab('prepare')}>Runde vorbereiten</button>
          </div>

          {roundTab === 'prepare' && <div className="round-tab-content">
            <input placeholder="Rundentitel" value={draftRound.title} onChange={e => setDraftRound({ ...draftRound, title: e.target.value })} />
            <textarea placeholder="Aufgabe" value={draftRound.task} onChange={e => setDraftRound({ ...draftRound, task: e.target.value })} />
            <button className="primary" onClick={savePreparedRound}><Save /> {editingRoundId ? 'Änderung speichern' : 'Runde speichern'}</button>
            {editingRoundId && <button onClick={() => { setEditingRoundId(null); setDraftRound(createRound()); }}>Abbrechen</button>}
          </div>}

          {roundTab === 'saved' && <div className="round-tab-content">
            <div className="round-list">{room.rounds.map((round, index) => <div key={round.id} className={room.activeRoundId === round.id ? 'round-row active' : 'round-row'}>
              <b>{index + 1}. {round.title}</b>
              <span>{round.task}</span>
              <div><button onClick={() => startRound(round)}>Starten</button><button onClick={() => { editRound(round); setRoundTab('prepare'); }}>Bearbeiten</button><button onClick={() => deleteRound(round.id)}><Trash2 size={14}/></button></div>
            </div>)}</div>
          </div>}
        </section>

        <section className="control-card live-card">
          <h2>Live-Steuerung</h2>
          <div className="control-grid">
            <button className="primary" onClick={startTimer}>Timer starten</button>
            <button onClick={stopTimer}>Timer stoppen</button>
            <button onClick={resetTimer}>Timer 2:00 setzen</button>
            <button className={room.current.inputLocked ? "state-on" : ""} onClick={() => lockInput(true)}><Lock /> Eingabe sperren</button>
            <button className={!room.current.inputLocked ? "state-on" : ""} onClick={() => lockInput(false)}>Eingabe freigeben</button>
            <button className={room.current.revealed ? "state-on" : ""} onClick={revealAll}><Eye /> Allen zeigen</button>
            <button onClick={fillTestAnswers}>Testantworten</button>
            <button className="primary" disabled={room.current.awarded} onClick={awardPoints}>Punkte zuteilen</button>
            <button className={!room.activeRoundId && room.phase === "lobby" ? "state-on" : ""} onClick={endRound}>Runde beenden</button>
          </div>
        </section>
      </div>
    </section>
  </main>;
}


function SoundSettingsCard({ room, onChange }) {
  const settings = soundSettings(room.settings);
  const setEvent = (key, value) => onChange({ events: { [key]: value } });
  return <div className="sound-settings-card">
    <label className="toggle-row"><input type="checkbox" checked={settings.sounds !== false} onChange={e => onChange({ sounds: e.target.checked })} /> Sounds aktiv</label>
    <label className="range-row"><span>Lautstärke <b>{volumePercent(settings.volume, 55)}%</b></span><input type="range" min="0" max="200" step="2" value={volumePercent(settings.volume, 55)} onChange={e => onChange({ volume: Number(e.target.value) })} /></label>
    <div className="sound-toggle-grid">
      <label><input type="checkbox" checked={settings.events.correct} onChange={e => setEvent('correct', e.target.checked)} /> Haken</label>
      <label><input type="checkbox" checked={settings.events.wrong} onChange={e => setEvent('wrong', e.target.checked)} /> X</label>
      <label><input type="checkbox" checked={settings.events.scoreAward} onChange={e => setEvent('scoreAward', e.target.checked)} /> Punkte</label>
    </div>
    <div className="sound-buttons"><button onClick={() => playUiSound('correct', settings.volume)}>Haken testen</button><button onClick={() => playUiSound('wrong', settings.volume)}>X testen</button><button onClick={() => playUiSound('score-award', settings.volume)}>Punkte testen</button></div>
  </div>;
}

function PersonEditor({ label, person, onChange, isHost }) {
  return <div className="person-editor">
    <div className="editor-head"><span>{isHost ? <Crown size={16}/> : <Users size={16}/>} {label}</span><span className={person.connected ? 'online' : 'offline'}>{person.connected ? 'online' : 'slot'}</span></div>
    <input placeholder="Name" value={person.name} onChange={e => onChange({ name: e.target.value })} />
    {!isHost && <input type="number" placeholder="Punkte" value={person.points} onChange={e => onChange({ points: Number(e.target.value) })} />}
    <input placeholder="VDO.Ninja View-Link" value={person.vdoUrl} onChange={e => onChange({ vdoUrl: e.target.value })} />
    <ImageInput label="Icon" value={person.icon} onChange={icon => onChange({ icon })} />
  </div>;
}

function ImageInput({ label, value, onChange }) {
  const ref = useRef(null);
  async function handle(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onChange(reader.result);
    reader.readAsDataURL(file);
  }
  return <div className="image-input"><button type="button" onClick={() => ref.current.click()}><Upload size={14}/> {label}</button><input ref={ref} hidden type="file" accept="image/*" onChange={e => handle(e.target.files[0])} />{value && <img src={value}/>}</div>;
}


function useStageFit(baseWidth = 1920, baseHeight = 1080) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    function update() {
      const width = window.innerWidth || baseWidth;
      const height = window.innerHeight || baseHeight;
      // A tiny safety margin avoids 1-2px browser rounding scroll/cutoff.
      const next = Math.min(width / baseWidth, height / baseHeight) * 0.995;
      setScale(Math.max(0.1, next));
    }
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [baseWidth, baseHeight]);

  return scale;
}

function PlayerPage({ code }) {
  const [room, patch] = useRoom(code);
  const [name, setName] = useState(localStorage.getItem(`wwm-name-${code}`) || '');
  const [playerId, setPlayerId] = useState(localStorage.getItem(`wwm-player-${code}`) || '');
  const [entry, setEntry] = useState('');
  const [viewMode, setViewMode] = useState(localStorage.getItem(`wwm-view-${code}`) || 'fullhd');
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const stageScale = useStageFit(viewMode === '4k' ? 3840 : 1920, viewMode === '4k' ? 2160 : 1080);
  if (!room) return <main className="shell"><div className="panel"><h1>Raum nicht gefunden</h1><a href="/">Zur Startseite</a></div></main>;
  const me = room.candidates.find(c => c.id === playerId);

  function join() {
    patch(r => {
      let slot = r.candidates.find(c => c.id === playerId) || r.candidates.find(c => !c.name || c.name === name) || r.candidates.find(c => !c.connected);
      if (!slot) return r;
      const id = slot.id;
      r.candidates = r.candidates.map(c => c.id === id ? { ...c, name, connected: true } : c);
      localStorage.setItem(`wwm-player-${code}`, id);
      localStorage.setItem(`wwm-name-${code}`, name);
      setPlayerId(id);
      return r;
    });
  }

  function submitAnswer() {
    const text = capitalizeFirst(entry);
    if (!text || !me || room.current.inputLocked) return;
    patch(r => {
      const list = r.current.answers[playerId] || [];
      if (list.length >= MAX_ANSWERS) return r;
      r.current.answers[playerId] = [...list, { id: crypto.randomUUID(), text, status: 'pending' }];
      r.current.events = pushEvent(r.current.events, 'answer-submit', { playerId });
      return r;
    });
    setEntry('');
  }

  function updateAnswer(answerId, text) {
    patch(r => {
      r.current.answers[playerId] = (r.current.answers[playerId] || []).map(a => a.id === answerId ? { ...a, text: capitalizeFirst(text) } : a);
      return r;
    });
  }

  function deleteAnswer(answerId) {
    patch(r => {
      r.current.answers[playerId] = (r.current.answers[playerId] || []).filter(a => a.id !== answerId);
      return r;
    });
  }

  function toggleViewMode() {
    const next = viewMode === 'fullhd' ? '4k' : 'fullhd';
    setViewMode(next);
    localStorage.setItem(`wwm-view-${code}`, next);
  }

  async function copyObsLink() {
    const url = `${window.location.origin}/player-obs/${code}/${playerId}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1300);
  }

  if (!me) return <main className="join-screen shell"><section className="hero-card small-card"><h1>Raum {code}</h1><p>Wähle deinen Namen. Es gibt exakt 3 Kandidatenplätze.</p><input placeholder="Dein Name" value={name} onChange={e => setName(e.target.value)} /><button className="primary big" disabled={!name} onClick={join}>Beitreten / Reconnect</button></section></main>;

  return <div className={`player-page player-res-${viewMode}`} style={{ '--stage-scale': stageScale }}>
    <ShowLayout room={room} mode="player" activePlayerId={playerId} entry={entry} setEntry={setEntry} onSubmitAnswer={submitAnswer} onUpdateAnswer={updateAnswer} onDeleteAnswer={deleteAnswer} />
    <div className="player-menu-wrap">
      <button className="player-settings" onClick={() => setMenuOpen(v => !v)}><Settings size={20}/></button>
      {menuOpen && <div className="player-popover">
        <button onClick={toggleViewMode}>Ansicht: {viewMode === 'fullhd' ? 'FullHD' : '4K'}</button>
        <button onClick={copyObsLink}>{copied ? 'OBS-Link kopiert!' : 'OBS-Link kopieren'}</button>
      </div>}
    </div>
  </div>;
}

function PlayerObsPage({ code, playerId }) {
  const [room] = useRoom(code);
  const [viewMode] = useState(new URLSearchParams(window.location.search).get('view') || 'fullhd');
  const stageScale = useStageFit(viewMode === '4k' ? 3840 : 1920, viewMode === '4k' ? 2160 : 1080);
  function toggleHostViewMode() {
    const next = hostViewMode === 'fullhd' ? '4k' : 'fullhd';
    setHostViewMode(next);
    localStorage.setItem(`wwm-host-view-${code}`, next);
  }

  if (!room) return <Loading />;
  return <div className={`player-page player-obs-page player-res-${viewMode}`} style={{ '--stage-scale': stageScale }}>
    <ShowLayout room={room} mode="player-obs" activePlayerId={playerId} />
  </div>;
}

function ObsPage({ code }) {
  const [room] = useRoom(code);
  function toggleHostViewMode() {
    const next = hostViewMode === 'fullhd' ? '4k' : 'fullhd';
    setHostViewMode(next);
    localStorage.setItem(`wwm-host-view-${code}`, next);
  }

  if (!room) return <Loading />;
  return <ShowLayout room={room} mode="obs" />;
}


function useScoreEffects(room) {
  const [effects, setEffects] = useState({});
  const lastScoreEventId = useRef(null);

  useEffect(() => {
    const latestScore = [...(room.current.events || [])].reverse().find(e => e.type === 'score-award');
    if (!latestScore || latestScore.id === lastScoreEventId.current) return;

    lastScoreEventId.current = latestScore.id;
    const totals = latestScore.payload?.totals || {};
    const next = {};
    for (const [candidateId, amount] of Object.entries(totals)) {
      const n = Number(amount || 0);
      if (n > 0) next[candidateId] = { amount: n, eventId: latestScore.id };
    }

    setEffects(next);
    const timer = setTimeout(() => setEffects(current => {
      const stillCurrent = Object.values(current).some(e => e.eventId === latestScore.id);
      return stillCurrent ? {} : current;
    }), 2200);

    return () => clearTimeout(timer);
  }, [room.current.events]);

  return effects;
}

function ShowLayout({ room, mode, activePlayerId, entry, setEntry, onSubmitAnswer, onUpdateAnswer, onDeleteAnswer, onGrade, onBonus }) {
  const candidates = room.candidates;
  const scoreEffects = useScoreEffects(room);
  const scores = calcRoundScores(room);
  const canSeeAll = mode === 'host' || mode === 'obs' || room.current.revealed;
  const playerSeesAll = (mode === 'player' || mode === 'player-obs') && room.current.revealed;
  const currentListForPlayer = activePlayerId ? (room.current.answers[activePlayerId] || []) : [];
  const currentPlayer = activePlayerId ? candidates.find(c => c.id === activePlayerId) : null;

  return <div className={`show-layout ${mode} ${playerSeesAll ? 'revealed-all' : ''}`}>
    <SoundEngine room={room} />
    <div className="show-bg" />
    <div className="top-row">
      <CamCard person={{ ...room.host, name: room.host.name || 'Host', isHost: true }} />
      {candidates.map(c => <CamCard key={c.id} person={c} scoreEffect={scoreEffects[c.id]} />)}
    </div>

    <section className="task-timer-panel">
      <div className="task-box">
        <div className="mini-title">Aufgabe</div>
        <div className="task-text">{room.current.task || 'Warte auf die nächste Aufgabe…'}</div>
      </div>
      <TimerDisplay room={room} />
    </section>

    <section className="answers-area">
      {(mode === 'player' || mode === 'player-obs') && !playerSeesAll ? <CandidateAnswerColumn
        candidate={currentPlayer}
        list={currentListForPlayer}
        mode={mode}
        inputLocked={room.current.inputLocked}
        revealed={room.current.revealed}
        entry={entry}
        setEntry={setEntry}
        onSubmitAnswer={onSubmitAnswer}
        onUpdateAnswer={onUpdateAnswer}
        onDeleteAnswer={onDeleteAnswer}
        scores={scores}
      /> : candidates.map(c => <CandidateAnswerColumn
        key={c.id}
        candidate={c}
        list={room.current.answers[c.id] || []}
        mode={mode}
        inputLocked={room.current.inputLocked}
        revealed={canSeeAll}
        onGrade={onGrade}
        onBonus={onBonus}
        scores={scores}
      />)}
    </section>
  </div>;
}

function CamCard({ person, scoreEffect }) {
  const url = normalizeVdoUrl(person.vdoUrl);
  const awardAmount = Number(scoreEffect?.amount || 0);
  const scoreKey = scoreEffect?.eventId || 'idle';
  return <div className={`cam-card ${person.isHost ? 'host' : ''} ${awardAmount ? 'score-hit' : ''}`} data-score-event={scoreKey}>
    <div className="cam-frame">{url ? <iframe src={url} allow="camera;microphone;autoplay;fullscreen;display-capture" /> : <div className="cam-placeholder"><Camera/><span>{person.isHost ? 'HOST CAM' : 'CAM'}</span></div>}</div>
    <div className="nameplate">
      {!person.isHost && <PlayerIcon person={person}/>}
      {person.isHost && <Crown size={18}/>}
      <span className="name-text">{person.name || (person.isHost ? 'Host' : `Kandidat ${person.slot}`)}</span>
      {!person.isHost && <b className="score-badge" key={`score-${scoreKey}`}>{person.points || 0} P</b>}
      {awardAmount > 0 && <em className="score-pop" key={`pop-${scoreKey}`}>+{awardAmount}</em>}
    </div>
  </div>;
}

function PlayerIcon({ person }) {
  return <span className="player-icon" style={{ borderColor: person.color }}>{person.icon ? <img src={person.icon}/> : <b>{(person.name || '?').slice(0,1).toUpperCase()}</b>}</span>;
}


function SoundEngine({ room }) {
  const lastEventId = useRef(room.current.events?.at(-1)?.id || null);

  useEffect(() => {
    const latest = room.current.events?.at(-1);
    if (!latest || latest.id === lastEventId.current) return;
    lastEventId.current = latest.id;

    const settings = soundSettings(room.settings);
    if (settings.sounds === false) return;

    if (latest.type === 'grade') {
      const key = latest.payload?.status === 'correct' ? 'correct' : 'wrong';
      if (settings.events[key]) playUiSound(key, settings.volume);
    }
    if (latest.type === 'score-award') {
      if (settings.events.scoreAward) playUiSound('score-award', settings.volume);
    }
  }, [room.current.events]);

  return null;
}

let audioContext;
function getAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioContext) audioContext = new Ctx();
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  return audioContext;
}

function playUiSound(type, volume = 55) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const presets = {
    correct: [[660, 0, .07], [880, .08, .09], [1175, .17, .12]],
    wrong: [[220, 0, .12], [150, .13, .16]],
    'score-award': [[740, 0, .08], [988, .09, .1], [1318, .20, .16]]
  };
  const notes = presets[type] || presets.correct;
  const v = volumeToGain(volume, 55);
  const now = ctx.currentTime;

  for (const [freq, offset, dur] of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type === 'wrong' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.0001, now + offset);
    gain.gain.exponentialRampToValueAtTime((type === 'wrong' ? 0.055 : 0.07) * v, now + offset + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.03);
  }
}

function TimerDisplay({ room }) {
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force(x => x + 1), 250);
    return () => clearInterval(id);
  }, []);
  const remaining = getTimerRemaining(room.current);
  const progress = remaining / (room.current.timerDuration || TIMER_SECONDS);
  return <div className={`timer-display ${remaining <= 10 ? 'urgent' : ''}`}>
    <div className="timer-ring" style={{ '--progress': `${Math.max(0, Math.min(1, progress))*360}deg` }}><Timer/><span>{formatTime(remaining)}</span></div>
    <div className="timer-label">{room.current.inputLocked ? 'Eingabe gesperrt' : 'Antwortzeit läuft'}</div>
  </div>;
}

function CandidateAnswerColumn({ candidate, list, mode, inputLocked, revealed, entry, setEntry, onSubmitAnswer, onUpdateAnswer, onDeleteAnswer, onGrade, onBonus, scores }) {
  const entryInputRef = useRef(null);
  if (!candidate) return <div className="answer-column empty">Kein Kandidat</div>;
  const editable = mode === 'player' && !inputLocked && !revealed;
  useEffect(() => {
    if (editable && entryInputRef.current) {
      entryInputRef.current.focus();
    }
  }, [editable, candidate?.id]);
  const canGrade = mode === 'host' && revealed;
  const base = scores.base[candidate.id] || 0;
  const bonus = scores.bonus[candidate.id] || 0;
  const total = scores.total[candidate.id] || 0;
  return <div className={`answer-column ${revealed ? 'revealed' : ''}`}>
    <ol className="answer-list">
      {Array.from({ length: MAX_ANSWERS }).map((_, i) => {
        const a = list[i];
        if (!a) return <li key={i} className="empty-slot"><span>{i+1}.</span><em>—</em></li>;
        return <li key={a.id} className={`answer-item ${a.status}`}>
          <span className="answer-index">{i+1}.</span>
          {editable ? <input value={a.text} onChange={e => onUpdateAnswer?.(a.id, e.target.value)} /> : <p>{a.text}</p>}
          {editable && <button className="icon-btn" onClick={() => onDeleteAnswer?.(a.id)}><Trash2 size={14}/></button>}
          {canGrade && <div className="grade-buttons"><button className={a.status === 'correct' ? 'active correct' : ''} onClick={() => onGrade(candidate.id, a.id, 'correct')}><Check size={16}/></button><button className={a.status === 'wrong' ? 'active wrong' : ''} onClick={() => onGrade(candidate.id, a.id, 'wrong')}><X size={16}/></button></div>}
          {revealed && mode !== 'host' && a.status !== 'pending' && <span className={`status-token ${a.status}`}>{a.status === 'correct' ? <Check size={16}/> : <X size={16}/>}</span>}
        </li>;
      })}
    </ol>
    {editable && <form className="entry-box" onSubmit={e => { e.preventDefault(); onSubmitAnswer?.(); }}>
      <input ref={entryInputRef} value={entry} disabled={list.length >= MAX_ANSWERS} onChange={e => setEntry?.(e.target.value)} placeholder={list.length >= MAX_ANSWERS ? 'Maximal 15 Antworten erreicht' : 'Antwort eingeben und Enter drücken'} />
      <button disabled={!entry?.trim() || list.length >= MAX_ANSWERS}>Senden</button>
    </form>}
    {revealed && <div className="score-summary">
      <span>Richtig: <b>+{base}</b></span>
      <span>Bonus: {mode === 'host' ? <input type="number" value={bonus} onChange={e => onBonus?.(candidate.id, e.target.value)} /> : <b>+{bonus}</b>}</span>
      <strong>Gesamt: +{total}</strong>
    </div>}
  </div>;
}

function Loading() {
  return <main className="shell"><div className="panel"><h1>Lade…</h1></div></main>;
}

createRoot(document.getElementById('root')).render(<App />);
