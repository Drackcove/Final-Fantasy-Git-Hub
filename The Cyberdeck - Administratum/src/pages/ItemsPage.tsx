import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Item } from '../models/item'

function ItemsPage() {
  const [items, setItems] = useState<Item[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadItems() {
      try {
        const response = await fetch('/api/admin/items')
        if (response.status === 401 || response.status === 403) {
          window.location.reload()
          return
        }
        const result = await response.json() as { items?: Item[]; error?: string }
        if (!response.ok || !result.items) {
          throw new Error(result.error || 'Could not load catalog items.')
        }
        if (active) setItems(result.items)
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load catalog items.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadItems()
    return () => {
      active = false
    }
  }, [])

  const filteredItems = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    if (!term) return items
    return items.filter((item) =>
      [item.name, item.type, item.description ?? ''].some((value) =>
        value.toLocaleLowerCase().includes(term),
      ),
    )
  }, [items, search])

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">DATABASE / ITEMS</p>
          <h1>Item catalog</h1>
          <p>Review and maintain the documents used by the Cyberdeck.</p>
        </div>
        <Link className="button button--primary" to="/items/new">Create item <span aria-hidden="true">+</span></Link>
      </div>

      <div className="catalog-tools">
        <label className="search-field">
          <span aria-hidden="true">⌕</span>
          <input
            aria-label="Search items"
            autoComplete="off"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by item, type, or description"
            type="search"
            value={search}
          />
        </label>
        <span className="record-count">{filteredItems.length} ITEMS</span>
      </div>

      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {loading ? (
        <div className="empty-state" role="status">Loading item records…</div>
      ) : filteredItems.length ? (
        <div className="item-table-wrap">
          <table className="item-table">
            <thead>
              <tr><th>Item</th><th>Type</th><th>Price</th><th>Quality</th><th>Reference</th><th /></tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const component = items.find(({ id }) => id === item.component)
                return (
                  <tr key={item.id}>
                    <td>
                      <Link className="item-table__name" to={`/items/${encodeURIComponent(item.id)}`}>
                        {item.name}
                      </Link>
                      <small>{item.description || 'No description'}</small>
                    </td>
                    <td><span className="tag">{item.type}</span></td>
                    <td>{item.price === undefined ? 'Inherited' : `${item.priceCat ?? ''} · €${item.price}`}</td>
                    <td>{item.quality}</td>
                    <td>{component ? component.name : '—'}</td>
                    <td>
                      <Link aria-label={`Edit ${item.name}`} className="text-link" to={`/items/${encodeURIComponent(item.id)}`}>
                        Open →
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <strong>{search ? 'No matching items.' : 'No items have been added yet.'}</strong>
          <span>{search ? 'Try another search term.' : 'Create the first catalog item to get started.'}</span>
          {!search && <Link className="button button--primary" to="/items/new">Create first item</Link>}
        </div>
      )}
    </section>
  )
}

export default ItemsPage
