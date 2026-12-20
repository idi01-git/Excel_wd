'use client';

import dynamic from 'next/dynamic';
import { loadOnIntent } from '@/lib/load-on-intent';
import type { ImageCropperModalProps } from './ImageCropperModal';

const cropper = loadOnIntent(() => import('./ImageCropperModal').then(m => m.ImageCropperModal));
export const prepareCropper = cropper.warm;
const Cropper = dynamic(() => cropper.get(), { ssr: false });

export function ImageCropperModal(props: ImageCropperModalProps) {
  return props.isOpen ? <Cropper {...props} /> : null;
}
