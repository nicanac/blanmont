'use client';

import React from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import { TrashIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { useImageUpload } from '@/app/hooks/useImageUpload';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import AdminFormActions from '@/app/admin/components/AdminFormActions';
import {
  AdminCheckbox,
  AdminField,
  AdminFileInput,
  AdminInput,
  AdminSelect,
  AdminTextarea,
  adminLabelClass,
} from '@/app/admin/components/AdminFields';

export interface BlogPostFormData {
  title: string;
  excerpt: string;
  content: string;
  category: string;
  coverImage: string;
  isPublished: boolean;
}

export const EMPTY_BLOG_POST: BlogPostFormData = {
  title: '',
  excerpt: '',
  content: '',
  category: 'Actualités',
  coverImage: '',
  isPublished: true,
};

export const BLOG_CATEGORIES = ['Actualités', 'Récits de sortie', 'Conseils', 'Événements', 'Annonces'];

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
}

// Lazy load the rich text editor to avoid SSR issues.
const RichTextEditor: ComponentType<RichTextEditorProps> = dynamic(
  () =>
    import('@/app/admin/blog/components/RichTextEditor') as Promise<{
      default: ComponentType<RichTextEditorProps>;
    }>,
  {
    ssr: false,
    loading: () => <div className="h-64 animate-pulse rounded-md border border-line bg-paper-2 dark:border-night-line dark:bg-night-3" />,
  }
);

export interface BlogPostFormProps {
  /** `create` and `edit` render the same form; only the save bar wording differs. */
  mode: 'create' | 'edit';
  value: BlogPostFormData;
  onChange: (next: BlogPostFormData) => void;
  onSubmit: (event: React.FormEvent) => void;
  isSubmitting: boolean;
}

/** The article form, shared by « Nouvel article » and « Modifier l’article ». */
export default function BlogPostForm({
  mode,
  value,
  onChange,
  onSubmit,
  isSubmitting,
}: BlogPostFormProps): React.ReactElement {
  const { uploadImage, isUploading, progress } = useImageUpload();
  const set = (patch: Partial<BlogPostFormData>): void => onChange({ ...value, ...patch });

  const handleImageSelect = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const date = new Date().toISOString().split('T')[0];
      const filename = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const url = await uploadImage(file, `blog/uploads/${date}-${filename}`);
      onChange({ ...value, coverImage: url });
      toast.success('Image importée avec succès !');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error('Error uploading image:', error);
      toast.error(`Erreur lors du téléchargement de l’image : ${msg}`);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="space-y-6 rounded-md border border-line bg-white p-5 dark:border-night-line dark:bg-night-2 sm:p-6">
        <AdminField id="post-title-field" label="Titre de l’article" htmlFor="title" required>
          <AdminInput
            id="title"
            type="text"
            required
            value={value.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="Ex. : Sortie d’automne en Brabant wallon et pause café"
          />
        </AdminField>

        <AdminField id="post-category-field" label="Catégorie" htmlFor="category" required>
          <AdminSelect
            id="category"
            required
            value={value.category}
            onChange={(e) => set({ category: e.target.value })}
          >
            {BLOG_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </AdminSelect>
        </AdminField>

        <AdminField
          id="post-excerpt-field"
          label="Extrait (chapeau d’accroche)"
          htmlFor="excerpt"
          required
          hint="1 à 2 phrases, affichées sur la page d’accueil et dans les partages."
        >
          <AdminTextarea
            id="excerpt"
            required
            rows={2}
            value={value.excerpt}
            onChange={(e) => set({ excerpt: e.target.value })}
            placeholder="Résumez l’article en une ou deux phrases"
          />
        </AdminField>

        <div id="post-cover-field">
          <label htmlFor="blog-file-upload" className={adminLabelClass}>
            Image de couverture
          </label>
          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <AdminFileInput
                id="blog-file-upload"
                accept="image/*"
                aria-label="Téléverser une image de couverture"
                onChange={handleImageSelect}
                disabled={isUploading}
                className="sm:w-1/2"
              />
              <AdminInput
                id="coverImage"
                type="text"
                aria-label="URL de l’image de couverture"
                value={value.coverImage}
                onChange={(e) => set({ coverImage: e.target.value })}
                placeholder="Ou collez l’adresse d’une image (https://…)"
                className="sm:flex-1"
              />
            </div>

            {isUploading && (
              <div
                role="progressbar"
                aria-label="Téléversement de l’image"
                aria-valuenow={Math.round(progress)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1.5 w-full overflow-hidden rounded-full bg-paper-2 dark:bg-night-line"
              >
                <div className="h-full bg-brand transition-all duration-300" style={{ width: `${progress}%` }} />
              </div>
            )}

            {value.coverImage && (
              <div className="relative w-fit">
                <div className="relative h-48 w-72 overflow-hidden rounded-md border border-line dark:border-night-line">
                  <Image
                    src={value.coverImage}
                    alt="Prévisualisation de la couverture"
                    fill
                    unoptimized
                    className="object-cover"
                    sizes="288px"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => set({ coverImage: '' })}
                  className={cn(buttonVariants({ variant: 'admin-secondary', size: 'icon' }), 'absolute right-2 top-2')}
                  title="Supprimer l’image"
                  aria-label="Supprimer l’image de couverture"
                >
                  <TrashIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div id="post-content-field">
          <span className={adminLabelClass}>
            Contenu de l’article<span aria-hidden="true"> *</span>
          </span>
          <RichTextEditor value={value.content} onChange={(content: string) => set({ content })} />
        </div>

        <div id="post-status-field" className="border-t border-line pt-4 dark:border-night-line">
          <AdminCheckbox
            id="isPublished"
            checked={value.isPublished}
            onChange={(e) => set({ isPublished: e.target.checked })}
            label="Publié"
            hint="Visible sur le site dès l’enregistrement."
          />
        </div>
      </div>

      <AdminFormActions
        cancelHref="/admin/blog"
        submitId="post-submit-button"
        submitLabel={mode === 'create' ? 'Créer l’article' : 'Enregistrer'}
        submittingLabel={mode === 'create' ? 'Création…' : 'Enregistrement…'}
        isSubmitting={isSubmitting}
      />
    </form>
  );
}
