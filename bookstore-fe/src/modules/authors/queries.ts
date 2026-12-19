import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import {
  authorsApi,
  type AuthorDetail,
  type AuthorInput,
  type ListParams,
} from './api'

export function authorsQuery(params: ListParams) {
  return queryOptions({
    queryKey: ['authors', 'list', params],
    queryFn: () => authorsApi.list(params),
    retry: 1,
  })
}

export function authorQuery(id: string) {
  return queryOptions({
    queryKey: ['authors', 'detail', id],
    queryFn: () => authorsApi.get(id),
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  })
}

export function useSaveAuthor() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      input,
      detail,
    }: {
      input: AuthorInput
      detail?: AuthorDetail
    }) => authorsApi.save(input, detail),
    retry: false,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['authors'] })
    },
  })
}
