import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Button } from '../shared/buttons'
import { explain } from '../shared/client'
import { date, dateTime, money, percent } from '../shared/format'
import { decide, type Card } from './conversation'
import { confirmChange, type ChangeField } from './queries'

/** A proposed change, with each field's old and new value, then Confirm and Cancel (K5). */
export function ChangeCard({ entryId, card }: { entryId: number; card: Card }) {
  // As every change in the app, it refreshes all that's open once saved, so the pages show it at once.
  const saving = useMutation({
    mutationFn: () => confirmChange(card.change),
    onMutate: () => decide(entryId, 'saving'),
    onSuccess: (saved) => decide(entryId, 'done', saved.address),
    onError: () => decide(entryId, 'waiting'),
  })
  return (
    <div className="flex flex-col gap-2 rounded-card bg-page p-4">
      <p className="font-semibold">{card.change.action}</p>
      <ul className="flex flex-col gap-1 text-sm">
        {card.change.fields.map((field) => (
          <li key={field.label}>
            {field.label}: <FieldChange field={field} />
          </li>
        ))}
      </ul>
      {(card.state === 'waiting' || card.state === 'saving') && (
        <>
          {saving.error && (
            <p role="alert" className="text-sm text-coral-text">
              {explain(saving.error)}
            </p>
          )}
          <div className="mt-1 flex gap-2">
            <Button look="main" disabled={card.state === 'saving'} onClick={() => saving.mutate()}>
              Confirm
            </Button>
            <Button disabled={card.state === 'saving'} onClick={() => decide(entryId, 'cancelled')}>
              Cancel
            </Button>
          </div>
        </>
      )}
      {card.state === 'done' && (
        <p className="text-sm text-green-text">
          Done.{' '}
          {card.address && (
            <Link to={card.address} className="link">
              Open the record
            </Link>
          )}
        </p>
      )}
      {card.state === 'cancelled' && <p className="text-sm text-muted">Cancelled</p>}
    </div>
  )
}

function FieldChange({ field }: { field: ChangeField }) {
  if (field.old === null) return <Value field={field} value={field.new} />
  return (
    <>
      <Value field={field} value={field.old} /> → <Value field={field} value={field.new} />
    </>
  )
}

function Value({ field, value }: { field: ChangeField; value: string | number | null }) {
  if (value === null) return <span className="text-muted">blank</span>
  if (field.format === 'text') return <>{value}</>
  return <span className="num">{shown(field.format, value)}</span>
}

function shown(format: ChangeField['format'], value: string | number): string {
  if (format === 'money') return money(Number(value))
  if (format === 'percent') return percent(Number(value))
  if (format === 'date') return date(String(value))
  return dateTime(String(value))
}
