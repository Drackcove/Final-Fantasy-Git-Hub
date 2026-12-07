import '../App.css'
import type { CharacterBuildMethod } from '../models/character/character_options'
import { CHARACTER_BUILD_METHODS } from '../models/character/character_options'
import ArrowIcon from './Arrow.tsx'

function CharacterBuildMethodDialog({
  onCancel,
  onSelect,
}: {
  onCancel: () => void
  onSelect: (method: CharacterBuildMethod) => void
}) {
  return (
    <div className="character-dialog-backdrop">
      <section
        aria-labelledby="character-build-method-title"
        aria-modal="true"
        className="character-setup-dialog"
        role="dialog"
      >
        <span className="character-setup-dialog__eyebrow">NEW CHARACTER / SETUP</span>
        <h2 id="character-build-method-title">Choose your starting point</h2>
        <p>Select a build path</p>
        <div className="character-setup-options">
          {CHARACTER_BUILD_METHODS.map((method, index) => (
            <button key={method.value} onClick={() => onSelect(method.value)} type="button">
              <span>{String(index + 1).padStart(2, '0')}</span>
              <strong>{method.label}</strong>
              <ArrowIcon />
            </button>
          ))}
        </div>
        <button className="character-setup-dialog__cancel" onClick={onCancel} type="button">
          Cancel
        </button>
      </section>
    </div>
  )
}


export default CharacterBuildMethodDialog