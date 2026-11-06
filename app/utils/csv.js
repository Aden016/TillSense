/**
 * CSV 纯函数（功能 15/26）：导出转义、导入解析、商品按条码 upsert SQL。
 * 调用方把 buildProductUpsertSqls 返回的 sqls 包进 transaction()
 * esc 契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处
 */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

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

/**
 * RFC4180 简化解析（状态机）：支持引号字段（内含逗号/换行/"" 转义），
 * \r\n / \n 行尾兼容，空行跳过，表头行作对象 key，值一律为字符串
 * @param {string} text CSV 文本（可含 \uFEFF BOM，自动剥离）
 * @returns {object[]}
 */
export function parseCSV(text) {
  if (!text) return []
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1)
  const rows = []
  let row = []
  let field = ''
  let inQuote = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuote) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } // "" → 字面引号
        else inQuote = false
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuote = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      // \r\n 只当一次行尾
      if (ch === '\r' && text[i + 1] === '\n') i++
      if (ch === '\n' && text[i - 1] === '\r') { /* 已随 \r 换行 */ }
      row.push(field)
      field = ''
      // 空行跳过（全字段为空串）
      if (row.some(f => f !== '')) rows.push(row)
      row = []
    } else {
      field += ch
    }
  }
  // 收尾：最后一个无换行结尾的字段
  if (field !== '' || row.length) {
    row.push(field)
    if (row.some(f => f !== '')) rows.push(row)
  }
  if (!rows.length) return []
  const [head, ...body] = rows
  return body.map(r => {
    const o = {}
    head.forEach((k, i) => { o[k] = r[i] == null ? '' : r[i] })
    return o
  })
}

/**
 * 商品导入（按条码 upsert）：新条码 INSERT 全量（含库存）；
 * 已有条码 UPDATE 名称/价格/成本（不覆盖库存，库存走入库，防误清）
 * @param {object[]} rows parseCSV 输出（barcode/name/price/cost/stock 列）
 * @param {Record<string, number>} existingByBarcode 页面查好的 { barcode: id }
 * @param {number} now 时间戳
 * @returns {{ sqls: string[], inserted: number, updated: number, skipped: number }}
 */
export function buildProductUpsertSqls(rows, existingByBarcode, now) {
  const sqls = []
  let inserted = 0, updated = 0, skipped = 0
  for (const r of rows || []) {
    const barcode = String(r.barcode || '').trim()
    const name = String(r.name || '').trim()
    const price = Number(r.price)
    if (!barcode || !name || !Number.isFinite(price)) { skipped++; continue }
    const cost = Number(r.cost)
    const stock = Number(r.stock)
    const c = Number.isFinite(cost) ? cost : 0
    if (existingByBarcode[barcode]) {
      sqls.push(
        `UPDATE products SET name = ${esc(name)}, price = ${price}, cost = ${c}, updated_at = ${now}
         WHERE barcode = ${esc(barcode)}`
      )
      updated++
    } else {
      const s = Number.isFinite(stock) ? stock : 0
      sqls.push(
        `INSERT INTO products (barcode, name, price, cost, stock, created_at, updated_at)
         VALUES (${esc(barcode)}, ${esc(name)}, ${price}, ${c}, ${s}, ${now}, ${now})`
      )
      inserted++
    }
  }
  return { sqls, inserted, updated, skipped }
}
