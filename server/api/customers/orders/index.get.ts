import { customerOrdersQuerySchema } from '~/types/order'
import { serverMedusaClient } from '~~/server/utils/medusa'
import { customerRepository } from '~~/server/repository/customer.repository'
import { getSessionToken } from '~~/server/utils/session-cookie'
import { parseRequestInput } from '~~/server/utils/validation'

// The signed-in customer's orders, newest first (#123)
export default defineWrappedResponseHandler(async (event) => {
  const token = getSessionToken(event)

  // Before the query is read and before Medusa is asked
  if (!token) {
    throw createError({ statusCode: 401, message: 'Unauthorized' })
  }

  const query = parseRequestInput(
    customerOrdersQuerySchema,
    getQuery(event),
    'query',
  )

  return await customerRepository(serverMedusaClient(event)).listOrders(
    token,
    query,
  )
})
