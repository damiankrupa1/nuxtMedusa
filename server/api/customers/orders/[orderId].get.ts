import { customerOrderParamsSchema } from '~/types/order'
import { serverMedusaClient } from '~~/server/utils/medusa'
import { customerRepository } from '~~/server/repository/customer.repository'
import { getSessionToken } from '~~/server/utils/session-cookie'
import { parseRequestInput } from '~~/server/utils/validation'

// One of the signed-in customer's orders (#123). An id that is not one of
// theirs is a 404, the same as one that doesn't exist.
export default defineWrappedResponseHandler(async (event) => {
  const token = getSessionToken(event)

  // Before the params are read and before Medusa is asked
  if (!token) {
    throw createError({ statusCode: 401, message: 'Unauthorized' })
  }

  const { orderId } = parseRequestInput(
    customerOrderParamsSchema,
    getRouterParams(event),
    'route params',
  )

  const order = await customerRepository(
    serverMedusaClient(event),
  ).retrieveOrder(token, orderId)

  if (!order) {
    throw createError({ statusCode: 404, message: 'Order not found' })
  }

  return { order }
})
