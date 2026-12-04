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

import { defineComponent, h } from 'vue'
import { Button, Dropdown, Menu, Space } from 'ant-design-vue'
import { useUserDropdown } from './use-user-dropdown'
import { useUserStore } from '@/store/user'
import {
  DownOutlined,
  LogoutOutlined,
  QuestionCircleOutlined,
  SettingOutlined,
  UserOutlined
} from '@ant-design/icons-vue'
import { useI18n } from 'vue-i18n'
import type { UserDetail } from '@/service/user/types'

const User = defineComponent({
  name: 'User',
  setup() {
    const { handleSelect } = useUserDropdown()
    const { t } = useI18n()
    const userDetail = useUserStore()

    return {
      t,
      handleSelect,
      userDetail
    }
  },
  render() {
    const items = [
      {
        key: 'help',
        label: this.t('menu.help'),
        icon: () => h(QuestionCircleOutlined)
      },
      {
        key: 'setting',
        label: this.t('menu.setting'),
        icon: () => h(SettingOutlined)
      },
      {
        key: 'logout',
        label: this.t('menu.logout'),
        icon: () => h(LogoutOutlined)
      }
    ]

    return (
      <Dropdown
        trigger={['click']}
        overlay={
          <Menu
            items={items}
            onClick={({ key }: { key: string }) => this.handleSelect(key)}
          />
        }
      >
        <Button type='text'>
          <Space>
            <UserOutlined />
            <span>{(this.userDetail.getUserInfo as UserDetail).name}</span>
            <DownOutlined />
          </Space>
        </Button>
      </Dropdown>
    )
  }
})

export default User
