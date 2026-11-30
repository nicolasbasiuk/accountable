/** Someone who added or changed something. Sample data shows where a person's name would be (S5). */
export type Person = { id: string; name: string }

/** Who added a record and who last changed it. No one for a record from before there were users (U6). */
export type AddedAndChanged = { created_by: Person | null; updated_by: Person | null }

/** "Added by Anna Kowalska", and "Last changed by Ben Carter" when that was someone else (U6). */
export function AddedBy({ record }: { record: AddedAndChanged }) {
  const { created_by: added, updated_by: changed } = record
  const changedByOther = changed && changed.id !== added?.id ? changed : null
  if (!added && !changedByOther) return null
  return (
    <div className="mt-5 text-sm text-muted">
      {added && <p>Added by {added.name}</p>}
      {changedByOther && <p>Last changed by {changedByOther.name}</p>}
    </div>
  )
}
