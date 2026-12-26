import { expect, test } from 'vitest'
import { resultLine } from './exportFhir.ts'

test('the result line says what was exported and what was not', () => {
  const line = (change: object) => resultLine({ exported: 12, unreadable: 0, withoutPatient: 0, ...change })
  expect(line({})).toBe('Exported 12 records.')
  expect(line({ exported: 1 })).toBe('Exported 1 record.')
  expect(line({ unreadable: 1 })).toBe("Exported 12 records. 1 couldn't be read (record changed) and was left out.")
  expect(line({ unreadable: 2 })).toBe("Exported 12 records. 2 couldn't be read (record changed) and were left out.")
  expect(line({ withoutPatient: 1 })).toBe("Exported 12 records. 1 visit was left out because its patient couldn't be read.")
  expect(line({ withoutPatient: 3 })).toBe("Exported 12 records. 3 visits were left out because their patient couldn't be read.")
  expect(line({ unreadable: 1, warning: 'May be old.' })).toBe("Exported 12 records. 1 couldn't be read (record changed) and was left out. May be old.")
  expect(line({ unreadable: 1, failedAt: 13 })).toBe(
    "Exported 12 records. 1 couldn't be read (record changed) and was left out. Chain check failed at record 13. Run Verify.",
  )
})
