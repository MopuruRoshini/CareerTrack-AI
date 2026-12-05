import fs from 'fs';
import path from 'path';
import mammoth from 'mammoth';

export async function extractDocumentText(filePath: string, originalName: string): Promise<string> {
  const ext = path.extname(originalName).toLowerCase();
  try {
    if (ext === '.pdf') {
      const pdfParseModule = await import('pdf-parse/lib/pdf-parse.js');
      const pdfParse = pdfParseModule.default || pdfParseModule;
      const buffer = fs.readFileSync(filePath);
      const data = await pdfParse(buffer);
      return (data?.text || '').trim().slice(0, 30000);
    }

    if (ext === '.docx') {
      const result = await mammoth.extractRawText({ path: filePath });
      return (result?.value || '').trim().slice(0, 30000);
    }

    return '';
  } catch {
    return '';
  }
}
