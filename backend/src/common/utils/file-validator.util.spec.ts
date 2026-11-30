import { isValidMagicBytesForExtension } from './file-validator.util';

describe('isValidMagicBytesForExtension', () => {
  it('accepts valid PDF, XLSX/DOCX (ZIP), and XLS/DOC (OLE2) magic bytes', () => {
    expect(
      isValidMagicBytesForExtension(Buffer.from('%PDF-1.7\n'), '.pdf'),
    ).toBe(true);
    expect(
      isValidMagicBytesForExtension(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14]), '.xlsx'),
    ).toBe(true);
    expect(
      isValidMagicBytesForExtension(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14]), '.docx'),
    ).toBe(true);
    expect(
      isValidMagicBytesForExtension(
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        '.xls',
      ),
    ).toBe(true);
    expect(
      isValidMagicBytesForExtension(
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        '.doc',
      ),
    ).toBe(true);
  });

  it('rejects spoofed extension with mismatched magic bytes', () => {
    expect(
      isValidMagicBytesForExtension(Buffer.from('MZ\x90\x00\x03\x00'), '.pdf'),
    ).toBe(false);
    expect(
      isValidMagicBytesForExtension(Buffer.from('%PDF-1.7'), '.xlsx'),
    ).toBe(false);
    expect(
      isValidMagicBytesForExtension(Buffer.from('plain text'), '.doc'),
    ).toBe(false);
  });
});
