<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">数据导出</text>
    </view>

    <view class="section">
      <text class="sec-title">导出</text>
      <view class="card exp" hover-class="card-press" :hover-stay-time="80" @click="exportProducts">
        <view class="e-left">
          <text class="e-name">导出商品</text>
        </view>
        <text class="e-arrow">›</text>
      </view>
      <view class="card exp" hover-class="card-press" :hover-stay-time="80" @click="exportStock">
        <view class="e-left">
          <text class="e-name">导出库存</text>
        </view>
        <text class="e-arrow">›</text>
      </view>
      <view class="card exp" hover-class="card-press" :hover-stay-time="80" @click="exportOrders">
        <view class="e-left">
          <text class="e-name">导出订单</text>
        </view>
        <text class="e-arrow">›</text>
      </view>
    </view>

    <pos-feedback />
  </view>
</template>

<script>
import { showToast } from '@/utils/feedback.js'
import { select } from '@/utils/db.js'
import { toCSV } from '@/utils/csv.js'

/** 导出列：导出用中文表头（批次 D 补分类/货架/到期日/供应商列） */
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

/** 文件名时间戳：20261106-153245 */
function stamp() {
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/** 写文本到 _downloads/export/<fileName>（公共下载目录），返回系统文件分享可用的绝对路径 */
function writeCSV(fileName, text) {
  return new Promise((resolve, reject) => {
    plus.io.resolveLocalFileSystemURL('_downloads/', dir => {
      dir.getDirectory('export', { create: true }, expDir => {
        expDir.getFile(fileName, { create: true }, fileEntry => {
          fileEntry.createWriter(writer => {
            writer.onwrite = () => {
              const absolutePath = plus.io.convertLocalFileSystemURL(fileEntry.fullPath)
              resolve(absolutePath.replace(/^file:\/\//, ''))
            }
            writer.onerror = reject
            writer.write(text)
          }, reject)
        }, reject)
      }, reject)
    }, reject)
  })
}

/**
 * Android 系统分享只接受 content:// URI。DCloud 基础运行库已声明
 * <packageName>.dc.fileprovider，可直接把公共下载目录中的 CSV 作为附件分享。
 */
function shareExportFile(filePath, fileName) {
  if (typeof plus === 'undefined' || plus.os.name !== 'Android') {
    throw new Error('当前平台暂不支持文件分享')
  }
  const main = plus.android.runtimeMainActivity()
  const Intent = plus.android.importClass('android.content.Intent')
  const ClipData = plus.android.importClass('android.content.ClipData')
  const File = plus.android.importClass('java.io.File')
  const FileProvider = plus.android.importClass('androidx.core.content.FileProvider')
  const file = new File(filePath)
  if (!file.exists()) throw new Error('导出文件不存在')

  const authority = String(main.getPackageName()) + '.dc.fileprovider'
  const uri = FileProvider.getUriForFile(main, authority, file)
  const intent = new Intent(Intent.ACTION_SEND)
  intent.setType('text/csv')
  intent.putExtra(Intent.EXTRA_STREAM, uri)
  intent.putExtra(Intent.EXTRA_SUBJECT, fileName)
  intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
  intent.setClipData(ClipData.newUri(main.getContentResolver(), fileName, uri))
  main.startActivity(Intent.createChooser(intent, '分享导出文件'))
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
        const fileName = `${type}-${stamp()}.csv`
        const filePath = await writeCSV(fileName, csv)
        try {
          shareExportFile(filePath, fileName)
        } catch (e) {
          console.error('分享失败', e)
          showToast({ title: '分享面板调起失败，文件已保存到 下载/export 目录', icon: 'none' })
        }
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
    }
  }
}
</script>

<style lang="scss" scoped>
.section { margin-top: 32rpx; }
.sec-title { display: block; margin-bottom: 16rpx; font-size: 30rpx; font-weight: 600; color: $color-ink; }
.exp { display: flex; justify-content: space-between; align-items: center; }
.e-left { display: flex; flex-direction: column; flex: 1; }
.e-name { font-size: 30rpx; font-weight: 600; color: $color-ink; }

.e-arrow { font-size: 41rpx; color: rgba(45, 45, 45, 0.35); }
</style>
