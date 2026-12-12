import { useState, useEffect } from 'react';
import type { Character } from '../../models/character/character_models'
import type { CharacterInventoryItem } from '../../models/character/character_inventory'
import { resolveItem, type Item } from '../../models/item/item'

function getItemDetailEntries(item: Item): Array<[string, unknown]> {
  return [
    ...Object.entries(item).filter(([field, value]) =>
      field !== 'id' &&
      field !== 'component' &&
      field !== 'customAttributes' &&
      value !== undefined,
    ),
    ...Object.entries(item.customAttributes ?? {}).map(([field, value]): [string, unknown] => [
      `Custom: ${field}`,
      value,
    ]),
  ]
}
import {
  CHARACTER_BUILD_METHODS,
  CHARACTER_BUILD_STEPS,
  type CharacterBuildField,
} from '../../models/character/character_options'
import { AuthState } from '../../auth/auth';
import { formatDate } from '../../utils/date_utils.ts'
import CharacterHeader from '../../components/character_header.tsx'
import ArrowIcon from '../../components/Arrow.tsx'
import CharacterDeleteDialog from '../../components/character_delete_dialog.tsx'


function getCharacterBuildText(character: Character, field: CharacterBuildField) {
  const value = character.buildData?.[field]?.notes
  return typeof value === 'string' ? value.trim() : ''
}

async function copyCharacterRecord(id: string) {
  const response = await fetch(`/api/characters/${encodeURIComponent(id)}/copy`, {
    method: 'POST',
  })
  const result = await response.json() as { character?: Character; error?: string }
  if (!response.ok || !result.character) {
    throw new Error(result.error || 'Could not copy this character.')
  }
  return result.character
}

async function deleteCharacterRecord(id: string) {
  const response = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
  const result = await response.json() as { deleted?: boolean; error?: string }
  if (!response.ok || !result.deleted) {
    throw new Error(result.error || 'Could not delete this character.')
  }
}

