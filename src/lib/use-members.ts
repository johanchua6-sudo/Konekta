'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export interface Member {
  id: string;
  name: string;
}

/** Active members of a workspace, for assignment menus and reports. */
export function useMembers(tenantId: string | undefined) {
  const [supabase] = useState(() => createClient());
  const [members, setMembers] = useState<Member[]>([]);

  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    supabase
      .from('tenant_members')
      .select('user_id, profiles(full_name, email)')
      .eq('tenant_id', tenantId)
      .eq('status', 'active')
      .then(({ data }) => {
        if (cancelled) return;
        setMembers(
          (data || [])
            .filter((row) => row.user_id)
            .map((row) => {
              const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
              return { id: row.user_id as string, name: profile?.full_name || profile?.email || 'Anggota' };
            })
        );
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, tenantId]);

  return members;
}
