import type { AppLanguage } from '../i18n'

export const sectionImageMessages = {
  'en': {
    empty: 'There is no content to export.',
    tooLarge: 'This section is too large. Select a smaller part and try again.',
    failed: 'Could not export the image.',
    saved: (count: number, warnings: number) => `Exported ${count === 1 ? 'a PNG image' : `${count} PNG images in a ZIP archive`}.${warnings ? ` ${warnings} resource(s) could not be rendered.` : ''}`,
  },
  'zh': {
    empty: '没有可导出的内容。',
    tooLarge: '内容过长或图片体积过大，请缩小选区后重试。',
    failed: '无法导出图片。',
    saved: (count: number, warnings: number) => `已导出 ${count === 1 ? 'PNG 图片' : `${count} 张 PNG 图片（ZIP）`}。${warnings ? `${warnings} 项资源未能生成。` : ''}`,
  },
  'zh-TW': {
    empty: '沒有可匯出的內容。',
    tooLarge: '內容過長或圖片過大，請縮小選取範圍後重試。',
    failed: '無法匯出圖片。',
    saved: (count: number, warnings: number) => `已匯出 ${count === 1 ? 'PNG 圖片' : `${count} 張 PNG 圖片（ZIP）`}。${warnings ? `${warnings} 項資源未能產生。` : ''}`,
  },
  'ja': {
    empty: 'エクスポートできる内容がありません。',
    tooLarge: '内容が長すぎるか画像が大きすぎます。範囲を狭めて再試行してください。',
    failed: '画像をエクスポートできませんでした。',
    saved: (count: number, warnings: number) => `${count === 1 ? 'PNG 画像' : `${count} 枚の PNG 画像（ZIP）`}をエクスポートしました。${warnings ? ` ${warnings} 件のリソースを描画できませんでした。` : ''}`,
  },
  'ko': {
    empty: '내보낼 내용이 없습니다.',
    tooLarge: '내용이 너무 길거나 이미지가 너무 큽니다. 범위를 줄여 다시 시도하세요.',
    failed: '이미지를 내보내지 못했습니다.',
    saved: (count: number, warnings: number) => `${count === 1 ? 'PNG 이미지' : `PNG 이미지 ${count}개(ZIP)`}를 내보냈습니다.${warnings ? ` 리소스 ${warnings}개를 그리지 못했습니다.` : ''}`,
  },
  'es': {
    empty: 'No hay contenido para exportar.',
    tooLarge: 'El contenido es demasiado largo o las imágenes son demasiado grandes. Selecciona una parte más pequeña.',
    failed: 'No se pudo exportar la imagen.',
    saved: (count: number, warnings: number) => `Se exportó ${count === 1 ? 'una imagen PNG' : `un ZIP con ${count} imágenes PNG`}.${warnings ? ` No se pudieron renderizar ${warnings} recursos.` : ''}`,
  },
} satisfies Record<AppLanguage, { empty: string; tooLarge: string; failed: string; saved: (count: number, warnings: number) => string }>