function CharacterPage({ auth, characterId }: { auth: AuthState; characterId: string }) {
  const [character, setCharacter] = useState<Character | null>(null)
  const [inventoryItems, setInventoryItems] = useState<Array<{
    inventory: CharacterInventoryItem
    item: Item
  }>>([])
  const [itemCatalog, setItemCatalog] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false)
  const [actionInProgress, setActionInProgress] = useState(false)

  useEffect(() => {
    let active = true

    async function loadCharacter() {
      try {
        const response = await fetch(`/api/characters/${encodeURIComponent(characterId)}`)
        if (response.status === 401) {
          window.location.replace('/login')
          return
        }

        const result = await response.json() as { character?: Character; error?: string }
        if (!response.ok || !result.character) {
          throw new Error(result.error || 'Character not found.')
        }
        const inventory = result.character.inventory?.items ?? []
        if (inventory.length) {
          const itemsResponse = await fetch('/api/items')
          if (itemsResponse.status === 401) {
            window.location.replace('/login')
            return
          }
          const itemsResult = await itemsResponse.json() as { items?: Item[]; error?: string }
          if (!itemsResponse.ok || !itemsResult.items) {
            throw new Error(itemsResult.error || 'Could not load catalog item details.')
          }
          const resolvedInventory = inventory.map((entry) => {
            const item = itemsResult.items?.find(({ id }) => id === entry.item)
            if (!item) throw new Error(`Inventory item ${entry.item} is not in the catalog.`)
            return { inventory: entry, item: resolveItem(item, itemsResult.items ?? []) }
          })
          if (active) {
            setItemCatalog(itemsResult.items)
            setInventoryItems(resolvedInventory)
          }
        } else if (active) {
          setItemCatalog([])
          setInventoryItems([])
        }
        if (active) setCharacter(result.character)
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load this character.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadCharacter()
    return () => {
      active = false
    }
  }, [characterId])

  async function copyCharacter() {
    if (!character) return
    setActionInProgress(true)
    setError('')
    try {
      const copy = await copyCharacterRecord(character.id)
      window.location.assign(`/characters/${encodeURIComponent(copy.id)}`)
    } catch (copyError) {
      setError(copyError instanceof Error ? copyError.message : 'Could not copy this character.')
      setActionInProgress(false)
    }
  }
  


  async function confirmDelete() {
    if (!character) return
    setActionInProgress(true)
    setError('')
    try {
      await deleteCharacterRecord(character.id)
      window.location.assign('/characters')
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this character.')
      setActionInProgress(false)
      setDeleteConfirmationOpen(false)
    }
  }

  const statisticValues = character?.buildData?.statistics?.values
  const statistics = typeof statisticValues === 'object' && statisticValues !== null
    ? Object.entries(statisticValues).filter(([, value]) => value !== '')
    : []

  return (
    <main className="character-app">
      <CharacterHeader auth={auth} />
      <section className="character-main character-main--detail">
        <a className="character-back" href="/characters">← BACK TO CHARACTERS</a>
        {loading ? (
          <div className="character-loading" role="status">Opening character file…</div>
        ) : error ? (
          <div className="character-message" role="alert">{error}</div>
        ) : character ? (
          <article className="character-detail">
            <div className="availability"><i /> CHARACTER FILE / PRIVATE</div>
            <span className="character-detail__sigil" aria-hidden="true">
              {character.name.slice(0, 1).toUpperCase()}
            </span>
            <h1>{character.name}</h1>
            <p>
              {character.buildStatus === 'in-progress'
                ? `Character creation in progress — Step ${character.buildStep ?? 1} of 8.`
                : 'Character sheet'}
            </p>
            {character.buildStatus === 'in-progress' && (
              <a className="character-sheet__resume" href={`/characters/${encodeURIComponent(character.id)}/builder`}>
                CONTINUE CHARACTER CREATION <ArrowIcon />
              </a>
            )}
            {character.role && (
              <div className="character-detail__meta">
                <span>ROLE <strong>{character.role.toUpperCase()}</strong></span>
                {character.creationMethod && (
                  <span>
                    BUILD PATH
                    <strong>
                      {CHARACTER_BUILD_METHODS.find((method) => method.value === character.creationMethod)?.label.toUpperCase()}
                    </strong>
                  </span>
                )}
              </div>
            )}
            {character.buildStatus !== 'in-progress' && (
              <div className="character-sheet">
                <section>
                  <h2>Lifepath</h2>
                  <p>{getCharacterBuildText(character, 'lifepath') || 'No lifepath details recorded.'}</p>
                </section>
                <section>
                  <h2>Statistics</h2>
                  {statistics.length ? (
                    <dl className="character-sheet__stats">
                      {statistics.map(([stat, value]) => (
                        <div key={stat}><dt>{stat}</dt><dd>{String(value)}</dd></div>
                      ))}
                    </dl>
                  ) : <p>No statistics recorded.</p>}
                </section>
                <section>
                  <h2>Derived Statistics</h2>
                  <p>{getCharacterBuildText(character, 'derivedStatistics') || 'Rules and calculations are placeholders for now.'}</p>
                </section>
                <section className="character-sheet__inventory">
                  <h2>Inventory</h2>
                  {inventoryItems.length ? inventoryItems.map(({ inventory, item }) => (
                    <article className="character-inventory-item" key={`${item.id}:${inventory.item}`}>
                      <div>
                        <h3>{item.name}</h3>
                        <p>{item.type} · {inventory.equippedQty} equipped / {inventory.totalQty} total</p>
                      </div>
                      <dl>
                        {getItemDetailEntries(item).map(([field, value]) => (
                            <div key={field}>
                              <dt>{field}</dt>
                              <dd>
                                {field === 'requirements' && typeof value === 'string'
                                  ? itemCatalog.find(({ id }) => id === value)?.name ?? value
                                  : String(value)}
                              </dd>
                            </div>
                          ))}
                      </dl>
                    </article>
                  )) : <p>No items recorded.</p>}
                </section>
                {(['skills', 'weapons', 'outfit', 'cyberware'] as const).map((field) => (
                  <section key={field}>
                    <h2>{CHARACTER_BUILD_STEPS.find((step) => step.field === field)?.title}</h2>
                    <p>{getCharacterBuildText(character, field) || 'No details recorded.'}</p>
                  </section>
                ))}
              </div>
            )}
            <div className="character-detail__actions">
              <button disabled={actionInProgress} onClick={() => void copyCharacter()} type="button">Copy character</button>
              <button disabled={actionInProgress} onClick={() => setDeleteConfirmationOpen(true)} type="button">Delete character</button>
            </div>
            <div className="character-detail__meta">
              <span>STATUS <strong>SECURELY SAVED</strong></span>
              <span>CREATED <strong>{formatDate(character.createdAt)}</strong></span>
            </div>
          </article>
        ) : null}
      </section>
      {deleteConfirmationOpen && character && (
        <CharacterDeleteDialog
          character={character}
          deleting={actionInProgress}
          onCancel={() => setDeleteConfirmationOpen(false)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </main>
  )
}

export default CharacterPage