'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export type PlanTier = 'starter' | 'pro' | 'enterprise';
export type MemberRole = 'owner' | 'admin' | 'agent' | 'viewer';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan_tier: PlanTier;
  subscription_status: 'trialing' | 'active' | 'past_due' | 'canceled';
  trial_ends_at: string;
}

export interface WorkspaceMembership {
  role: MemberRole;
  tenant: Tenant;
}

interface TenantContextValue {
  userEmail: string;
  userId: string;
  tenant: Tenant | null;
  role: MemberRole | null;
  workspaces: WorkspaceMembership[];
  loading: boolean;
  switchWorkspace: (tenantId: string) => void;
  refreshWorkspaces: () => Promise<void>;
  canManageBilling: boolean;
  canManageTeam: boolean;
  canMutateRecords: boolean;
  isWithinPlanLimit: (feature: 'broadcast' | 'seats' | 'ai_draft', currentUsage?: number) => boolean;
}

export const PLAN_LIMITS: Record<PlanTier, { broadcast: number; seats: number; ai_draft: boolean }> = {
  starter: { broadcast: 3, seats: 3, ai_draft: false },
  pro: { broadcast: 50, seats: 15, ai_draft: true },
  enterprise: { broadcast: 10000, seats: 500, ai_draft: true },
};

const TenantContext = createContext<TenantContextValue | undefined>(undefined);

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState(() => createClient());
  const router = useRouter();

  const [userId, setUserId] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [workspaces, setWorkspaces] = useState<WorkspaceMembership[]>([]);
  const [activeTenantId, setActiveTenantId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const refreshWorkspaces = useCallback(async () => {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      router.replace('/login');
      return;
    }

    setUserId(user.id);
    setUserEmail(user.email || '');

    const { data: rows } = await supabase
      .from('tenant_members')
      .select('role, tenants(id, name, slug, plan_tier, subscription_status, trial_ends_at)')
      .eq('user_id', user.id)
      .eq('status', 'active');

    const mapped: WorkspaceMembership[] = (rows || [])
      .filter((r) => r.tenants)
      .map((r) => ({
        role: r.role as MemberRole,
        tenant: (Array.isArray(r.tenants) ? r.tenants[0] : r.tenants) as Tenant,
      }));

    if (mapped.length === 0) {
      setLoading(false);
      router.replace('/onboarding');
      return;
    }

    setWorkspaces(mapped);
    const savedId = typeof window !== 'undefined' ? window.localStorage.getItem('konekta_tenant_id') : null;
    const validSaved = mapped.find((m) => m.tenant.id === savedId);
    const chosenId = validSaved ? validSaved.tenant.id : mapped[0].tenant.id;
    setActiveTenantId(chosenId);
    setLoading(false);
  }, [router, supabase]);

  useEffect(() => {
    refreshWorkspaces();
  }, [refreshWorkspaces]);

  const switchWorkspace = (tenantId: string) => {
    setActiveTenantId(tenantId);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('konekta_tenant_id', tenantId);
    }
  };

  const activeMembership = workspaces.find((w) => w.tenant.id === activeTenantId) || workspaces[0] || null;
  const tenant = activeMembership?.tenant || null;
  const role = activeMembership?.role || null;

  const canManageBilling = role === 'owner';
  const canManageTeam = role === 'owner' || role === 'admin';
  const canMutateRecords = role === 'owner' || role === 'admin' || role === 'agent';

  const isWithinPlanLimit = (feature: 'broadcast' | 'seats' | 'ai_draft', currentUsage = 0) => {
    if (!tenant) return false;
    if (tenant.subscription_status === 'canceled') return false;
    const limits = PLAN_LIMITS[tenant.plan_tier];
    if (feature === 'ai_draft') return limits.ai_draft;
    return currentUsage < limits[feature];
  };

  return (
    <TenantContext.Provider
      value={{
        userEmail,
        userId,
        tenant,
        role,
        workspaces,
        loading,
        switchWorkspace,
        refreshWorkspaces,
        canManageBilling,
        canManageTeam,
        canMutateRecords,
        isWithinPlanLimit,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used inside TenantProvider');
  return ctx;
}
