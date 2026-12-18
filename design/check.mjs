import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { exportFigFile, parseFigFile } from '@open-pencil/core/io/formats/fig'

const file = process.argv[2] ?? fileURLToPath(new URL('./AWE.fig', import.meta.url))

async function inspect(bytes) {
  const graph = await parseFigFile(Uint8Array.from(bytes).buffer, { populate: 'all' })
  const pages = graph.getPages()
  const nodes = [...graph.nodes.values()]
  const collections = [...graph.variableCollections.values()]
  const names = collections.map(c => c.name)
  assert(names.includes('Окно · Магазин'), 'Missing AWE collection')
  assert.equal(new Set(names).size, names.length, 'Duplicate variable collections')
  assert([...graph.variables.values()].some(v => v.name === 'action/primary'), 'Missing action/primary')

  const flow = pages.find(p => p.name === '00 — Общий User Flow')
  assert(flow, 'Missing User Flow')
  assert.equal(graph.getChildren(flow.id).length, 1, 'Expected one User Flow root')
  const screens = nodes.filter(n => n.name.startsWith('Экран ·'))
  assert(screens.length > 0, 'Missing screen previews')
  for (const screen of screens) {
    assert(screen.fills.some(p => p.type === 'IMAGE' && p.visible !== false && p.opacity > 0),
      `Missing preview: ${screen.name}`)
  }
  for (const page of pages) {
    const seen = new Set()
    for (const frame of graph.getChildren(page.id)) {
      if (frame.type !== 'FRAME') continue
      const signature = JSON.stringify([frame.name, frame.x, frame.y, frame.width, frame.height])
      assert(!seen.has(signature), `Duplicate frame on ${page.name}: ${frame.name}`)
      seen.add(signature)
    }
  }

  for (const node of nodes) {
    const label = `${node.name} (${node.id})`
    if (node.type === 'INSTANCE') {
      assert.equal(graph.getNode(node.componentId)?.type, 'COMPONENT', `Missing component: ${label}`)
    }
    if (node.type === 'TEXT' && !node.sharedStyleType) {
      assert.equal(graph.getNode(node.textStyleId)?.sharedStyleType, 'TEXT', `Missing text style: ${label}`)
    }
    for (const id of Object.values(node.boundVariables)) {
      assert(graph.variables.has(id), `Missing variable ${id}: ${label}`)
    }
    for (const paint of node.fills) {
      if (paint.type === 'IMAGE') assert(graph.images.has(paint.imageHash), `Missing image: ${label}`)
    }
  }
  const summary = {
    pages: pages.map(p => p.name),
    previews: screens.length,
    components: nodes.filter(n => n.type === 'COMPONENT').length,
    instances: nodes.filter(n => n.type === 'INSTANCE').length,
    variables: graph.variables.size,
    images: graph.images.size
  }
  return { graph, summary }
}

const { graph, summary } = await inspect(await readFile(file))
// Keep the export in memory. Never overwrite the designer's working file.
const reopened = await inspect(await exportFigFile(graph))
assert.deepEqual(reopened.summary, summary, 'Structure changed after export')
console.log('OpenPencil OK', { ...summary, pages: summary.pages.length })
