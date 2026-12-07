import { getGoogleSession } from './googleAuth';

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function toBase64Url(str: string): string {
  return utf8ToBase64(str)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export async function sendEmailWithAttachment(params: {
  to: string;
  subject: string;
  bodyText: string;
  attachmentBlob?: Blob;
  attachmentName?: string;
  attachmentMimeType?: string;
}): Promise<void> {
  const session = getGoogleSession();
  if (!session.connected || !session.accessToken) {
    throw new Error('כדי לשלוח מייל ישירות, יש להתחבר תחילה לחשבון Google.');
  }

  const boundary = `ezer_boundary_${Date.now()}`;
  const encodedSubject = `=?UTF-8?B?${utf8ToBase64(params.subject)}?=`;

  const headers = [
    `To: ${params.to.trim()}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
  ];

  const htmlBody = `<div dir="rtl" style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.6;">${params.bodyText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>')}</div>`;

  const parts: string[] = [
    headers.join('\r\n'),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    utf8ToBase64(htmlBody),
  ];

  if (params.attachmentBlob && params.attachmentName) {
    const b64File = await blobToBase64(params.attachmentBlob);
    const encodedFilename = `=?UTF-8?B?${utf8ToBase64(params.attachmentName)}?=`;
    const mime =
      params.attachmentMimeType ||
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    parts.push(
      `--${boundary}`,
      `Content-Type: ${mime}; name="${encodedFilename}"`,
      `Content-Disposition: attachment; filename="${encodedFilename}"`,
      'Content-Transfer-Encoding: base64',
      '',
      b64File.replace(/(.{76})/g, '$1\r\n'),
    );
  }

  parts.push(`--${boundary}--`);

  const rawMime = parts.join('\r\n');
  const rawEncoded = toBase64Url(rawMime);

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: rawEncoded }),
    },
  );

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`שליחת המייל נכשלה (${res.status}): ${txt.slice(0, 140)}`);
  }
}

export async function shareFileOnDevice(
  blob: Blob,
  fileName: string,
  title: string,
): Promise<boolean> {
  const file = new File([blob], fileName, { type: blob.type });
  if (
    typeof navigator !== 'undefined' &&
    navigator.canShare &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title,
      files: [file],
    });
    return true;
  }
  return false;
}
