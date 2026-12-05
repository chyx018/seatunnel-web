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

import {
  defineComponent,
  PropType,
  ref,
  reactive,
  toRefs,
  onMounted,
  onUnmounted,
  watchEffect,
  nextTick
} from 'vue'
import { Button, Modal, Space, Spin } from 'ant-design-vue'
import {
  DownloadOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  SyncOutlined,
  VerticalAlignTopOutlined,
  VerticalAlignBottomOutlined
} from '@ant-design/icons-vue'
import screenfull from 'screenfull'
import styles from './index.module.scss'
import i18n from '@/locales'

const props = {
  showModalRef: {
    type: Boolean as PropType<boolean>,
    default: false
  },
  logRef: {
    type: String as PropType<string>,
    default: ''
  },
  logLoadingRef: {
    type: Boolean as PropType<boolean>,
    default: false
  },
  row: {
    type: Object as PropType<any>,
    default: {}
  },
  showDownloadLog: {
    type: Boolean as PropType<boolean>,
    default: false
  }
}

export default defineComponent({
  name: 'log-modal',
  props,
  emits: ['confirmModal', 'refreshLogs', 'downloadLogs'],
  setup(props, ctx) {
    const { t } = i18n.global
    const logInstRef = ref<HTMLElement>()
    const variables = reactive({
      isFullscreen: false
    })

    const change = () => {
      variables.isFullscreen = screenfull.isFullscreen
    }

    const confirmModal = () => {
      variables.isFullscreen = false
      ctx.emit('confirmModal', props.showModalRef)
    }

    const refreshLogs = () => {
      ctx.emit('refreshLogs', props.row)
    }

    const handleFullScreen = () => {
      const target = document.querySelector('.logModalRef')
      if (target) {
        screenfull.toggle(target)
      }
    }

    const downloadLogs = () => {
      ctx.emit('downloadLogs', props.row)
    }

    const setLogPosition = (position: 'top' | 'bottom') => {
      const el = logInstRef.value
      if (!el) return
      el.scrollTop = position === 'top' ? 0 : el.scrollHeight
    }

    onMounted(() => {
      screenfull.on('change', change)
      watchEffect(() => {
        if (props.logRef) {
          nextTick(() => {
            setLogPosition('bottom')
          })
        }
      })
    })

    onUnmounted(() => {
      screenfull.off('change', change)
    })

    return {
      t,
      confirmModal,
      refreshLogs,
      downloadLogs,
      handleFullScreen,
      ...toRefs(variables),
      logInstRef,
      setLogPosition
    }
  },
  render() {
    const { t, isFullscreen, showDownloadLog } = this
    return (
      <Modal
        class='logModalRef'
        open={this.showModalRef}
        title={t('project.task.view_log')}
        width='60%'
        maskClosable={false}
        onCancel={this.confirmModal}
        footer={
          <Button size='small' type='primary' onClick={this.confirmModal}>
            {t('modal.close')}
          </Button>
        }
      >
        <Spin spinning={this.logLoadingRef}>
          <pre
            ref='logInstRef'
            style={{
              height: isFullscreen ? 'calc(100vh - 140px)' : '525px',
              margin: 0,
              overflow: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
              fontFamily: 'monospace',
              fontSize: '12px'
            }}
          >
            {this.logRef}
          </pre>
        </Spin>
        <Space direction='vertical' class={styles['btns']}>
          {showDownloadLog && (
            <Button
              size='small'
              shape='circle'
              type='primary'
              ghost
              icon={<DownloadOutlined />}
              onClick={this.downloadLogs}
            />
          )}
          <Button
            size='small'
            shape='circle'
            type='primary'
            ghost
            icon={<SyncOutlined />}
            onClick={this.refreshLogs}
          />
          <Button
            size='small'
            shape='circle'
            type='primary'
            ghost
            icon={
              isFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />
            }
            onClick={this.handleFullScreen}
          />
          <Button
            size='small'
            shape='circle'
            type='primary'
            ghost
            icon={<VerticalAlignTopOutlined />}
            onClick={() => this.setLogPosition('top')}
          />
          <Button
            size='small'
            shape='circle'
            type='primary'
            ghost
            icon={<VerticalAlignBottomOutlined />}
            onClick={() => this.setLogPosition('bottom')}
          />
        </Space>
      </Modal>
    )
  }
})
