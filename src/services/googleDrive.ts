import { getGoogleSession } from './googleAuth';

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

function requireToken(): string {
  const session = getGoogleSession();
  if (!session.connected || !session.accessToken) {
    throw new Error(
      'אינך מחובר לחשבון Google Drive כרגע. לחץ על "חיבור לדרייב" או התחבר במסך ההגדרות.',
    );
  }
  return session.accessToken;
}

export async function listDriveFolder(folderId: string): Promise<DriveItem[]> {
  const token = requireToken();
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const fields = encodeURIComponent(
    'files(id,name,mimeType,modifiedTime,webViewLink)',
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=folder,name&pageSize=100`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) {
    throw new Error(`שגיאה בטעינת תיקיית Drive (${res.status}).`);
  }
  const data = (await res.json()) as { files?: DriveItem[] };
  return data.files ?? [];
}

export async function createDriveFolder(
  name: string,
  parentFolderId: string,
): Promise<DriveItem> {
  const token = requireToken();
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentFolderId],
      }),
    },
  );
  if (!res.ok) {
    throw new Error(`לא ניתן היה ליצור תיקייה "${name}" בדרייב.`);
  }
  return (await res.json()) as DriveItem;
}

export async function createNewSchoolYearStructure(
  schoolRootFolderId: string,
  yearShortLabel: string,
): Promise<{
  yearFolder: DriveItem;
  classBFolder: DriveItem;
  classDFolder: DriveItem;
  dafKesherDFolder: DriveItem;
  halachaDFolder: DriveItem;
  escapeDFolder: DriveItem;
  quizDFolder: DriveItem;
  subFolder: DriveItem;
}> {
  const cleanYear = yearShortLabel.replace(/["'״׳]/g, '').trim();
  const yearFolder = await createDriveFolder(
    `אורות רשי ${cleanYear}`,
    schoolRootFolderId,
  );
  const [classBFolder, classDFolder, subFolder] = await Promise.all([
    createDriveFolder('כיתה ב', yearFolder.id),
    createDriveFolder('כיתה ד', yearFolder.id),
    createDriveFolder('שיעורים למילוי מקום', yearFolder.id),
  ]);
  const [dafKesherDFolder, halachaDFolder, escapeDFolder, quizDFolder] =
    await Promise.all([
      createDriveFolder('סיכום לדף קשר', classDFolder.id),
      createDriveFolder('הלכה', classDFolder.id),
      createDriveFolder('חדרי בריחה', classDFolder.id),
      createDriveFolder('חידונים לכיתה ד', classDFolder.id),
    ]);

  return {
    yearFolder,
    classBFolder,
    classDFolder,
    dafKesherDFolder,
    halachaDFolder,
    escapeDFolder,
    quizDFolder,
    subFolder,
  };
}

export async function readDriveSourceContent(
  fileId: string,
  mimeType: string,
): Promise<{
  kind: 'text' | 'attachment';
  text?: string;
  base64?: string;
  mimeType: string;
}> {
  const token = requireToken();
  if (mimeType === 'application/vnd.google-apps.document') {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text/plain`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) {
      throw new Error('לא ניתן היה לקרוא את מסמך המקור מ-Google Docs.');
    }
    const text = await res.text();
    return { kind: 'text', text, mimeType: 'text/plain' };
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) {
    throw new Error('לא ניתן היה להוריד את קובץ המקור מ-Drive.');
  }

  if (mimeType.startsWith('text/')) {
    const text = await res.text();
    return { kind: 'text', text, mimeType };
  }

  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return {
    kind: 'attachment',
    base64: btoa(binary),
    mimeType,
  };
}

export async function uploadBlobToDrive(
  blob: Blob,
  fileName: string,
  folderId: string,
  targetMimeType?: string,
): Promise<DriveItem> {
  const token = requireToken();
  const metadata: Record<string, unknown> = {
    name: fileName,
    parents: [folderId],
  };
  if (targetMimeType) {
    metadata.mimeType = targetMimeType;
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
  );
  form.append('file', blob);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    },
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`העלאה ל-Drive נכשלה (${res.status}): ${txt.slice(0, 140)}`);
  }
  return (await res.json()) as DriveItem;
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const token = requireToken();
  await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    },
  ).catch(() => {});
}

/**
 * Uploads .docx and/or generates an authentic vector Hebrew PDF using Google Docs export engine!
 */
export async function saveFormatsToDrive(params: {
  docxBlob: Blob;
  baseName: string;
  folderId: string;
  saveDocx: boolean;
  savePdf: boolean;
  saveGoogleDoc: boolean;
  standaloneHtmlBlob?: Blob;
  saveHtml?: boolean;
}): Promise<{ uploaded: DriveItem[]; pdfBlob?: Blob }> {
  const token = requireToken();
  const uploaded: DriveItem[] = [];
  let pdfBlob: Blob | undefined;

  if (params.saveDocx) {
    const item = await uploadBlobToDrive(
      params.docxBlob,
      `${params.baseName}.docx`,
      params.folderId,
    );
    uploaded.push(item);
  }

  if (params.savePdf || params.saveGoogleDoc) {
    const tempDoc = await uploadBlobToDrive(
      params.docxBlob,
      params.baseName,
      params.folderId,
      'application/vnd.google-apps.document',
    );

    if (params.savePdf) {
      const pdfRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(tempDoc.id)}/export?mimeType=application/pdf`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (pdfRes.ok) {
        pdfBlob = await pdfRes.blob();
        const pdfItem = await uploadBlobToDrive(
          pdfBlob,
          `${params.baseName}.pdf`,
          params.folderId,
        );
        uploaded.push(pdfItem);
      }
    }

    if (params.saveGoogleDoc) {
      uploaded.push(tempDoc);
    } else {
      await deleteDriveFile(tempDoc.id);
    }
  }

  if (params.saveHtml && params.standaloneHtmlBlob) {
    const htmlItem = await uploadBlobToDrive(
      params.standaloneHtmlBlob,
      `${params.baseName}.html`,
      params.folderId,
    );
    uploaded.push(htmlItem);
  }

  return { uploaded, pdfBlob };
}

const SYNC_FILENAME = 'ezer-kenegdo-library-sync.json';

export async function syncDataToDrive(
  schoolRootFolderId: string,
  payloadJson: string,
): Promise<void> {
  const token = requireToken();
  const q = encodeURIComponent(
    `name = '${SYNC_FILENAME}' and '${schoolRootFolderId}' in parents and trashed = false`,
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const data = (await searchRes.json()) as { files?: Array<{ id: string }> };
  const existing = data.files?.[0];
  const blob = new Blob([payloadJson], { type: 'application/json' });

  if (existing) {
    await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: blob,
      },
    );
  } else {
    await uploadBlobToDrive(blob, SYNC_FILENAME, schoolRootFolderId);
  }
}

export async function loadDataFromDrive(
  schoolRootFolderId: string,
): Promise<string | null> {
  const token = requireToken();
  const q = encodeURIComponent(
    `name = '${SYNC_FILENAME}' and '${schoolRootFolderId}' in parents and trashed = false`,
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!searchRes.ok) return null;
  const data = (await searchRes.json()) as { files?: Array<{ id: string }> };
  const existing = data.files?.[0];
  if (!existing) return null;

  const dl = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existing.id)}?alt=media`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!dl.ok) return null;
  return await dl.text();
}
