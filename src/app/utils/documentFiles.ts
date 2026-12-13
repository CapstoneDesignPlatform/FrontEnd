export const DOCUMENT_FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
const fileLimit = 10 * 1024 * 1024;
const batchLimit = 50 * 1024 * 1024;
const mimeTypes: Record<string, string[]> = { pdf: ['application/pdf'], jpg: ['image/jpeg', 'image/jpg'], jpeg: ['image/jpeg', 'image/jpg'], png: ['image/png'] };

export function validateDocumentFiles(files: ReadonlyArray<Pick<File, 'name' | 'type' | 'size'>>) {
  if (!files.length || files.length > 10) throw new Error('파일을 1개 이상 10개 이하로 선택해 주세요.');
  for (const file of files) {
    const extension = file.name.toLowerCase().split('.').pop() || '';
    const allowed = mimeTypes[extension];
    const type = file.type.toLowerCase();
    if (!allowed || (type && type !== 'application/octet-stream' && !allowed.includes(type))) {
      throw new Error('PDF, JPG, PNG 파일만 등록할 수 있습니다.');
    }
    if (!file.size) throw new Error('빈 파일은 등록할 수 없습니다.');
    if (file.size > fileLimit) throw new Error('파일당 10 MiB 이하로 선택해 주세요.');
  }
  if (files.reduce((total, file) => total + file.size, 0) > batchLimit) throw new Error('파일 합계는 50 MiB까지 가능합니다.');
}
