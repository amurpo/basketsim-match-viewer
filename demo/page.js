// The demo page: what the game's server does for the viewer, done in the
// browser from a static file. It reads data/matches/<id>.json, writes the
// match into the page's markup, hands the file to viewer.js the way the game
// does (a <script type="application/json" id="replay-data">) and loads it.

// The tactics' names, as the game's English catalog has them (orders.*).
const OFFENSE = ['normal', 'read the defense', 'fast early breaks', 'distance shooting',
  'try to penetrate', 'crash the boards', 'inside shooting']
const DEFENSE = ['normal', 'sprint back on defense', 'contest every shot', 'block out and rebound',
  'protect power zone', 'wear out opponents', 'half court trap']

const text = (id, value) => { document.getElementById(id).textContent = value }

// A tactic's cell: its icon from tactics.svg, then its name.
function tactic(id, kind, value) {
  const name = (kind === 'off' ? OFFENSE : DEFENSE)[value]
  const cell = document.getElementById(id)
  if (!name) return
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'replay-tactic-icon')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('aria-hidden', 'true')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', `static/match/tactics.svg#${kind}-${value}`)
  svg.append(use)
  cell.append(svg, name)
}

async function start() {
  const index = await (await fetch('data/index.json')).json()
  const wanted = new URLSearchParams(location.search).get('match')
  const entry = index.find(m => String(m.id) === wanted) ?? index[0]

  const picker = document.getElementById('demo-match')
  for (const m of index) {
    picker.append(new Option(`${m.home} – ${m.away} (${m.competition})`, m.id, false, m.id === entry.id))
  }
  picker.addEventListener('change', () => { location.search = `?match=${picker.value}` })

  const response = await fetch(`data/matches/${entry.id}.json`)
  if (!response.ok) throw new Error(`data/matches/${entry.id}.json: ${response.status}`)
  const data = await response.json()
  const { replay } = data

  document.title = `${replay.home.name} – ${replay.away.name} · Match viewer`
  text('demo-arena', replay.arena)
  text('demo-crowd', `${replay.crowd} spectators`)
  // Each club's logo beside its name, as the game's scoreboard has it
  // (matchlogo); a club without one shows only the name.
  for (const side of ['home', 'away']) {
    const logo = document.getElementById(`demo-${side}-logo`)
    if (replay[side].logo) { logo.src = replay[side].logo; logo.hidden = false }
  }
  text('demo-home', replay.home.name)
  text('demo-away', replay.away.name)
  text('demo-home-tactics', replay.home.name)
  text('demo-away-tactics', replay.away.name)
  tactic('demo-home-off', 'off', replay.tactics.home.off)
  tactic('demo-away-off', 'off', replay.tactics.away.off)
  tactic('demo-home-def', 'def', replay.tactics.home.def)
  tactic('demo-away-def', 'def', replay.tactics.away.def)

  const node = document.createElement('script')
  node.type = 'application/json'
  node.id = 'replay-data'
  node.textContent = JSON.stringify(data)
  document.body.append(node)
  await import('../static/match/viewer.js')
}

start().catch(error => {
  document.getElementById('replay-error').hidden = false
  console.error('Could not load the sample match', error)
})
