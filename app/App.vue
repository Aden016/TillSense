<script>
import { initDB } from '@/utils/db.js'

export default {
  onLaunch() {
    // #ifdef APP-PLUS
    initDB()
      .then(() => console.log('[TillSense] 数据库就绪'))
      .catch(err => {
        console.error('[TillSense] 数据库初始化失败', err)
        uni.showToast({ title: '数据库初始化失败，请重启 App', icon: 'none' })
      })
    // #endif
  }
}
</script>

<style>
page {
  background-color: #f5f5f5;
}
.page {
  padding: 24rpx;
}
</style>
