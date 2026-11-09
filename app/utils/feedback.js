/**
 * 全站统一浮层反馈中心（弹窗 / Toast / 底部操作菜单 / Loading）
 *
 * 背景：uni.showModal / uni.showToast 是系统级 UI，样式无法定制，
 * 与蓝白设计稿不统一；这里提供与 uni 同形的命令式 API，由页面内挂载的
 * <pos-feedback /> 组件按设计稿渲染。
 *
 * 零依赖设计：不引入 vue 的 reactive（app/node_modules 无 vue 包，测试也
 * 无法解析），用「状态对象 + 订阅通知」实现；组件在 mounted 时订阅。
 *
 * 兼容性约定（与 uni 保持同形，页面调用点无需改写业务逻辑）：
 * - showModal(opts)：opts.success({ confirm, cancel, content })，editable 时 content 为输入值
 * - showToast({ title, icon: 'success' | 'none', duration })
 * - showActionSheet({ itemList, success({ tapIndex }) })
 * - showLoading({ title, mask }) / hideLoading()
 */

let seq = 0
let toastTimer = null
const listeners = new Set()

export const feedbackState = {
  dialog: null,   // { id, route, title, content, editable, placeholderText, showCancel, confirmText, cancelText }
  toast: null,    // { id, route, title, icon, duration }
  sheet: null,    // { id, route, itemList }
  loading: null   // { id, route, title, mask }
}

function currentRoute() {
  // 非 uni 环境（如 node 测试）无 getCurrentPages，返回空路由
  try {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
    const top = pages[pages.length - 1]
    return top ? top.route : ''
  } catch (e) {
    return ''
  }
}

function notify() {
  listeners.forEach(fn => {
    try { fn(feedbackState) } catch (e) { console.error('[feedback] listener error', e) }
  })
}

function belongTo(item) {
  // 状态记录发起时的页面路由；属于其他页面的浮层不在本页渲染，
  // 避免 tab 常驻页面之间互相串显
  return !!item && (!item.route || item.route === currentRoute())
}

export function subscribeFeedback(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function isMine(item) {
  return belongTo(item)
}

/** 确认弹窗：支持 editable 输入变体（改价 / 收现金 / 新增分类等） */
export function showModal(opts = {}) {
  return new Promise(resolve => {
    feedbackState.dialog = {
      id: ++seq,
      route: currentRoute(),
      title: opts.title || '',
      content: opts.content || '',
      editable: !!opts.editable,
      placeholderText: opts.placeholderText || '',
      showCancel: opts.showCancel !== false,
      confirmText: opts.confirmText || '确定',
      cancelText: opts.cancelText || '取消',
      _done: result => {
        if (typeof opts.success === 'function') opts.success(result)
        resolve(result)
      }
    }
    notify()
  })
}

/** 关闭弹窗（pos-feedback 组件内部调用） */
export function closeDialog(confirm, content) {
  const d = feedbackState.dialog
  if (!d) return
  feedbackState.dialog = null
  if (typeof d._done === 'function') d._done({ confirm: !!confirm, cancel: !confirm, content: content == null ? '' : content })
  notify()
}

/** 轻提示：深色胶囊样式，success 带对勾图标 */
export function showToast(opts = {}) {
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null }
  feedbackState.toast = {
    id: ++seq,
    route: currentRoute(),
    title: String(opts.title || ''),
    icon: opts.icon === 'success' ? 'success' : 'none',
    duration: opts.duration > 0 ? opts.duration : 1500
  }
  notify()
  toastTimer = setTimeout(() => {
    toastTimer = null
    if (feedbackState.toast) {
      feedbackState.toast = null
      notify()
    }
  }, feedbackState.toast.duration)
}

/** 底部操作菜单（iOS 风格上滑面板） */
export function showActionSheet(opts = {}) {
  return new Promise(resolve => {
    feedbackState.sheet = {
      id: ++seq,
      route: currentRoute(),
      itemList: (opts.itemList || []).map(i => String(i)),
      _success: opts.success,
      _resolve: resolve
    }
    notify()
  })
}

/** 关闭操作菜单（pos-feedback 组件内部调用；index 为 null 表示取消） */
export function closeSheet(index) {
  const s = feedbackState.sheet
  if (!s) return
  feedbackState.sheet = null
  if (index != null) {
    if (typeof s._success === 'function') s._success({ tapIndex: index })
    if (typeof s._resolve === 'function') s._resolve({ tapIndex: index })
  } else if (typeof s._resolve === 'function') {
    // 取消：Promise 兜底 resolve，避免调用方 await 永久挂起
    s._resolve(undefined)
  }
  notify()
}

/** 加载中：深色圆角块 + 旋转圆环，mask 时拦截点击 */
export function showLoading(opts = {}) {
  feedbackState.loading = {
    id: ++seq,
    route: currentRoute(),
    title: opts.title || '',
    mask: opts.mask !== false
  }
  notify()
}

export function hideLoading() {
  if (feedbackState.loading) {
    feedbackState.loading = null
    notify()
  }
}

/** 关闭加载（pos-feedback 组件内部调用） */
export function closeLoading() {
  hideLoading()
}
