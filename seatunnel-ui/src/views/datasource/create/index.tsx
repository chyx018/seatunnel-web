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
import { defineComponent, ref } from 'vue'
import {
  Breadcrumb,
  BreadcrumbItem,
  Button,
  Card,
  Col,
  Divider,
  Form,
  FormItem,
  Input,
  Modal,
  Row,
  Space
} from 'ant-design-vue'
import { DynamicFormItem } from '@/components/dynamic-form/dynamic-form-item'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useDetail } from './use-detail'
import { useForm } from './use-form'
import styles from '../index.module.scss'
import SourceModal from '../components/source-modal'

const DatasourceCreate = defineComponent({
  setup() {
    const { t } = useI18n()
    const route = useRoute()
    const router = useRouter()
    const showSourceModal = ref(false)
    const showCloseConfirm = ref(false)
    const detailFormRef = ref(null)

    const { state, changeType, getFieldsValue, setFieldsValue, getFormItems } =
      useForm(route.query.type as string)

    const { status, testConnect, createOrUpdate } = useDetail(
      getFieldsValue,
      setFieldsValue,
      getFormItems,
      detailFormRef,
      route.params.id as string
    )

    const onClose = () => {
      showCloseConfirm.value = true
    }

    const onCloseConfirm = () => {
      showCloseConfirm.value = false
      router.push({
        name: 'datasource-list'
      })
    }

    return () => (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Card>
          {{
            title: () => (
              <Breadcrumb>
                <BreadcrumbItem onClick={onClose}>
                  {t('datasource.datasource')}
                </BreadcrumbItem>
                <BreadcrumbItem>
                  {t(
                    route.params.id
                      ? 'datasource.edit_datasource'
                      : 'datasource.create_datasource'
                  )}
                </BreadcrumbItem>
              </Breadcrumb>
            ),
            extra: () => (
              <Space>
                <Button
                  type='primary'
                  ghost
                  onClick={testConnect}
                  loading={status.testing}
                >
                  {t('datasource.test_connect')}
                </Button>
                <Button onClick={onClose}>{t('datasource.cancel')}</Button>
                <Button
                  type='primary'
                  onClick={createOrUpdate}
                  loading={status.saving}
                >
                  {t('datasource.confirm')}
                </Button>
              </Space>
            )
          }}
        </Card>
        <Card>
          <Form
            model={state.detailForm}
            rules={state.rules}
            ref={detailFormRef}
            class={styles['detail-content']}
          >
            <Row gutter={10}>
              <Col span={24}>
                <FormItem
                  label={t('datasource.datasource_type')}
                  name='type'
                >
                  <Space
                    class={[
                      styles.typeBox,
                      !!route.params.id && styles.disabledBox
                    ]}
                  >
                    <div>{state.detailForm.pluginName}</div>
                    {!route.params.id && (
                      <Button
                        type='link'
                        onClick={() => void (showSourceModal.value = true)}
                      >
                        {t('datasource.select')}
                      </Button>
                    )}
                  </Space>
                </FormItem>
              </Col>
              <Col span={12}>
                <FormItem
                  label={t('datasource.datasource_name')}
                  name='name'
                >
                  <Input
                    class='input-data-source-name'
                    value={state.detailForm.datasourceName}
                    onUpdate:value={(value: string) =>
                      (state.detailForm.datasourceName = value)
                    }
                    maxlength={60}
                    placeholder={t('datasource.datasource_name_tips')}
                  />
                </FormItem>
              </Col>
              <Col span={12}>
                <FormItem label={t('datasource.description')} name='note'>
                  <Input.TextArea
                    class='input-data-source-description'
                    value={state.detailForm.description}
                    onUpdate:value={(value: string) =>
                      (state.detailForm.description = value)
                    }
                    placeholder={t('datasource.description_tips')}
                    rows={1}
                  />
                </FormItem>
              </Col>
            </Row>
            <Divider style={{ marginTop: '0px' }} />
            {state.formStructure.length > 0 && (
              <DynamicFormItem
                model={state.detailForm}
                formStructure={state.formStructure}
                name={state.formName}
                locales={state.locales}
              />
            )}
          </Form>
        </Card>
        <SourceModal
          show={showSourceModal.value}
          onChange={(type) => {
            changeType(type)
            showSourceModal.value = false
          }}
          onCancel={() => void (showSourceModal.value = false)}
        />
        <Modal
          open={showCloseConfirm.value}
          title={t('datasource.warning')}
          okText={t('datasource.confirm')}
          cancelText={t('datasource.cancel')}
          onOk={onCloseConfirm}
          onCancel={() => void (showCloseConfirm.value = false)}
        >
          {t('datasource.close_confirm_tips')}
        </Modal>
      </Space>
    )
  }
})

export default DatasourceCreate
