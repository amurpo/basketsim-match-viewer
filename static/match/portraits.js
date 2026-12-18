// PlayerPortrait from the web2.0 viewer, in plain JavaScript. The stored face
// is supplied only to supporters; the fallback is its original generic figure.
// Reuse the port's own faces.js and jersey data, without an API or new assets.
let facesModule = null

function loadFaces() {
  facesModule ??= import('../faces.js').catch(error => {
    facesModule = null
    throw error
  })
  return facesModule
}

export function preloadPortraits(replay) {
  if (Object.values(replay.players).some(player => player.face)) loadFaces().catch(() => {})
}

function silhouette(box, color, mark) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 40 60')
  svg.setAttribute('aria-hidden', 'true')
  const add = (tag, attributes) => {
    const node = document.createElementNS(svg.namespaceURI, tag)
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
    svg.append(node)
    return node
  }
  add('rect', { width: 40, height: 60, fill: '#2a3148' })
  add('circle', { cx: 20, cy: 20, r: 8.5, fill: '#cfd3dc' })
  add('path', { d: 'M4 60 C4 40 10 33 20 33 C30 33 36 40 36 60 Z', fill: color })
  add('text', { x: 20, y: 52, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: '#ffffff' }).textContent = mark
  box.replaceChildren(svg)
}

export function playerPortrait(player, jersey, color, mark) {
  const box = document.createElement('div')
  box.className = 'replay-portrait'
  box.setAttribute('role', 'img')
  box.setAttribute('aria-label', player?.name || String(mark))
  silhouette(box, color, mark)
  if (player?.face) {
    loadFaces().then(({ drawFace }) => {
      // facesjs measures SVG geometry: draw only after attachment. A portrait
      // replaced by another play while the module loads must stay discarded.
      if (!box.isConnected) return
      try {
        drawFace(box, player.face, {
          age: player.age,
          jersey: jersey?.id ?? '',
          colors: jersey?.colors ?? null,
        })
        box.dataset.portrait = 'stored'
      } catch {
        silhouette(box, color, mark)
      }
    }).catch(() => {})
  }
  return box
}
