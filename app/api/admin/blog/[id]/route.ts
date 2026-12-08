import { NextRequest, NextResponse } from 'next/server';
import { deleteBlogPost, updateBlogPost, getBlogPostById } from '@/app/lib/firebase/blog';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';
import { RecordIdSchema } from '@/app/lib/validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'blog');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { id } = await context.params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    const post = await getBlogPostById(id);
    
    if (!post) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }
    
    return NextResponse.json(post);
  } catch (error) {
    console.error('Error fetching blog post:', error);
    return NextResponse.json(
      { error: 'Failed to fetch blog post' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'blog');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { id } = await context.params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    await deleteBlogPost(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting blog post:', error);
    return NextResponse.json(
      { error: 'Failed to delete blog post' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const authCheck = await verifySectionRequest(request, 'blog');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const { id } = await context.params;
    if (!RecordIdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 });
    }
    const data = await request.json();
    await updateBlogPost(id, data);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating blog post:', error);
    return NextResponse.json(
      { error: 'Failed to update blog post' },
      { status: 500 }
    );
  }
}
