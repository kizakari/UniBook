import type {
  Category,
  CategoryFilters,
  CategorySelectOption,
  CategoryTreeNode,
} from './types'

// ========================================
// 1. Normalize Vietnamese search text
// ========================================

export function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
}

// ========================================
// 2. Build category lookup map
// ========================================

export function buildCategoryMap(
  categories: Category[],
): Map<string, Category> {
  return new Map(categories.map((category) => [category.id, category]))
}

// ========================================
// 3. Build category tree
// ========================================

export function buildCategoryTree(categories: Category[]): CategoryTreeNode[] {
  const nodeMap = new Map<string, CategoryTreeNode>()

  const roots: CategoryTreeNode[] = []

  for (const category of categories) {
    if (nodeMap.has(category.id)) {
      throw new Error('Dữ liệu danh mục bị trùng ID.')
    }

    nodeMap.set(category.id, {
      ...category,
    })
  }

  for (const node of nodeMap.values()) {
    if (node.parent_id === null) {
      roots.push(node)
      continue
    }

    const parent = nodeMap.get(node.parent_id)

    if (!parent) {
      throw new Error(`Không tìm thấy danh mục cha của "${node.name}".`)
    }

    if (!parent.children) {
      parent.children = []
    }

    parent.children.push(node)
  }

  // Validate hierarchy integrity
  const visited = new Set<string>()

  const stack = [...roots]

  while (stack.length > 0) {
    const node = stack.pop()

    if (!node) continue

    if (visited.has(node.id)) {
      throw new Error('Phát hiện vòng lặp trong cây danh mục.')
    }

    visited.add(node.id)

    if (node.children) {
      stack.push(...node.children)
    }
  }

  if (visited.size !== nodeMap.size) {
    throw new Error('Phát hiện vòng lặp trong cây danh mục.')
  }

  return roots
}

// ========================================
// 4. Flatten category tree
// ========================================

export function flattenCategoryTree(
  tree: CategoryTreeNode[],
): CategoryTreeNode[] {
  const result: CategoryTreeNode[] = []

  const stack = [...tree].reverse()

  while (stack.length > 0) {
    const node = stack.pop()

    if (!node) continue

    result.push(node)

    if (node.children?.length) {
      stack.push(...[...node.children].reverse())
    }
  }

  return result
}

// ========================================
// 5. Check category filter conditions
// ========================================

export function matchesCategoryFilters(
  category: Category,
  filters: CategoryFilters,
): boolean {
  const keyword = normalizeSearchText(filters.keyword ?? '')

  const matchesKeyword =
    !keyword || normalizeSearchText(category.name).includes(keyword)

  const matchesStatus = !filters.status || category.status === filters.status

  return matchesKeyword && matchesStatus
}

// ========================================
// 6. Check whether filters are active
// ========================================

export function hasCategoryFilters(filters: CategoryFilters): boolean {
  return Boolean(filters.keyword?.trim() || filters.status)
}

// ========================================
// 7. Filter tree and preserve ancestors
// ========================================

export function filterCategoryTree(
  tree: CategoryTreeNode[],
  filters: CategoryFilters,
): CategoryTreeNode[] {
  if (!hasCategoryFilters(filters)) {
    return tree
  }

  const result: CategoryTreeNode[] = []

  for (const node of tree) {
    const matches = matchesCategoryFilters(node, filters)

    const filteredChildren = node.children
      ? filterCategoryTree(node.children, filters)
      : []

    if (!matches && filteredChildren.length === 0) {
      continue
    }

    const filteredNode: CategoryTreeNode = {
      ...node,
    }

    if (filteredChildren.length > 0) {
      filteredNode.children = filteredChildren
    } else {
      delete filteredNode.children
    }

    result.push(filteredNode)
  }

  return result
}

// ========================================
// 8. Get expandable category IDs
// ========================================

export function getExpandableCategoryIds(tree: CategoryTreeNode[]): string[] {
  return flattenCategoryTree(tree)
    .filter((node) => Boolean(node.children?.length))
    .map((node) => node.id)
}

// ========================================
// 9. Get direct child categories
// ========================================

export function getChildCategories(
  categories: Category[],
  categoryId: string,
): Category[] {
  return categories.filter((category) => category.parent_id === categoryId)
}

// ========================================
// 10. Get all descendant category IDs
// ========================================

export function getDescendantCategoryIds(
  categories: Category[],
  categoryId: string,
): Set<string> {
  const childrenMap = new Map<string, string[]>()

  for (const category of categories) {
    if (category.parent_id === null) continue

    const children = childrenMap.get(category.parent_id) ?? []

    children.push(category.id)

    childrenMap.set(category.parent_id, children)
  }

  const descendants = new Set<string>()

  const visited = new Set<string>([categoryId])

  const stack = [categoryId]

  while (stack.length > 0) {
    const currentId = stack.pop()

    if (!currentId) continue

    const children = childrenMap.get(currentId) ?? []

    for (const childId of children) {
      if (visited.has(childId)) continue

      visited.add(childId)

      descendants.add(childId)

      stack.push(childId)
    }
  }

  return descendants
}

