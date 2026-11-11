/**
 * CSV 纯函数：导出转义
 */

/** 单元格转义：含逗号/引号/换行 → 双引号包裹 + 内部 "" 转义；null/undefined → 空串 */
function csvCell(v) {
  if (v == null) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * @param {object[]} rows 数据行
 * @param {{key: string, label: string}[]} columns 列定义，label 作表头
 */
export function toCSV(rows, columns) {
  const head = columns.map(c => csvCell(c.label)).join(',')
  const body = rows.map(r => columns.map(c => csvCell(r[c.key])).join(','))
  return [head, ...body].join('\n')
}
