import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { AddedBy, type Person } from './AddedBy'

const anna: Person = { id: 'anna', name: 'Anna Kowalska' }
const ben: Person = { id: 'ben', name: 'Ben Carter' }

test('says who added it, and who last changed it only when that was someone else', () => {
  const { rerender } = render(<AddedBy record={{ created_by: anna, updated_by: anna }} />)
  expect(screen.getByText('Added by Anna Kowalska')).toBeVisible()
  expect(screen.queryByText(/Last changed by/)).toBeNull()

  rerender(<AddedBy record={{ created_by: anna, updated_by: ben }} />)
  expect(screen.getByText('Added by Anna Kowalska')).toBeVisible()
  expect(screen.getByText('Last changed by Ben Carter')).toBeVisible()
})

test('the sample data was added by Sample data', () => {
  const sampleData = { id: 'sample-data', name: 'Sample data' }
  const { container } = render(<AddedBy record={{ created_by: sampleData, updated_by: sampleData }} />)
  expect(container).toHaveTextContent(/^Added by Sample data$/)
})

test('a record from before there were users shows no one, until someone changes it', () => {
  const { container, rerender } = render(<AddedBy record={{ created_by: null, updated_by: null }} />)
  expect(container).toBeEmptyDOMElement()

  rerender(<AddedBy record={{ created_by: null, updated_by: ben }} />)
  expect(container).toHaveTextContent(/^Last changed by Ben Carter$/)
})
