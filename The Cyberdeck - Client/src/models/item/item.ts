export type Item = {
  id: string
  name: string
  type: string
  component?: string
  [field: string]: unknown
}

export function resolveItem(item: Item, catalog: readonly Item[]): Item {
  const byId = new Map(catalog.map((entry) => [entry.id, entry]))

  function resolve(current: Item, ancestors: ReadonlySet<string>): Item {
    if (ancestors.has(current.id)) {
      throw new Error(`Item component chain contains a cycle at "${current.name}".`)
    }
    if (!current.component) return current
    const component = byId.get(current.component)
    if (!component) {
      throw new Error(`The component for "${current.name}" is missing from the item catalog.`)
    }
    return {
      ...resolve(component, new Set(ancestors).add(current.id)),
      ...current,
    }
  }

  return resolve(item, new Set())
}
