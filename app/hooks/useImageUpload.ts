import { useEffect, useRef, useState } from 'react';

interface UseImageUploadResult {
  uploadImage: (file: File, path: string) => Promise<string>;
  progress: number | null;
  error: string | null;
  isUploading: boolean;
}

export function useImageUpload(): UseImageUploadResult {
  const [progress, setProgress] = useState<number | null>(0);
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const request = useRef<XMLHttpRequest | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  const uploadImage = async (file: File, path: string): Promise<string> => {
    if (request.current) throw new Error('Un téléversement est déjà en cours.');
    setIsUploading(true);
    setError(null);
    setProgress(0);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('path', path);

      const url = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        request.current = xhr;
        xhr.open('POST', '/api/upload');
        xhr.responseType = 'json';
        xhr.timeout = 120_000;
        xhr.upload.onprogress = (event) => {
          setProgress(
            event.lengthComputable && event.total > 0
              ? Math.min(100, Math.round((event.loaded / event.total) * 100))
              : null
          );
        };
        // Bytes sent is not success: Cloudinary still has to process the picture.
        xhr.upload.onload = () => setProgress(null);
        xhr.onload = () => {
          const data: unknown = xhr.response;
          if (xhr.status < 200 || xhr.status >= 300) {
            const message =
              data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
                ? data.error
                : 'Échec du téléversement. Réessayez.';
            reject(new Error(message));
          } else if (
            data &&
            typeof data === 'object' &&
            'url' in data &&
            typeof data.url === 'string' &&
            data.url
          ) {
            resolve(data.url);
          } else {
            reject(new Error('Réponse de téléversement invalide. Réessayez.'));
          }
        };
        xhr.onerror = () => reject(new Error('Connexion interrompue. Réessayez le téléversement.'));
        xhr.ontimeout = () =>
          reject(new Error('Le téléversement a pris trop de temps. Réessayez.'));
        xhr.onabort = () => reject(new Error('Téléversement annulé.'));
        xhr.send(formData);
      });
      setProgress(100);
      return url;
    } catch (err: unknown) {
      setError((err instanceof Error && err.message) || 'Échec du téléversement.');
      throw err;
    } finally {
      request.current = null;
      setIsUploading(false);
    }
  };

  return {
    uploadImage,
    progress,
    error,
    isUploading,
  };
}
