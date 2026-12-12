import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  CLOTHING_FASHIONS,
  COMMON_PRICES,
  getPriceCategory,
  ITEM_QUALITIES,
  ITEM_TYPES,
  PROGRAM_CLASSES,
  resolveItem,
  WEAPON_TYPES,
  type Item,
} from '../models/item'

type FieldDefinition = {
  name: string
  label: string
  kind?: 'text' | 'number' | 'checkbox' | 'select' | 'reference'
  options?: readonly string[]
}

type CustomAttributeKind = 'text' | 'number' | 'boolean'
type CustomAttributeDraft = {
  id: number
  name: string
  kind: CustomAttributeKind
  value: string | boolean
}

function getFieldsForType(type: string, programClass: string, weaponType: string): FieldDefinition[] {
  if (type === 'Cyberware') {
    return [
      { name: 'cyberType', label: 'Cyberware type' },
      { name: 'install', label: 'Installation' },
      { name: 'humanityloss', label: 'Humanity loss' },
      { name: 'requirements', label: 'Requires item', kind: 'reference' },
      { name: 'optSlots', label: 'Option slots', kind: 'number' },
      { name: 'slots', label: 'Slots', kind: 'number' },
    ]
  }
  if (type === 'Armor') {
    return [
      { name: 'sp', label: 'Stopping power (SP)', kind: 'number' },
      { name: 'penalty', label: 'Penalty', kind: 'number' },
    ]
  }
  if (type === 'Weapon') {
    return [
      { name: 'hands', label: 'Hands', kind: 'number' },
      { name: 'rof', label: 'Rate of fire', kind: 'number' },
      { name: 'concealed', label: 'Concealable', kind: 'checkbox' },
      { name: 'damage', label: 'Damage' },
      { name: 'skill', label: 'Skill' },
      { name: 'magazine', label: 'Magazine', kind: 'number' },
      { name: 'numAttachment', label: 'Attachment slots', kind: 'number' },
      { name: 'weapontype', label: 'Weapon type', kind: 'select', options: WEAPON_TYPES },
      ...(weaponType === 'Ranged' || weaponType === 'Exotic Ranged'
        ? (['A', 'B', 'C', 'D', 'E', 'H'] as const).map((range) => ({
            name: `range${range}`,
            label: `Range ${range}`,
            kind: 'number' as const,
          }))
        : []),
    ]
  }
  if (type === 'Program') {
    return [
      { name: 'class', label: 'Class', kind: 'select', options: PROGRAM_CLASSES },
      { name: 'ATK', label: 'ATK', kind: 'number' },
      { name: 'DEF', label: 'DEF', kind: 'number' },
      { name: 'REZ', label: 'REZ', kind: 'number' },
      ...(programClass === 'Anti-Personel Black Ice' || programClass === 'Anti-Program Black Ice'
        ? [
            { name: 'PER', label: 'PER', kind: 'number' as const },
            { name: 'SPD', label: 'SPD', kind: 'number' as const },
          ]
        : []),
    ]
  }
  if (type === 'Drugs') {
    return [
      { name: 'secEffect', label: 'Secondary effect' },
      { name: 'secEffectDV', label: 'Secondary effect DV', kind: 'number' },
    ]
  }
  if (type === 'Vehicles') {
    return [
      { name: 'vehicleType', label: 'Vehicle type' },
      { name: 'sdp', label: 'SDP', kind: 'number' },
      { name: 'seats', label: 'Seats', kind: 'number' },
      { name: 'combatSpeed', label: 'Combat speed', kind: 'number' },
      { name: 'narrativeSpeed', label: 'Narrative speed', kind: 'number' },
    ]
  }
  if (type === 'Clothing') {
    return [{ name: 'fashion', label: 'Fashion', kind: 'select', options: CLOTHING_FASHIONS }]
  }
  return []
}

