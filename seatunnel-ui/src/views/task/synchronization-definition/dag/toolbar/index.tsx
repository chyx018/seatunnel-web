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

import { defineComponent, reactive } from 'vue'
import { Button, Card, Space, Tooltip } from 'ant-design-vue'
import {
  CopyOutlined,
  CloseCircleOutlined,
  SaveOutlined,
  DeleteRowOutlined,
  FullscreenOutlined,
  FormatPainterOutlined,
  FullscreenExitOutlined,
  SettingOutlined
} from '@ant-design/icons-vue'
import { useI18n } from 'vue-i18n'
import { useTextCopy } from '@/hooks'
import { useRoute, useRouter } from 'vue-router'
import { useFullscreen } from '@vueuse/core'
import { LayoutModal } from './layout-modal'
import { TaskSettingModal } from './task-setting-modal'
import { useSynchronizationDefinitionStore } from '@/store/synchronization-definition'
import type { Router } from 'vue-router'

const DagToolbar = defineComponent({
  name: 'DagToolbar',
  emits: ['delete', 'save', 'layout'],
  setup(props, { emit }) {
    const state = reactive({
      showLayoutModal: false,
      showSettingModal: false
    })
    const { t } = useI18n()
    const { copy } = useTextCopy()
    const { isFullscreen, toggle } = useFullscreen()
    const router: Router = useRouter()
    const route = useRoute()
    const dagStore = useSynchronizationDefinitionStore()
    const onSave = () => {
      emit('save')
    }

    const onClose = () => {
      router.push({
        name: 'synchronization-definition',
        query: {
          project: route.query.project,
          global: route.query.global
        }
      })
    }

    const onDelete = () => {
      emit('delete')
    }

    const onLayout = (
      layoutType: 'grid' | 'dagre',
      cols: number,
      rows: number
    ) => {
      state.showLayoutModal = false
      emit('layout', layoutType, cols, rows)
    }

    return () => (
      <>
        <Card>
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space align='center'>
              <span>{dagStore.getDagInfo.name}</span>
              <Tooltip title={t('project.synchronization_definition.copy')}>
                <Button
                  type='text'
                  shape='circle'
                  icon={<CopyOutlined />}
                  onClick={() => {
                    copy(dagStore.getDagInfo.name)
                  }}
                />
              </Tooltip>
            </Space>
            <Space>
              <Tooltip title={t('project.synchronization_definition.setting')}>
                <Button
                  type='primary'
                  ghost
                  shape='circle'
                  icon={<SettingOutlined />}
                  onClick={() => void (state.showSettingModal = true)}
                />
              </Tooltip>
              <Tooltip title={t('project.synchronization_definition.delete')}>
                <Button
                  danger
                  ghost
                  shape='circle'
                  icon={<DeleteRowOutlined />}
                  onClick={onDelete}
                />
              </Tooltip>
              <Tooltip
                title={
                  isFullscreen.value
                    ? t('project.synchronization_definition.close_full_screen')
                    : t('project.synchronization_definition.open_full_screen')
                }
              >
                <Button
                  type='primary'
                  ghost
                  shape='circle'
                  icon={
                    isFullscreen.value ? (
                      <FullscreenExitOutlined />
                    ) : (
                      <FullscreenOutlined />
                    )
                  }
                  onClick={toggle}
                />
              </Tooltip>
              <Tooltip title={t('project.synchronization_definition.format')}>
                <Button
                  type='primary'
                  ghost
                  shape='circle'
                  icon={<FormatPainterOutlined />}
                  onClick={() => void (state.showLayoutModal = true)}
                />
              </Tooltip>
              <Tooltip title={t('project.synchronization_definition.save')}>
                <Button
                  type='primary'
                  shape='circle'
                  icon={<SaveOutlined />}
                  onClick={onSave}
                />
              </Tooltip>
              <Tooltip title={t('project.synchronization_definition.close')}>
                <Button
                  danger
                  shape='circle'
                  icon={<CloseCircleOutlined />}
                  onClick={onClose}
                />
              </Tooltip>
            </Space>
          </Space>
        </Card>
        <LayoutModal
          showModalRef={state.showLayoutModal}
          onCancelModal={() => void (state.showLayoutModal = false)}
          onConfirmModal={onLayout}
        />
        <TaskSettingModal
          show={state.showSettingModal}
          onCancelModal={() => void (state.showSettingModal = false)}
        />
      </>
    )
  }
})

export { DagToolbar }
