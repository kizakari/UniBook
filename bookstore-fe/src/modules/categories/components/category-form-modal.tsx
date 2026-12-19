import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, App, Button, Form, Input, Modal, Spin, TreeSelect } from 'antd'
import { isApiError } from '../../../lib/api/client'
import { applyApiFieldErrors } from '../../../lib/api/form-errors'
import { categoryApi } from '../api'
import { useCreateCategory, useUpdateCategory } from '../queries'
import type {
  Category,
  CategoryDetail,
  CategoryFormValues,
  CategoryUpdateInput,
  CategorySelectOption,
} from '../types'
import {
  buildCategorySelectOptions,
  isValidParentCategory,
  normalizeSearchText,
} from '../utils'

export type CategoryFormTarget =
  { mode: 'create'; parentId: string | null } | { mode: 'edit'; id: string }

interface Props {
  target: CategoryFormTarget
  categories: Category[]
  onClose: () => void
  onSaved: (category: Category) => void
}

function errorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Không thể xử lý yêu cầu. Vui lòng thử lại.'
}

function changes(
  original: Category,
  values: CategoryFormValues,
): CategoryUpdateInput {
  const patch: CategoryUpdateInput = {}
  const name = values.name.trim()
  const parentId = values.parent_id ?? null
  const description = values.description?.trim() || null
  if (name !== original.name) patch.name = name
  if (parentId !== original.parent_id) patch.parent_id = parentId
  if (description !== original.description) patch.description = description
  return patch
}

function formValues(
  target: CategoryFormTarget,
  snapshot: CategoryDetail | null,
): CategoryFormValues {
  if (target.mode === 'create') {
    return { name: '', parent_id: target.parentId, description: '' }
  }
  if (!snapshot || snapshot.data.id !== target.id) {
    throw new Error('Không tìm thấy dữ liệu danh mục cần sửa.')
  }
  const { name, parent_id, description } = snapshot.data
  return { name, parent_id, description: description ?? '' }
}

function containsParent(items: CategorySelectOption[], id: string): boolean {
  return items.some(
    (item) =>
      item.value === id || (item.children && containsParent(item.children, id)),
  )
}

export function CategoryFormModal(props: Props) {
  const { target } = props
  const key =
    target.mode === 'edit'
      ? 'edit-' + target.id
      : 'create-' + (target.parentId ?? 'root')
  return <CategoryLoader key={key} {...props} />
}

// Load the record and its ETag together before mounting the edit form.
function CategoryLoader(props: Props) {
  const { target, onClose } = props
  const editId = target.mode === 'edit' ? target.id : undefined
  const [snapshot, setSnapshot] = useState<CategoryDetail | null>(null)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)

  function refresh() {
    setLoadError('')
    setSnapshot(null)
    setReload((n) => n + 1)
  }

  useEffect(() => {
    if (!editId) return
    let active = true
    categoryApi
      .get(editId)
      .then((detail) => {
        if (!active) return
        if (detail.data.id !== editId) {
          setLoadError('Dữ liệu trả về không khớp với danh mục đã chọn.')
          return
        }
        setSnapshot(detail)
      })
      .catch((error: unknown) => {
        if (active) setLoadError(errorText(error))
      })
    return () => {
      active = false
    }
  }, [editId, reload])

  if (editId && !snapshot) {
    return (
      <Modal
        open
        centered
        width={540}
        title="Chỉnh sửa danh mục"
        onCancel={onClose}
        footer={null}
      >
        {loadError ? (
          <Alert
            type="error"
            showIcon
            message={loadError}
            action={<Button onClick={refresh}>Thử lại</Button>}
          />
        ) : (
          <div className="flex justify-center py-12">
            <Spin />
          </div>
        )}
      </Modal>
    )
  }
  return <CategoryEditor {...props} snapshot={snapshot} refresh={refresh} />
}