function makeDraft(item?: Item): Record<string, string | boolean> {
  if (!item) {
    return {
      name: '',
      type: '',
      description: '',
      quality: 'standard',
      baseqty: '1',
      component: '',
      concealed: false,
    }
  }
  return Object.fromEntries(
    Object.entries(item)
      .filter(([key, value]) => key !== 'id' && key !== 'customAttributes' && value !== undefined)
      .map(([key, value]) => [key, typeof value === 'boolean' ? value : String(value)]),
  )
}

function makeCustomAttributeDraft(item?: Item): CustomAttributeDraft[] {
  return Object.entries(item?.customAttributes ?? {}).map(([name, value], id) => ({
    id,
    name,
    kind: typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number' : 'text',
    value: typeof value === 'boolean' ? value : String(value),
  }))
}

function priceModeFor(item?: Item): string {
  if (!item) return String(COMMON_PRICES[0])
  if (item.price === undefined) return 'inherit'
  return COMMON_PRICES.some((price) => price === item.price) ? String(item.price) : 'custom'
}

function ItemForm({ mode, initialItem, effectiveItem }: {
  mode: 'create' | 'edit'
  initialItem?: Item
  effectiveItem?: Item
}) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Record<string, string | boolean>>(() => makeDraft(initialItem))
  const [customAttributeDrafts, setCustomAttributeDrafts] = useState<CustomAttributeDraft[]>(
    () => makeCustomAttributeDraft(initialItem),
  )
  const nextCustomAttributeId = useRef(customAttributeDrafts.length)
  const [items, setItems] = useState<Item[]>([])
  const [priceMode, setPriceMode] = useState(() => priceModeFor(initialItem))
  const [customPrice, setCustomPrice] = useState(() =>
    initialItem?.price === undefined ? '' : String(initialItem.price),
  )
  const [componentEnabled, setComponentEnabled] = useState(Boolean(initialItem?.component))
  const [saving, setSaving] = useState(false)
  const [loadingItems, setLoadingItems] = useState(true)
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
          throw new Error(result.error || 'Could not load item references.')
        }
        if (active) setItems(result.items)
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load item references.')
        }
      } finally {
        if (active) setLoadingItems(false)
      }
    }
    void loadItems()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setDraft(makeDraft(initialItem))
    const attributes = makeCustomAttributeDraft(initialItem)
    setCustomAttributeDrafts(attributes)
    nextCustomAttributeId.current = attributes.length
    setPriceMode(priceModeFor(initialItem))
    setCustomPrice(initialItem?.price === undefined ? '' : String(initialItem.price))
    setComponentEnabled(Boolean(initialItem?.component))
  }, [initialItem])

  const type = String(draft.type ?? '')
  const programClass = String(draft.class ?? '')
  const weaponType = String(draft.weapontype ?? '')
  const fields = useMemo(
    () => getFieldsForType(type, programClass, weaponType),
    [programClass, type, weaponType],
  )
  const componentId = componentEnabled ? String(draft.component ?? '') : ''
  const selectedComponent = items.find((item) => item.id === componentId)
  const effectiveComponent = useMemo(
    () => selectedComponent ? resolveItem(selectedComponent, items) : undefined,
    [items, selectedComponent],
  )
  const inheritedPrice = effectiveComponent?.price
  const visibleItems = items.filter((item) => item.id !== initialItem?.id)
  const previewPrice = priceMode === 'inherit'
    ? inheritedPrice
    : Number(priceMode === 'custom' ? customPrice : priceMode)
  const previewPriceCategory = previewPrice === undefined || !Number.isFinite(previewPrice)
    ? '—'
    : getPriceCategory(previewPrice)
  const inheritedPriceCategory = inheritedPrice === undefined
    ? undefined
    : effectiveComponent?.priceCat ?? getPriceCategory(inheritedPrice)

  function updateField(name: string, value: string | boolean) {
    setDraft((current) => ({ ...current, [name]: value }))
  }

  function updateCustomAttribute(id: number, changes: Partial<CustomAttributeDraft>) {
    setCustomAttributeDrafts((current) => current.map((attribute) => (
      attribute.id === id ? { ...attribute, ...changes } : attribute
    )))
  }

  function changeCustomAttributeKind(id: number, kind: CustomAttributeKind) {
    setCustomAttributeDrafts((current) => current.map((attribute) => {
      if (attribute.id !== id) return attribute
      return {
        ...attribute,
        kind,
        value: kind === 'boolean'
          ? false
          : typeof attribute.value === 'string' ? attribute.value : '',
      }
    }))
  }

  async function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(draft.name ?? '').trim()
    const itemType = String(draft.type ?? '').trim()
    if (!name || !itemType) {
      setError('Item name and type are required.')
      return
    }
    if (priceMode !== 'inherit' && (!customPrice && priceMode === 'custom')) {
      setError('Enter a price or choose a listed price.')
      return
    }
    if (priceMode === 'inherit' && !componentId) {
      setError('Choose a component before inheriting its price.')
      return
    }

    const attributeEntries: Array<[string, string | number | boolean]> = []
    const attributeNames = new Set<string>()
    for (const attribute of customAttributeDrafts) {
      const attributeName = attribute.name.trim()
      const isEmpty = !attributeName && (typeof attribute.value !== 'string' || !attribute.value)
      if (isEmpty) continue
      if (
        !attributeName ||
        attributeName.length > 80 ||
        attributeName.startsWith('$') ||
        attributeName.includes('.') ||
        ['__proto__', 'constructor', 'prototype'].includes(attributeName.toLowerCase())
      ) {
        setError('Custom attribute names must be 1 to 80 characters and cannot contain periods or begin with $.')
        return
      }
      const normalizedName = attributeName.toLocaleLowerCase()
      if (attributeNames.has(normalizedName)) {
        setError(`Custom attribute "${attributeName}" is duplicated.`)
        return
      }
      attributeNames.add(normalizedName)

      if (attribute.kind === 'boolean') {
        attributeEntries.push([attributeName, Boolean(attribute.value)])
      } else if (attribute.kind === 'number') {
        const numericValue = Number(attribute.value)
        if (attribute.value === '' || !Number.isFinite(numericValue)) {
          setError(`Enter a valid number for custom attribute "${attributeName}".`)
          return
        }
        attributeEntries.push([attributeName, numericValue])
      } else {
        if (typeof attribute.value !== 'string' || attribute.value.length > 5000) {
          setError(`Enter a value of 5000 characters or fewer for "${attributeName}".`)
          return
        }
        attributeEntries.push([attributeName, attribute.value])
      }
    }
    if (attributeEntries.length > 50) {
      setError('An item can have no more than 50 custom attributes.')
      return
    }

    const payload: Record<string, unknown> = {
      ...draft,
      name,
      type: itemType,
      description: String(draft.description ?? ''),
      quality: String(draft.quality ?? 'standard'),
      baseqty: String(draft.baseqty ?? '1'),
      component: componentId,
      customAttributes: Object.fromEntries(attributeEntries),
    }
    delete payload.price
    if (priceMode !== 'inherit') {
      payload.price = Number(priceMode === 'custom' ? customPrice : priceMode)
    }

    setSaving(true)
    setError('')
    try {
      const path = mode === 'create'
        ? '/api/admin/items'
        : `/api/admin/items/${encodeURIComponent(initialItem?.id ?? '')}`
      const response = await fetch(path, {
        method: mode === 'create' ? 'POST' : 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (response.status === 401 || response.status === 403) {
        window.location.reload()
        return
      }
      const result = await response.json() as { item?: Item; error?: string }
      if (!response.ok || !result.item) {
        throw new Error(result.error || 'Could not save this item.')
      }
      navigate(`/items/${encodeURIComponent(result.item.id)}`)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this item.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">DATABASE / ITEMS / {mode === 'create' ? 'NEW' : 'DETAIL'}</p>
          <h1>{mode === 'create' ? 'New item' : `Edit ${initialItem?.name ?? 'item'}`}</h1>
          <p>{mode === 'create' ? 'Create a catalog document.' : 'Edit the stored item fields directly.'}</p>
        </div>
        <Link className="button button--quiet" to="/">← Back to items</Link>
      </div>

      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {mode === 'edit' && effectiveItem && (
        <EffectivePreview item={effectiveItem} />
      )}

      <form className="item-form" onSubmit={(event) => void saveItem(event)}>
        <section className="form-panel form-panel--identity">
          <div className="form-panel__heading">
            <span>01</span><div><h2>Identity</h2><p>Core information used to identify this item.</p></div>
          </div>
          <div className="form-grid form-grid--identity">
            <label>
              Item name <span className="required">*</span>
              <input
                autoComplete="off"
                maxLength={160}
                onChange={(event) => updateField('name', event.target.value)}
                required
                value={String(draft.name ?? '')}
              />
            </label>
            <label>
              Type <span className="required">*</span>
              <input
                autoComplete="off"
                list="item-types"
                maxLength={80}
                onChange={(event) => updateField('type', event.target.value)}
                required
                value={type}
              />
              <datalist id="item-types">
                {ITEM_TYPES.map((option) => <option key={option} value={option} />)}
              </datalist>
              <small>Select a common type or enter a custom one.</small>
            </label>
            <label className="field-span">
              Description
              <textarea
                maxLength={10000}
                onChange={(event) => updateField('description', event.target.value)}
                rows={2}
                value={String(draft.description ?? '')}
              />
            </label>
          </div>
        </section>

        <section className="form-panel form-panel--pricing">
          <div className="form-panel__heading">
            <span>02</span><div><h2>Pricing & condition</h2><p>Price category is calculated automatically from price.</p></div>
          </div>
          <div className="form-grid form-grid--compact">
            <label>
              Price
              <select
                onChange={(event) => {
                  setPriceMode(event.target.value)
                  if (event.target.value !== 'custom' && event.target.value !== 'inherit') {
                    setCustomPrice(event.target.value)
                  }
                }}
                value={priceMode}
              >
                {COMMON_PRICES.map((price) => <option key={price} value={price}>{price.toLocaleString()} eb</option>)}
                <option value="custom">Custom amount</option>
                <option disabled={!componentId} value="inherit">Inherit from component</option>
              </select>
              {priceMode === 'custom' && (
                <input
                  aria-label="Custom item price"
                  min={0}
                  onChange={(event) => setCustomPrice(event.target.value)}
                  required
                  step="any"
                  type="number"
                  value={customPrice}
                />
              )}
              {priceMode === 'inherit' && (
                <small>{inheritedPriceCategory === undefined
                  ? 'Price will come from the selected component.'
                  : `Inherited price: ${inheritedPriceCategory} · ${inheritedPrice} eb`}</small>
              )}
            </label>
            <label>
              Price category
              <input readOnly value={previewPriceCategory} />
            </label>
            <label>
              Quality
              <select
                onChange={(event) => updateField('quality', event.target.value)}
                value={String(draft.quality ?? 'standard')}
              >
                {ITEM_QUALITIES.map((quality) => <option key={quality} value={quality}>{quality}</option>)}
              </select>
            </label>
            <label>
              Base quantity
              <input
                min={1}
                onChange={(event) => updateField('baseqty', event.target.value)}
                required
                step={1}
                type="number"
                value={String(draft.baseqty ?? '1')}
              />
            </label>
          </div>
        </section>

        <section className="form-panel form-panel--type">
          <div className="form-panel__heading">
            <span>03</span><div><h2>Type attributes</h2><p>Fields are shown based on the selected item type.</p></div>
          </div>
          {fields.length ? (
            <div className="form-grid form-grid--three">
              {fields.map((field) => (
                <label className={field.kind === 'checkbox' ? 'check-field' : ''} key={field.name}>
                  {field.kind === 'checkbox' ? (
                    <>
                      <input
                        checked={Boolean(draft[field.name])}
                        onChange={(event) => updateField(field.name, event.target.checked)}
                        type="checkbox"
                      />
                      {field.label}
                    </>
                  ) : (
                    <>
                      {field.label}
                      {field.kind === 'reference' ? (
                        <select
                          onChange={(event) => updateField(field.name, event.target.value)}
                          value={String(draft[field.name] ?? '')}
                        >
                          <option value="">No required item</option>
                          {visibleItems.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.type}</option>)}
                        </select>
                      ) : field.kind === 'select' ? (
                        <select
                          onChange={(event) => updateField(field.name, event.target.value)}
                          value={String(draft[field.name] ?? '')}
                        >
                          <option value="">Choose…</option>
                          {field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      ) : (
                        <input
                          min={field.kind === 'number' ? 0 : undefined}
                          onChange={(event) => updateField(field.name, event.target.value)}
                          step={field.kind === 'number' ? 'any' : undefined}
                          type={field.kind === 'number' ? 'number' : 'text'}
                          value={String(draft[field.name] ?? '')}
                        />
                      )}
                    </>
                  )}
                </label>
              ))}
            </div>
          ) : (
            <p className="inline-hint">No additional fields are defined for this type.</p>
          )}
          <div className="custom-attributes">
            <div className="custom-attributes__heading">
              <div><h3>Custom attributes</h3><p>Add extra fields for this item type.</p></div>
              <button
                className="button button--quiet"
                disabled={customAttributeDrafts.length >= 50}
                onClick={() => {
                  const id = nextCustomAttributeId.current++
                  setCustomAttributeDrafts((current) => [
                    ...current,
                    { id, name: '', kind: 'text', value: '' },
                  ])
                }}
                type="button"
              >
                Add attribute +
              </button>
            </div>
            {customAttributeDrafts.map((attribute, index) => (
              <div className="custom-attribute-row" key={attribute.id}>
                <input
                  aria-label={`Custom attribute ${index + 1} name`}
                  autoComplete="off"
                  maxLength={80}
                  onChange={(event) => updateCustomAttribute(attribute.id, { name: event.target.value })}
                  placeholder="Attribute name"
                  value={attribute.name}
                />
                <select
                  aria-label={`Custom attribute ${index + 1} value type`}
                  onChange={(event) => {
                    const kind = event.target.value
                    if (kind === 'text' || kind === 'number' || kind === 'boolean') {
                      changeCustomAttributeKind(attribute.id, kind)
                    }
                  }}
                  value={attribute.kind}
                >
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="boolean">True / false</option>
                </select>
                {attribute.kind === 'boolean' ? (
                  <label className="custom-attribute-boolean">
                    <input
                      checked={Boolean(attribute.value)}
                      onChange={(event) => updateCustomAttribute(attribute.id, { value: event.target.checked })}
                      type="checkbox"
                    />
                    {attribute.value ? 'True' : 'False'}
                  </label>
                ) : (
                  <input
                    aria-label={`Custom attribute ${index + 1} value`}
                    maxLength={attribute.kind === 'text' ? 5000 : undefined}
                    onChange={(event) => updateCustomAttribute(attribute.id, { value: event.target.value })}
                    placeholder="Value"
                    step={attribute.kind === 'number' ? 'any' : undefined}
                    type={attribute.kind === 'number' ? 'number' : 'text'}
                    value={typeof attribute.value === 'string' ? attribute.value : ''}
                  />
                )}
                <button
                  aria-label={`Remove custom attribute ${index + 1}`}
                  className="button button--quiet custom-attribute-remove"
                  onClick={() => setCustomAttributeDrafts((current) => current.filter(
                    ({ id }) => id !== attribute.id,
                  ))}
                  type="button"
                >
                  Remove
                </button>
              </div>
            ))}
            {!customAttributeDrafts.length && (
              <p className="inline-hint">No custom attributes. Add them here without changing the catalog schema.</p>
            )}
          </div>
        </section>

        <section className="form-panel form-panel--component">
          <div className="form-panel__heading">
            <span>04</span><div><h2>Component reference</h2><p>Missing values can be inherited from another catalog item.</p></div>
          </div>
          <label className="check-field component-toggle">
            <input
              checked={componentEnabled}
              onChange={(event) => {
                setComponentEnabled(event.target.checked)
                if (!event.target.checked) {
                  updateField('component', '')
                  if (priceMode === 'inherit') setPriceMode(String(COMMON_PRICES[0]))
                }
              }}
              type="checkbox"
            />
            Create this item by component / alias
          </label>
          {componentEnabled && (
            <label className="component-select">
              Reference item
              <select
                onChange={(event) => updateField('component', event.target.value)}
                required
                value={componentId}
              >
                <option value="">Choose an item to reference…</option>
                {visibleItems.map((item) => (
                  <option key={item.id} value={item.id}>{item.name} · {item.type}</option>
                ))}
              </select>
              {loadingItems && <small>Loading catalog references…</small>}
            </label>
          )}
          {initialItem?.component && selectedComponent && (
            <p className="inline-hint">Currently references <strong>{selectedComponent.name}</strong>. Explicit fields and matching custom attributes override referenced values.</p>
          )}
        </section>

        <div className="form-actions">
          <Link className="button button--quiet" to="/">Cancel</Link>
          <button className="button button--primary" disabled={saving || loadingItems} type="submit">
            {saving ? 'Saving…' : mode === 'create' ? 'Create item' : 'Save changes'}
          </button>
        </div>
      </form>
    </section>
  )
}

