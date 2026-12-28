'use client';

import { useMemo } from 'react';
import type { GlobalRole } from '@/generated/prisma/enums';
import type { NavGroup } from '@/types';

export function useFilteredNavGroups(groups: NavGroup[], role: GlobalRole) {
  return useMemo(
    () =>
      groups
        .map((group) => ({
          ...group,
          items: group.items.filter(
            (item) => !item.access?.roles || item.access.roles.includes(role)
          )
        }))
        .filter((group) => group.items.length > 0),
    [groups, role]
  );
}
