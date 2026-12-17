export function allowedCertificatePath(path: string, method: string) {
  if (method === 'POST') {
    return ['manage', 'qr-package', 'manage/assets', 'manage/assets/sign', 'manage/assets/finalize'].includes(path);
  }
  return method === 'GET' && (/^qr\/SKF-[CD]-\d{6,}$/.test(path) || /^[0-9a-f-]{36}\/(data|png|pdf)$/.test(path));
}
