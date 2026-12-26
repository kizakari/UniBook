import {
  Button,
  Empty,
  Form,
  Input,
  InputNumber,
  Select,
  Table,
  Tooltip,
} from 'antd'
import {
  BookOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { formatDate } from '../../lib/format'
import { permissions, useCurrentUser } from '../admin/current-user'
import { QueryErrorState } from '../admin/states'
import {
  type Filters,
  type Refs,
  type Summary,
  listQuery,
  states,
  kinds,
  formats,
  options,
  src,
} from './api'
import { Header, panel, State } from './shared'

export function ProductList({
  filters,
  apply,
  open,
  refs,
}: {
  filters: Filters
  apply: (x: Filters) => void
  open: (id?: string, edit?: boolean) => void
  refs: Refs
}) {
  const user = useCurrentUser()
  const canManage = permissions.manageProducts(user)
  const result = useQuery(listQuery(filters))
  const [form] = Form.useForm<Filters>()
  const page = filters.page ?? 1
  const limit = filters.limit ?? 20
  const submit = (v: Filters) => {
    const clean = Object.fromEntries(
      Object.entries(v)
        .map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x])
        .filter(([, x]) => Boolean(x)),
    )
    apply({ ...clean, limit })
  }
  return (
    <>
      <Header
        title="Danh sách ấn phẩm"
        sub="Tra cứu và quản lý sách, giáo trình và tài liệu học tập."
      >
        {canManage && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => open()}>
            Thêm ấn phẩm
          </Button>
        )}
      </Header>
      <Form
        form={form}
        layout="vertical"
        initialValues={filters}
        onFinish={submit}
        className={panel}
      >
        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2 xl:grid-cols-4">
          <Form.Item name="keyword" label="Tìm kiếm" className="sm:col-span-2">
            <Input
              prefix={<SearchOutlined />}
              allowClear
              maxLength={255}
              placeholder="Tên ấn phẩm, tác giả, ISBN, SKU…"
            />
          </Form.Item>
          <Form.Item name="category_id" label="Danh mục">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Tất cả danh mục"
              options={refs.categories.map((c) => ({
                label: c.name,
                value: c.id,
              }))}
            />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái">
            <Select
              allowClear
              placeholder="Tất cả trạng thái"
              options={options(states)}
            />
          </Form.Item>
          <Form.Item name="variant_type" label="Loại biến thể">
            <Select
              allowClear
              placeholder="Tất cả loại"
              options={options(kinds)}
            />
          </Form.Item>
          <Form.Item name="format" label="Định dạng">
            <Select
              allowClear
              placeholder="Tất cả định dạng"
              options={options(formats)}
            />
          </Form.Item>
          <Form.Item name="author_id" label="Tác giả">
            <Select
              showSearch
              optionFilterProp="label"
              allowClear
              placeholder="Tất cả tác giả"
              options={refs.authors}
            />
          </Form.Item>
          <Form.Item name="publisher" label="Nhà xuất bản">
            <Input allowClear maxLength={255} />
          </Form.Item>
          <Form.Item name="publication_year" label="Năm xuất bản">
            <InputNumber className="!w-full" min={1} max={9999} precision={0} />
          </Form.Item>
          <Form.Item name="language" label="Ngôn ngữ">
            <Input allowClear maxLength={20} />
          </Form.Item>
          <div className="flex flex-wrap gap-2 pt-7 sm:col-span-2 sm:justify-end">
            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                form.setFieldsValue({
                  keyword: '',
                  publisher: '',
                  language: '',
                  publication_year: undefined,
                  author_id: undefined,
                  category_id: undefined,
                  status: undefined,
                  variant_type: undefined,
                  format: undefined,
                })
                apply({})
              }}
            >
              Đặt lại bộ lọc
            </Button>
            <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
              Tìm kiếm
            </Button>
          </div>
        </div>
      </Form>
      {result.isError ? (
        <QueryErrorState
          error={result.error}
          subject="ấn phẩm"
          onRetry={() => {
            void result.refetch()
          }}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <Table<Summary>
            rowKey="id"
            size="middle"
            scroll={{ x: 1110 }}
            loading={result.isFetching}
            dataSource={result.data?.data ?? []}
            tableLayout="fixed"
            locale={{
              emptyText: <Empty description="Không tìm thấy ấn phẩm phù hợp" />,
            }}
            pagination={{
              current: page,
              pageSize: limit,
              total: result.data?.meta.total ?? 0,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              showTotal: (n) => n + ' ấn phẩm',
              onChange: (next, size) =>
                apply({
                  ...filters,
                  page: size === limit ? next : 1,
                  limit: size,
                }),
            }}
            columns={[
              {
                title: 'Ấn phẩm',
                width: 285,
                render: (_, row) => (
                  <button
                    className="flex w-full cursor-pointer items-center gap-3 text-left"
                    onClick={() => open(row.id)}
                  >
                    {row.primary_image ? (
                      <img
                        className="h-14 w-10 shrink-0 rounded object-cover"
                        alt=""
                        src={src(row.id, row.primary_image.id)}
                      />
                    ) : (
                      <BookOutlined className="rounded bg-teal-50 p-3 text-lg text-teal-800" />
                    )}
                    <span className="min-w-0">
                      <strong className="line-clamp-2 break-words text-teal-800">
                        {row.title}
                      </strong>
                      <small className="text-slate-500">#{row.id}</small>
                    </span>
                  </button>
                ),
              },
              { title: 'Danh mục', dataIndex: 'category_name', ellipsis: true },
              {
                title: 'Nhà xuất bản / Năm',
                render: (_, row) => (
                  <>
                    {row.publisher || '—'}
                    <div className="text-xs text-slate-500">
                      {row.publication_year}
                    </div>
                  </>
                ),
              },
              {
                title: 'Biến thể',
                dataIndex: 'variant_count',
                align: 'center',
                width: 90,
              },
              {
                title: 'Trạng thái',
                width: 165,
                render: (_, row) => <State value={row.status} />,
              },
              {
                title: 'Cập nhật',
                width: 120,
                render: (_, row) => formatDate(row.updated_at),
              },
              {
                title: 'Thao tác',
                width: 110,
                fixed: 'right',
                align: 'right',
                render: (_, row) => (
                  <>
                    <Tooltip title="Xem hồ sơ">
                      <Button
                        aria-label="Xem hồ sơ"
                        type="text"
                        icon={<EyeOutlined />}
                        onClick={() => open(row.id)}
                      />
                    </Tooltip>
                    {canManage && row.status !== 'ARCHIVED' && (
                      <Tooltip title="Chỉnh sửa">
                        <Button
                          type="text"
                          aria-label="Chỉnh sửa"
                          icon={<EditOutlined />}
                          onClick={() => open(row.id, true)}
                        />
                      </Tooltip>
                    )}
                  </>
                ),
              },
            ]}
          />
        </div>
      )}
    </>
  )
}
