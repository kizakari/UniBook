import { Alert, Button, Checkbox, Form, Input } from 'antd'
import { useRouter } from '@tanstack/react-router'
import { isApiError } from '../../lib/api/client'
import { safeRedirect, useLogin, type LoginInput } from './api'

export type LoginValues = LoginInput

export function LoginForm({ redirect }: { redirect?: string }) {
  const router = useRouter()
  const login = useLogin()

  async function handleFinish(values: LoginValues) {
    try {
      await login.mutateAsync({
        username: values.username.trim(),
        password: values.password,
        remember: values.remember,
      })
      router.history.push(safeRedirect(redirect))
    } catch {
      // Lỗi hiện ở Alert bên dưới.
    }
  }

  const error = login.error
  const errorMessage = isApiError(error)
    ? error.status === 0 || error.status >= 500
      ? 'Không kết nối được máy chủ. Vui lòng thử lại sau.'
      : error.message
    : error
      ? 'Đăng nhập không thành công.'
      : null

  return (
    <Form<LoginValues>
      layout="vertical"
      requiredMark={false}
      initialValues={{ remember: true }}
      onFinish={handleFinish}
      onValuesChange={() => login.error && login.reset()}
      disabled={login.isPending}
    >
      {errorMessage && (
        <Alert
          className="mb-4"
          type="error"
          showIcon
          message={errorMessage}
          role="alert"
        />
      )}
      <Form.Item
        label="Tên đăng nhập"
        name="username"
        rules={[
          {
            required: true,
            whitespace: true,
            message: 'Vui lòng nhập tên đăng nhập.',
          },
          { max: 50, message: 'Tên đăng nhập tối đa 50 ký tự.' },
        ]}
      >
        <Input size="large" autoComplete="username" autoFocus />
      </Form.Item>
      <Form.Item
        label="Mật khẩu"
        name="password"
        rules={[{ required: true, message: 'Vui lòng nhập mật khẩu.' }]}
      >
        <Input.Password size="large" autoComplete="current-password" />
      </Form.Item>
      <Form.Item name="remember" valuePropName="checked">
        <Checkbox>Ghi nhớ đăng nhập</Checkbox>
      </Form.Item>
      <Button
        type="primary"
        htmlType="submit"
        size="large"
        block
        loading={login.isPending}
      >
        Đăng nhập
      </Button>
    </Form>
  )
}
