import type { AppLanguage } from '../i18n'

export const sectionImageMessages = {
  'en': {
    empty: 'There is no content to export.',
    tooLarge: 'This section is too large. Select a smaller part and try again.',
    failed: 'Could not export the image.',
    saveInstead: 'Cannot copy the image to the clipboard. Save it as a PNG instead?',
    copied: (warnings: number) => `Image copied.${warnings ? ` ${warnings} resource(s) could not be rendered.` : ''}`,
    saved: (warnings: number) => `Exported a PNG image.${warnings ? ` ${warnings} resource(s) could not be rendered.` : ''}`,
  },
  'zh': {
    empty: '没有可导出的内容。',
    tooLarge: '内容过长或图片体积过大，请缩小选区后重试。',
    failed: '无法导出图片。',
    saveInstead: '无法将图片写入剪贴板，是否改为保存 PNG 长图？',
    copied: (warnings: number) => `已复制图片。${warnings ? `${warnings} 项资源未能生成。` : ''}`,
    saved: (warnings: number) => `已导出 PNG 长图。${warnings ? `${warnings} 项资源未能生成。` : ''}`,
  },
  'zh-TW': {
    empty: '沒有可匯出的內容。',
    tooLarge: '內容過長或圖片過大，請縮小選取範圍後重試。',
    failed: '無法匯出圖片。',
    saveInstead: '無法將圖片寫入剪貼簿，是否改為儲存 PNG 長圖？',
    copied: (warnings: number) => `已複製圖片。${warnings ? `${warnings} 項資源未能產生。` : ''}`,
    saved: (warnings: number) => `已匯出 PNG 長圖。${warnings ? `${warnings} 項資源未能產生。` : ''}`,
  },
  'ja': {
    empty: 'エクスポートできる内容がありません。',
    tooLarge: '内容が長すぎるか画像が大きすぎます。範囲を狭めて再試行してください。',
    failed: '画像をエクスポートできませんでした。',
    saveInstead: '画像をコピーできません。代わりに PNG として保存しますか？',
    copied: (warnings: number) => `画像をコピーしました。${warnings ? ` ${warnings} 件のリソースを描画できませんでした。` : ''}`,
    saved: (warnings: number) => `PNG 画像を書き出しました。${warnings ? ` ${warnings} 件のリソースを描画できませんでした。` : ''}`,
  },
  'ko': {
    empty: '내보낼 내용이 없습니다.',
    tooLarge: '내용이 너무 길거나 이미지가 너무 큽니다. 범위를 줄여 다시 시도하세요.',
    failed: '이미지를 내보내지 못했습니다.',
    saveInstead: '이미지를 복사할 수 없습니다. 대신 PNG로 저장하시겠습니까?',
    copied: (warnings: number) => `이미지를 복사했습니다.${warnings ? ` 리소스 ${warnings}개를 그리지 못했습니다.` : ''}`,
    saved: (warnings: number) => `PNG 이미지를 내보냈습니다.${warnings ? ` 리소스 ${warnings}개를 그리지 못했습니다.` : ''}`,
  },
  'es': {
    empty: 'No hay contenido para exportar.',
    tooLarge: 'El contenido es demasiado largo o las imágenes son demasiado grandes. Selecciona una parte más pequeña.',
    failed: 'No se pudo exportar la imagen.',
    saveInstead: 'No se pudo copiar la imagen. ¿Quieres guardarla como PNG?',
    copied: (warnings: number) => `Imagen copiada.${warnings ? ` No se pudieron renderizar ${warnings} recursos.` : ''}`,
    saved: (warnings: number) => `Se exportó una imagen PNG.${warnings ? ` No se pudieron renderizar ${warnings} recursos.` : ''}`,
  },
} satisfies Record<AppLanguage, { empty: string; tooLarge: string; failed: string; saveInstead: string; copied: (warnings: number) => string; saved: (warnings: number) => string }>
