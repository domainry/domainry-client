type ImageInput = { data?: Uint8Array; name: string; type: string; urlPath?: string };

export function prepareImages(images: ImageInput[] = []) {
  if (images.length > 10) throw Error('每次最多添加 10 张图片');
  let total = 0;
  return images.map(({ data, name, type, urlPath }) => {
    const mimeType = type === 'image/jpg' ? 'image/jpeg' : type;
    if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(mimeType))
      throw Error('请选择 PNG、JPEG、GIF 或 WebP 图片');
    const prefix = 'data:' + mimeType + ';base64,';
    let encoded = '';
    if (data?.length) {
      if (data.length > 5 * 1024 * 1024) throw Error('单张图片不能超过 5 MB');
      let binary = '';
      for (let i = 0; i < data.length; i += 8192)
        binary += String.fromCharCode(...data.subarray(i, i + 8192));
      encoded = btoa(binary);
    } else if (urlPath?.startsWith(prefix)) {
      encoded = urlPath.slice(prefix.length);
    }
    if (!encoded) throw Error('无法读取图片，请重新添加');
    const size = (encoded.length / 4) * 3 - (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0);
    if (size > 5 * 1024 * 1024) throw Error('单张图片不能超过 5 MB');
    total += size;
    if (total > 10 * 1024 * 1024) throw Error('图片合计不能超过 10 MB');
    return { encoded, block: { type: 'img' as const, path: prefix + encoded, alt: name, mimeType, size } };
  });
}
