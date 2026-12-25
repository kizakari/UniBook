import { useEffect, useMemo, useState, type Key } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Empty, Pagination } from 'antd'
import {
  CompressOutlined,
  ExpandOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  CATEGORY_DEFAULT_LIMIT,
  CATEGORY_DEFAULT_PAGE,
  CATEGORY_PAGE_SIZE_OPTIONS,
  CATEGORY_STATUSES,
  type CategoryFilters,
  type CategoryStatus,
  type CategoryTreeNode,
} from '../../../modules/categories/types'
import { categoryTreeQuery } from '../../../modules/categories/queries'
import {
  buildCategoryTree,
  countMatchingCategories,
  filterCategoryTree,
  getExpandableCategoryIds,
  hasCategoryFilters,
  paginateCategoryTree,
} from '../../../modules/categories/utils'
import { CategoryReactivateModal } from '../../../modules/categories/components/category-reactivate-modal'
import { CategoryDeactivateModal } from '../../../modules/categories/components/category-deactivate-modal'
import { CategoryDeleteModal } from '../../../modules/categories/components/category-delete-modal'
import { CategoryTable } from '../../../modules/categories/components/category-table'
import { CategoryFilter } from '../../../modules/categories/components/category-filter'
import {
  CategoryFormModal,
  type CategoryFormTarget,
} from '../../../modules/categories/components/category-form-modal'

interface CategoryListSearch extends CategoryFilters {
  page?: number
  limit?: number
}

function positiveInt(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : undefined
}

function validateStatus(value: unknown): CategoryStatus | undefined {
  return CATEGORY_STATUSES.find((status) => status === value)
}

