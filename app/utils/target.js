import { showModal, showToast } from './feedback.js'
import { transaction, esc } from './db.js'

/**
 * 周期目标设置弹窗（收银台/经营页共用）。
 * - 空输入视为取消：Number('') === 0，直接落库会把目标静默清空
 * - 非法输入（负数/非数字）与保存失败均有 toast 提示
 * - 成功返回新目标值；取消或未保存返回 null
 */
export function promptTargetEdit({ title, key, current }) {
  return new Promise(resolve => {
    showModal({
      title,
      editable: true,
      placeholderText: String(current || ''),
      success: async r => {
        if (!r.confirm) return resolve(null)
        const raw = String(r.content || '').trim()
        if (!raw) return resolve(null)
        const v = Number(raw)
        if (!Number.isFinite(v) || !(v >= 0)) {
          showToast({ title: '请输入有效金额', icon: 'none' })
          return resolve(null)
        }
        try {
          await transaction([
            `INSERT OR REPLACE INTO settings (key, value) VALUES ('${key}', ${esc(String(v))})`
          ])
          showToast({ title: '已保存', icon: 'success' })
          resolve(v)
        } catch (e) {
          console.error('保存周期目标失败', e)
          showToast({ title: '保存失败', icon: 'none' })
          resolve(null)
        }
      }
    })
  })
}
