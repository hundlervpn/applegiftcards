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

  const numbers = pages.map(page => page.name.match(/^([0-9]{2}) — /)?.[1])
  assert(!numbers.includes(undefined), 'Missing page number')
  assert.deepEqual(numbers, [...new Set(numbers)].sort(), 'Duplicate or unordered page numbers')
  const flow = pages.find(p => p.name === '01 — Путь покупателя')
  assert(flow, 'Missing User Flow')
  assert.equal(graph.getChildren(flow.id).length, 1, 'Expected one User Flow root')
  const screens = []
  function collectScreens(node) {
    if (node.name.startsWith('Экран ·')) screens.push(node)
    for (const child of graph.getChildren(node.id)) collectScreens(child)
  }
  collectScreens(flow)
  assert(screens.length >= 58, 'Missing screen previews')
  assert.equal(new Set(screens.map(n => n.name)).size, screens.length, 'Duplicate preview')
  const purchase = pages.find(p => p.name === '02 — Покупка карты')
  assert(purchase, 'Missing purchase page')
  const boards = graph.getChildren(purchase.id)
  for (const state of ['Витрина', 'Выбор региона', 'Выбор номинала']) {
    const row = boards.find(n => n.name.includes(` / ${state} / `))
    assert(row, `Missing responsive examples: ${state}`)
    const views = graph.getChildren(row.id).filter(n => [390, 768, 1440].includes(n.width))
    views.sort((a, b) => a.x - b.x)
    assert.deepEqual(views.map(n => n.width), [390, 1440, 768], `Responsive order: ${state}`)
    for (const [i, view] of views.entries()) {
      if (i) assert(views[i - 1].x + views[i - 1].width <= view.x, `Overlap: ${view.name}`)
      const sources = graph.getChildren(view.id).filter(n => n.type === 'INSTANCE')
        .map(n => graph.getNode(graph.getNode(n.componentId)?.parentId)?.name)
      for (const control of ['Регион карты', 'Выбор номинала']) {
        assert(sources.includes(`Магазин / ${control}`), `Missing ${control}: ${view.name}`)
      }
    }
  }
  const fallback = boards.find(n => n.name.includes('Смена региона и ошибки'))
  assert(fallback, 'Missing region examples')
  const examples = graph.getChildren(fallback.id).filter(n => n.name.startsWith('Регион /'))
  assert.equal(examples.length, 3, 'Missing region state')
  const regions = examples.map(example => {
    const select = graph.getChildren(example.id).find(n => n.name.startsWith('Регион /'))
    assert(select, `Missing region select: ${example.name}`)
    const trigger = graph.getChildren(select.id)[0]
    return graph.getChildren(trigger.id).find(n => n.name === 'Страна')?.text
  })
  assert(regions.every(country => country && country !== 'США'), 'Region reverted to default')
  assert.equal(new Set(regions).size, regions.length, 'Region overrides lost')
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
