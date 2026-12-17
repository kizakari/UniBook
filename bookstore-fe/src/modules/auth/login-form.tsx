import { useState } from 'react'
import { App, Button, Checkbox, Form, Input } from 'antd'

export interface LoginValues {
  username: string
  password: string
  remember: boolean
}

export function LoginForm() {
  const { message } = App.useApp()
  const [submitting, setSubmitting] = useState(false)

  // Chưa có API đăng nhập: DB chưa có cột mật khẩu/vai trò và cách xác thực chưa chốt.
  // Khi có API, thay phần thân hàm này bằng lời gọi server function đăng nhập.
  async function handleFinish(_values: LoginValues) {
    setSubmitting(true)
    try {
      await new Promise((resolve) => setTimeout(resolve, 400))
      message.info('Chức năng đăng nhập chưa được kết nối với máy chủ.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Form<LoginValues>
      layout="vertical"
      requiredMark={false}
      initialValues={{ remember: true }}
      onFinish={handleFinish}
      disabled={submitting}
    >
      <Form.Item
        label="Tên đăng nhập"
        name="username"
        rules={[
          {
            required: true,
            whitespace: true,
            message: 'Vui lòng nhập tên đăng nhập.',
          },
          { max: 255, message: 'Tên đăng nhập tối đa 255 ký tự.' },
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
        loading={submitting}
      >
        Đăng nhập
      </Button>
    </Form>
  )
}
