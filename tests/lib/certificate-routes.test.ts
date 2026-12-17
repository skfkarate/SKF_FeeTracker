import {describe,it,expect} from 'vitest';
import {allowedCertificatePath} from '../../src/lib/certificate-routes';
describe('certificate authorization proxy allowlist',()=>{
 it('supports document and QR workflows while rejecting arbitrary master/remote paths',()=>{
  expect(allowedCertificatePath('qr/SKF-C-010001','GET')).toBe(true);
  expect(allowedCertificatePath('qr/SKF-D-010017','GET')).toBe(true);
  for (const path of ['qr/SKF-X-010017', 'qr/SKF-D-010017/../../manage', 'qr/SKF-D-010017?skfId=other']) expect(allowedCertificatePath(path,'GET')).toBe(false);
  expect(allowedCertificatePath('00000000-0000-4000-8000-000000000001/pdf','GET')).toBe(true);
  expect(allowedCertificatePath('manage','POST')).toBe(true);
  expect(allowedCertificatePath('qr-package','POST')).toBe(true);
  expect(allowedCertificatePath('manage/assets/sign','POST')).toBe(true);
  expect(allowedCertificatePath('manage/assets/finalize','POST')).toBe(true);
  for(const path of ['template-image','../../storage/v1','https://other.test','//other.test','manage']) expect(allowedCertificatePath(path,'GET')).toBe(false);
 });
});
