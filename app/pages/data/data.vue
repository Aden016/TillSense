<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">导入导出</text>
      <text class="masthead-sub">CSV 文件 · 可用电脑 Excel 打开</text>
    </view>

    <view class="section">
      <text class="sec-title">导出</text>
      <view class="card exp" hover-class="card-press" :hover-stay-time="80" @click="exportProducts">
        <view class="e-left">
          <text class="e-name">导出商品</text>
          <text class="e-sub">条码、价格、进价、库存全字段</text>
        </view>
        <text class="e-arrow">›</text>
      </view>
      <view class="card exp" hover-class="card-press" :hover-stay-time="80" @click="exportStock">
        <view class="e-left">
          <text class="e-name">导出库存</text>
          <text class="e-sub">盘点用：名称、条码、当前库存</text>
        </view>
        <text class="e-arrow">›</text>
      </view>
      <view class="card exp" hover-class="card-press" :hover-stay-time="80" @click="exportOrders">
        <view class="e-left">
          <text class="e-name">导出订单</text>
          <text class="e-sub">最近 5000 单明细，可对账</text>
        </view>
        <text class="e-arrow">›</text>
      </view>
    </view>

    <view class="section">
      <text class="sec-title">导入</text>
      <view class="card exp" hover-class="card-press" :hover-stay-time="80" @click="importProducts">
        <view class="e-left">
          <text class="e-name">导入商品</text>
          <text class="e-sub">按条码：新条码建档，已有条码只更新名称/价格/进价（不动库存）</text>
        </view>
        <text class="e-arrow">›</text>
      </view>
    </view>
    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast, showLoading, hideLoading } from '@/utils/feedback.js'
import { select, transaction } from '@/utils/db.js'
import { toCSV, parseCSV, buildProductUpsertSqls } from '@/utils/csv.js'
import { buildOpLogSql } from '@/utils/oplog.js'

/** 导出列：导出/导入共用同一套中文表头（批次 D 补分类/货架/到期日/供应商列，导入不使用新列） */
const PRODUCT_COLS = [
  { key: '条码', label: '条码' },
  { key: '名称', label: '名称' },
  { key: '售价', label: '售价' },
  { key: '进价', label: '进价' },
  { key: '库存', label: '库存' },
  { key: '单位', label: '单位' },
  { key: '最低库存', label: '最低库存' },
  { key: '分类', label: '分类' },
  { key: '货架号', label: '货架号' },
  { key: '到期日期', label: '到期日期' },
  { key: '供应商', label: '供应商' }
]
const STOCK_COLS = [
  { key: '名称', label: '名称' },
  { key: '条码', label: '条码' },
  { key: '库存', label: '库存' },
  { key: '最低库存', label: '最低库存' }
]
const ORDER_COLS = [
  { key: '订单号', label: '订单号' },
  { key: '时间', label: '时间' },
  { key: '支付方式', label: '支付方式' },
  { key: '状态', label: '状态' },
  { key: '商品', label: '商品' },
  { key: '数量', label: '数量' },
  { key: '单价', label: '单价' },
  { key: '进价', label: '进价' },
  { key: '总额', label: '总额' },
  { key: '优惠', label: '优惠' }
]
const PAY_LABELS = { cash: '现金', wechat: '微信', alipay: '支付宝', credit: '赊账' }

function fmtTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 文件名时间戳：20261106-1532 */
function stamp() {
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/** 写文本到 _doc/export/<fileName>，返回可分享的绝对路径 */
function writeCSV(fileName, text) {
  return new Promise((resolve, reject) => {
    plus.io.resolveLocalFileSystemURL('_doc/', dir => {
      dir.getDirectory('export', { create: true }, expDir => {
        expDir.getFile(fileName, { create: true }, fileEntry => {
          fileEntry.createWriter(writer => {
            writer.onwrite = () => resolve(fileEntry.toLocalURL())
            writer.onerror = reject
            writer.write(text)
          }, reject)
        }, reject)
      }, reject)
    }, reject)
  })
}

/** 读本地文件为文本（utf-8） */
function readText(path) {
  return new Promise((resolve, reject) => {
    plus.io.resolveLocalFileSystemURL(path, entry => {
      entry.file(file => {
        const reader = new plus.io.FileReader()
        reader.onloadend = e => resolve(e.target.result)
        reader.onerror = reject
        reader.readAsText(file, 'utf-8')
      }, reject)
    }, reject)
  })
}

export default {
  methods: {
    async doExport(type, columns, rows) {
      if (!rows.length) {
        showToast({ title: '暂无数据可导出', icon: 'none' })
        return
      }
      try {
        // \uFEFF BOM：Excel 识别 UTF-8 中文
        const csv = '\uFEFF' + toCSV(rows, columns)
        const filePath = await writeCSV(`${type}-${stamp()}.csv`, csv)
        uni.shareWithSystem({ filePath, success: () => {}, fail: () => {
          showToast({ title: '已写入 _doc/export/', icon: 'none' })
        } })
      } catch (e) {
        console.error('导出失败', e)
        showToast({ title: '导出失败', icon: 'none' })
      }
    },
    async exportProducts() {
      const rows = await select(
        `SELECT barcode AS 条码, name AS 名称, price AS 售价, cost AS 进价,
                stock AS 库存, unit_type AS 单位, low_stock_threshold AS 最低库存,
                category AS 分类, shelf_no AS 货架号, expire_date AS 到期日期, supplier AS 供应商
         FROM products WHERE is_active = 1 ORDER BY id`
      )
      this.doExport('商品', PRODUCT_COLS, rows)
    },
    async exportStock() {
      const rows = await select(
        `SELECT name AS 名称, barcode AS 条码, stock AS 库存, low_stock_threshold AS 最低库存
         FROM products WHERE is_active = 1 ORDER BY id`
      )
      this.doExport('库存', STOCK_COLS, rows)
    },
    async exportOrders() {
      const rows = await select(
        `SELECT o.id AS 订单号, o.created_at AS 时间, o.pay_type AS 支付方式, o.status AS 状态,
                oi.name AS 商品, oi.qty AS 数量, oi.price AS 单价, oi.cost AS 进价,
                o.total AS 总额, o.discount_total AS 优惠
         FROM orders o JOIN order_items oi ON oi.order_id = o.id
         ORDER BY o.id DESC LIMIT 5000`
      )
      rows.forEach(r => {
        r.时间 = fmtTime(r.时间)
        r.支付方式 = PAY_LABELS[r.支付方式] || r.支付方式
        r.状态 = r.状态 === 'void' ? '已作废' : r.状态 === 'refunded' ? '已整单退' : '正常'
      })
      this.doExport('订单', ORDER_COLS, rows)
    },
    importProducts() {
      uni.chooseFile({
        extension: ['.csv'],
        success: async r => {
          try {
            const path = r.tempFilePaths && r.tempFilePaths[0]
            if (!path) return
            showLoading({ title: '导入中', mask: true })
            const text = await readText(path)
            // 中文表头 → 纯函数英文 key
            const rows = parseCSV(text).map(x => ({
              barcode: x['条码'], name: x['名称'],
              price: x['售价'], cost: x['进价'], stock: x['库存']
            }))
            const existRows = await select('SELECT barcode, id FROM products')
            const existing = {}
            existRows.forEach(p => { existing[p.barcode] = p.id })
            const { sqls, inserted, updated, skipped } = buildProductUpsertSqls(rows, existing, Date.now())
            if (sqls.length) {
              sqls.push(buildOpLogSql('导入', '商品', `新增 ${inserted} / 更新 ${updated} / 跳过 ${skipped}`, Date.now()))
              await transaction(sqls)
            }
            hideLoading()
            showModal({
              title: '导入完成',
              content: `新增 ${inserted}，更新 ${updated}，跳过 ${skipped}`,
              showCancel: false
            })
          } catch (e) {
            hideLoading()
            console.error('导入失败', e)
            showToast({ title: e.message || '导入失败', icon: 'none' })
          }
        },
        fail: () => {}
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.section { margin-top: 32rpx; }
.sec-title { display: block; margin-bottom: 16rpx; font-size: 28rpx; font-weight: 600; color: $color-ink; }
.exp { display: flex; justify-content: space-between; align-items: center; }
.e-left { display: flex; flex-direction: column; flex: 1; }
.e-name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.e-sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.5); margin-top: 8rpx; }
.e-arrow { font-size: 36rpx; color: rgba(45, 45, 45, 0.35); }
</style>
