import { useEffect, useState, useRef, useCallback } from 'react'
import Head from 'next/head'
import { pageTitle } from '../../lib/brand'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { supabase } from '../../lib/supabase'
import PlayerLayout from '../../components/layout/PlayerLayout'
import MoneyDisplay from '../../components/ui/MoneyDisplay'
import StatusBadge from '../../components/ui/StatusBadge'
import { getMyPendingCounts, getMyGameAccounts, getMyLoadCounts } from '../../lib/wallet'
import { gameLogoFor } from '../../lib/gameCatalog'

// ─── WHEEL OF FORTUNE ─────────────────────────────────────────────────────────
// House-favoured wheel: multipliers sum to 9.0 across 10 equal segments →
// 90% RTP (10% house edge). Order MUST match v_mults in the spin_wheel RPC,
// since the server returns a segment index that this array renders.
const SEGMENTS = [
  { label: '0.2×', multiplier: 0.2, color: '#1e3a5f' },
  { label: '3×',   multiplier: 3,   color: '#7c2d12' },
  { label: '0.5×', multiplier: 0.5, color: '#14532d' },
  { label: '1×',   multiplier: 1,   color: '#4c1d95' },
  { label: '0.8×', multiplier: 0.8, color: '#1e3a5f' },
  { label: '0.4×', multiplier: 0.4, color: '#7c2d12' },
  { label: '1.5×', multiplier: 1.5, color: '#14532d' },
  { label: '0.3×', multiplier: 0.3, color: '#4c1d95' },
  { label: '0.6×', multiplier: 0.6, color: '#1e3a5f' },
  { label: '0.7×', multiplier: 0.7, color: '#7c2d12' },
]
const SEG_ANGLE = (Math.PI * 2) / SEGMENTS.length

// Free daily spin — fixed dollar prizes. The SERVER decides the amount and the
// real odds ($2 most common, then $3/$4, then $1/$5); this layout just gives
// the wheel ten faces to land one of those amounts on. Winnings go to Bonus.
const FREE_SEGMENTS = [
  { label: '$2', dollars: 2, multiplier: 2 },
  { label: '$4', dollars: 4, multiplier: 2 },
  { label: '$2', dollars: 2, multiplier: 2 },
  { label: '$3', dollars: 3, multiplier: 2 },
  { label: '$1', dollars: 1, multiplier: 2 },
  { label: '$2', dollars: 2, multiplier: 2 },
  { label: '$5', dollars: 5, multiplier: 2 },
  { label: '$3', dollars: 3, multiplier: 2 },
  { label: '$2', dollars: 2, multiplier: 2 },
  { label: '$4', dollars: 4, multiplier: 2 },
]

// ─── LOOK & FEEL (design only) ────────────────────────────────────────────────
const PANEL = { background: 'linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.018))', border: '1px solid rgba(239,68,68,.13)', boxShadow: '0 14px 36px rgba(0,0,0,.28), inset 0 1px 0 rgba(255,255,255,.05)' }
const LABEL = { fontSize: 11, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(239,68,68,.78)' }
const TILE_TINTS = [['#1f9d7a', '#0f3b4a'], ['#2b5fd9', '#13264f'], ['#7a3fe0', '#2a1450'], ['#12b8d6', '#0c3350'], ['#2b6fe0', '#14285a'], ['#1fa77f', '#0c3a3f']]
const I_PATHS = {
  plus: 'M12 5v14M5 12h14', gamepad: 'M6 12h4M8 10v4M15 13h.01M18 11h.01M7 7h10a4 4 0 014 4v2a4 4 0 01-4 4l-2-2H9l-2 2a4 4 0 01-4-4v-2a4 4 0 014-4z',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4zM17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3', out: 'M7 17L17 7M9 7h8v8',
  wallet: 'M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7zm0 0V6a2 2 0 012-2h11M16 13.5h.01', gift: 'M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H8.5a2.5 2.5 0 110-5C11 2 12 7 12 7zM12 7h3.5a2.5 2.5 0 100-5C13 2 12 7 12 7z',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', arrow: 'M5 12h14M13 6l6 6-6 6', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', spin: 'M21 12a9 9 0 11-3-6.7M21 4v5h-5',
  star: 'M12 3l2.7 6.1 6.6.6-5 4.4 1.5 6.5L12 17.8 6.7 21.1l1.5-6.5-5-4.4 6.6-.6z',
  check: 'M5 13l4 4L19 7', zap: 'M13 2L4 14h7l-1 8 9-12h-7z', play: 'M8 5v14l11-7z',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 2 18a2 2 0 001.7 3h16.6a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  money: 'M2 7h20v10H2zM12 9a3 3 0 100 6 3 3 0 100-6zM5 10h.01M19 14h.01',
  dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M9 15h.01M15 9h.01M12 12h.01',
  clover: 'M12 5A3 3 0 1 1 12 11A3 3 0 1 1 12 5ZM12 13A3 3 0 1 1 12 19A3 3 0 1 1 12 13ZM8 9A3 3 0 1 1 8 15A3 3 0 1 1 8 9ZM16 9A3 3 0 1 1 16 15A3 3 0 1 1 16 9ZM12 12v8',
}
function I({ name, size = 18, stroke = 1.8 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }} aria-hidden="true"><path d={I_PATHS[name] || I_PATHS.list} /></svg>
}

// Colours of the wheel. (To make it gold instead of teal, change `accent`, `ring`, `hub` and `glow`.)
const TWO_PI = Math.PI * 2
const WHEEL = {
  accent: '#e8c874', glow: 'rgba(232,200,116,',
  ring: ['#7f1d1d', '#2a0a0a', '#b91c1c'],
  dial: ['#2a1414', '#120707'],
  hub: ['#f3d998', '#b8863a', '#5a3410'],
}
const ICO = {
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4zM17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3',
  gem: 'M6 3h12l4 6-10 12L2 9l4-6zM2 9h20M9 3l3 6 3-6M12 21L9 9M12 21l3-12',
  coin: 'M12 21a9 9 0 100-18 9 9 0 000 18zM14.5 9.5c-.5-1-1.4-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1.1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1.1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5',
  gift: 'M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H8.5a2.5 2.5 0 110-5C11 2 12 7 12 7zM12 7h3.5a2.5 2.5 0 100-5C13 2 12 7 12 7z',
  bag: 'M9 3h6l-1.2 3h-3.6L9 3zM8.6 6C5.2 9 4 12 4 15a5 5 0 005 5h6a5 5 0 005-5c0-3-1.2-6-4.6-9M12 11v7M14 12.6c-.4-.8-1.1-1.1-2-1.1s-1.8.5-1.8 1.4 1 1.3 1.8 1.5 1.8.6 1.8 1.5-.9 1.4-1.8 1.4-1.7-.4-2-1.2',
}
const SEG_ICON = [['trophy', '#f5c451'], ['gem', '#f59e42'], ['coin', '#a78bfa'], ['gift', '#e8c874'], ['bag', '#f59e42'], ['gem', '#f0b45a'], ['coin', '#4ade80'], ['bag', '#a78bfa'], ['gift', '#e8c874'], ['coin', '#ef4444']]
const polar = (R, th) => [200 + R * Math.sin(th), 200 - R * Math.cos(th)]
const WEDGE = (() => {
  const w = SEG_ANGLE * 0.84, Ro = 152, Ri = 57
  const [x1, y1] = polar(Ro, -w / 2), [x2, y2] = polar(Ro, w / 2), [x3, y3] = polar(Ri, w / 2), [x4, y4] = polar(Ri, -w / 2)
  return `M${x1} ${y1}A${Ro} ${Ro} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${Ri} ${Ri} 0 0 0 ${x4} ${y4}Z`
})()

