/*
 * Licensed to the Apache Software Foundation (ASF) under one or more
 * contributor license agreements.  See the NOTICE file distributed with
 * this work for additional information regarding copyright ownership.
 * The ASF licenses this file to You under the Apache License, Version 2.0
 * (the "License"); you may not use this file except in compliance with
 * the License.  You may obtain a copy of the License at
 *
 *    http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { defineComponent, toRefs, getCurrentInstance } from 'vue'
import { Form, FormItem, Input, Button, Checkbox, Select } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useForm } from './use-form'

const Login = defineComponent({
  setup() {
    const { t } = useI18n()
    const { state, handleLogin } = useForm()
    const trim = getCurrentInstance()?.appContext.config.globalProperties.trim

    return {
      t,
      ...toRefs(state),
      trim,
      handleLogin
    }
  },
  render() {
    return (
      <div class='w-full h-screen bg-gray-100 flex items-center justify-center'>
        <div class='w-96 bg-white px-16 py-20 border border-gray-100 rounded-2xl'>
          <h2 class='text-2xl mb-8 font-bold'>
            {this.t('login.login_to_sea_tunnel')}
          </h2>
          <Form model={this.loginForm} rules={this.rules} layout='vertical' class='mb-4'>
            <FormItem label={this.t('login.username')} name='username'>
              <Input
                allowClear
                value={this.loginForm.username}
                onUpdate:value={(value: string) => (this.loginForm.username = value)}
                placeholder={this.t('login.username_tips')}
                autofocus
                onPressEnter={this.handleLogin}
              />
            </FormItem>
            <FormItem label={this.t('login.password')} name='password'>
              <Input.Password
                allowClear
                value={this.loginForm.password}
                onUpdate:value={(value: string) => (this.loginForm.password = value)}
                placeholder={this.t('login.password_tips')}
                onPressEnter={this.handleLogin}
              />
            </FormItem>
            <FormItem label={this.t('login.select_workspace')} name='selectedWorkspace'>
              <Select
                value={this.loginForm.selectedWorkspace}
                onUpdate:value={(value: string) =>
                  (this.loginForm.selectedWorkspace = value)
                }
                options={this.workspaces.map((workspace: string) => ({
                  label: workspace,
                  value: workspace
                }))}
                placeholder={this.t('login.select_workspace_tips')}
              />
            </FormItem>
            <FormItem>
              <Checkbox
                checked={this.loginForm.useLdap}
                onChange={(event: any) => (this.loginForm.useLdap = event.target.checked)}
              >
                {this.t('login.use_ldap')}
              </Checkbox>
            </FormItem>
          </Form>
          <Button
            type='primary'
            block
            disabled={
              !this.loginForm.username ||
              !this.loginForm.password ||
              !this.loginForm.selectedWorkspace
            }
            onClick={this.handleLogin}
          >
            {this.t('login.login')}
          </Button>
        </div>
      </div>
    )
  }
})

export default Login