export const Route = createFileRoute('/admin/categories/')({
  validateSearch: (search: Record<string, unknown>): CategoryListSearch => {
    const limit = positiveInt(search.limit)
    return {
      keyword:
        typeof search.keyword === 'string' && search.keyword.trim()
          ? search.keyword.trim().slice(0, 255)
          : undefined,
      status: validateStatus(search.status),
      page: positiveInt(search.page),
      limit:
        limit && CATEGORY_PAGE_SIZE_OPTIONS.includes(limit) ? limit : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý sản phẩm', 'Danh mục ấn phẩm'] },
  head: () => ({ meta: [{ title: 'Quản lý danh mục ấn phẩm | UniBook' }] }),
  component: CategoryPage,
})

function CategoryPage() {
  const search = Route.useSearch()
  const user = useCurrentUser()
  const canManage = permissions.manageProducts(user)
  const navigate = Route.useNavigate()
  const page = search.page ?? CATEGORY_DEFAULT_PAGE
  const limit = search.limit ?? CATEGORY_DEFAULT_LIMIT
  const filters = useMemo<CategoryFilters>(
    () => ({ keyword: search.keyword, status: search.status }),
    [search.keyword, search.status],
  )
  const isFiltering = hasCategoryFilters(filters)
  const [target, setTarget] = useState<CategoryFormTarget | null>(null)
  const [reactivateId, setReactivateId] = useState<string | null>(null)
  const [deactivateId, setDeactivateId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Key[] | null>(null)
  const {
    data: categories,
    isPending,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery(categoryTreeQuery())

  const { categoryTree, treeError } = useMemo<{
    categoryTree: CategoryTreeNode[]
    treeError: string | null
  }>(() => {
    try {
      return {
        categoryTree: buildCategoryTree(categories ?? []),
        treeError: null,
      }
    } catch (err) {
      return {
        categoryTree: [],
        treeError:
          err instanceof Error
            ? err.message
            : 'Không thể xây dựng cây danh mục.',
      }
    }
  }, [categories])

  const filteredTree = useMemo(
    () => filterCategoryTree(categoryTree, filters),
    [categoryTree, filters],
  )
  const parentIdsWithChildren = useMemo(() => {
    const ids = new Set<string>()
    for (const category of categories ?? []) {
      if (category.parent_id) ids.add(category.parent_id)
    }
    return ids
  }, [categories])
  const matchingCount = useMemo(
    () => countMatchingCategories(categories ?? [], filters),
    [categories, filters],
  )
  const totalCategories = categories?.length ?? 0
  const totalRootCategories = filteredTree.length
  const totalPages = Math.max(1, Math.ceil(totalRootCategories / limit))
  const currentPage = Math.min(page, totalPages)
  const paginatedTree = useMemo(
    () => paginateCategoryTree(filteredTree, currentPage, limit),
    [filteredTree, currentPage, limit],
  )

  useEffect(() => {
    if (
      !categories ||
      isPending ||
      isError ||
      treeError ||
      page === currentPage
    )
      return
    void navigate({
      search: (previous) => ({
        ...previous,
        page: currentPage === CATEGORY_DEFAULT_PAGE ? undefined : currentPage,
      }),
      replace: true,
    })
  }, [categories, currentPage, page, isPending, isError, treeError, navigate])

  const expandableIds = useMemo(
    () => getExpandableCategoryIds(paginatedTree),
    [paginatedTree],
  )
  const expandedRowKeys = expandedKeys ?? expandableIds
  const isAllExpanded =
    expandableIds.length > 0 &&
    expandableIds.every((id) => expandedRowKeys.includes(id))

  useEffect(() => {
    setExpandedKeys(null)
  }, [search.keyword, search.status, currentPage, limit])

  function handleFilterChange(next: CategoryFilters) {
    void navigate({
      search: {
        keyword: next.keyword?.trim() || undefined,
        status: next.status,
        page: undefined,
        limit: limit === CATEGORY_DEFAULT_LIMIT ? undefined : limit,
      },
      replace: true,
    })
  }

  function handleResetFilters() {
    setExpandedKeys(null)
    void navigate({ search: {}, replace: true })
  }

  function handlePaginationChange(nextPage: number, nextLimit: number) {
    const targetPage = nextLimit !== limit ? CATEGORY_DEFAULT_PAGE : nextPage
    void navigate({
      search: (previous) => ({
        ...previous,
        page: targetPage === CATEGORY_DEFAULT_PAGE ? undefined : targetPage,
        limit: nextLimit === CATEGORY_DEFAULT_LIMIT ? undefined : nextLimit,
      }),
    })
  }

  const showEmptySearch = !isPending && isFiltering && filteredTree.length === 0

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-2xl font-bold tracking-tight text-[#0F172A]">
            Quản lý danh mục ấn phẩm
          </h1>
          <p className="m-0 text-sm leading-6 text-[#475569]">
            Tổ chức cây danh mục phân cấp phục vụ phân loại sách giáo trình,
            sách tham khảo và tài liệu học tập.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            icon={isAllExpanded ? <CompressOutlined /> : <ExpandOutlined />}
            onClick={() => setExpandedKeys(isAllExpanded ? [] : null)}
            disabled={isPending || isError || expandableIds.length === 0}
            className="!h-9 !rounded-lg"
          >
            {isAllExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
          </Button>
          {canManage && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!categories || isError || Boolean(treeError)}
              onClick={() => setTarget({ mode: 'create', parentId: null })}
              className="!h-9 !rounded-lg"
            >
              Thêm mới
            </Button>
          )}
        </div>
      </div>

      <CategoryFilter
        filters={filters}
        onChange={handleFilterChange}
        onReset={handleResetFilters}
      />

      {isError ? (
        <QueryErrorState
          error={error}
          subject="danh sách danh mục ấn phẩm"
          onRetry={() => {
            void refetch()
          }}
        />
      ) : treeError ? (
        <Alert
          type="error"
          showIcon
          message="Dữ liệu danh mục không hợp lệ"
          description={treeError}
          action={
            <Button
              size="small"
              onClick={() => {
                void refetch()
              }}
            >
              Thử lại
            </Button>
          }
        />
      ) : showEmptySearch ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-14 shadow-sm">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <div className="flex flex-col items-center gap-1">
                <h2 className="m-0 text-base font-semibold text-[#0F172A]">
                  Không tìm thấy danh mục phù hợp
                </h2>
                <p className="m-0 text-sm text-[#64748B]">
                  Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc trạng thái.
                </p>
              </div>
            }
          >
            <Button
              icon={<ReloadOutlined />}
              onClick={handleResetFilters}
              className="!rounded-lg"
            >
              Đặt lại
            </Button>
          </Empty>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-4">
          <CategoryTable
            data={paginatedTree}
            filters={filters}
            loading={isPending || isFetching}
            parentIdsWithChildren={parentIdsWithChildren}
            expandedRowKeys={expandedRowKeys}
            onExpandedRowsChange={setExpandedKeys}
            onCreateChild={
              canManage
                ? (row) => setTarget({ mode: 'create', parentId: row.id })
                : undefined
            }
            onEdit={
              canManage
                ? (row) => setTarget({ mode: 'edit', id: row.id })
                : undefined
            }
            onReactivate={
              canManage ? (row) => setReactivateId(row.id) : undefined
            }
            onDeactivate={
              canManage ? (row) => setDeactivateId(row.id) : undefined
            }
            onDelete={canManage ? (row) => setDeleteId(row.id) : undefined}
          />
          {!isPending && totalRootCategories > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm text-[#64748B]" aria-live="polite">
                {isFiltering ? 'Tìm thấy ' : 'Tổng cộng '}
                <strong className="font-semibold text-[#0F172A]">
                  {isFiltering ? matchingCount : totalCategories}
                </strong>
                {isFiltering ? ' danh mục phù hợp' : ' danh mục'}
                <span className="mx-2 text-slate-300">|</span>
                <span>{totalRootCategories} danh mục gốc</span>
              </div>
              <Pagination
                current={currentPage}
                pageSize={limit}
                total={totalRootCategories}
                pageSizeOptions={CATEGORY_PAGE_SIZE_OPTIONS}
                showSizeChanger
                showQuickJumper={totalPages > 5}
                responsive
                onChange={handlePaginationChange}
                locale={{
                  items_per_page: ' / trang',
                  jump_to: 'Đến trang',
                  page: '',
                }}
              />
            </div>
          )}
        </div>
      )}

      {reactivateId && (
        <CategoryReactivateModal
          key={reactivateId}
          categoryId={reactivateId}
          onClose={() => setReactivateId(null)}
        />
      )}

      {deactivateId && (
        <CategoryDeactivateModal
          key={deactivateId}
          categoryId={deactivateId}
          onClose={() => setDeactivateId(null)}
          onRefresh={() => {
            void refetch()
          }}
        />
      )}

      {deleteId && (
        <CategoryDeleteModal
          key={deleteId}
          categoryId={deleteId}
          onClose={() => setDeleteId(null)}
          onRefresh={() => {
            void refetch()
          }}
        />
      )}

      {target && categories && !treeError && (
        <CategoryFormModal
          target={target}
          categories={categories}
          onClose={() => setTarget(null)}
          onSaved={() => {
            setTarget(null)
            setExpandedKeys(null)
          }}
        />
      )}
    </div>
  )
}
