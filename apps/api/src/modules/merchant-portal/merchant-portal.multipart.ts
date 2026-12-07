import { HttpStatus } from '@nestjs/common';
import { ERROR_CODES, MAX_BRAND_LOGO_BYTES } from '@resid/shared';
import { AppProblemException } from '../../common/errors/problem.exception';
import type { AuthenticatedRequest } from '../../common/types/auth.types';

const MULTIPART_HEADER_SEP = Buffer.from('\r\n\r\n', 'latin1');
const MULTIPART_BOUNDARY_CLOSE = Buffer.from('--', 'latin1');
const MULTIPART_CRLF = Buffer.from('\r\n', 'latin1');

async function readBoundedLogoBuffer(req: AuthenticatedRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  const maxBodyBytes = MAX_BRAND_LOGO_BYTES + 32_768;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    total += buf.length;
    if (total > maxBodyBytes) {
      throw new AppProblemException({
        status: HttpStatus.PAYLOAD_TOO_LARGE,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Logo Too Large',
        detail: `Uploaded logo exceeds maximum ${MAX_BRAND_LOGO_BYTES} byte limit (500 KB)`,
      });
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

function extractBoundaryOrThrow(contentType: string): string {
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    throw new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      title: 'Multipart Upload Required',
      detail: 'Expected multipart/form-data with "file" or "logo" field',
    });
  }
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  const boundary = match?.[1] ?? match?.[2];
  if (!boundary) {
    throw new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      title: 'Invalid Multipart Boundary',
      detail: 'Missing multipart boundary in Content-Type header',
    });
  }
  return boundary;
}

function findMultipartFieldSlice(rawBuffer: Buffer, boundary: string): Buffer | null {
  const boundaryBuf = Buffer.from(`--${boundary}`, 'latin1');
  let pos = rawBuffer.indexOf(boundaryBuf);
  while (pos !== -1) {
    pos += boundaryBuf.length;
    if (rawBuffer.subarray(pos, pos + 2).equals(MULTIPART_BOUNDARY_CLOSE)) break;
    if (rawBuffer.subarray(pos, pos + 2).equals(MULTIPART_CRLF)) pos += 2;
    const headerEnd = rawBuffer.indexOf(MULTIPART_HEADER_SEP, pos);
    if (headerEnd === -1) break;
    const headerStr = rawBuffer.subarray(pos, headerEnd).toString('utf8');
    const bodyStart = headerEnd + 4;
    const nextBoundary = rawBuffer.indexOf(boundaryBuf, bodyStart);
    if (nextBoundary === -1) break;
    const hasCrLf = nextBoundary >= 2 && rawBuffer[nextBoundary - 2] === 13 && rawBuffer[nextBoundary - 1] === 10;
    const bodyEnd = hasCrLf ? nextBoundary - 2 : nextBoundary;
    const fieldName = /name="([^"]+)"/i.exec(headerStr)?.[1];
    if (fieldName === 'file' || fieldName === 'logo') {
      return Buffer.from(rawBuffer.subarray(bodyStart, bodyEnd));
    }
    pos = nextBoundary;
  }
  return null;
}

/**
 * Extracts a bounded multipart "file" or "logo" binary upload from the request stream.
 */
export async function readMultipartLogoFile(req: AuthenticatedRequest): Promise<Buffer> {
  const boundary = extractBoundaryOrThrow(req.header('content-type') ?? '');
  const rawBuffer = await readBoundedLogoBuffer(req);
  const found = findMultipartFieldSlice(rawBuffer, boundary);
  if (!found) {
    throw new AppProblemException({
      status: HttpStatus.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      title: 'Missing Logo File',
      detail: 'Multipart field "logo" or "file" is required',
    });
  }
  return found;
}
