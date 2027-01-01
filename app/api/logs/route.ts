import { NextRequest, NextResponse } from 'next/server';
import {
  safeValidate,
  ActivityClientLogSchema,
  ActivityLogFilterSchema,
  ActivityLogPageSchema,
  ActivityReviewUpdateSchema,
  ActivityBatchReviewSchema,
  type ActivityLogFilterInput,
} from '@/app/lib/validation';
import {
  recordActivity,
  getActivityLogs,
  getActivityLogPage,
  getActivityLogsSince,
  getActivityStats,
  pruneActivityLogs,
  updateLogReview,
  batchUpdateLogReviews,
} from '@/app/lib/logging/activityLogger';
import {
  analyticsStart,
  auditPeriodStart,
  computeActivityAnalytics,
  computeAuditReport,
  isAuditPeriod,
} from '@/app/lib/logging/activity-report';
import { recordTechnical } from '@/app/lib/logging/technical-log';
import { extractClientIp } from '@/app/lib/logging/ipAnonymizer';
import { parseDeviceType } from '@/app/lib/logging/visitorSession';
import { getSessionUserFromRequest } from '@/app/lib/auth/session';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';

/**
 * POST /api/logs
 * Ingestion endpoint for client telemetry, navigation views, and user interactions.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const rawBody = await request.json().catch(() => ({}));
    const validation = safeValidate(ActivityClientLogSchema, rawBody);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: validation.errors,
        },
        { status: 400 }
      );
    }

    const data = validation.data;
    const clientIp = extractClientIp(request.headers);
    const userAgent = request.headers.get('user-agent') || undefined;
    const deviceType = parseDeviceType(userAgent);

    // Check if client is an authenticated session user
    const session = await getSessionUserFromRequest(request);

    const entry = {
      action: data.action,
      title: data.title,
      severity: data.severity,
      user: {
        isAuthenticated: Boolean(session),
        userId: session?.id || null,
        userName: session?.name || (session ? 'Membre' : 'Visiteur anonyme'),
        userEmail: session?.email || null,
        role: session?.role || (session ? ['Member'] : ['Guest']),
        visitorId: data.visitorId,
      },
      context: {
        path: data.path || '/',
        referrer: data.referrer,
        userAgent,
        deviceType,
        ip: clientIp,
      },
      metadata: data.metadata,
    };
    // An error that repeats is written once (null id): the browser has nothing to send again.
    const logId =
      data.category === 'technical'
        ? await recordTechnical(entry)
        : await recordActivity({ ...entry, category: data.category });

    return NextResponse.json({ success: true, id: logId }, { status: 201 });
  } catch (error: unknown) {
    console.error('[API /api/logs POST] Error:', error);
    return NextResponse.json(
      { error: 'Internal server error recording activity' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/logs
 * Protected endpoint for admins to query activity logs and statistics.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const adminCheck = await verifySectionRequest(request, 'logs');
  if (!adminCheck.authorized) {
    return adminCheck.response;
  }

  try {
    const { searchParams } = new URL(request.url);

    // If stats=true is requested, return aggregated stats
    if (searchParams.get('stats') === 'true') {
      const yearMonth = searchParams.get('yearMonth') || undefined;
      const stats = await getActivityStats(yearMonth);
      return NextResponse.json({ stats });
    }

    // report=30d: the committee's audit figures, over every event of the period.
    const period = searchParams.get('report');
    if (period !== null) {
      if (!isAuditPeriod(period)) {
        return NextResponse.json({ error: 'Période invalide' }, { status: 400 });
      }
      const now = Date.now();
      const logs = await getActivityLogsSince(auditPeriodStart(period, now), now);
      return NextResponse.json({ report: computeAuditReport(logs) });
    }

    // analytics=true: the charts of the « Analyse » tab, over the last 14 days.
    if (searchParams.get('analytics') === 'true') {
      const now = Date.now();
      const logs = await getActivityLogsSince(analyticsStart(now), now);
      return NextResponse.json({ analytics: computeActivityAnalytics(logs, new Date(now)) });
    }

    const filterInput = {
      yearMonth: searchParams.get('yearMonth') || undefined,
      category: (searchParams.get('category') as ActivityLogFilterInput['category']) || undefined,
      severity: (searchParams.get('severity') as ActivityLogFilterInput['severity']) || undefined,
      userType: (searchParams.get('userType') as ActivityLogFilterInput['userType']) || undefined,
      reviewStatus: (searchParams.get('reviewStatus') as ActivityLogFilterInput['reviewStatus']) || undefined,
      searchQuery: searchParams.get('q') || undefined,
      limit: searchParams.get('limit') ? Number(searchParams.get('limit')) : undefined,
    };

    const validation = safeValidate(ActivityLogFilterSchema, filterInput);
    if (!validation.success) {
      return NextResponse.json({ error: 'Filtres invalides', details: validation.errors }, { status: 400 });
    }

    // days=30: a page of the review list, over every event of the period (`before` continues it).
    if (searchParams.has('days')) {
      const page = safeValidate(ActivityLogPageSchema, {
        days: Number(searchParams.get('days')),
        before: searchParams.has('before') ? Number(searchParams.get('before')) : undefined,
      });
      if (!page.success) {
        return NextResponse.json({ error: 'Période invalide', details: page.errors }, { status: 400 });
      }
      return NextResponse.json(
        await getActivityLogPage(validation.data, {
          sinceMs: Date.now() - page.data.days * 24 * 60 * 60 * 1000,
          beforeMs: page.data.before,
          limit: validation.data.limit ?? 100,
        })
      );
    }

    const logs = await getActivityLogs(validation.data);
    return NextResponse.json({ logs, count: logs.length });
  } catch (error: unknown) {
    console.error('[API /api/logs GET] Error:', error);
    return NextResponse.json({ error: 'Erreur lors de la récupération des logs' }, { status: 500 });
  }
}

/**
 * PATCH /api/logs
 * Protected endpoint for admins to triage and moderate logs (single or batch).
 */
