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

import type { Rule } from 'ant-design-vue/es/form'

// 后端下发的是 naive 的触发时机，AntD 只认 change / blur
const TRIGGER_MAP: { [key: string]: string } = {
  input: 'change',
  change: 'change',
  blur: 'blur',
  focus: 'focus'
}

const toAntdTrigger = (trigger: string | string[] | undefined) => {
  const triggers = Array.isArray(trigger) ? trigger : trigger ? [trigger] : []
  return triggers.map((item: string) => TRIGGER_MAP[item] ?? item)
}

// AntD 会包装 validator，只认返回的 Promise：resolve 表示通过，reject 表示失败
const toAntdValidator =
  (validator: (value: any) => Error | undefined) =>
  (_rule: any, value: any) => {
    const error = validator(value)
    return error ? Promise.reject(error) : Promise.resolve()
  }

export function useFormValidate(forms: Array<any>, model: any, t: any) {
  const validate: { [field: string]: Rule } = {}

  const setValidate = (formValidate: any, field: string): Rule => {
    const data: any = {
      required: formValidate.required,
      trigger: toAntdTrigger(formValidate.trigger)
    }

    if (formValidate.type === 'non-empty') {
      data.validator = toAntdValidator(() =>
        model[field] ? undefined : Error(t(formValidate.message))
      )
    } else if (formValidate.type === 'union-non-empty') {
      const fields = formValidate.fields.splice(
        formValidate.fields.findIndex((f: any) => f !== field),
        1
      )
      data.validator = toAntdValidator((value: string) => {
        const fieldsValidate = fields.map((f: string) => !!model[f])
        return !value && fieldsValidate.includes(true)
          ? Error(t(formValidate.message))
          : undefined
      })
    } else if (formValidate.type === 'mutually-exclusive') {
      const fields = formValidate.fields.splice(
        formValidate.fields.findIndex((f: any) => f !== field),
        1
      )
      data.validator = toAntdValidator((value: string) => {
        const fieldsValidate = fields.map((f: string) => !!model[f])
        return value && fieldsValidate.indexOf(false) < 0
          ? Error(t(formValidate.message))
          : undefined
      })
    }

    return data
  }

  forms.forEach((f: any) => {
    if (!f.validate || Object.keys(f.validate).length <= 0) return

    validate[f.field] = setValidate(f.validate, f.field)
  })

  return validate
}
