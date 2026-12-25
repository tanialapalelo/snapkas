import { useQuery, useQueryClient } from '@tanstack/react-query'
import { currentUser, logOut, type User } from '../../lib/api'

export function useSession() {
  const client = useQueryClient()
  const me = useQuery({ queryKey: ['me'], queryFn: currentUser, staleTime: Infinity })

  /** Drops everything cached, so one account never sees another's data. */
  function become(user: User | null) {
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' })
    client.setQueryData(['me'], user)
  }

  async function signOut() {
    await logOut()
    become(null)
  }

  return { me, become, signOut }
}
