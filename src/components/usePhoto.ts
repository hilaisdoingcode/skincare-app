import { useEffect, useState } from 'react';
import type { Photo } from '../types';
import { getPhoto } from '../data/db';

const cache = new Map<string, Photo>();

export function rememberPhoto(p: Photo) {
  cache.set(p.id, p);
}

export function forgetPhotos() {
  cache.clear();
}

/** Load one photo from IndexedDB (cached). */
export function usePhoto(id: string | undefined): Photo | undefined {
  const [photo, setPhoto] = useState<Photo | undefined>(id ? cache.get(id) : undefined);
  useEffect(() => {
    if (!id) {
      setPhoto(undefined);
      return;
    }
    const hit = cache.get(id);
    if (hit) {
      setPhoto(hit);
      return;
    }
    let live = true;
    getPhoto(id).then((p) => {
      if (p) cache.set(id, p);
      if (live) setPhoto(p);
    });
    return () => {
      live = false;
    };
  }, [id]);
  return photo;
}