export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const adminCheck = await verifySectionRequest(request, 'logs');
  if (!adminCheck.authorized) {
    return adminCheck.response;
  }

  try {
    const rawBody = await request.json().catch(() => ({}));
    const adminSession = adminCheck.user;
    const reviewerName = adminSession?.name || adminSession?.email || 'Administrateur';
    const reviewedAt = new Date().toISOString();

    // Check if batch update
    if (Array.isArray(rawBody.logIds)) {
      const batchValidation = safeValidate(ActivityBatchReviewSchema, rawBody);
      if (!batchValidation.success) {
        return NextResponse.json(
          { error: 'Données de modération par lot invalides', details: batchValidation.errors },
          { status: 400 }
        );
      }

      const { logIds, status, notes, yearMonth } = batchValidation.data;
      const result = await batchUpdateLogReviews(
        logIds,
        {
          status,
          notes: notes || null,
          reviewedBy: reviewerName,
          reviewedAt,
        },
        yearMonth
      );

      return NextResponse.json({
        success: true,
        message: result.updatedCount > 1
          ? `${result.updatedCount} événements mis à jour.`
          : `${result.updatedCount} événement mis à jour.`,
        updatedCount: result.updatedCount,
      });
    }

    // Single update
    const singleValidation = safeValidate(ActivityReviewUpdateSchema, rawBody);
    if (!singleValidation.success) {
      return NextResponse.json(
        { error: 'Données de modération invalides', details: singleValidation.errors },
        { status: 400 }
      );
    }

    const { logId, status, notes, yearMonth } = singleValidation.data;
    const success = await updateLogReview(
      logId,
      {
        status,
        notes: notes || null,
        reviewedBy: reviewerName,
        reviewedAt,
      },
      yearMonth
    );

    if (!success) {
      return NextResponse.json({ error: 'Événement introuvable pour mise à jour' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Statut de modération mis à jour.',
      review: {
        status,
        notes: notes || null,
        reviewedBy: reviewerName,
        reviewedAt,
      },
    });
  } catch (error: unknown) {
    console.error('[API /api/logs PATCH] Error:', error);
    return NextResponse.json(
      { error: 'Erreur lors de la modération de la journalisation' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/logs
 * Protected endpoint to prune logs older than specified days (default 90 days).
 */
export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const adminCheck = await verifySectionRequest(request, 'logs');
  if (!adminCheck.authorized) {
    return adminCheck.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const days = searchParams.get('days') ? Number(searchParams.get('days')) : 90;

    const result = await pruneActivityLogs(days);
    return NextResponse.json({
      success: true,
      message: `Nettoyage terminé : ${result.deletedCount} logs purgés (> ${days} jours).`,
      deletedCount: result.deletedCount,
    });
  } catch (error: unknown) {
    console.error('[API /api/logs DELETE] Error:', error);
    return NextResponse.json({ error: 'Erreur lors de la purge des logs' }, { status: 500 });
  }
}
