/**
 * 商品照片：拍照/相册选择后复制到应用私有目录，避免临时文件被系统清理
 * 仅在 App-Plus 下做持久化，其它平台直接返回临时路径
 */
export function persistImage(tempPath) {
  return new Promise((resolve, reject) => {
    // #ifdef APP-PLUS
    plus.io.resolveLocalFileSystemURL(tempPath, entry => {
      plus.io.resolveLocalFileSystemURL('_doc/', root => {
        root.getDirectory('product-img', { create: true }, dir => {
          const name = `p_${Date.now()}.jpg`
          entry.copyTo(dir, name, newEntry => {
            resolve(plus.io.convertLocalFileSystemURL(newEntry.fullPath))
          }, reject)
        }, reject)
      }, reject)
    }, reject)
    // #endif
    // #ifndef APP-PLUS
    resolve(tempPath)
    // #endif
  })
}
