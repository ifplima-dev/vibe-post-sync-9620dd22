/** Keep the file's name as the initial editable title, within the publishing limit. */
export function titleFromFileName(fileName: string): string {
  const extension = fileName.lastIndexOf('.');
  return (extension > 0 ? fileName.slice(0, extension) : fileName).trim().slice(0, 100);
}
