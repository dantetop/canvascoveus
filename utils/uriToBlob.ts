export async function uriToBlob(uri: string, mimeType: string) {
  const response = await fetch(uri);
  const blob = await response.blob();
  return new Blob([blob], { type: mimeType });
}