function CategoryEditor({
  target,
  categories,
  onClose,
  onSaved,
  snapshot,
  refresh,
}: Props & { snapshot: CategoryDetail | null; refresh: () => void }) {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<CategoryFormValues>()
  const create = useCreateCategory()
  const update = useUpdateCategory()
  const editId = snapshot?.data.id
  const [saveError, setSaveError] = useState('')
  const [stale, setStale] = useState(false)
  const submitting = useRef(false)
  const saving = create.isPending || update.isPending

  const initialValues = useMemo(
    () => formValues(target, snapshot),
    [target, snapshot],
  )

  // Initialize exactly once per selected record. Background queries must not overwrite a draft.
  useEffect(() => {
    form.resetFields()
  }, [form, initialValues])

  const options = useMemo(() => {
    const items = buildCategorySelectOptions(categories, editId)
    const id = snapshot?.data.parent_id
    if (id && !containsParent(items, id)) {
      const parent = categories.find((row) => row.id === id)
      items.push({
        value: id,
        label: parent
          ? parent.name + ' (Ngừng sử dụng)'
          : 'Danh mục hiện tại #' + id,
        disabled: true,
      })
    }
    return items
  }, [categories, editId, snapshot])

  const watchedParent = Form.useWatch('parent_id', form)
  const parentId =
    watchedParent === undefined ? initialValues.parent_id : watchedParent
  const parent = categories.find((row) => row.id === parentId)
  const grandparent = categories.find((row) => row.id === parent?.parent_id)

  function confirmDiscard(action: () => void) {
    if (submitting.current) return
    if (!form.isFieldsTouched()) {
      action()
      return
    }
    modal.confirm({
      title: 'Bỏ các thay đổi chưa lưu?',
      content: 'Nội dung vừa nhập sẽ không được lưu.',
      okText: 'Bỏ thay đổi',
      cancelText: 'Tiếp tục chỉnh sửa',
      okButtonProps: { danger: true },
      onOk: action,
    })
  }

  async function submit(values: CategoryFormValues) {
    if (submitting.current || stale) return
    const parentId = values.parent_id ?? null
    if (editId && !snapshot) return
    if (
      (!snapshot || parentId !== snapshot.data.parent_id) &&
      !isValidParentCategory(categories, parentId, editId)
    ) {
      form.setFields([
        {
          name: 'parent_id',
          errors: ['Vui lòng chọn danh mục cha hợp lệ, đang sử dụng.'],
        },
      ])
      return
    }
    submitting.current = true
    setSaveError('')
    try {
      let result: CategoryDetail
      if (snapshot) {
        const input = changes(snapshot.data, values)
        if (!Object.keys(input).length) {
          message.info('Chưa có thay đổi để lưu.')
          return
        }
        result = await update.mutateAsync({
          id: snapshot.data.id,
          input,
          ifMatch: snapshot.etag,
        })
      } else {
        result = await create.mutateAsync({
          name: values.name.trim(),
          parent_id: parentId,
          description: values.description?.trim() || null,
        })
      }
      message.success(snapshot ? 'Đã cập nhật danh mục.' : 'Đã thêm danh mục.')
      onSaved(result.data)
    } catch (error) {
      if (
        isApiError(error) &&
        editId &&
        (error.status === 412 ||
          error.status === 428 ||
          error.code === 'STALE_VERSION')
      ) {
        setStale(true)
        setSaveError(
          'Phiên bản danh mục đã thay đổi. Tải lại dữ liệu trước khi lưu tiếp.',
        )
      } else if (!applyApiFieldErrors(form, error)) {
        setSaveError(errorText(error))
      }
    } finally {
      submitting.current = false
    }
  }

  return (
    <Modal
      open
      width={540}
      centered
      title={
        editId
          ? 'Chỉnh sửa danh mục'
          : parentId
            ? 'Thêm danh mục con'
            : 'Thêm danh mục mới'
      }
      okText="Lưu"
      cancelText="Hủy bỏ"
      confirmLoading={saving}
      okButtonProps={{ disabled: stale || saving }}
      cancelButtonProps={{ disabled: saving }}
      closable={!saving}
      keyboard={!saving}
      maskClosable={false}
      onCancel={() => confirmDiscard(onClose)}
      onOk={() => form.submit()}
    >
      <Form<CategoryFormValues>
        form={form}
        layout="vertical"
        initialValues={initialValues}
        onFinish={submit}
        disabled={saving}
        className="!mt-5"
      >
        {saveError && (
          <Alert
            className="!mb-4"
            type="error"
            showIcon
            message={saveError}
            action={
              stale ? (
                <Button size="small" onClick={() => confirmDiscard(refresh)}>
                  Tải lại
                </Button>
              ) : undefined
            }
          />
        )}
        {!editId && parent && (
          <section
            aria-label="Thông tin danh mục cha"
            className="mb-4 rounded-lg border border-[#E2E8F0] bg-slate-50 p-4 text-sm"
          >
            <div className="mb-2 font-semibold text-[#006A63]">
              Thông tin danh mục cha
            </div>
            <dl className="m-0 grid grid-cols-[110px_minmax(0,1fr)] gap-2 text-[#475569]">
              <dt>Tên danh mục</dt>
              <dd className="m-0 break-words font-semibold text-[#0F172A]">
                {parent.name}
              </dd>
              <dt>Danh mục cha</dt>
              <dd className="m-0 break-words">
                {grandparent?.name ??
                  (parent.parent_id
                    ? '#' + parent.parent_id
                    : 'Không có (Danh mục gốc)')}
              </dd>
              <dt>Mô tả</dt>
              <dd className="m-0 max-h-24 overflow-auto whitespace-pre-wrap break-words">
                {parent.description || 'Chưa có mô tả'}
              </dd>
            </dl>
          </section>
        )}
        <Form.Item
          name="name"
          label={!editId && parent ? 'Tên danh mục con' : 'Tên danh mục'}
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Vui lòng nhập tên danh mục.',
            },
            { max: 255, message: 'Tên danh mục tối đa 255 ký tự.' },
          ]}
        >
          <Input autoFocus maxLength={255} placeholder="Nhập tên danh mục" />
        </Form.Item>

        <Form.Item
          name="parent_id"
          label="Danh mục cha"
          normalize={(value) => value ?? null}
          extra="Để trống nếu đây là danh mục gốc."
        >
          <TreeSelect
            allowClear
            showSearch
            treeDefaultExpandAll
            treeNodeLabelProp="label"
            treeData={options}
            fieldNames={{
              label: 'label',
              value: 'value',
              children: 'children',
            }}
            placeholder="Không có (Danh mục gốc)"
            notFoundContent="Không có danh mục cha phù hợp"
            filterTreeNode={(text, node) =>
              normalizeSearchText(String(node.label ?? '')).includes(
                normalizeSearchText(text),
              )
            }
          />
        </Form.Item>

        <Form.Item
          name="description"
          label={!editId && parent ? 'Mô tả danh mục con' : 'Mô tả'}
          className="!mb-2"
          getValueProps={(value) => ({ value: value ?? '' })}
        >
          <Input.TextArea rows={3} placeholder="Nhập mô tả danh mục" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
