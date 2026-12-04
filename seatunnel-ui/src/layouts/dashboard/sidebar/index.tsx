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

import { defineComponent, ref, computed, PropType } from 'vue'
import { LayoutSider, Menu } from 'ant-design-vue'
import { LeftOutlined, RightOutlined } from '@ant-design/icons-vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

const Sidebar = defineComponent({
  name: 'Sidebar',
  props: {
    sideKey: {
      type: String as PropType<string>,
      default: ''
    }
  },
  setup() {
    const router = useRouter()
    const { t } = useI18n()
    const collapsedRef = ref(false)

    const sideMenuOptions = computed(() => [
      {
        key: 'synchronization-definition',
        label: t('menu.sync_task_definition')
      },
      {
        key: 'synchronization-instance',
        label: t('menu.sync_task_instance')
      }
    ])

    const handleMenuClick = ({ key }: { key: string }) => {
      router.push({ path: `/task/${key}` })
    }

    return {
      collapsedRef,
      sideMenuOptions,
      handleMenuClick
    }
  },
  render() {
    return (
      <LayoutSider
        class='dashboard-sider'
        width={196}
        collapsedWidth={48}
        collapsible
        collapsed={this.collapsedRef}
        trigger={
          <span style={{ color: 'rgba(128, 128, 128, 0.85)' }}>
            {this.collapsedRef ? <RightOutlined /> : <LeftOutlined />}
          </span>
        }
        onCollapse={(collapsed: boolean) => (this.collapsedRef = collapsed)}
      >
        <Menu
          selectedKeys={[this.$props.sideKey]}
          items={this.sideMenuOptions}
          onClick={this.handleMenuClick}
        />
      </LayoutSider>
    )
  }
})

export default Sidebar