function EffectivePreview({ item }: { item: Item }) {
  const fields: Array<[string, unknown]> = [
    ...Object.entries(item)
      .filter(([name, value]) =>
        name !== 'id' && name !== 'component' && name !== 'customAttributes' && value !== undefined,
      ),
    ...Object.entries(item.customAttributes ?? {}).map(([name, value]): [string, unknown] => [
      `Custom: ${name}`,
      value,
    ]),
  ].sort(([first], [second]) => first.localeCompare(second))
  return (
    <section className="effective-preview">
      <div>
        <p className="eyebrow">CLIENT EVALUATION</p>
        <h2>Effective item fields</h2>
        <p>Referenced values are combined with this item; explicit fields and matching custom attributes take precedence.</p>
      </div>
      <dl>
        {fields.map(([name, value]) => (
          <div key={name}><dt>{name}</dt><dd>{String(value)}</dd></div>
        ))}
      </dl>
    </section>
  )
}

function ItemFormPage({ mode }: { mode: 'create' | 'edit' }) {
  const { id } = useParams()
  const [item, setItem] = useState<Item | null>(null)
  const [effectiveItem, setEffectiveItem] = useState<Item | null>(null)
  const [loading, setLoading] = useState(mode === 'edit')
  const [error, setError] = useState('')

  useEffect(() => {
    const itemId = id ?? ''
    if (mode !== 'edit' || !itemId) return
    let active = true
    async function loadItem() {
      try {
        const response = await fetch(`/api/admin/items/${encodeURIComponent(itemId)}`)
        if (response.status === 401 || response.status === 403) {
          window.location.reload()
          return
        }
        const result = await response.json() as {
          item?: Item
          effective?: Item
          error?: string
        }
        if (!response.ok || !result.item) {
          throw new Error(result.error || 'Could not load this item.')
        }
        if (active) {
          setItem(result.item)
          setEffectiveItem(result.effective ?? result.item)
        }
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load this item.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadItem()
    return () => {
      active = false
    }
  }, [id, mode])

  if (loading) return <div className="empty-state" role="status">Loading item details…</div>
  if (error) return <p className="notice notice--error" role="alert">{error}</p>
  if (mode === 'edit' && !item) return <p className="notice notice--error" role="alert">Item not found.</p>
  return <ItemForm key={id ?? 'new'} effectiveItem={effectiveItem ?? undefined} initialItem={item ?? undefined} mode={mode} />
}

export default ItemFormPage
