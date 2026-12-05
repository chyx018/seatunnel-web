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

import { defineComponent, getCurrentInstance, toRefs, watch } from 'vue'
import { Form, FormItem, Input, Radio, Space, Tooltip } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { BulbOutlined } from '@ant-design/icons-vue'
import { useFormModal } from './use-form-modal'
import Modal from '@/components/modal'
import type { PropType } from 'vue'

const props = {
  showModal: {
    type: Boolean as PropType<boolean>,
    default: false
  },
  status: {
    type: Number as PropType<number>,
    default: 0
  },
  row: {
    type: Object as PropType<any>,
    default: {}
  }
}

const FormModal = defineComponent({
  props,
  emits: ['cancelModal', 'confirmModal'],
  setup(props, ctx) {
    const { t } = useI18n()
    const { state, handleValidate, clearForm } = useFormModal(props, ctx)
    const trim = getCurrentInstance()?.appContext.config.globalProperties.trim

    const handleCancel = () => {
      ctx.emit('cancelModal', props.showModal)
    }

    const handleConfirm = () => {
      handleValidate(props.status)
    }

    // naive 的 allowInput={trim}：不允许出现首尾空格的值
    const updateUsername = (value: string) => {
      state.model.username = trim(value) ? value : value.trim()
    }

    const updatePassword = (value: string) => {
      state.model.password = trim(value) ? value : value.trim()
    }

    const updateStatus = (value: number) => {
      state.model.status = value
    }

    watch(
      () => props.showModal,
      () => {
        clearForm()
        if (props.status === 1) {
          state.model.id = props.row.id
          state.model.username = props.row.name
          state.model.status = props.row.status
        }
        state.rules.password.required = props.row.id === undefined
      }
    )

    return {
      t,
      ...toRefs(state),
      trim,
      handleCancel,
      handleConfirm,
      updateUsername,
      updatePassword,
      updateStatus
    }
  },
  render() {
    return (
      <Modal
        title={
          this.status === 0
            ? this.t('user_manage.create')
            : this.t('user_manage.edit')
        }
        show={this.showModal}
        onCancel={this.handleCancel}
        onConfirm={this.handleConfirm}
        confirmDisabled={
          !this.model.username || (this.status === 0 && !this.model.password)
        }
      >
        {{
          default: () => (
            <Form model={this.model} rules={this.rules} ref='userManageForm'>
              <FormItem label={this.t('user_manage.username')} name='username'>
                <Space align='center'>
                  <Input
                    allowClear
                    maxlength={50}
                    showCount
                    style={{ width: '510px' }}
                    value={this.model.username}
                    onUpdate:value={this.updateUsername}
                  />
                  <Tooltip
                    title={this.t('user_manage.username_tips')}
                    placement='right'
                  >
                    <BulbOutlined
                      style={{ fontSize: '20px', cursor: 'pointer' }}
                    />
                  </Tooltip>
                </Space>
              </FormItem>
              <FormItem label={this.t('user_manage.password')} name='password'>
                <Space align='center'>
                  <Input.Password
                    allowClear
                    maxlength={6}
                    showCount
                    style={{ width: '510px' }}
                    value={this.model.password}
                    onUpdate:value={this.updatePassword}
                  />
                  <Tooltip
                    title={this.t('user_manage.password_tips')}
                    placement='right'
                  >
                    <BulbOutlined
                      style={{ fontSize: '20px', cursor: 'pointer' }}
                    />
                  </Tooltip>
                </Space>
              </FormItem>
              <FormItem label={this.t('user_manage.state')} name='status'>
                <Radio.Group
                  value={this.model.status}
                  onUpdate:value={this.updateStatus}
                >
                  <Radio value={0}>{this.t('user_manage.enable')}</Radio>
                  <Radio value={1}>{this.t('user_manage.disable')}</Radio>
                </Radio.Group>
              </FormItem>
            </Form>
          )
        }}
      </Modal>
    )
  }
})

export default FormModal