function SpinnerWheel({ spinning, finalAngle, onDone, onSpin, disabled, segments = SEGMENTS }) {
  const gRef = useRef(null)
  const pRef = useRef(null)
  const rafRef = useRef(0)
  const rotRef = useRef(0)
  const [winIdx, setWinIdx] = useState(-1)
  const segs = segments
  const N = segs.length

  const setRot = (a) => { if (gRef.current) gRef.current.setAttribute('transform', `rotate(${(a * 180) / Math.PI} 200 200)`) }
  const setPtr = (d) => { if (pRef.current) pRef.current.setAttribute('transform', `rotate(${d} 200 8)`) }

  useEffect(() => {
    if (!spinning) return
    setWinIdx(-1)
    const cur = rotRef.current
    // end exactly on `finalAngle`, after at least 8 full turns (so the wheel always matches the result shown)
    const target = cur + TWO_PI * 8 + ((((finalAngle - cur) % TWO_PI) + TWO_PI) % TWO_PI)
    const reduce = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const DURATION = reduce ? 250 : 4400
    let start = null, lastSeg = Math.floor(cur / SEG_ANGLE), kick = 0

    const finish = () => {
      rotRef.current = target; setRot(target); setPtr(0)
      setWinIdx(((Math.round(-finalAngle / SEG_ANGLE - 0.5) % N) + N) % N)
      onDone && onDone()
    }
    function frame(ts) {
      if (start === null) start = ts
      const t = Math.min((ts - start) / DURATION, 1)
      const a = cur + (target - cur) * (1 - Math.pow(1 - t, 4))   // smooth slow-down
      setRot(a)
      const seg = Math.floor(a / SEG_ANGLE)
      if (seg !== lastSeg) { kick = -16; lastSeg = seg }           // pointer flicks as each wedge passes
      kick *= 0.84; setPtr(kick)
      if (t < 1) rafRef.current = requestAnimationFrame(frame); else finish()
    }
    rafRef.current = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafRef.current)
  }, [spinning, finalAngle, onDone])

  const canSpin = !spinning && !disabled && !!onSpin
  const press = () => { if (canSpin) onSpin() }

  return (
    <div className="fw" style={{ position: 'relative', width: 'min(380px, 84vw)', margin: '0 auto' }}>
      <svg viewBox="0 -24 400 426" width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label="The Golden Wheel">
        <defs>
          <linearGradient id="fwRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={WHEEL.ring[0]} /><stop offset=".5" stopColor={WHEEL.ring[1]} /><stop offset="1" stopColor={WHEEL.ring[2]} /></linearGradient>
          <radialGradient id="fwDial" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor={WHEEL.dial[0]} /><stop offset="1" stopColor={WHEEL.dial[1]} /></radialGradient>
          <linearGradient id="fwWedge" gradientUnits="userSpaceOnUse" x1="0" y1="48" x2="0" y2="144"><stop offset="0" stopColor="#3a1414" /><stop offset="1" stopColor="#160808" /></linearGradient>
          <linearGradient id="fwWin" gradientUnits="userSpaceOnUse" x1="0" y1="48" x2="0" y2="144"><stop offset="0" stopColor="#f3d998" /><stop offset="1" stopColor="#b8863a" /></linearGradient>
          <radialGradient id="fwHub" cx="50%" cy="30%" r="80%"><stop offset="0" stopColor={WHEEL.hub[0]} /><stop offset=".55" stopColor={WHEEL.hub[1]} /><stop offset="1" stopColor={WHEEL.hub[2]} /></radialGradient>
          <linearGradient id="fwPtr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3d998" /><stop offset="1" stopColor="#9a6a24" /></linearGradient>
        </defs>

        {/* ring */}
        <circle cx="200" cy="200" r="196" fill="url(#fwRing)" />
        <circle cx="200" cy="200" r="195" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="1.5" />
        <circle cx="200" cy="200" r="168" fill="none" stroke="rgba(232,200,116,.28)" strokeWidth="1.5" />
        {Array.from({ length: 28 }, (_, i) => { const [x, y] = polar(180, (i / 28) * TWO_PI); return <circle key={i} className={`fw-l${spinning ? ' fast' : ''}`} cx={x} cy={y} r="2.7" style={{ '--i': i }} /> })}
        <circle cx="200" cy="200" r="163" fill="#160808" stroke="rgba(232,200,116,.22)" strokeWidth="2" />
        <circle cx="200" cy="200" r="158" fill="url(#fwDial)" />

        {/* spinning part */}
        <g ref={gRef} transform="rotate(0 200 200)">
          {segs.map((seg, i) => {
            const [ic, col] = SEG_ICON[i % SEG_ICON.length]
            const win = winIdx === i
            return (
              <g key={i} transform={`rotate(${((i + 0.5) * SEG_ANGLE * 180) / Math.PI} 200 200)`}>
                <path d={WEDGE} className={win ? 'fw-win' : ''} fill={win ? 'url(#fwWin)' : 'url(#fwWedge)'} stroke={win ? 'rgba(255,255,255,.6)' : 'rgba(232,200,116,.24)'} strokeWidth="1.3" strokeLinejoin="round" />
                <g transform="translate(187 66) scale(1.08)" fill="none" stroke={col} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={ICO[ic]} /></g>
                <text x="200" y="113" textAnchor="middle" className="fw-t">{seg.label}</text>
              </g>
            )
          })}
        </g>

        {/* centre button */}
        <g className={`fw-hub${canSpin ? ' on' : ''}`} onClick={press} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press() } }} role="button" tabIndex={canSpin ? 0 : -1} aria-label="Spin the wheel" aria-disabled={!canSpin}>
          <circle cx="200" cy="200" r="60" fill="#160808" />
          <circle className="fw-hubc" cx="200" cy="200" r="53" fill="url(#fwHub)" stroke="rgba(255,255,255,.28)" strokeWidth="2.5" />
          <ellipse cx="200" cy="178" rx="34" ry="15" fill="rgba(255,255,255,.14)" />
          <text x="200" y="205" textAnchor="middle" className="fw-hubt">{spinning ? 'Please Stay' : 'Spin Now!'}</text>
        </g>

        {/* pointer */}
        <g ref={pRef} transform="rotate(0 200 8)">
          <path d="M191 22L200 66L209 22Z" fill="url(#fwPtr)" />
          <circle cx="200" cy="8" r="23" fill="url(#fwPtr)" stroke="rgba(255,255,255,.22)" strokeWidth="2" />
          <circle cx="200" cy="8" r="11.5" fill="#160808" stroke="rgba(232,200,116,.55)" strokeWidth="1.5" />
        </g>
      </svg>
      <style>{`
        .fw svg{filter:drop-shadow(0 0 24px ${WHEEL.glow}.30));animation:fwGlow 3.2s ease-in-out infinite alternate}
        @keyframes fwGlow{from{filter:drop-shadow(0 0 16px ${WHEEL.glow}.20))}to{filter:drop-shadow(0 0 36px ${WHEEL.glow}.46))}}
        .fw-l{fill:${WHEEL.accent};opacity:.3;animation:fwBlink 2.6s ease-in-out infinite;animation-delay:calc(var(--i)*-.093s)}
        .fw-l.fast{animation-duration:.5s;animation-delay:calc(var(--i)*-.018s)}
        @keyframes fwBlink{0%,100%{opacity:.22}50%{opacity:1}}
        .fw-t{fill:#fff;font:800 15px Outfit,sans-serif;letter-spacing:.04em;paint-order:stroke;stroke:rgba(0,0,0,.4);stroke-width:2.4px;stroke-linejoin:round}
        .fw-win{animation:fwWin .8s ease-in-out infinite alternate}
        @keyframes fwWin{from{filter:brightness(1)}to{filter:brightness(1.55)}}
        .fw-hubt{fill:#fff;font:800 15px Outfit,sans-serif;paint-order:stroke;stroke:rgba(0,0,0,.35);stroke-width:2px}
        .fw-hub{outline:none}.fw-hub.on{cursor:pointer}
        .fw-hub.on:hover .fw-hubc{filter:brightness(1.18)}.fw-hub.on:focus-visible .fw-hubc{stroke:#fff}
        @media(prefers-reduced-motion:reduce){.fw svg,.fw-l,.fw-win{animation:none}}
      `}</style>
    </div>
  )
}

