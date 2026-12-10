/** @vitest-environment jsdom */
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useImageUpload } from '@/app/hooks/useImageUpload';

class UploadRequest {
  static latest: UploadRequest;
  upload = {
    onprogress: null as ((event: ProgressEvent) => void) | null,
    onload: null as (() => void) | null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  status = 200;
  response: unknown = { url: 'https://example.com/image.jpg' };
  responseType = '';
  timeout = 0;
  open = vi.fn();
  send = vi.fn<(body: FormData) => void>();
  abort = vi.fn(() => this.onabort?.());

  constructor() {
    UploadRequest.latest = this;
  }
}

describe('useImageUpload', () => {
  beforeEach(() => vi.stubGlobal('XMLHttpRequest', UploadRequest));
  afterEach(() => vi.unstubAllGlobals());

  const file = new File(['picture'], 'test.png', { type: 'image/png' });

  it('reports measured bytes, then processing, and only succeeds after the server responds', async () => {
    const { result } = renderHook(() => useImageUpload());
    let pending!: Promise<string>;
    act(() => {
      pending = result.current.uploadImage(file, 'members/test');
    });
    const xhr = UploadRequest.latest;
    expect(xhr.open).toHaveBeenCalledWith('POST', '/api/upload');
    const body = xhr.send.mock.calls[0][0];
    expect(body.get('file')).toBe(file);
    expect(body.get('path')).toBe('members/test');
    expect(result.current.isUploading).toBe(true);
    expect(result.current.progress).toBe(0);

    act(() =>
      xhr.upload.onprogress?.(
        new ProgressEvent('progress', { lengthComputable: true, loaded: 25, total: 100 })
      )
    );
    expect(result.current.progress).toBe(25);
    act(() => xhr.upload.onload?.());
    expect(result.current.progress).toBeNull();
    expect(result.current.isUploading).toBe(true);
    await act(async () => {
      xhr.onload?.();
      expect(await pending).toBe('https://example.com/image.jpg');
    });
    expect(result.current.progress).toBe(100);
    expect(result.current.isUploading).toBe(false);
  });

  it('does not make up percentages when the total length is unavailable', async () => {
    const { result } = renderHook(() => useImageUpload());
    let pending!: Promise<string>;
    act(() => {
      pending = result.current.uploadImage(file, 'test');
    });
    act(() =>
      UploadRequest.latest.upload.onprogress?.(new ProgressEvent('progress', { loaded: 25 }))
    );
    expect(result.current.progress).toBeNull();
    await act(async () => {
      UploadRequest.latest.onload?.();
      await pending;
    });
  });

  it.each([
    ['server error', 403, { error: 'Accès refusé' }, 'Accès refusé'],
    ['non-JSON error', 502, null, 'Échec du téléversement'],
    ['missing URL', 200, {}, 'Réponse de téléversement invalide'],
    ['invalid response', 200, null, 'Réponse de téléversement invalide'],
  ])('clears busy state on %s and permits retry', async (_name, status, response, message) => {
    const { result } = renderHook(() => useImageUpload());
    let pending!: Promise<string>;
    act(() => {
      pending = result.current.uploadImage(file, 'test');
    });
    const xhr = UploadRequest.latest;
    xhr.status = status;
    xhr.response = response;
    await act(async () => {
      xhr.onload?.();
      await expect(pending).rejects.toThrow(message);
    });
    expect(result.current.error).toContain(message);
    expect(result.current.isUploading).toBe(false);
    act(() => {
      pending = result.current.uploadImage(file, 'test');
    });
    expect(result.current.error).toBeNull();
    expect(result.current.progress).toBe(0);
    await act(async () => {
      UploadRequest.latest.onload?.();
      await pending;
    });
  });

  it.each(['onerror', 'ontimeout', 'onabort'] as const)(
    'handles %s without leaving a running upload',
    async (event) => {
      const { result } = renderHook(() => useImageUpload());
      let pending!: Promise<string>;
      act(() => {
        pending = result.current.uploadImage(file, 'test');
      });
      await act(async () => {
        UploadRequest.latest[event]?.();
        await expect(pending).rejects.toThrow();
      });
      expect(result.current.isUploading).toBe(false);
      expect(result.current.error).toBeTruthy();
    }
  );

  it('aborts an in-flight request on unmount', async () => {
    const { result, unmount } = renderHook(() => useImageUpload());
    let pending!: Promise<string>;
    act(() => {
      pending = result.current.uploadImage(file, 'test');
    });
    const rejection = expect(pending).rejects.toThrow('annulé');
    unmount();
    await rejection;
    expect(UploadRequest.latest.abort).toHaveBeenCalledOnce();
  });
});
