'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { use } from 'react';
import { toast } from 'sonner';
import { Spinner } from '@/app/components/ui/Spinner';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminRecordUnavailable, { type RecordLoadFailure } from '../../../components/AdminRecordUnavailable';
import BlogPostForm, {
  EMPTY_BLOG_POST,
  type BlogPostFormData,
} from '../../components/BlogPostForm';

interface EditBlogPostPageProps {
  params: Promise<{ id: string }>;
}

export default function EditBlogPostPage({ params }: EditBlogPostPageProps): React.ReactElement {
  const { id } = use(params);
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [failure, setFailure] = useState<RecordLoadFailure | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<BlogPostFormData>(EMPTY_BLOG_POST);

  useEffect(() => {
    const fetchPost = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/admin/blog/${id}`);
        if (response.ok) {
          const data = await response.json();
          setFormData({
            title: data.title || '',
            excerpt: data.excerpt || '',
            content: data.content || '',
            category: data.category || 'Actualités',
            coverImage: data.coverImage || '',
            isPublished: data.isPublished ?? true,
          });
        } else {
          setFailure(response.status === 404 ? 'missing' : 'failed');
        }
      } catch (error) {
        console.error('Error fetching post:', error);
        setFailure('failed');
      } finally {
        setIsLoading(false);
      }
    };

    fetchPost();
  }, [id]);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/admin/blog/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        toast.success('Article mis à jour avec succès !');
        router.push('/admin/blog');
        router.refresh();
      } else {
        toast.error("Erreur lors de la mise à jour de l'article");
      }
    } catch (error) {
      console.error('Error updating post:', error);
      toast.error("Erreur lors de la mise à jour de l'article");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner size="md" />
      </div>
    );
  }

  if (failure) {
    return (
      <AdminRecordUnavailable
        failure={failure}
        missingTitle="Cet article n’existe plus"
        backHref="/admin/blog"
        backLabel="Retour aux articles"
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/blog"
        backLabel="Retour à la liste des articles"
        title="Modifier l’article"
      />

      <BlogPostForm
        mode="edit"
        value={formData}
        onChange={setFormData}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}
