/** Reads a shared album. During a practice its link leads nowhere: the same invented album answers. */
import { resolveGooglePhotosAlbum, type GooglePhotosAlbum } from '@/app/lib/googlePhotos';
import { PICTURES } from './club';
import { isPractising } from './mode';

export const readSharedAlbum = async (link: string): Promise<GooglePhotosAlbum> =>
  isPractising() ? { coverUrl: PICTURES[2], images: [...PICTURES].reverse() } : resolveGooglePhotosAlbum(link);
