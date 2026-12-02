'use client';

import React, { useState } from 'react';
import { DocumentTextIcon, PlusIcon } from '@heroicons/react/24/outline';
import BlogTutorialModal from './BlogTutorialModal';
import { useBlogTour } from './BlogTour';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';

interface BlogIndexHeaderProps {
  postCount: number;
  /** Published posts; the rest are drafts. */
  publishedCount?: number;
}

export default function BlogIndexHeader({
  postCount,
  publishedCount = postCount,
}: BlogIndexHeaderProps): React.ReactElement {
  const [modalOpen, setModalOpen] = useState(false);
  const { startDashboardTour } = useBlogTour();
  const drafts = postCount - publishedCount;

  return (
    <>
      <AdminPageHeader
        id="blog-header-section"
        title="Articles & Blog"
        sheet="Articles"
        icon={DocumentTextIcon}
        legend={[
          { term: 'Articles', value: postCount },
          { term: 'En ligne', value: publishedCount },
          { term: 'Brouillons', value: drafts },
        ]}
        onOpenTutorial={() => setModalOpen(true)}
        tutorialButtonId="blog-tutorial-btn"
        actions={[
          {
            id: 'blog-new-btn',
            label: 'Nouvel article',
            href: '/admin/blog/new',
            icon: PlusIcon,
            variant: 'primary',
          },
        ]}
      />

      <BlogTutorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onStartTour={() => {
          setTimeout(() => {
            startDashboardTour();
          }, 200);
        }}
      />
    </>
  );
}
