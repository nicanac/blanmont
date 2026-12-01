'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AcademicCapIcon } from '@heroicons/react/24/outline';
import { avatarUrlOrDefault } from '@/app/lib/avatar';
import { toast } from 'sonner';
import { useBlogTour } from '../components/BlogTour';
import BlogTutorialModal from '../components/BlogTutorialModal';
import AdminPageHeader from '../../components/AdminPageHeader';
import BlogPostForm, { EMPTY_BLOG_POST, type BlogPostFormData } from '../components/BlogPostForm';

import { useAuth } from '@/app/context/AuthContext';

export default function NewBlogPostPage(): React.ReactElement {
  const router = useRouter();
  const { user } = useAuth();
  const { startEditorTour } = useBlogTour();
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<BlogPostFormData>(EMPTY_BLOG_POST);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/admin/blog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          author: user?.name || 'Administrateur',
          authorAvatar: avatarUrlOrDefault(user?.avatarUrl),
        }),
      });

      if (response.ok) {
        toast.success('Article créé avec succès !');
        router.push('/admin/blog');
        router.refresh();
      } else {
        toast.error('Erreur lors de la création de l\'article');
      }
    } catch (error) {
      console.error('Error creating post:', error);
      toast.error('Erreur lors de la création de l\'article');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/blog"
        backLabel="Retour à la liste des articles"
        title="Nouvel article"
        description="Rédigez et publiez une actualité ou un récit pour les membres du club."
        actions={[
          { label: 'Visite guidée', onClick: startEditorTour, icon: AcademicCapIcon, variant: 'secondary', tooltip: 'Démarrer la visite guidée interactive du formulaire' },
          { label: 'Guide de rédaction', onClick: () => setTutorialOpen(true), variant: 'secondary' },
        ]}
      />

      <BlogPostForm
        mode="create"
        value={formData}
        onChange={setFormData}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
      />

      {/* Tutorial Modal */}
      <BlogTutorialModal
        isOpen={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startEditorTour();
          }, 200);
        }}
      />
    </div>
  );
}
