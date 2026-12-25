import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import { categoryApi } from './api'

import type {
  CategoryCreateInput,
  CategoryDeactivateParams,
  CategoryDeleteParams,
  CategoryDetail,
  CategoryListQuery,
  CategoryUpdateParams,
} from './types'

// ========================================
// 1. Category query keys
// ========================================

export const categoryKeys = {
  all: ['categories'] as const,

  lists: () => [...categoryKeys.all, 'list'] as const,

  list: (query: CategoryListQuery) => [...categoryKeys.lists(), query] as const,

  tree: () => [...categoryKeys.all, 'tree'] as const,

  details: () => [...categoryKeys.all, 'detail'] as const,

  detail: (id: string) => [...categoryKeys.details(), id] as const,
}

// ========================================
// 2. Query configuration
// ========================================

const CATEGORY_STALE_TIME = 30_000

const CATEGORY_GC_TIME = 5 * 60_000

// ========================================
// 3. API-006: Category list query
// ========================================

export function categoryListQuery(query: CategoryListQuery = {}) {
  return queryOptions({
    queryKey: categoryKeys.list(query),

    queryFn: () => categoryApi.list(query),

    staleTime: CATEGORY_STALE_TIME,

    gcTime: CATEGORY_GC_TIME,

    retry: 1,
  })
}

// ========================================
// 4. Get all categories for tree structure
// ========================================

export function categoryTreeQuery() {
  return queryOptions({
    queryKey: categoryKeys.tree(),

    queryFn: () => categoryApi.listAll(),

    staleTime: CATEGORY_STALE_TIME,

    gcTime: CATEGORY_GC_TIME,

    retry: 1,
  })
}

// ========================================
// 5. Category detail query with ETag
// ========================================

export function categoryDetailQuery(id: string) {
  return queryOptions({
    queryKey: categoryKeys.detail(id),

    queryFn: () => categoryApi.get(id),

    enabled: Boolean(id),

    staleTime: 0,

    gcTime: CATEGORY_GC_TIME,

    refetchOnMount: 'always',

    refetchOnWindowFocus: false,

    retry: false,
  })
}

// ========================================
// 6. Invalidate category list and tree
// ========================================

function useInvalidateCategories() {
  const queryClient = useQueryClient()

  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: categoryKeys.lists(),
      }),

      queryClient.invalidateQueries({
        queryKey: categoryKeys.tree(),
      }),
    ])
  }
}

// ========================================
// 7. API-007: Create category mutation
// ========================================

export function useCreateCategory() {
  const queryClient = useQueryClient()

  const invalidateCategories = useInvalidateCategories()

  return useMutation({
    mutationKey: [...categoryKeys.all, 'create'],

    mutationFn: (input: CategoryCreateInput) => categoryApi.create(input),

    onSuccess: async (result: CategoryDetail) => {
      queryClient.setQueryData(categoryKeys.detail(result.data.id), result)

      await invalidateCategories()
    },

    retry: false,
  })
}

// ========================================
// 8. API-008: Update category mutation
// ========================================

export function useUpdateCategory() {
  const queryClient = useQueryClient()

  const invalidateCategories = useInvalidateCategories()

  return useMutation({
    mutationKey: [...categoryKeys.all, 'update'],

    mutationFn: ({ id, input, ifMatch }: CategoryUpdateParams) =>
      categoryApi.update(id, input, ifMatch),

    onSuccess: async (result: CategoryDetail) => {
      const detailKey = categoryKeys.detail(result.data.id)

      await queryClient.cancelQueries({
        queryKey: detailKey,
      })

      queryClient.setQueryData(detailKey, result)

      await invalidateCategories()
    },

    retry: false,
  })
}

// ========================================
// 9. API-009: Deactivate category mutation
// ========================================

export function useDeactivateCategory() {
  const queryClient = useQueryClient()

  const invalidateCategories = useInvalidateCategories()

  return useMutation({
    mutationKey: [...categoryKeys.all, 'deactivate'],

    mutationFn: ({ id, input, ifMatch }: CategoryDeactivateParams) =>
      categoryApi.deactivate(id, input, ifMatch),

    onSuccess: async (result: CategoryDetail) => {
      const detailKey = categoryKeys.detail(result.data.id)

      await queryClient.cancelQueries({
        queryKey: detailKey,
      })

      queryClient.setQueryData(detailKey, result)

      await invalidateCategories()
    },

    retry: false,
  })
}

// ========================================
// 10. Refresh all category queries
// ========================================

export function useRefreshCategories() {
  const queryClient = useQueryClient()

  return async () => {
    await queryClient.invalidateQueries({
      queryKey: categoryKeys.all,
    })
  }
}

export function useReactivateCategory() {
  const client = useQueryClient()
  const invalidateCategories = useInvalidateCategories()

  return useMutation({
    mutationKey: [...categoryKeys.all, 'reactivate'],
    mutationFn: ({ data, etag }: CategoryDetail) =>
      categoryApi.reactivate(data.id, etag),
    retry: false,
    onSuccess: async (result: CategoryDetail) => {
      const queryKey = categoryKeys.detail(result.data.id)
      await client.cancelQueries({ queryKey })
      client.setQueryData(queryKey, result)
      await invalidateCategories()
    },
  })
}

export function useDeleteCategory() {
  const queryClient = useQueryClient()
  const invalidateCategories = useInvalidateCategories()

  return useMutation({
    mutationKey: [...categoryKeys.all, 'delete'],
    mutationFn: ({ id, ifMatch }: CategoryDeleteParams) =>
      categoryApi.remove(id, ifMatch),
    retry: false,
    onSuccess: async (_data, variables) => {
      const detailKey = categoryKeys.detail(variables.id)
      await queryClient.cancelQueries({ queryKey: detailKey })
      queryClient.removeQueries({ queryKey: detailKey })
      await invalidateCategories()
    },
  })
}
