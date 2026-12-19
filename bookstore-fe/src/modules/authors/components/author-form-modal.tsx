import { useEffect, useRef, useState } from 'react'
import { Alert, App, Button, Checkbox, Form, Input, Modal, Spin } from 'antd'
import { isApiError } from '../../../lib/api/client'
import { authorsApi, type AuthorDetail, type Match } from '../api'
import { useSaveAuthor } from '../queries'

type Props = {
  id: string | null
  onClose: () => void
  onSaved: () => void
}

function explain(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Không thể xử lý yêu cầu. Vui lòng thử lại.'
}

export function AuthorFormModal({ id, onClose, onSaved }: Props) {
  const { message } = App.useApp()
  const save = useSaveAuthor()
  const [detail, setDetail] = useState<AuthorDetail>()
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [problem, setProblem] = useState('')
  const [reload, setReload] = useState(0)
  const [stale, setStale] = useState(false)
  const [loading, setLoading] = useState(Boolean(id))
  const [busy, setBusy] = useState(false)
  const [matches, setMatches] = useState<Match[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const lock = useRef(false)
  const trimmed = name.trim()
  const checkName = Boolean(trimmed && trimmed !== detail?.data.name)

  useEffect(() => {
    if (!id) return
    let alive = true
    setLoading(true)
    setProblem('')
    setMatches([])
    setConfirmed(false)
    setDetail(undefined)
    authorsApi
      .get(id)
      .then((result) => {
        if (!alive) return
        setDetail(result)
        setName(result.data.name)
        setBio(result.data.bio ?? '')
        setStale(false)
      })
      .catch((error: unknown) => {
        if (alive) setProblem(explain(error))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [id, reload])

  useEffect(() => {
    if (!checkName || loading || (id && !detail)) return
    let alive = true
    const timer = window.setTimeout(() => {
      authorsApi
        .matches(trimmed)
        .then((rows) => {
          if (alive && !lock.current)
            setMatches(rows.filter((row) => row.id !== id))
        })
        .catch(() => {
          /* Recheck on submit before writing. */
        })
    }, 350)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [trimmed, id, checkName, loading, detail])

  async function submit() {
    if (lock.current || loading || stale || (id && !detail)) return
    if (!trimmed) {
      setProblem('Vui lòng nhập tên tác giả.')
      return
    }
    const input = { name: trimmed, bio: bio.trim() || null }
    if (
      detail &&
      input.name === detail.data.name &&
      input.bio === detail.data.bio
    ) {
      onClose()
      return
    }
    lock.current = true
    setBusy(true)
    setProblem('')
    try {
      if (checkName) {
        const current = (await authorsApi.matches(trimmed)).filter(
          (row) => row.id !== id,
        )
        if (
          current.length &&
          (!confirmed || JSON.stringify(current) !== JSON.stringify(matches))
        ) {
          setMatches(current)
          setConfirmed(false)
          return
        }
      }
      await save.mutateAsync({ input, detail })
      message.success(id ? 'Đã cập nhật tác giả.' : 'Đã thêm tác giả.')
      onSaved()
    } catch (error) {
      if (isApiError(error) && [412, 428].includes(error.status)) setStale(true)
      setProblem(explain(error))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const unavailable = Boolean(id && !detail)
  return (
    <Modal
      open
      centered
      width={560}
      title={id ? 'Chỉnh sửa tác giả' : 'Thêm tác giả'}
      onCancel={() => {
        if (!lock.current) onClose()
      }}
      closable={!busy}
      keyboard={!busy}
      maskClosable={false}
      onOk={submit}
      okText="Lưu"
      cancelText="Hủy bỏ"
      confirmLoading={busy}
      cancelButtonProps={{ disabled: busy }}
      okButtonProps={{
        disabled:
          loading || unavailable || stale || (matches.length > 0 && !confirmed),
      }}
    >
      {loading ? (
        <div className="py-8 text-center">
          <Spin />
        </div>
      ) : (
        <>
          {problem && (
            <Alert
              className="!mb-4"
              type="error"
              showIcon
              message={problem}
              action={
                unavailable || stale ? (
                  <Button size="small" onClick={() => setReload((x) => x + 1)}>
                    Tải lại
                  </Button>
                ) : undefined
              }
              description={
                stale
                  ? 'Tải lại sẽ thay thế nội dung đang nhập bằng hồ sơ mới nhất.'
                  : undefined
              }
            />
          )}
          {!unavailable && (
            <Form layout="vertical" disabled={busy || stale} onFinish={submit}>
              <Form.Item label="Tên tác giả" required htmlFor="author-name">
                <Input
                  id="author-name"
                  autoFocus
                  autoComplete="off"
                  maxLength={255}
                  showCount
                  value={name}
                  placeholder="Nhập họ tên tác giả"
                  onChange={(event) => {
                    setName(event.target.value)
                    if (event.target.value.trim() !== trimmed) {
                      setMatches([])
                      setConfirmed(false)
                    }
                    setProblem('')
                  }}
                />
              </Form.Item>
              {matches.length > 0 && (
                <Alert
                  className="!mb-5"
                  type="warning"
                  showIcon
                  message="Đã có tác giả trùng tên"
                  description={
                    <>
                      <div className="my-2 max-h-32 overflow-auto">
                        {matches.map((row) => (
                          <p key={row.id} className="mb-2 break-words">
                            <strong>
                              #{row.id} · {row.name}
                            </strong>{' '}
                            — {row.bio || 'Chưa có tiểu sử'}
                          </p>
                        ))}
                      </div>
                      <Checkbox
                        checked={confirmed}
                        onChange={(e) => setConfirmed(e.target.checked)}
                      >
                        Xác nhận đây là một tác giả khác trùng tên
                      </Checkbox>
                    </>
                  }
                />
              )}
              <Form.Item label="Tiểu sử" htmlFor="author-bio">
                <Input.TextArea
                  id="author-bio"
                  value={bio}
                  placeholder="Nhập tiểu sử, lĩnh vực chuyên môn…"
                  autoSize={{ minRows: 4, maxRows: 8 }}
                  onChange={(e) => setBio(e.target.value)}
                />
              </Form.Item>
            </Form>
          )}
        </>
      )}
    </Modal>
  )
}
