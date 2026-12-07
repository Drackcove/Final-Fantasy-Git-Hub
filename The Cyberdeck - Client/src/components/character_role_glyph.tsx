import type { CharacterRole } from '../models/character/character_options'
function CharacterRoleGlyph({ role }: { role: CharacterRole | null }) {
  switch (role) {
    case 'Rockerboy':
      return <><path d="M8 3v12.5a3.5 3.5 0 1 1-2-3.16V6l12-3v10.5a3.5 3.5 0 1 1-2-3.16V5.56L8 7.5" /><path d="M8 10.5 16 8.5" /></>
    case 'Solo':
      return <><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" /><path d="M12 1v4M12 19v4M1 12h4M19 12h4" /></>
    case 'Netrunner':
      return <><circle cx="5" cy="6" r="2" /><circle cx="19" cy="5" r="2" /><circle cx="12" cy="18" r="2" /><path d="m7 7 4 9m2 0 4-9M7 6h10M2 14h5m10 0h5" /></>
    case 'Tech':
      return <><path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4l-3.2 3.2-3-3z" /><path d="m16 4 4 4" /></>
    case 'Medtech':
      return <><path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" /></>
    case 'Media':
      return <><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8M3 7l2 2m16-2-2 2" /></>
    case 'Exec':
      return <><rect x="3" y="7" width="18" height="13" rx="1" /><path d="M8 7V4h8v3M3 12h18m-11 0v2h4v-2" /></>
    case 'Lawman':
      return <><path d="m12 2 2.7 5.4 6 .9-4.35 4.25 1.03 6-5.38-2.84-5.38 2.84 1.03-6L3.3 8.3l6-.9z" /><circle cx="12" cy="11" r="2" /></>
    case 'Fixer':
      return <><path d="m3 11 4-4 5 1 2-1 7 4-7 7-5-3-3 1-3-3z" /><path d="m7 7 4 4m3-4-3 4m-2 4 4 2" /></>
    case 'Nomad':
      return <><circle cx="12" cy="16" r="4" /><circle cx="12" cy="16" r="1" /><path d="M12 12V3m-3 3 3-3 3 3M5 21h14M3 21l3-3m15 3-3-3" /></>
    default:
      return <><path d="M12 3v18M3 12h18" /><circle cx="12" cy="12" r="7" /></>
  }
}
export default CharacterRoleGlyph