// ========================================
// 11. Get ancestor category IDs
// ========================================

export function getAncestorCategoryIds(
  categories: Category[],
  categoryId: string,
): string[] {
  const categoryMap = buildCategoryMap(categories)

  const ancestors: string[] = []

  const visited = new Set<string>([categoryId])

  let current = categoryMap.get(categoryId)

  while (current && current.parent_id !== null) {
    const parentId = current.parent_id

    if (visited.has(parentId)) break

    const parent = categoryMap.get(parentId)

    if (!parent) break

    visited.add(parentId)

    ancestors.push(parentId)

    current = parent
  }

  return ancestors.reverse()
}

// ========================================
// 12. Get category hierarchy path
// ========================================

export function getCategoryPath(
  categories: Category[],
  categoryId: string,
): string {
  const categoryMap = buildCategoryMap(categories)

  const category = categoryMap.get(categoryId)

  if (!category) return ''

  const ancestorIds = getAncestorCategoryIds(categories, categoryId)

  const names = ancestorIds
    .map((id) => categoryMap.get(id)?.name)
    .filter((name): name is string => Boolean(name))

  names.push(category.name)

  return names.join(' / ')
}

// ========================================
// 13. BR-PRO-54: Validate parent selection
// ========================================

export function isValidParentCategory(
  categories: Category[],
  parentId: string | null,
  currentCategoryId?: string,
): boolean {
  if (parentId === null) {
    return true
  }

  const parent = categories.find((category) => category.id === parentId)

  if (!parent || parent.status !== 'ACTIVE') {
    return false
  }

  if (!currentCategoryId) {
    return true
  }

  if (parentId === currentCategoryId) {
    return false
  }

  const descendants = getDescendantCategoryIds(categories, currentCategoryId)

  return !descendants.has(parentId)
}

// ========================================
// 14. Build parent category TreeSelect options
// ========================================

export function buildCategorySelectOptions(
  categories: Category[],
  currentCategoryId?: string,
): CategorySelectOption[] {
  const tree = buildCategoryTree(categories)

  const excludedIds = new Set<string>()

  if (currentCategoryId) {
    excludedIds.add(currentCategoryId)

    const descendants = getDescendantCategoryIds(categories, currentCategoryId)

    for (const id of descendants) {
      excludedIds.add(id)
    }
  }

  function mapOptions(nodes: CategoryTreeNode[]): CategorySelectOption[] {
    const options: CategorySelectOption[] = []

    for (const node of nodes) {
      if (excludedIds.has(node.id)) continue

      const children = node.children ? mapOptions(node.children) : []

      if (node.status !== 'ACTIVE' && children.length === 0) {
        continue
      }

      const option: CategorySelectOption = {
        value: node.id,
        label: node.name,
        disabled: node.status !== 'ACTIVE',
      }

      if (children.length > 0) {
        option.children = children
      }

      options.push(option)
    }

    return options
  }

  return mapOptions(tree)
}

// ========================================
// 15. BR-PRO-56: Check active children
// ========================================

export function hasActiveChildren(
  categories: Category[],
  categoryId: string,
): boolean {
  return categories.some(
    (category) =>
      category.parent_id === categoryId && category.status === 'ACTIVE',
  )
}

// ========================================
// 16. Count active child categories
// ========================================

export function countActiveChildren(
  categories: Category[],
  categoryId: string,
): number {
  return categories.filter(
    (category) =>
      category.parent_id === categoryId && category.status === 'ACTIVE',
  ).length
}

// ========================================
// 17. Check category deactivation eligibility
// ========================================

export function canDeactivateCategory(
  category: Category,
  categories: Category[],
): boolean {
  return (
    category.status === 'ACTIVE' && !hasActiveChildren(categories, category.id)
  )
}

// ========================================
// 18. Check whether a child can be created
// ========================================

export function canCreateChildCategory(category: Category): boolean {
  return category.status === 'ACTIVE'
}

// ========================================
// 19. Paginate root categories
// ========================================

export function paginateCategoryTree(
  tree: CategoryTreeNode[],
  page: number,
  limit: number,
): CategoryTreeNode[] {
  if (
    !Number.isInteger(page) ||
    !Number.isInteger(limit) ||
    page < 1 ||
    limit < 1
  ) {
    return []
  }

  const start = (page - 1) * limit

  const end = start + limit

  return tree.slice(start, end)
}

// ========================================
// 20. Count matching category records
// ========================================

export function countMatchingCategories(
  categories: Category[],
  filters: CategoryFilters,
): number {
  return categories.filter((category) =>
    matchesCategoryFilters(category, filters),
  ).length
}
