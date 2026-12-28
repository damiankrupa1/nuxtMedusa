import { describe, expect, it } from 'vitest'

import { isLoadingWithoutData } from '~/utils/async-data'

describe('isLoadingWithoutData', () => {
  it('is true while there is no data and the request has not finished', () => {
    expect(isLoadingWithoutData(null, 'idle')).toBe(true)
    expect(isLoadingWithoutData(null, 'pending')).toBe(true)
    expect(isLoadingWithoutData(undefined, 'pending')).toBe(true)
  })

  it('is false once loading finished without data (null) or failed', () => {
    expect(isLoadingWithoutData(null, 'success')).toBe(false)
    expect(isLoadingWithoutData(undefined, 'success')).toBe(false)
    expect(isLoadingWithoutData(null, 'error')).toBe(false)
  })

  it('is false while data is present, also when the status is pending again', () => {
    expect(isLoadingWithoutData({ slides: [] }, 'pending')).toBe(false)
    expect(isLoadingWithoutData({ slides: [] }, 'success')).toBe(false)
    expect(isLoadingWithoutData({ slides: [] }, 'idle')).toBe(false)
  })
})
