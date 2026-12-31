import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deleteCategory, mergeCategory, orderCategories, saveCategory } from '../../lib/api'

/** A category shows on every page, so everything but the account is asked for again. */
export function useCategoryChanges() {
  const client = useQueryClient()
  const onSuccess = () => client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'me' })
  return {
    save: useMutation({ mutationFn: saveCategory, onSuccess }),
    order: useMutation({ mutationFn: orderCategories, onSuccess }),
    merge: useMutation({ mutationFn: mergeCategory, onSuccess }),
    remove: useMutation({ mutationFn: deleteCategory, onSuccess }),
  }
}
