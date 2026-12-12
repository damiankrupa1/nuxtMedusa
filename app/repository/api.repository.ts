import { useMedusaClient } from '~/composables/medusa'

export function apiRepository() {
  const client = useMedusaClient()

  /**
   * Awaits a Medusa call and reports its failure once. With `check` (a
   * parseMedusaResponse() call with the hard policy, #84) the answer is also
   * checked against its schema; an answer that doesn't match is reported as
   * `type: 'invalid_response'` (the label is in the message, the zod issues
   * in the cause, never the received values) and thrown, like a failed call.
   */
  async function request<T>(promise: Promise<T>): Promise<T>
  async function request<T, R>(
    promise: Promise<T>,
    check: (answer: T) => R,
  ): Promise<R>
  async function request<T, R>(
    promise: Promise<T>,
    check?: (answer: T) => R,
  ): Promise<T | R> {
    let answer: T
    try {
      answer = await promise
    } catch (error) {
      captureError(error, { source: 'medusa' })
      throw error
    }

    if (!check) return answer

    try {
      return check(answer)
    } catch (error) {
      captureError(error, { source: 'medusa', type: 'invalid_response' })
      throw error
    }
  }

  return {
    client,
    request,
  }
}
