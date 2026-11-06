/**
 * 敏感操作日志 SQL 纯函数（功能 25）
 * 改价/退货/作废/入库/导入等敏感操作各留一条记录，页面把 SQL 与业务 SQL 一起包进 transaction()
 * esc 契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处
 */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

/**
 * @param {string} action 改价|退货|作废|入库|导入|盘点
 * @param {string} target 商品名 / 订单号
 * @param {string} detail 人读明细
 * @param {number} now 时间戳
 */
export function buildOpLogSql(action, target, detail, now) {
  return `INSERT INTO op_logs (action, target, detail, created_at)
     VALUES (${esc(action)}, ${esc(target)}, ${esc(detail)}, ${now})`
}
