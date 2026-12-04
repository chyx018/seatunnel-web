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

import { defineComponent } from 'vue'
import { Col, FormItem, Input, Row, Select } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import type { PropType } from 'vue'

const props = {
  formStructure: {
    type: Object as PropType<Array<object>>
  },
  model: {
    type: Object as PropType<object>
  },
  name: {
    type: String as PropType<string>,
    default: ''
  },
  locales: {
    type: Object as PropType<object>
  }
}

const DynamicFormItem = defineComponent({
  name: 'DynamicFormItem',
  props,
  setup(props) {
    const { t, te } = useI18n()

    if (props.locales) {
      useI18n().mergeLocaleMessage('zh_CN', {
        i18n: (props.locales as any).zh_CN
      })
      useI18n().mergeLocaleMessage('en_US', {
        i18n: (props.locales as any).en_US
      })
    }

    const formatClass = (name: string, modelField: string) => {
      return name.indexOf('[') >= 0
        ? name.split('[')[0].toLowerCase() + name.split('[')[1].split(']')[0]
        : name.toLowerCase() + '-' + modelField.toLowerCase()
    }

    const formItemDisabled = (field: string, value: Array<any>) => {
      return value.map((v) => field === v).indexOf(false) < 0
    }

    const getTranslation = (name: string, label: string, suffix: string) => {
      const key = `transforms.${name.toLowerCase()}.${label}_${suffix}`
      return te(key) ? t(key) : ''
    }

    return {
      t,
      te,
      getTranslation,
      formatClass,
      formItemDisabled
    }
  },
  render() {
    const model = this.model as any

    return (
      <Row gutter={10}>
        {(this.formStructure as Array<any>).map((f) => {
          if (
            f.show &&
            !this.formItemDisabled(model[f.show.field], f.show.value)
          ) {
            return null
          }

          const fieldClass = `dynamic-form_${this.formatClass(
            this.name,
            f.field
          )}`

          return (
            <Col span={f.span || 24} key={f.field}>
              <FormItem
                label={this.t(
                  this.getTranslation(this.name, f.label, 'value') ||
                    this.t(f.label)
                )}
                name={f.field}
              >
                {f.type === 'input' &&
                  (f.inputType === 'textarea' ? (
                    <Input.TextArea
                      class={fieldClass}
                      placeholder={
                        f.placeholder
                          ? this.getTranslation(
                              this.name,
                              f.label,
                              'placeholder'
                            ) || this.t(f.placeholder)
                          : ''
                      }
                      value={model[f.field]}
                      onUpdate:value={(value: string) =>
                        (model[f.field] = value)
                      }
                      allowClear={f.clearable}
                      rows={4}
                    />
                  ) : f.inputType === 'password' ? (
                    <Input.Password
                      class={fieldClass}
                      placeholder={
                        f.placeholder
                          ? this.getTranslation(
                              this.name,
                              f.label,
                              'placeholder'
                            ) || this.t(f.placeholder)
                          : ''
                      }
                      value={model[f.field]}
                      onUpdate:value={(value: string) =>
                        (model[f.field] = value)
                      }
                      allowClear={f.clearable}
                    />
                  ) : (
                    <Input
                      class={fieldClass}
                      placeholder={
                        f.placeholder
                          ? this.getTranslation(
                              this.name,
                              f.label,
                              'placeholder'
                            ) || this.t(f.placeholder)
                          : ''
                      }
                      value={model[f.field]}
                      onUpdate:value={(value: string) =>
                        (model[f.field] = value)
                      }
                      allowClear={f.clearable}
                    />
                  ))}
                {f.type === 'select' && (
                  <Select
                    class={fieldClass}
                    placeholder={f.placeholder ? this.t(f.placeholder) : ''}
                    value={model[f.field]}
                    onChange={(value: any) => (model[f.field] = value)}
                    options={f.options.map((o: any) => ({
                      label: this.t(o.label as string),
                      value: o.value
                    }))}
                  />
                )}
              </FormItem>
            </Col>
          )
        })}
      </Row>
    )
  }
})

export { DynamicFormItem }
