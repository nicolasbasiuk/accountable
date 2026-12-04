import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { Reply } from './Reply'

function show(text: string) {
  return render(
    <MemoryRouter>
      <Reply text={text} />
    </MemoryRouter>,
  ).container
}

test('paragraphs, lists, bold and figures', () => {
  const page = show('Two deals are late:\n- **Northwind renewal**, $82,000\n- Data audit, 45%\n\nThat is all.')
  expect(page.querySelectorAll('p')).toHaveLength(2)
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    'Northwind renewal, $82,000',
    'Data audit, 45%',
  ])
  expect(screen.getByText('Northwind renewal').tagName).toBe('STRONG')
  expect(screen.getByText('$82,000')).toHaveClass('num')
  expect(screen.getByText('45%')).toHaveClass('num')
})

test('links to a record page become links', () => {
  show('See [Northwind renewal](/deals/12), [Anna](/contacts/3) and [Northwind](/organizations/1).')
  expect(screen.getByRole('link', { name: 'Northwind renewal' })).toHaveAttribute('href', '/deals/12')
  expect(screen.getByRole('link', { name: 'Anna' })).toHaveAttribute('href', '/contacts/3')
  expect(screen.getByRole('link', { name: 'Northwind' })).toHaveAttribute('href', '/organizations/1')
})

test('any other link, and any HTML, stays text', () => {
  const page = show(
    'Go [here](https://evil.example), [there](javascript:alert(1)), [up](/deals/../admin) <b>bold</b> <img src=x onerror=alert(1)>',
  )
  expect(screen.queryAllByRole('link')).toHaveLength(0)
  expect(page.querySelector('b, img')).toBeNull()
  expect(page.textContent).toContain('<b>bold</b>')
  expect(page.textContent).toContain('here')
})