function WheelSection({ wallet, onBalanceChange }) {
  const [betCents, setBetCents]     = useState(500)   // $5
  const [bucket, setBucket]         = useState('cash')
  const [spinning, setSpinning]     = useState(false)
  const [starting, setStarting]     = useState(false)  // waiting on the server result
  const [finalAngle, setFinalAngle] = useState(0)
  const [result, setResult]         = useState(null)   // { seg, winCents, free }
  const [history, setHistory]       = useState([])
  const [err, setErr]               = useState('')
  const [free, setFree]             = useState(null)   // free-spin status from the server
  const [mode, setMode]             = useState('cash') // 'cash' | 'free'
  const [, setTick]                 = useState(0)       // re-render for the cooldown clock
  const doneRef = useRef(false)

  const balance = wallet ? (bucket === 'cash' ? wallet.cash_balance_cents : wallet.bonus_balance_cents) : 0

  // The server owns free-spin eligibility (3-day window from signup or last
  // deposit, one spin per 24h). We only read the status to shape the UI.
  async function loadFree() {
    const { data } = await supabase.rpc('get_free_spin_status')
    if (data) setFree(data)
    return data
  }
  useEffect(() => { loadFree().then(d => { if (d?.window_active) setMode('free') }) }, [])

  // Keep the cooldown countdown live while a used-up free spin is on screen.
  useEffect(() => {
    if (mode !== 'free' || !free || free.can_spin) return
    const id = setInterval(() => setTick(t => t + 1), 1000)
    return () => clearInterval(id)
  }, [mode, free])

  function changeBet(delta) {
    setBetCents(prev => Math.max(100, Math.min(prev + delta * 100, 100000)))
  }

  async function spin() {
    if (spinning || starting) return
    if (betCents > balance) { setErr('Insufficient balance'); return }
    setErr(''); setResult(null); doneRef.current = false

    // The server deducts the bet, decides the result, and credits any win to
    // the same wallet the bet came from. We only animate the wheel to the
    // segment it returns.
    setStarting(true)
    const { data, error } = await supabase.rpc('spin_wheel', { p_bet_cents: betCents, p_bucket: bucket })
    setStarting(false)
    if (error || !data) { setErr(error?.message || 'Spin failed. Please try again.'); return }

    const idx = ((data.segment_index % SEGMENTS.length) + SEGMENTS.length) % SEGMENTS.length
    const seg = SEGMENTS[idx]
    // Angle so pointer lands on this segment (pointer at top = -PI/2)
    setFinalAngle(-(idx * SEG_ANGLE + SEG_ANGLE / 2))
    doneRef.current = { seg, winCents: data.win_cents }
    setSpinning(true)
  }

  // Free daily spin. No bet; the server decides the prize ($1–$5) and credits
  // it to Bonus. We land the wheel on a face showing that amount.
  async function freeSpin() {
    if (spinning || starting) return
    setErr(''); setResult(null); doneRef.current = false
    setStarting(true)
    const { data, error } = await supabase.rpc('free_spin')
    setStarting(false)
    if (error || !data) { setErr(error?.message || 'Free spin is not available right now.'); return }

    const prize = data.prize_cents
    const faces = FREE_SEGMENTS.map((s, i) => [s, i]).filter(([s]) => s.dollars * 100 === prize).map(([, i]) => i)
    const idx = faces.length ? faces[Math.floor(Math.random() * faces.length)] : 0
    setFinalAngle(-(idx * SEG_ANGLE + SEG_ANGLE / 2))
    doneRef.current = { seg: FREE_SEGMENTS[idx], winCents: prize, free: true }
    setSpinning(true)
  }

  const handleSpinDone = useCallback(() => {
    if (!doneRef.current) return
    const { seg, winCents, free: isFree } = doneRef.current
    setSpinning(false)
    setResult({ seg, winCents, free: !!isFree })
    setHistory(h => [{ id: Date.now(), label: seg.label, win: winCents, free: !!isFree }, ...h].slice(0, 10))
    // Balances changed on the server — pull the new cash/bonus totals.
    onBalanceChange?.()
    if (isFree) loadFree()   // refresh the window / cooldown
  }, [onBalanceChange])

  const hasDeposit = wallet && (wallet.cash_balance_cents > 0 || wallet.bonus_balance_cents > 0)
  const freeActive = !!free?.window_active
  const canFree    = !!free?.can_spin
  const freeOn     = mode === 'free' && freeActive
  const maxMult = Math.max(...SEGMENTS.map(x => x.multiplier))
  const won = result && (result.free || result.seg.multiplier >= 1)
  const smallLabel = { fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,.45)', marginBottom: 8 }
  const stepBtn = { width: 44, height: 44, borderRadius: 14, background: 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.14)', color: '#fff', fontSize: 22, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'inherit', transition: 'background .2s,border-color .2s' }

  const cooldown = (() => {
    if (!free?.next_spin_at) return ''
    const ms = new Date(free.next_spin_at) - new Date()
    if (ms <= 0) return ''
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000)
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  })()

  // Shared bits used by both the free and the cash wheel.
  const errBox = err && <div style={{ fontSize: 13, color: '#f87171', marginBottom: 12, background: 'rgba(239,68,68,.1)', border: '1px solid rgba(239,68,68,.25)', borderRadius: 6, padding: '10px 14px', fontWeight: 600 }}>{err}</div>
  const resultBox = result && (
    <div style={{ marginBottom: 16, padding: '14px 18px', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: won ? 'linear-gradient(135deg,rgba(16,185,129,.18),rgba(16,185,129,.05))' : 'linear-gradient(135deg,rgba(239,68,68,.14),rgba(239,68,68,.04))', border: `1px solid ${won ? 'rgba(16,185,129,.4)' : 'rgba(239,68,68,.3)'}` }}>
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,.6)' }}>{result.free ? 'Added to Bonus' : won ? 'You won' : 'You get back'}</div>
        <div style={{ fontSize: 22, fontWeight: 800, color: '#ef4444', fontVariantNumeric: 'tabular-nums' }}>${(result.winCents / 100).toFixed(2)}</div>
      </div>
      <div style={{ fontSize: 30, fontWeight: 800, color: won ? '#10b981' : '#f87171' }}>{result.seg.label}</div>
    </div>
  )
  const historyBox = history.length > 0 && (
    <div style={{ marginTop: 20 }}>
      <div style={smallLabel}>Spin History</div>
      <div style={{ background: 'rgba(0,0,0,.25)', border: '1px solid rgba(255,255,255,.06)', borderRadius: 6, overflow: 'hidden' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '36px 1fr 1fr', padding: '8px 14px', borderBottom: '1px solid rgba(255,255,255,.07)', fontSize: 10, fontWeight: 800, color: 'rgba(255,255,255,.35)', letterSpacing: '.1em', textTransform: 'uppercase' }}>
          <span>#</span><span>Result</span><span style={{ textAlign: 'right' }}>Win</span>
        </div>
        {history.map((h, i) => (
          <div key={h.id} style={{ display: 'grid', gridTemplateColumns: '36px 1fr 1fr', padding: '9px 14px', borderBottom: i < history.length - 1 ? '1px solid rgba(255,255,255,.04)' : 'none', fontSize: 13 }}>
            <span style={{ color: 'rgba(255,255,255,.3)' }}>{i + 1}</span>
            <span style={{ fontWeight: 800, color: '#ef4444' }}>{h.label}</span>
            <span style={{ textAlign: 'right', fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: (h.free || h.win >= betCents) ? '#10b981' : '#f87171' }}>${(h.win / 100).toFixed(2)}</span>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <div style={{ ...PANEL, borderRadius: 6, padding: 'clamp(18px,3vw,32px)', marginBottom: 28, position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', right: '-8%', top: '-25%', width: '58%', height: '130%', background: 'radial-gradient(closest-side,rgba(232,200,116,.13),transparent 72%)', pointerEvents: 'none' }} />

      {/* Header */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ width: 46, height: 46, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#e8c874', background: 'rgba(232,200,116,.12)', border: '1px solid rgba(232,200,116,.35)' }}><I name={freeOn ? 'gift' : 'spin'} size={22} /></span>
          <div>
            <div style={{ fontFamily: "'Cinzel', serif", fontSize: 'clamp(17px,2.4vw,22px)', fontWeight: 700, color: '#fff', letterSpacing: '.06em', textTransform: 'uppercase' }}>{freeOn ? 'Free Daily Spin' : 'The Golden Wheel'}</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,.45)', marginTop: 2 }}>{freeOn ? 'One free spin a day — win $1–$5 to your Bonus wallet' : `Spin to multiply your stake, up to ${maxMult}×`}</div>
          </div>
        </div>
        <div style={{ fontSize: 11, padding: '5px 14px', borderRadius: 99, background: 'rgba(239,68,68,.12)', border: '1px solid rgba(239,68,68,.35)', color: '#ef4444', fontWeight: 800, letterSpacing: '.12em' }}>WINS → {freeOn ? 'BONUS' : bucket === 'cash' ? 'MAIN' : 'BONUS'}</div>
      </div>

      {/* Mode toggle — shown only while a free-spin window is active */}
      {freeActive && (
        <div style={{ position: 'relative', display: 'flex', gap: 8, marginBottom: 22 }}>
          {[['free', 'Free Spin'], ...(hasDeposit ? [['cash', 'Cash Wheel']] : [])].map(([key, label]) => {
            const on = mode === key
            return (
              <button key={key} onClick={() => { setMode(key); setResult(null); setErr('') }} style={{ padding: '9px 18px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', background: on ? 'linear-gradient(135deg,#ef4444,#dc2626)' : 'rgba(255,255,255,.05)', border: `1px solid ${on ? 'transparent' : 'rgba(255,255,255,.12)'}`, color: on ? '#050505' : 'rgba(255,255,255,.6)', transition: 'all .2s' }}>{label}</button>
            )
          })}
        </div>
      )}

      {freeOn ? (
        /* ── FREE DAILY SPIN ───────────────────────────────────────────── */
        <div style={{ position: 'relative', display: 'flex', gap: 'clamp(24px,4vw,56px)', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ minWidth: 260, flex: '1 1 300px', maxWidth: 460 }}>
            <div style={{ marginBottom: 20 }}>
              <div style={smallLabel}>Today's Free Spin</div>
              <div style={{ fontSize: 14, color: 'rgba(255,255,255,.6)', lineHeight: 1.7 }}>
                Give the wheel a free spin and win <b style={{ color: '#e8c874' }}>$1 to $5</b>, added straight to your <b style={{ color: '#ef4444' }}>Bonus wallet</b>. One free spin every 24 hours.
              </div>
            </div>

            {errBox}
            {resultBox}

            {canFree ? (
              <button onClick={freeSpin} disabled={spinning || starting} style={{ position: 'relative', overflow: 'hidden', width: '100%', padding: '15px', background: (spinning || starting) ? 'rgba(255,255,255,.07)' : 'linear-gradient(135deg,#e8c874,#b8863a)', border: 'none', borderRadius: 6, fontSize: 16, fontWeight: 800, color: (spinning || starting) ? 'rgba(255,255,255,.5)' : '#050505', cursor: (spinning || starting) ? 'not-allowed' : 'pointer', fontFamily: 'inherit', boxShadow: (spinning || starting) ? 'none' : '0 12px 30px rgba(232,200,116,.25)', transition: 'transform .2s,box-shadow .2s' }}>
                {(spinning || starting) ? 'Spinning…' : 'Spin Free'}
              </button>
            ) : (
              <div style={{ textAlign: 'center', padding: '16px', borderRadius: 6, background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.1)' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,.5)', marginBottom: 6 }}>Next free spin in</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: '#e8c874', fontVariantNumeric: 'tabular-nums' }}>{cooldown || 'Soon'}</div>
              </div>
            )}

            {historyBox}
          </div>

          <div style={{ flex: '1 1 340px', display: 'flex', justifyContent: 'center', paddingTop: 12 }}>
            <SpinnerWheel spinning={spinning} finalAngle={finalAngle} onDone={handleSpinDone} onSpin={canFree ? freeSpin : undefined} disabled={!canFree} segments={FREE_SEGMENTS} />
          </div>
        </div>
      ) : !hasDeposit ? (
        /* Locked state — no active free window and no balance */
        <div style={{ position: 'relative', textAlign: 'center', padding: '36px 16px 28px' }}>
          <div style={{ width: 72, height: 72, margin: '0 auto 16px', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444', background: 'rgba(239,68,68,.1)', border: '1px solid rgba(239,68,68,.3)' }}><I name="lock" size={32} stroke={1.6} /></div>
          <div style={{ fontSize: 17, fontWeight: 800, color: '#fff', marginBottom: 8 }}>Spin Locked</div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,.5)', marginBottom: 22, lineHeight: 1.7 }}>Make a deposit to unlock 3 days of daily free spins and the cash wheel.</div>
          <Link href="/dashboard/deposit" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 26px', background: 'linear-gradient(135deg,#ef4444,#dc2626)', borderRadius: 6, fontSize: 14, fontWeight: 800, color: '#000', textDecoration: 'none', boxShadow: '0 10px 26px rgba(239,68,68,.25)' }}>Deposit Now <I name="arrow" size={16} stroke={2.4} /></Link>
        </div>
      ) : (
        /* ── CASH WHEEL ────────────────────────────────────────────────── */
        <div style={{ position: 'relative', display: 'flex', gap: 'clamp(24px,4vw,56px)', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' }}>
          {/* Controls */}
          <div style={{ minWidth: 260, flex: '1 1 300px', maxWidth: 460 }}>
            {/* Wallet selector */}
            <div style={{ marginBottom: 20 }}>
              <div style={smallLabel}>Bet From</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {[['cash', 'Main', wallet?.cash_balance_cents], ['bonus', 'Bonus', wallet?.bonus_balance_cents]].map(([key, name, cents]) => (
                  <button key={key} onClick={() => setBucket(key)} style={{ textAlign: 'left', padding: '11px 14px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', background: bucket === key ? 'linear-gradient(135deg,rgba(232,200,116,.2),rgba(232,200,116,.06))' : 'rgba(255,255,255,.04)', border: `1px solid ${bucket === key ? 'rgba(232,200,116,.6)' : 'rgba(255,255,255,.1)'}`, color: '#fff', transition: 'all .2s' }}>
                    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: bucket === key ? '#e8c874' : 'rgba(255,255,255,.45)' }}>{name}</div>
                    <div style={{ fontSize: 17, fontWeight: 800, marginTop: 2 }}>${((cents || 0) / 100).toFixed(2)}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Bet amount */}
            <div style={{ marginBottom: 20 }}>
              <div style={smallLabel}>Bet Amount</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button onClick={() => changeBet(-1)} style={stepBtn} aria-label="Lower bet">−</button>
                <div style={{ flex: 1, textAlign: 'center', fontSize: 32, fontWeight: 800, color: '#ef4444', fontVariantNumeric: 'tabular-nums', letterSpacing: '-.01em' }}>${(betCents / 100).toFixed(2)}</div>
                <button onClick={() => changeBet(1)} style={stepBtn} aria-label="Raise bet">+</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginTop: 12 }}>
                {[500, 1000, 2500, 5000].map(v => (
                  <button key={v} onClick={() => setBetCents(v)} style={{ padding: '8px 4px', borderRadius: 4, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 800, background: betCents === v ? 'rgba(239,68,68,.18)' : 'rgba(255,255,255,.04)', border: `1px solid ${betCents === v ? 'rgba(239,68,68,.6)' : 'rgba(255,255,255,.1)'}`, color: betCents === v ? '#ef4444' : 'rgba(255,255,255,.65)', transition: 'all .2s' }}>${v / 100}</button>
                ))}
              </div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,.4)', marginTop: 10, textAlign: 'center' }}>Top prize: <span style={{ color: '#e8c874', fontWeight: 800 }}>${((betCents * maxMult) / 100).toFixed(2)}</span> ({maxMult}×)</div>
            </div>

            {errBox}
            {resultBox}

            {/* Spin button */}
            <button onClick={spin} disabled={spinning || starting} style={{ position: 'relative', overflow: 'hidden', width: '100%', padding: '15px', background: (spinning || starting) ? 'rgba(255,255,255,.07)' : 'linear-gradient(135deg,#ef4444,#b91c1c)', border: 'none', borderRadius: 6, fontSize: 16, fontWeight: 800, color: (spinning || starting) ? 'rgba(255,255,255,.5)' : '#000', cursor: (spinning || starting) ? 'not-allowed' : 'pointer', fontFamily: 'inherit', boxShadow: (spinning || starting) ? 'none' : '0 12px 30px rgba(239,68,68,.25)', transition: 'transform .2s,box-shadow .2s' }}>
              {(spinning || starting) ? 'Spinning…' : 'Spin Now!'}
            </button>

            {historyBox}
          </div>

          {/* Wheel */}
          <div style={{ flex: '1 1 340px', display: 'flex', justifyContent: 'center', paddingTop: 12 }}>
            <SpinnerWheel spinning={spinning} finalAngle={finalAngle} onDone={handleSpinDone} onSpin={spin} />
          </div>
        </div>
      )}
    </div>
  )
}

// ─── DAILY BONUS COUNTDOWN ────────────────────────────────────────────────────
function DailyBonusCard() {
  const [timeLeft, setTimeLeft] = useState('')
  const [claimed, setClaimed]   = useState(false)

  useEffect(() => {
    function tick() {
      const now  = new Date()
      const next = new Date(now)
      next.setHours(24, 0, 0, 0)
      const diff = next - now
      const h = Math.floor(diff / 3600000)
      const m = Math.floor((diff % 3600000) / 60000)
      const s = Math.floor((diff % 60000) / 1000)
      setTimeLeft(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div style={{ background: 'linear-gradient(135deg,rgba(239,68,68,.08),rgba(220,38,38,.04))', border: '1px solid rgba(239,68,68,.2)', borderRadius: 6, padding: '18px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <span style={{ width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444', background: 'rgba(239,68,68,.12)', border: '1px solid rgba(239,68,68,.3)' }}><I name="gift" size={22} /></span>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>Daily Bonus</div>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,.4)' }}>Resets every midnight</div>
        </div>
      </div>
      {claimed ? (
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div style={{ fontSize: 12, color: '#10b981', fontWeight: 700, marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 6 }}><I name="check" size={14} stroke={2.4} /> Claimed! Next in:</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#ef4444', fontVariantNumeric: 'tabular-nums' }}>{timeLeft}</div>
        </div>
      ) : (
        <>
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', marginBottom: 4 }}>Today's reward</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#ef4444' }}>$0.50 Bonus</div>
          </div>
          <button onClick={() => setClaimed(true)} style={{ width: '100%', padding: '10px', background: 'linear-gradient(135deg,#ef4444,#b91c1c)', border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 800, color: '#000', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
            <I name="gift" size={16} stroke={2} /> Claim Now
          </button>
        </>
      )}
    </div>
  )
}

// ─── VIP PROGRESS ─────────────────────────────────────────────────────────────
function VIPProgressCard({ level, profile }) {
  if (!level) return null
  const xp = profile?.total_xp || 0
  const pct = Math.min(100, (xp / Math.max(level.xp_required, 1)) * 100)

  return (
    <div style={{ ...PANEL, borderRadius: 6, padding: '18px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <span style={LABEL}>VIP Level</span>
        <span style={{ fontSize: 11, padding: '3px 10px', borderRadius: 99, background: `${level.badge_color}22`, color: level.badge_color, fontWeight: 800, border: `1px solid ${level.badge_color}44` }}>{level.name}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <div style={{ width: 44, height: 44, borderRadius: '50%', background: `${level.badge_color}22`, border: `2px solid ${level.badge_color}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: level.badge_color, flexShrink: 0 }}><I name="star" size={22} /></div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,.5)' }}>{xp} XP</span>
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,.3)' }}>{level.xp_required} XP</span>
          </div>
          <div style={{ height: 8, background: 'rgba(255,255,255,.06)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ height: '100%', background: `linear-gradient(90deg,${level.badge_color},${level.badge_color}aa)`, borderRadius: 4, width: `${pct}%`, transition: 'width .6s' }} />
          </div>
        </div>
      </div>
      <Link href="/dashboard/rewards" style={{ fontSize: 12, color: '#ef4444', fontWeight: 600, textDecoration: 'none' }}>View VIP benefits →</Link>
    </div>
  )
}

// ─── LUCKY NUMBER ─────────────────────────────────────────────────────────────
function LuckyNumberCard() {
  const [nums, setNums] = useState([])
  const [rolling, setRolling] = useState(false)

  function roll() {
    if (rolling) return
    setRolling(true)
    let count = 0
    const id = setInterval(() => {
      setNums(Array.from({ length: 6 }, () => Math.floor(Math.random() * 59) + 1))
      count++
      if (count >= 20) { clearInterval(id); setRolling(false) }
    }, 80)
  }

  return (
    <div style={{ ...PANEL, borderRadius: 6, padding: '18px 20px' }}>
      <div style={{ ...LABEL, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}><I name="clover" size={16} /> Lucky Numbers</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {nums.length === 0
          ? Array.from({ length: 6 }, (_, i) => (
              <div key={i} style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,.2)' }}>?</div>
            ))
          : nums.map((n, i) => {
              const colors = ['#ef4444','#ef4444','#10b981','#3b82f6','#8b5cf6','#ec4899']
              return (
                <div key={i} style={{ width: 38, height: 38, borderRadius: '50%', background: `${colors[i]}22`, border: `2px solid ${colors[i]}66`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, color: colors[i] }}>{n}</div>
              )
            })
        }
      </div>
      <button onClick={roll} disabled={rolling} style={{ width: '100%', padding: '9px', background: rolling ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 10, fontSize: 13, fontWeight: 700, color: rolling ? 'rgba(255,255,255,.3)' : '#fff', cursor: rolling ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <I name="dice" size={15} /> {rolling ? 'Rolling...' : 'Roll Numbers'}
      </button>
    </div>
  )
}

// ─── QUICK ACTION CARD ─────────────────────────────────────────────────────────
function QuickAction({ href, icon, label, desc, color }) {
  const [hov, setHov] = useState(false)
  return (
    <Link href={href} style={{ textDecoration: 'none', display: 'block' }}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
      <div className="qa" style={{ position: 'relative', overflow: 'hidden', padding: '20px', borderRadius: 6, height: '100%', background: hov ? `linear-gradient(145deg,${color}28,#140a0a 72%)` : 'linear-gradient(145deg,rgba(255,255,255,.055),rgba(255,255,255,.016))', border: `1px solid ${hov ? color + '88' : 'rgba(255,255,255,.08)'}`, transform: hov ? 'translateY(-5px)' : 'none', boxShadow: hov ? `0 20px 40px rgba(0,0,0,.42), 0 0 30px ${color}24` : '0 8px 20px rgba(0,0,0,.22)', transition: 'all .3s cubic-bezier(.2,.8,.2,1)', cursor: 'pointer' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <span style={{ width: 46, height: 46, borderRadius: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0a0a0a', background: `linear-gradient(135deg,${color},${color}bb)`, boxShadow: `0 8px 22px ${color}44`, transform: hov ? 'rotate(-6deg) scale(1.05)' : 'none', transition: 'transform .3s' }}><I name={icon} size={22} stroke={2} /></span>
          <span style={{ color, opacity: hov ? 1 : 0.3, transform: hov ? 'translateX(0)' : 'translateX(-8px)', transition: 'all .3s' }}><I name="arrow" size={20} stroke={2.2} /></span>
        </div>
        <div style={{ fontSize: 16, fontWeight: 800, color: '#fff', marginBottom: 5 }}>{label}</div>
        <div className="qa-desc" style={{ fontSize: 13, color: 'rgba(255,255,255,.45)', lineHeight: 1.55 }}>{desc}</div>
      </div>
    </Link>
  )
}

// ─── WALLET CARD ───────────────────────────────────────────────────────────────
function WalletCard({ label, cents, color, icon, sub }) {
  return (
    <div className="wc" style={{ position: 'relative', overflow: 'hidden', padding: '24px 24px 22px', background: 'linear-gradient(180deg,#1a0f10,#120808)' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg,${color},transparent 85%)` }} />
      <div style={{ position: 'absolute', right: -30, top: -30, width: 110, height: 110, borderRadius: '50%', background: `radial-gradient(closest-side,${color}1c,transparent)`, pointerEvents: 'none' }} />
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 11, marginBottom: 18 }}>
        <span style={{ width: 34, height: 34, borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', color, background: `${color}1f`, border: `1px solid ${color}44` }}><I name={icon} size={17} /></span>
        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,.6)' }}>{label}</span>
      </div>
      <div className="wc-num" style={{ position: 'relative' }}><MoneyDisplay cents={cents} size="xl" color={color} /></div>
      {sub && <div style={{ position: 'relative', fontSize: 12, color: 'rgba(255,255,255,.4)', marginTop: 9 }}>{sub}</div>}
    </div>
  )
}

// ─── PENDING BADGE ─────────────────────────────────────────────────────────────
function PendingCard({ label, count, href, color }) {
  if (!count) return null
  return (
    <Link href={href} style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderRadius: 14, background: `${color}12`, border: `1px solid ${color}33`, borderLeft: `3px solid ${color}`, marginBottom: 8, transition: 'all .15s' }}
      onMouseEnter={e => e.currentTarget.style.background = `${color}20`}
      onMouseLeave={e => e.currentTarget.style.background = `${color}12`}>
      <span style={{ fontSize: 13, color: 'rgba(255,255,255,.7)', fontWeight: 600 }}>{label}</span>
      <span style={{ background: color, color: '#fff', fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 99 }}>{count} pending</span>
    </Link>
  )
}

// ─── PROMO BANNER ─────────────────────────────────────────────────────────────
function PromoBanner() {
  // First slide is the real signup bonus (the one % the admin configures),
  // added only when it's active. The number is never hardcoded.
  const [signupPct, setSignupPct] = useState(0)
  useEffect(() => {
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const r = await fetch('/api/player/signup-bonus', { headers: { Authorization: `Bearer ${session?.access_token}` } })
        if (r.ok) { const s = await r.json(); if (s.active && s.pct > 0) setSignupPct(s.pct) }
      } catch { /* ignore */ }
    })()
  }, [])

  const promos = [
    ...(signupPct > 0 ? [{ icon: 'gift', title: 'First Deposit Bonus', desc: `Get +${signupPct}% on your first deposit — any method!`, color: '#10b981', href: '/dashboard/deposit' }] : []),
    { icon: 'gift', title: 'Reload Bonus', desc: '50% bonus every Friday — max $100', color: '#3b82f6', href: '/dashboard/deposit' },
    { icon: 'star', title: 'VIP Cashback', desc: 'Earn up to 15% cashback as a VIP member', color: '#8b5cf6', href: '/dashboard/rewards' },
  ]
  const [idx, setIdx] = useState(0)
  useEffect(() => { const id = setInterval(() => setIdx(i => (i + 1) % promos.length), 4000); return () => clearInterval(id) }, [promos.length])
  const p = promos[idx % promos.length]

  return (
    <Link href={p.href} style={{ textDecoration: 'none', display: 'block', marginBottom: 24 }}>
      <div style={{ padding: '16px 20px', borderRadius: 16, background: `linear-gradient(135deg,${p.color}18,${p.color}06)`, border: `1px solid ${p.color}33`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', transition: 'all .3s', cursor: 'pointer' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ width: 46, height: 46, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', color: p.color, background: `${p.color}1f`, border: `1px solid ${p.color}44` }}><I name={p.icon} size={24} /></span>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>{p.title}</div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.45)', marginTop: 2 }}>{p.desc}</div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <span style={{ fontSize: 12, color: p.color, fontWeight: 700 }}>Claim →</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {promos.map((_, i) => <div key={i} style={{ width: i === idx ? 16 : 6, height: 6, borderRadius: 3, background: i === idx ? p.color : 'rgba(255,255,255,.2)', transition: 'all .3s' }} />)}
          </div>
        </div>
      </div>
    </Link>
  )
}

// ─── CLAIM PROMO (direct-wallet) ──────────────────────────────────────────────
function ClaimPromoCard({ onClaimed }) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg]   = useState(null)   // { ok, text }

  async function claim() {
    const c = code.trim()
    if (!c) return
    setBusy(true); setMsg(null)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/player/promo/claim', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ code: c }),
    })
    const d = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setMsg({ ok: false, text: d.error || 'Could not claim' }); return }
    setMsg({ ok: true, text: `$${(d.bonus_cents / 100).toFixed(2)} added to your Bonus balance!` })
    setCode('')
    onClaimed?.()
  }

  return (
    <div style={{ marginBottom: 24, padding: '16px 20px', borderRadius: 16, background: 'linear-gradient(135deg,rgba(239,68,68,.1),rgba(220,38,38,.04))', border: '1px solid rgba(239,68,68,.28)' }}>
      <div className="cpc-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
        <div className="cpc-info" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ width: 46, height: 46, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444', background: 'rgba(239,68,68,.16)', border: '1px solid rgba(239,68,68,.4)' }}><I name="gift" size={24} /></span>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#fff' }}>Have a Promo Code?</div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.45)', marginTop: 2 }}>Claim it straight to your Bonus balance.</div>
          </div>
        </div>
        {!open && (
          <button className="cpc-btn" onClick={() => { setOpen(true); setMsg(null) }} style={{ padding: '11px 22px', borderRadius: 11, border: 'none', background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#050505', fontSize: 14, fontWeight: 800, cursor: 'pointer' }}>Claim Promo</button>
        )}
      </div>

      {open && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input value={code} onChange={e => { setCode(e.target.value.toUpperCase()); setMsg(null) }} placeholder="ENTER CODE"
              style={{ flex: '1 1 200px', padding: '12px 14px', background: 'rgba(255,255,255,.05)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 10, color: '#fff', fontSize: 15, fontFamily: 'monospace', letterSpacing: '.08em', textTransform: 'uppercase', outline: 'none' }} />
            <button onClick={claim} disabled={busy || !code.trim()} style={{ padding: '0 24px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#050505', fontSize: 14, fontWeight: 800, cursor: busy ? 'default' : 'pointer' }}>{busy ? 'Claiming…' : 'Claim'}</button>
          </div>
          {msg && (
            <div style={{ marginTop: 10, fontSize: 13, fontWeight: 600, color: msg.ok ? '#10b981' : '#f87171', display: 'flex', alignItems: 'center', gap: 7 }}>
              <I name={msg.ok ? 'check' : 'alert'} size={15} stroke={2.2} /> {msg.text}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const router = useRouter()
  const [user, setUser]               = useState(null)
  const [profile, setProfile]         = useState(null)
  const [wallet, setWallet]           = useState(null)
  const [gameAccounts, setGameAccounts] = useState([])
  const [pending, setPending]         = useState({ deposits: 0, loads: 0, redeems: 0, withdrawals: 0 })
  const [level, setLevel]             = useState(null)
  const [loading, setLoading]         = useState(true)
  const [panels, setPanels]           = useState([])
  const [unread, setUnread]           = useState(0)

  useEffect(() => {
    supabase.from('game_panels').select('id,name,logo_url,accent_color,default_bonus_pct').eq('is_active', true).order('sort_order').then(({ data }) => setPanels(data || []))
  }, [])

  useEffect(() => { loadDashboard() }, [])

  // Pull fresh cash/bonus balances after the wheel settles a spin.
  async function reloadWallet() {
    const { data: { user: u } } = await supabase.auth.getUser()
    if (!u) return
    const { data } = await supabase.from('wallets').select('*').eq('user_id', u.id).single()
    if (data) setWallet(data)
  }

  async function loadDashboard() {
    const { data: { user: u } } = await supabase.auth.getUser()
    if (!u) { router.push('/auth/login'); return }
    setUser(u)
    supabase.from('notifications').select('*', { count: 'exact', head: true }).eq('user_id', u.id).eq('is_read', false)
      .then(({ count }) => setUnread(count || 0), () => {})
    try {
      const [{ data: prof }, { data: wal }, accounts, counts, loadCounts] = await Promise.all([
        supabase.from('profiles').select('*, kyc_records(status)').eq('id', u.id).single(),
        supabase.from('wallets').select('*').eq('user_id', u.id).single(),
        getMyGameAccounts(u.id),
        getMyPendingCounts(u.id),
        getMyLoadCounts(u.id),
      ])
      setProfile(prof); setWallet(wal)
      // Most played first — an active account the player actually uses is
      // more useful at the top than whichever was created last. Ties, and
      // accounts never loaded, keep the newest-first order underneath.
      const ranked = [...(accounts || [])].sort((a, b) => {
        const byUse = (loadCounts[b.id] || 0) - (loadCounts[a.id] || 0)
        if (byUse !== 0) return byUse
        return new Date(b.created_at) - new Date(a.created_at)
      })
      setGameAccounts(ranked)
      setPending(counts)
      if (prof?.player_level_id) {
        const { data: lvl } = await supabase.from('player_levels').select('*').eq('id', prof.player_level_id).single()
        setLevel(lvl)
      }
    } catch (err) {
      console.error('Dashboard load error:', err)
    } finally {
      setLoading(false)
    }
  }

  const totalPending = pending.deposits + pending.loads + pending.redeems + pending.withdrawals

  if (loading) return (
    <PlayerLayout>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ marginBottom: 12, animation: 'spin 1s linear infinite', display: 'inline-flex', color: '#ef4444' }}><I name="spin" size={34} stroke={2.2} /></div>
          <div style={{ color: 'rgba(255,255,255,.4)', fontSize: 14 }}>Loading your dashboard…</div>
        </div>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </PlayerLayout>
  )

  return (
    <PlayerLayout>
      <Head><title>{pageTitle('Dashboard')}</title></Head>

      {/* WELCOME — notifications live in the topbar bell, not here */}
      <div style={{ marginBottom: 20, minWidth: 0 }}>
        <h1 style={{ fontFamily: "'Cinzel', serif", fontSize: 'clamp(20px,3vw,28px)', fontWeight: 700, color: '#fff', marginBottom: 4 }}>
          Welcome back, {profile?.full_name?.split(' ')[0] || 'Player'}
        </h1>
        <p style={{ color: 'rgba(255,255,255,.4)', fontSize: 14 }}>
          {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {/* KYC BANNER */}
      {profile?.kyc_status === 'not_started' && (
        <Link href="/dashboard/kyc" style={{ textDecoration: 'none', display: 'block', marginBottom: 20 }}>
          <div style={{ padding: '14px 20px', borderRadius: 14, background: 'rgba(220,38,38,.1)', border: '1px solid rgba(220,38,38,.3)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ color: '#dc2626', display: 'flex' }}><I name="alert" size={20} /></span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#dc2626' }}>Verify Your Identity</div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,.45)' }}>Complete KYC to unlock withdrawals and higher limits</div>
              </div>
            </div>
            <span style={{ color: '#dc2626', fontSize: 13, fontWeight: 700 }}>Verify Now →</span>
          </div>
        </Link>
      )}

      {/* PROMO BANNER */}
      <PromoBanner />

      {/* CLAIM PROMO (direct-wallet codes) */}
      <ClaimPromoCard onClaimed={reloadWallet} />

      {/* WALLET BALANCES */}
      {wallet && (
        <div style={{ marginBottom: 26 }}>
          <div style={{ ...LABEL, marginBottom: 12 }}>Your Wallet</div>
          <div className="wl-grid" style={{ ...PANEL, borderRadius: 6, overflow: 'hidden', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px,100%),1fr))', gap: 1, background: 'rgba(239,68,68,.14)' }}>
            <WalletCard label="Main Wallet"  cents={wallet.cash_balance_cents}   color="#10b981" icon="wallet" sub="Available to play" />
            <WalletCard label="Bonus Wallet" cents={wallet.bonus_balance_cents}  color="#dc2626" icon="gift"   sub="Bonus credits" />
            <WalletCard label="Reserved"     cents={wallet.reserved_cents}       color="#94a3b8" icon="lock"   sub="Held pending" />
            <WalletCard label="Withdrawable" cents={wallet.withdrawable_cents}   color="#ef4444" icon="out"    sub="Ready to withdraw" />
          </div>
        </div>
      )}


      {/* QUICK ACTIONS */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ ...LABEL, marginBottom: 12 }}>Quick Actions</div>
        <div className="qa-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px,100%),1fr))', gap: 12 }}>
          <QuickAction href="/dashboard/deposit"   icon="plus" label="Add Money"  desc="Deposit funds to your wallet"   color="#10b981" />
          <QuickAction href="/dashboard/load-game" icon="gamepad" label="Load Game"  desc="Send credits to a game room"    color="#ef4444" />
          <QuickAction href="/dashboard/redeem"    icon="trophy" label="Redeem"     desc="Request a redemption from game" color="#dc2626" />
          <QuickAction href="/dashboard/withdraw"  icon="out" label="Withdraw"   desc="Withdraw to your account"      color="#3b82f6" />
        </div>
      </div>

      {/* GAMES STRIP */}
      {panels.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <span style={LABEL}>Our Games</span>
            <Link href="/dashboard/games" style={{ fontSize: 12, color: '#ef4444', fontWeight: 700, textDecoration: 'none' }}>View all →</Link>
          </div>
          {/* A wrapping grid, not a sideways scroller. This was a flex row
              with overflow-x:auto, so the catalogue sat behind a scrollbar
              and most of it was never seen. Two rows of seven here, and
              View all goes to the full list. */}
          <div className="hg-grid">
            {panels.slice(0, 14).map((g, i) => {
              const logo = g.logo_url || gameLogoFor(g.slug, g.name)
              const t = TILE_TINTS[i % TILE_TINTS.length]
              return (
                <Link key={g.id} href="/dashboard/games" className="hg" style={{ '--g1': t[0], '--g2': t[1] }}>
                  {g.default_bonus_pct > 0 && <span className="hg-b">{g.default_bonus_pct}%</span>}
                  <div className="hg-art">{logo ? <img src={logo} alt={g.name} loading="lazy" onError={e => { e.currentTarget.style.display = 'none' }} /> : <span style={{ color: 'rgba(255,255,255,.4)' }}><I name="gamepad" size={34} /></span>}</div>
                  <div className="hg-bar"><span className="hg-p" style={{ display: 'flex' }}><I name="play" size={10} stroke={2.5} /></span><span className="hg-n">{g.name}</span></div>
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* PENDING REQUESTS */}
      {totalPending > 0 && (
        <div style={{ marginBottom: 28 }}>
          <div style={{ ...LABEL, marginBottom: 12 }}>
            Pending Requests <span style={{ background: '#ef4444', color: '#000', fontSize: 9, padding: '2px 7px', borderRadius: 99, marginLeft: 6, fontWeight: 800 }}>{totalPending}</span>
          </div>
          <PendingCard label="Deposits"    count={pending.deposits}    href="/dashboard/deposit"       color="#10b981" />
          <PendingCard label="Game Loads"  count={pending.loads}       href="/dashboard/games?tab=mine" color="#ef4444" />
          <PendingCard label="Redeems" count={pending.redeems}     href="/dashboard/redeem"        color="#dc2626" />
          <PendingCard label="Withdraws" count={pending.withdrawals} href="/dashboard/withdraw"      color="#3b82f6" />
        </div>
      )}

      {/* WHEEL OF FORTUNE */}
      <WheelSection wallet={wallet} onBalanceChange={reloadWallet} />

      {/* MAIN GRID */}
      <div className="dash-main-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 300px', gap: 20 }}>

        {/* My Games
            Recent Transactions used to sit here. Wallet already lists every
            movement with filters and running balances, so this was a second,
            shorter answer to a question that has a better page — and it left
            the player's own game accounts squeezed into a 300px column with
            a placeholder where each logo should be. */}
        <div style={{ ...PANEL, borderRadius: 6, overflow: 'hidden' }}>
          <div style={{ padding: '18px 20px', borderBottom: '1px solid rgba(255,255,255,.06)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>My Games</span>
            <Link href="/dashboard/games?tab=mine" style={{ fontSize: 12, color: '#ef4444', fontWeight: 600, textDecoration: 'none' }}>View All →</Link>
          </div>

          {gameAccounts.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center' }}>
              <div style={{ color: 'rgba(255,255,255,.45)', fontSize: 14, fontWeight: 600, marginBottom: 6 }}>No game accounts yet</div>
              <div style={{ color: 'rgba(255,255,255,.3)', fontSize: 12.5, marginBottom: 16 }}>
                Pick a game and our team will set an account up for you.
              </div>
              <Link href="/dashboard/games" style={{ display: 'inline-block', padding: '11px 26px', background: 'linear-gradient(135deg,#ef4444,#dc2626)', borderRadius: 12, color: '#050505', fontSize: 13, fontWeight: 800, textDecoration: 'none' }}>
                Browse games
              </Link>
            </div>
          ) : (
            <div>
              {gameAccounts.slice(0, 5).map((ga, i) => {
                const accent = ga.game_panels?.accent_color || '#ef4444'
                const logo   = ga.game_panels?.logo_url || gameLogoFor(ga.game_panels?.slug, ga.game_panels?.name)
                return (
                  <div key={ga.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px', borderBottom: i < Math.min(gameAccounts.length, 5) - 1 ? '1px solid rgba(255,255,255,.04)' : 'none' }}>
                    <div style={{ width: 46, height: 46, borderRadius: 13, flexShrink: 0, background: `linear-gradient(145deg,${accent}2e,${accent}0a)`, border: `1px solid ${accent}44`, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                      {logo
                        ? <img src={logo} alt={ga.game_panels?.name || 'Game'} loading="lazy" onError={e => { e.currentTarget.style.display = 'none' }} style={{ width: 36, height: 36, objectFit: 'contain', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.45))' }} />
                        : <span style={{ color: 'rgba(255,255,255,.4)', display: 'flex' }}><I name="gamepad" size={20} /></span>}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ga.game_panels?.name}</div>
                      <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.35)', fontFamily: ga.game_username ? 'monospace' : 'inherit' }}>
                        {ga.game_username ? `@${ga.game_username}` : 'Pending setup'}
                      </div>
                    </div>

                    {ga.status === 'active' ? (
                      <div className="mg-acts" style={{ display: 'flex', gap: 7, flexShrink: 0 }}>
                        <Link href={`/dashboard/load-game?account=${ga.id}`} style={{ padding: '7px 13px', borderRadius: 9, background: 'rgba(16,185,129,.14)', border: '1px solid rgba(16,185,129,.3)', color: '#10b981', fontSize: 11.5, fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap' }}>Load</Link>
                        <Link href={`/dashboard/redeem?account=${ga.id}`} style={{ padding: '7px 13px', borderRadius: 9, background: 'rgba(168,85,247,.14)', border: '1px solid rgba(168,85,247,.3)', color: '#c084fc', fontSize: 11.5, fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap' }}>Redeem</Link>
                      </div>
                    ) : (
                      <StatusBadge status={ga.status} size="xs" />
                    )}
                  </div>
                )
              })}

              {gameAccounts.length > 5 && (
                <Link href="/dashboard/games?tab=mine" style={{ display: 'block', padding: '13px 20px', textAlign: 'center', fontSize: 12.5, fontWeight: 700, color: '#ef4444', textDecoration: 'none', borderTop: '1px solid rgba(255,255,255,.04)' }}>
                  {gameAccounts.length - 5} more →
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Right column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <DailyBonusCard />
          <VIPProgressCard level={level} profile={profile} />
          <LuckyNumberCard />

          {/* Verification status */}
          <div style={{ ...PANEL, borderRadius: 6, padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,.6)', display: 'inline-flex', alignItems: 'center', gap: 7 }}><I name="lock" size={14} /> Verification</span>
              <StatusBadge status={profile?.kyc_status || 'not_started'} size="xs" />
            </div>
            {profile?.kyc_status !== 'verified' && (
              <Link href="/dashboard/kyc" style={{ display: 'block', marginTop: 10, fontSize: 12, color: '#ef4444', fontWeight: 600, textDecoration: 'none' }}>
                {profile?.kyc_status === 'not_started' ? 'Start verification →' : 'Check status →'}
              </Link>
            )}
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 1080px) {
          .dash-main-grid { grid-template-columns: 1fr !important; }
        }
        @media (max-width: 640px) {
          .cpc-row { flex-direction: column !important; align-items: center !important; text-align: center !important; }
          .cpc-info { flex-direction: column !important; align-items: center !important; }
          .cpc-btn { width: 100% !important; }
        }
        .hg-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:14px;padding:8px 4px 4px}
        @media(max-width:1500px){.hg-grid{grid-template-columns:repeat(6,1fr)}}
        @media(max-width:1280px){.hg-grid{grid-template-columns:repeat(5,1fr)}}
        @media(max-width:1040px){.hg-grid{grid-template-columns:repeat(4,1fr)}}
        @media(max-width:860px){.hg-grid{grid-template-columns:repeat(3,1fr)}}
        /* Two across on a phone, and only six tiles: fourteen would be seven
           rows of scrolling before the rest of the dashboard. View all is
           right above them. */
        @media(max-width:720px){.hg-grid{grid-template-columns:repeat(2,1fr);gap:11px}.hg-grid>:nth-child(n+7){display:none}}
        .hg{position:relative;display:block;text-decoration:none;color:#fff;border-radius:4px;overflow:hidden;background:linear-gradient(165deg,var(--g1) 0%,var(--g2) 62%,#140a0a 100%);border:1px solid rgba(255,255,255,.1);box-shadow:0 8px 22px rgba(0,0,0,.35);transition:transform .3s cubic-bezier(.2,.9,.3,1.35),box-shadow .3s,border-color .3s}
        .hg::after{content:'';position:absolute;top:0;left:-70%;width:45%;height:100%;pointer-events:none;background:linear-gradient(105deg,transparent,rgba(255,255,255,.24),transparent);transform:skewX(-18deg);transition:left .7s}
        .hg-art{height:128px;display:flex;align-items:center;justify-content:center;padding:16px 12px 6px}
        .hg-art img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 8px 12px rgba(0,0,0,.5));transition:transform .35s cubic-bezier(.2,.9,.3,1.35)}
        .hg-bar{display:flex;align-items:center;gap:7px;padding:11px 12px;background:linear-gradient(180deg,rgba(0,0,0,.1),rgba(0,0,0,.6));border-top:1px solid rgba(255,255,255,.08);font-size:11px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:rgba(255,255,255,.88)}
        .hg-p{font-size:8px;color:#ef4444}.hg-n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .hg-b{position:absolute;top:0;right:0;z-index:2;background:#e5484d;color:#fff;font-size:10px;font-weight:800;padding:3px 8px;border-bottom-left-radius:10px}
        .hg:hover{transform:translateY(-8px) scale(1.05);border-color:#ef4444;box-shadow:0 22px 40px rgba(0,0,0,.55),0 0 0 1px #ef4444,0 0 30px rgba(239,68,68,.35);z-index:3}
        .hg:hover::after{left:135%}.hg:hover .hg-art img{transform:scale(1.1) translateY(-3px)}
        @media(max-width:560px){.qa-grid{grid-template-columns:1fr 1fr!important;gap:10px!important}.qa{padding:14px!important}.qa-desc{font-size:12px!important}.wl-grid{grid-template-columns:1fr 1fr!important}.wl-grid .wc{padding:16px 14px 14px!important}.wc-num *{font-size:22px!important}}
        @media(prefers-reduced-motion:reduce){.hg,.hg-art img{transition:none}.hg:hover{transform:none}}
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </PlayerLayout>
  )
}
